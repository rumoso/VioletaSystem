import { Component, OnDestroy, ViewChild } from '@angular/core';
import { MatMenuTrigger } from '@angular/material/menu';
import { LocationStrategy } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from 'src/app/auth/services/auth.service';
import { DashboardService } from 'src/app/protected/services/dashboard.service';
import { PageTitleService } from 'src/app/protected/services/page-title.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { environment } from 'src/environments/environment';
import { fn_redondear } from '../../utils/numero.util';
import { SemanaVenta, fn_semanasDelMes } from './venta-semanas.util';
import { PanelAyudaComponent } from './mdl/panel-ayuda/panel-ayuda.component';
import { Barra } from 'src/app/components/barras/barras.component';

// Panel del director (analisis/014): la situación del negocio en una
// pantalla, sin capturar filtros.
//
// Vive en su propia pantalla y no en el dashboard de inicio, para que
// el acceso lo controle el permiso de menú (se le da al CEO y al Admin)
// en vez de aparecerle a todo el que entra al sistema.

// Estado de un bloque del panel. Cada uno vive por su cuenta: es lo que
// permite que un bloque lento o caído no tumbe a los otros cuatro.
interface BloqueEstado {
  bCargando: boolean;
  bError: boolean;
  data: any;
}

@Component({
  selector: 'app-dashboard-director',
  templateUrl: './dashboard-director.component.html',
  styleUrls: ['./dashboard-director.component.css']
})
export class DashboardDirectorComponent implements OnDestroy {

  private _appMain: string = environment.appMain;

  idUserLogON: number = 0;

  // Fecha del corte. Se puede mover con el selector — es también la
  // precondición de la demo, porque el respaldo local solo tiene datos
  // densos hasta enero 2025.
  fechaCorte: string = '';

  cartera: BloqueEstado = this.fn_bloqueVacio();
  carteraTop: BloqueEstado = this.fn_bloqueVacio();
  inventario: BloqueEstado = this.fn_bloqueVacio();
  dia: BloqueEstado = this.fn_bloqueVacio();
  vendedores: BloqueEstado = this.fn_bloqueVacio();
  mes: BloqueEstado = this.fn_bloqueVacio();
  operacion: BloqueEstado = this.fn_bloqueVacio();
  anual: BloqueEstado = this.fn_bloqueVacio();

  // Venta o Ingreso en las gráficas del mes y del año (analisis/058). El
  // Ingreso real no se grafica nunca: solo va como número en el Balance
  // del día.
  sGraficaMes: 'vendido' | 'ingreso' = 'vendido';
  sGraficaAnual: 'vendido' | 'ingreso' = 'vendido';
  aBarrasAnual: Barra[] = [];

  // Venta diaria en semanas de domingo a sábado (analisis/054).
  aSemanasVenta: SemanaVenta[] = [];
  readonly trackSemana = ( i: number, s: SemanaVenta ) => s.iNumero;

  // Sello de frescura. El panel se refresca solo y lo dice, para que
  // nadie tome una decisión con un número de hace media hora creyendo
  // que es de ahorita.
  ultimaActualizacion: Date | null = null;
  sDesdeActualizacion: string = '';

  // Recarga automática configurable (analisis/068). El director elige
  // cada cuánto; se recuerda por usuario en este equipo.
  readonly aOpcionesRefresco = [
    { iSeg: 30, sEtiqueta: '30 s' },
    { iSeg: 60, sEtiqueta: '1 min' },
    { iSeg: 180, sEtiqueta: '3 min' },
    { iSeg: 300, sEtiqueta: '5 min' }
  ];
  readonly iMinutosMin: number = 10;
  readonly iMinutosMax: number = 1440;

  iRefrescoSeg: number = 60;
  // Lo que falta para la siguiente recarga y el avance de la barra.
  iFaltaSeg: number = 60;
  iProgreso: number = 0;
  sFalta: string = '';

  // Captura de "10 min+", dentro del menú.
  bCapturaMinutos: boolean = false;
  iMinutosCaptura: number | null = 10;
  sErrorMinutos: string = '';

  @ViewChild('trgRefresco') trgRefresco?: MatMenuTrigger;

  private _idReloj: any = null;

  constructor(
    private servicesGServ: ServicesGService
    , private authServ: AuthService
    , private dashboardServ: DashboardService
    , private pageTitleServ: PageTitleService
    , private router: Router
    , private locationStrategy: LocationStrategy
  ) { }

  ngOnInit(): void {

    this.authServ.checkSession();
    this.idUserLogON = this.authServ.getIdUserSession();

    this.pageTitleServ.set('dashboard', 'Panel del director', 'La situación del negocio en una pantalla');

    this.fechaCorte = this.fn_hoy();

    this.iRefrescoSeg = this.fn_leerRefresco();

    this.fn_cargarTodo();

    // Un solo reloj de 1 s: mueve el "actualizado hace X", la cuenta
    // regresiva y su barra, y dispara la recarga al llegar a cero. La
    // cuenta sale de `ultimaActualizacion`, así que Actualizar y el
    // cambio de fecha la reinician solos.
    this._idReloj = setInterval(() => this.fn_tic(), 1000);

  }

  // Sin esto el panel sigue consultando en segundo plano después de
  // salir de la pantalla, para siempre.
  ngOnDestroy(): void {

    this.pageTitleServ.clear();

    if( this._idReloj ){
      clearInterval( this._idReloj );
      this._idReloj = null;
    }

  }

  //////////////////////////////////////////////////////////////////////////////////////////////////
  // CARGA DE BLOQUES
  //////////////////////////////////////////////////////////////////////////////////////////////////

  private fn_bloqueVacio(): BloqueEstado {
    return { bCargando: true, bError: false, data: null };
  }

  private fn_hoy(): string {
    const d = new Date();
    return `${ d.getFullYear() }-${ String(d.getMonth() + 1).padStart(2, '0') }-${ String(d.getDate()).padStart(2, '0') }`;
  }

  // Carga un bloque aislando su error: si este truena, los demás ni se
  // enteran.
  // fn_alLlegar: lo que se arma UNA vez con la respuesta (por ejemplo, las
  // semanas de la venta diaria), para no recalcularlo en cada detección de
  // cambios.
  private fn_cargarBloque( bloque: BloqueEstado, obs: any, fn_alLlegar?: ( data: any ) => void ): void {

    bloque.bCargando = true;
    bloque.bError = false;

    obs.subscribe({
      next: ( resp: any ) => {
        bloque.bCargando = false;
        if( resp && resp.status === 0 ){
          bloque.data = resp.data;
          if( fn_alLlegar ){
            fn_alLlegar( resp.data );
          }
        }else{
          bloque.bError = true;
        }
      },
      error: () => {
        bloque.bCargando = false;
        bloque.bError = true;
      }
    });

  }

  // bForzar: solo el botón Actualizar. El refresco automático usa lo
  // que el Back tenga guardado de cartera e inventario (10 min).
  fn_cargarTodo( bForzar: boolean = false ): void {

    const f = this.fechaCorte;

    this.fn_cargarBloque( this.cartera, this.dashboardServ.CGetCartera(f, bForzar) );
    this.fn_cargarBloque( this.carteraTop, this.dashboardServ.CGetCarteraTop(f, 10, bForzar) );
    this.fn_cargarBloque( this.inventario, this.dashboardServ.CGetInventario(f, bForzar) );
    this.fn_cargarBloque( this.dia, this.dashboardServ.CGetResumenDia(f) );
    this.fn_cargarBloque( this.vendedores, this.dashboardServ.CGetResumenPorVendedor(f) );
    this.fn_cargarMes( f );
    this.fn_cargarBloque( this.operacion, this.dashboardServ.CGetOperacion(f) );
    // El año va al final y con su propio spinner: no frena a los demás.
    this.fn_cargarAnual( f );

    this.ultimaActualizacion = new Date();
    this.fn_actualizarSello();
    this.fn_actualizarCuenta();

  }

  //////////////////////////////////////////////////////////////////////////////////////////////////
  // RECARGA AUTOMÁTICA (analisis/068)
  //////////////////////////////////////////////////////////////////////////////////////////////////

  private fn_tic(): void {

    this.fn_actualizarSello();
    this.fn_actualizarCuenta();

    // No se refresca con la pestaña oculta: sería gastar consultas para
    // nadie. La cuenta se queda en cero y recarga al volver.
    if( this.iFaltaSeg <= 0 && !document.hidden ){
      this.fn_cargarTodo();
    }

  }

  private fn_actualizarCuenta(): void {

    const iPasaron = this.ultimaActualizacion
      ? Math.floor( ( Date.now() - this.ultimaActualizacion.getTime() ) / 1000 )
      : 0;

    this.iFaltaSeg = Math.max( 0, this.iRefrescoSeg - iPasaron );
    this.iProgreso = fn_redondear( Math.min( 100, iPasaron / this.iRefrescoSeg * 100 ), 2 );

    const iMin = Math.floor( this.iFaltaSeg / 60 );
    const iSeg = this.iFaltaSeg % 60;
    this.sFalta = `${ iMin }:${ String( iSeg ).padStart( 2, '0' ) }`;

  }

  // "30 s", "3 min", "25 min".
  get sRefresco(): string {
    return this.iRefrescoSeg < 60 ? `${ this.iRefrescoSeg } s` : `${ fn_redondear( this.iRefrescoSeg / 60, 0 ) } min`;
  }

  // El intervalo vigente no es ninguna de las opciones fijas.
  get bRefrescoPersonalizado(): boolean {
    return !this.aOpcionesRefresco.some( ( o ) => o.iSeg === this.iRefrescoSeg );
  }

  private fn_claveRefresco(): string {
    return `dbp_refresco_seg_${ this.idUserLogON }`;
  }

  private fn_refrescoValido( iSeg: number ): boolean {
    return Number.isInteger( iSeg )
      && ( this.aOpcionesRefresco.some( ( o ) => o.iSeg === iSeg )
        || ( iSeg % 60 === 0 && iSeg >= this.iMinutosMin * 60 && iSeg <= this.iMinutosMax * 60 ) );
  }

  private fn_leerRefresco(): number {
    try {
      const iSeg = Number( localStorage.getItem( this.fn_claveRefresco() ) );
      return this.fn_refrescoValido( iSeg ) ? iSeg : 60;
    } catch {
      return 60;
    }
  }

  // Cambia el intervalo: la cuenta arranca de nuevo desde este momento,
  // sin recargar.
  fn_elegirRefresco( iSeg: number ): void {

    if( !this.fn_refrescoValido( iSeg ) ){
      return;
    }

    this.iRefrescoSeg = iSeg;

    try {
      localStorage.setItem( this.fn_claveRefresco(), String( iSeg ) );
    } catch { }

    this.ultimaActualizacion = new Date();
    this.fn_actualizarSello();
    this.fn_actualizarCuenta();

  }

  ev_fn_abrirMenuRefresco(): void {
    this.bCapturaMinutos = false;
    this.sErrorMinutos = '';
    this.iMinutosCaptura = this.bRefrescoPersonalizado ? fn_redondear( this.iRefrescoSeg / 60, 0 ) : this.iMinutosMin;
  }

  // "10 min+": el menú se queda abierto para capturar los minutos.
  ev_fn_pedirMinutos( ev: Event ): void {
    ev.stopPropagation();
    this.bCapturaMinutos = true;
    this.sErrorMinutos = '';
  }

  ev_fn_aplicarMinutos( ev?: Event ): void {

    ev?.stopPropagation();

    const iMin = Number( this.iMinutosCaptura );

    if( !Number.isInteger( iMin ) || iMin < this.iMinutosMin || iMin > this.iMinutosMax ){
      this.sErrorMinutos = `Minutos enteros, de ${ this.iMinutosMin } a ${ this.iMinutosMax }.`;
      return;
    }

    this.fn_elegirRefresco( iMin * 60 );
    this.trgRefresco?.closeMenu();

  }

  // Reintento de un solo bloque, sin tocar los demás.
  fn_reintentar( sBloque: string ): void {

    const f = this.fechaCorte;

    switch( sBloque ){
      case 'cartera': this.fn_cargarBloque( this.cartera, this.dashboardServ.CGetCartera(f) ); break;
      case 'carteraTop': this.fn_cargarBloque( this.carteraTop, this.dashboardServ.CGetCarteraTop(f) ); break;
      case 'inventario': this.fn_cargarBloque( this.inventario, this.dashboardServ.CGetInventario(f) ); break;
      case 'dia': this.fn_cargarBloque( this.dia, this.dashboardServ.CGetResumenDia(f) ); break;
      case 'vendedores': this.fn_cargarBloque( this.vendedores, this.dashboardServ.CGetResumenPorVendedor(f) ); break;
      case 'mes': this.fn_cargarMes( f ); break;
      case 'operacion': this.fn_cargarBloque( this.operacion, this.dashboardServ.CGetOperacion(f) ); break;
      case 'anual': this.fn_cargarAnual( f ); break;
    }

  }

  // Ayuda de una sección (analisis/055). El $event se detiene: varias
  // tarjetas navegan con su clic y el ícono vive dentro de ellas.
  fn_abrirAyuda( sClave: string, bVerCostos: any, ev?: Event ): void {
    ev?.stopPropagation();
    this.servicesGServ.showModalWithParams( PanelAyudaComponent, { sClave, bVerCostos: !!bVerCostos }, '560px' );
  }

  // El mes, y con él la venta diaria partida en semanas (analisis/054).
  private fn_cargarMes( f: string ): void {
    this.fn_cargarBloque( this.mes, this.dashboardServ.CGetResumenMes(f), () => this.fn_armarSemanas() );
  }

  // Las semanas se rearman al llegar el mes o al cambiar el radio, no en
  // cada detección de cambios.
  fn_armarSemanas(): void {
    const data = this.mes.data;
    this.aSemanasVenta = data ? fn_semanasDelMes( data.desde, data.hasta, data.diaria, this.sGraficaMes ) : [];
  }

  // El último año (analisis/058).
  private fn_cargarAnual( f: string ): void {
    this.fn_cargarBloque( this.anual, this.dashboardServ.CGetResumenAnual(f), () => this.fn_armarBarrasAnual() );
  }

  fn_armarBarrasAnual(): void {
    const data = this.anual.data;
    const bIngreso = this.sGraficaAnual === 'ingreso';
    this.aBarrasAnual = ( data?.meses || [] ).map( ( m: any ) => ({
      etiqueta: m.etiqueta,
      valor: bIngreso ? m.ingreso : m.venta.vendido,
      valor2: m.bSinEspejo ? null : ( bIngreso ? m.espejo.ingreso : m.espejo.venta.vendido )
    }) );
  }

  // Columnas del resumen anual: [ etiqueta, lector del valor, clave de la
  // variación, si es dinero, si requiere costos, signo ].
  readonly aColumnasAnual: { sEtq: string; fn: ( o: any ) => number; sVar: string; bCostos: boolean; sTipo: 'dinero' | 'pct'; sSigno?: string }[] = [
    { sEtq: 'Vendido', fn: ( o ) => o?.venta?.vendido, sVar: 'vendido', bCostos: false, sTipo: 'dinero' },
    { sEtq: 'Ingreso', fn: ( o ) => o?.ingreso, sVar: 'ingreso', bCostos: false, sTipo: 'dinero' },
    { sEtq: 'Utilidad bruta', fn: ( o ) => o?.venta?.utilidadBruta, sVar: 'utilidadBruta', bCostos: true, sTipo: 'dinero' },
    { sEtq: 'Comisiones y destajo', fn: ( o ) => o?.venta?.comisiones, sVar: 'comisiones', bCostos: true, sTipo: 'dinero', sSigno: '− ' },
    { sEtq: 'Utilidad neta', fn: ( o ) => o?.venta?.utilidad, sVar: 'utilidad', bCostos: true, sTipo: 'dinero' },
    { sEtq: 'Costo de trabajos internos', fn: ( o ) => o?.trabajosInternos, sVar: 'trabajosInternos', bCostos: true, sTipo: 'dinero' },
    { sEtq: 'Margen', fn: ( o ) => o?.venta?.margen, sVar: 'margenPuntos', bCostos: true, sTipo: 'pct' },
    { sEtq: 'Ticket promedio', fn: ( o ) => o?.ticket, sVar: 'ticket', bCostos: false, sTipo: 'dinero' }
  ];

  get aColumnasAnualVisibles() {
    const bCostos = !!this.anual.data?.bVerCostos;
    return this.aColumnasAnual.filter( ( c ) => bCostos || !c.bCostos );
  }

  // Texto de la variación de una celda del resumen anual.
  fn_varAnual( oVar: any, c: any ): string {
    if( !oVar ){
      return '';
    }
    const v = oVar[ c.sVar ];
    // Sin base (por ejemplo $0 contra $0) no se pinta nada: en una tabla
    // de 13 renglones la etiqueta "sin base" solo estorba.
    if( v === null || v === undefined ){
      return '';
    }
    return c.sTipo === 'pct' ? this.fn_puntosDesc( v ) : this.fn_variacionDesc( v );
  }

  // Un mes espejo con venta pero sin utilidad guardada no se compara en
  // las columnas de costos.
  fn_espejoSinDato( m: any, c: any ): boolean {
    return !!m.bSinEspejo || ( c.bCostos && !!m.bSinUtilidadEspejo );
  }

  ev_fn_cambiarFecha(): void {
    if( this.fechaCorte ){
      this.fn_cargarTodo();
    }
  }

  // "calculado a las 10:42" de los bloques que el Back guarda.
  fn_horaCalculo( sIso: string ): string {
    if( !sIso ) return '';
    const d = new Date( sIso );
    if( isNaN( d.getTime() ) ) return '';
    return `${ String(d.getHours()).padStart(2, '0') }:${ String(d.getMinutes()).padStart(2, '0') }`;
  }

  private fn_actualizarSello(): void {

    if( !this.ultimaActualizacion ){
      this.sDesdeActualizacion = '';
      return;
    }

    const iSeg = Math.floor( ( Date.now() - this.ultimaActualizacion.getTime() ) / 1000 );

    if( iSeg < 60 ){
      this.sDesdeActualizacion = `hace ${ iSeg } s`;
    }else{
      const iMin = Math.floor( iSeg / 60 );
      this.sDesdeActualizacion = `hace ${ iMin } min`;
    }

  }

  //////////////////////////////////////////////////////////////////////////////////////////////////
  // HELPERS DE PRESENTACIÓN
  //////////////////////////////////////////////////////////////////////////////////////////////////

  // Ancho de barra relativo al mayor de una lista. Se calcula aquí y no
  // en el template para no meter aritmética en el HTML.
  fn_ancho( valor: any, valores: any[] ): number {

    const max = Math.max( ...(valores || []).map( (v: any) => Math.abs(Number(v) || 0) ), 0 );

    if( max <= 0 ){
      return 0;
    }

    return fn_redondear( Math.abs(Number(valor) || 0) / max * 100, 1 );

  }

  fn_anchoAntiguedad( saldo: any ): number {
    const d = this.cartera.data;
    return this.fn_ancho( saldo, d ? d.antiguedad.map( (c: any) => c.saldo ) : [] );
  }

  fn_anchoFormaPago( monto: any ): number {
    const d = this.dia.data;
    return this.fn_ancho( monto, d ? d.formasPago.map( (f: any) => f.monto ) : [] );
  }

  // Escala de la gráfica diaria: la del campo que muestra el radio.
  fn_anchoDiaria( vendido: any ): number {
    const d = this.mes.data;
    return this.fn_ancho( vendido, d ? d.diaria.map( (x: any) => x[ this.sGraficaMes ] ) : [] );
  }

  // Color de una variación. El cero es su propio caso: "igual que la
  // semana pasada" no es ni bueno ni malo.
  fn_claseVariacion( v: any ): string {
    if( v === null || v === undefined ){
      return 'dbp-var--neutro';
    }
    const n = Number(v);
    if( n > 0 ) return 'dbp-var--sube';
    if( n < 0 ) return 'dbp-var--baja';
    return 'dbp-var--neutro';
  }

  // Detalle de los trabajos internos terminados (analisis/052), un folio
  // por línea, para el tooltip del renglón de su costo.
  fn_trabajosInternosDesc( o: any ): string {
    const aDetalle: any[] = ( o && o.detalle ) || [];
    if( aDetalle.length === 0 ){
      return 'Sin trabajos internos terminados';
    }
    return aDetalle
      .map( ( d: any ) => `${ d.idSale } · ${ d.fechaTerminadoDesc } · $${ fn_redondear( d.costo, 2 ).toFixed( 2 ) } · ${ d.descripcion }` )
      .join( '\n' );
  }

  fn_variacionDesc( v: any ): string {
    if( v === null || v === undefined ){
      return 'sin base para comparar';
    }
    const n = fn_redondear( v, 1 );
    return `${ n > 0 ? '+' : '' }${ n }%`;
  }

  fn_puntosDesc( v: any ): string {
    const n = fn_redondear( v, 1 );
    return `${ n > 0 ? '+' : '' }${ n } pp`;
  }

  // Día de la semana + día del mes para el eje de la gráfica.
  fn_diaCorto( sFecha: any ): string {

    if( !sFecha ){
      return '';
    }

    const d = new Date( `${ String(sFecha).substring(0, 10) }T12:00:00` );
    const dias = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

    return `${ dias[ d.getDay() ] } ${ d.getDate() }`;

  }

  //////////////////////////////////////////////////////////////////////////////////////////////////
  // NAVEGACIÓN
  //////////////////////////////////////////////////////////////////////////////////////////////////

  private changeRoute( route: string ): void {
    this.servicesGServ.changeRoute( `/${ this._appMain }/${ route }` );
  }

  // Cada cifra clicable lleva a la pantalla que muestra EXACTAMENTE sus
  // registros (analisis/015). Viajan en la URL: la clave de la cifra, la
  // fecha de corte con la que se calculó y la cifra que el usuario estaba
  // viendo (`n`), para que la pantalla destino avise si cambió entre el
  // clic y la carga.
  //
  // La fecha es la que devolvió el bloque (`data.fecha`), no la del
  // selector: si el usuario acaba de mover el selector y el bloque todavía
  // no se recarga, el clic tiene que llevar a lo que está viendo.
  //
  // Una cifra en cero no navega: no hay nada que mostrar, y llegar a un
  // listado vacío se leería como "falló".
  //
  // Se abre en OTRA pestaña: el panel se queda donde estaba (con su
  // fecha y su refresco) y el usuario puede revisar varias cifras sin
  // perderlo. La sesión vive en localStorage, que comparten las pestañas
  // del mismo sistema, así que la pestaña nueva ya entra con sesión.
  //
  // La URL se arma con el Router y la LocationStrategy, no pegando texto:
  // el sistema usa rutas con "#" (useHash) y así sale bien aunque eso
  // cambie algún día.
  private fn_irConjunto( sRuta: string, sPanel: string, sFecha: string, n: any, extra: any = {} ): void {

    if( !( Number( n ) > 0 ) ){
      return;
    }

    const queryParams: any = {
      panel: sPanel,
      fecha: sFecha,
      n: Number( n )
    };

    Object.keys( extra || {} ).forEach( ( clave ) => {
      const valor = extra[ clave ];
      if( valor !== null && valor !== undefined && valor !== '' ){
        queryParams[ clave ] = valor;
      }
    });

    const sRutaInterna = this.router.serializeUrl(
      this.router.createUrlTree( [ `/${ this._appMain }/${ sRuta }` ], { queryParams } )
    );

    const sUrl = `${ window.location.origin }${ window.location.pathname }${ this.locationStrategy.prepareExternalUrl( sRutaInterna ) }`;

    window.open( sUrl, '_blank' );

  }

  fn_irVentas( sPanel: string, sFecha: string, n: any, extra: any = {} ): void {
    this.fn_irConjunto( 'saleList', sPanel, sFecha, n, extra );
  }

  fn_irTaller( sPanel: string, sFecha: string, n: any ): void {
    this.fn_irConjunto( 'tallerList', sPanel, sFecha, n );
  }

  // Bloque Taller del día (analisis/053): los folios nuevos se abren en la
  // pantalla de Taller y los anteriores al módulo en Ventas.
  fn_tallerDeLosDos( oTaller: any ): boolean {
    return Number( oTaller?.notasNuevos ) > 0 && Number( oTaller?.notasViejos ) > 0;
  }

  // Clic en el bloque entero: solo cuando el día trae un solo tipo.
  fn_irTallerDia( oTaller: any, sFecha: string ): void {

    if( this.fn_tallerDeLosDos( oTaller ) ){
      return;
    }

    if( Number( oTaller?.notasNuevos ) > 0 ){
      this.fn_irTaller( 'dia-taller-nuevos', sFecha, oTaller.notasNuevos );
    }else if( Number( oTaller?.notasViejos ) > 0 ){
      this.fn_irVentas( 'dia-taller-viejos', sFecha, oTaller.notasViejos );
    }

  }

  fn_irPagos( sPanel: string, sFecha: string, n: any ): void {
    this.fn_irConjunto( 'rep_pagos', sPanel, sFecha, n );
  }

  fn_irProductos( sPanel: string, sFecha: string, n: any ): void {
    this.fn_irConjunto( 'productList', sPanel, sFecha, n );
  }

  // Clave de cubeta del Back ('0-30', '+90'...) -> clave de su conjunto.
  fn_claveCubetaCartera( sClave: string ): string {
    const mapa: any = { '0-30': 'cartera-0-30', '31-60': 'cartera-31-60', '61-90': 'cartera-61-90', '+90': 'cartera-90' };
    return mapa[ sClave ] || '';
  }

  // Las cubetas de inventario llegan en orden fijo: nunca, 12+, 6 a 12.
  fn_claveCubetaInventario( i: number ): string {
    return [ 'inv-nunca', 'inv-12', 'inv-6' ][ i ] || '';
  }

  // El bloque de estatus de sobres de taller (Operación) sigue sin clic:
  // es del flujo viejo y no tiene una pantalla que muestre ese conjunto.
  // El bloque Taller del día sí lo tiene (analisis/053, fn_irTallerDia).

}
