import { Component, Inject, OnDestroy, OnInit } from '@angular/core';
import { DateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { debounceTime, Subject, Subscription } from 'rxjs';
import { AuthService } from 'src/app/auth/services/auth.service';
import { Pagination, ResponseGet } from 'src/app/interfaces/general.interfaces';
import { CustomersService } from 'src/app/protected/services/customers.service';
import { UsersService } from 'src/app/protected/services/users.service';
import { SalesService } from 'src/app/protected/services/sales.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { PageTitleService } from 'src/app/protected/services/page-title.service';
import { environment } from 'src/environments/environment';
import { CortecajadetailComponent } from '../../sales/mdl/cortecajadetail/cortecajadetail.component';
import { HttpErrorResponse } from '@angular/common/http';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { ActivatedRoute, Router } from '@angular/router';
import { DashboardService } from 'src/app/protected/services/dashboard.service';
import {
  fn_limpiarQueryParamsURL,
  ConsultaPanel,
  fn_leerConsultaPanel,
  fn_etiquetasConsultaPanel,
  fn_avisosConsultaPanel
} from 'src/app/protected/utils/query-filtros.util';
import { VistaLista } from 'src/app/protected/utils/vista-lista';
import { ComboPaginado } from 'src/app/protected/utils/combo-paginado';
import { fn_textoCombo } from '../../../utils/combo-texto.util';
import { FormapagoService } from 'src/app/protected/services/formapago.service';
import { Barra } from 'src/app/components/barras/barras.component';

@Component({
  selector: 'app-rep-payments',
  templateUrl: './rep-payments.component.html',
  styleUrls: ['../../estilos/vio-lista.css', './rep-payments.component.css']
})
export class RepPaymentsComponent implements OnInit, OnDestroy {

  oVista = new VistaLista( 'rep_pagos' );

//#region VARIABLES

private _appMain: string = environment.appMain;
public _idSucursal: number = environment.idSucursal;

private timeCBXskeyup: Subject<any> = new Subject<any>();

title: string = 'Reporte de Pagos / Ingresos';
bShowSpinner: boolean = false;

panelOpenState: boolean = false;

idUserLogON: number = 0;
_actionsPermisionList: any;

repList: any[] = [];
sumPagos: number = 0;

//-------------------------------
// VARIABLES PARA LA PAGINACIÓN
iRows: number = 0;
// length arranca en 0: la pantalla no consulta al abrir, y con 10 el
// contador diría "10 registros" antes de buscar nada.
pagination: Pagination = {
  search:'',
  length: 0,
  pageSize: 10,
  pageIndex: 0,
  pageSizeOptions: [5, 10, 25, 100]
}
//-------------------------------

parametersForm: any = {
  idSucursal: 0,
  sucursalDesc: '',

  createDateStart: '',
  createDateEnd: '',

  idCustomer: 0,
  customerDesc: '',
  customerResp: '',

  idSale: '',
  idPayment: '',
  idCorteCaja: '',

  // Vendedor de la VENTA (sales.idSeller_idUser), el mismo de la columna
  // "Vendedor". Sirve para aclaraciones de lo cobrado por vendedor.
  idSeller: 0,
  sellerDesc: '',
  sellerResp: '',

  // analisis/057: forma de pago, tipo de venta (desde la pestaña) y el
  // switch "Solo ingreso" (sin dinero electrónico). El switch arranca
  // encendido cada vez que se abre la pantalla.
  idFormaPago: 0,
  idSaleType: 0,
  saleTypeDesc: '',
  bSoloIngreso: true

};

// ── Resumen del reporte (analisis/057) ──
aFormasPago: any[] = [];
oResumen: any = null;
bCargandoResumen: boolean = false;
iTab: number = 0;

// Lo que pintan las gráficas, armado una vez al llegar el resumen.
aBarrasVendedor: Barra[] = [];
aBarrasTipo: Barra[] = [];
aBarrasTiempo: Barra[] = [];

// Movimientos de caja: se muestran de 100 en 100.
iMovVisibles: number = 100;

readonly _AGRUPACION_DESC: any = { hora: 'por hora', dia: 'por día', semana: 'por semana', mes: 'por mes' };

// ── Modo panel (analisis/015) ──
// Se llega desde un clic en "Cobrado" del panel del director: la pantalla
// muestra EXACTAMENTE los pagos que el panel sumó, con los filtros
// deshabilitados. La consulta vive en la URL (panel, fecha, n).
oConsultaPanel: ConsultaPanel | null = null;
oMetaPanel: any = null;
sErrorPanel: string = '';

private subQueryParams?: Subscription;

get bModoPanel(): boolean {
  return this.oConsultaPanel !== null;
}

get aEtiquetasPanel(): string[] {
  if( !this.bModoPanel ){
    return [];
  }
  return this.sErrorPanel ? [ 'No se pudo cargar' ] : fn_etiquetasConsultaPanel( this.oMetaPanel, 'pagos' );
}

get aAvisosPanel(): string[] {
  if( !this.bModoPanel ){
    return [];
  }
  if( this.sErrorPanel ){
    return [ this.sErrorPanel ];
  }
  return fn_avisosConsultaPanel( this.oMetaPanel, this.oConsultaPanel );
}

//#end region

constructor(
  private servicesGServ: ServicesGService

  , private _adapter: DateAdapter<any>
  , @Inject(MAT_DATE_LOCALE) private _locale: string

  , private authServ: AuthService
  , private customersServ: CustomersService
  , private usersServ: UsersService
  , private salesServ: SalesService
  , private pageTitleServ: PageTitleService
  , private activatedRoute: ActivatedRoute
  , private router: Router
  , private dashboardServ: DashboardService
  , private formaPagoServ: FormapagoService

  ) { }

  ngOnDestroy(): void {
    this.pageTitleServ.clear();
    this.subQueryParams?.unsubscribe();
  }

  async ngOnInit() {

    this.authServ.checkSession();
    this.pageTitleServ.set('payments', 'Reporte de Pagos / Ingresos', 'Pagos recibidos e ingreso real por periodo');
    this.idUserLogON = await this.authServ.getIdUserSession();
    // this._actionsPermisionList = await this.authServ.CGetActionsPermissionPromise(this.idUserLogON);
    // console.log(this._actionsPermisionList)


    this._locale = 'mx';
    this._adapter.setLocale(this._locale);

    this.fn_cargarFormasPago();

    this.timeCBXskeyup
    .pipe(
      debounceTime(500)
    )
    .subscribe( value => {
      if(value.iOption == 1){
        this.cbxCustomers_Search();
      }
      if(value.iOption == 2){
        this.cbxSellers_Search();
      }
    })

    // La URL manda: se escucha el cambio de query params (y no solo la
    // foto inicial) porque Angular reutiliza el componente al salir del
    // modo panel o volver a él con el botón de atrás.
    this.subQueryParams = this.activatedRoute.queryParams
    .subscribe( ( queryParams ) => this.fn_aplicarQueryParams( queryParams ) );

  }

  // Modo panel si la URL trae `panel`: se consulta el conjunto de una vez.
  // Sin `panel`, la pantalla queda como siempre — vacía, esperando a que
  // el usuario busque.
  private fn_aplicarQueryParams( queryParams: any ): void {

    const bVeniaDelPanel = this.bModoPanel;

    this.oConsultaPanel = fn_leerConsultaPanel( queryParams );
    this.oMetaPanel = null;
    this.sErrorPanel = '';
    this.pagination.pageIndex = 0;

    if( this.oConsultaPanel ){
      this.fn_getRepVentasDetailWithPage();
    }else if( bVeniaDelPanel ){
      this.fn_ClearFilters();
    }

  }

  // La "×" de la leyenda: sale del modo panel. La suscripción a los query
  // params deja la pantalla como al entrar normal.
  fn_quitarFiltro(): void {
    fn_limpiarQueryParamsURL( this.router, this.activatedRoute );
  }

  ////************************************************ */
  // MÉTODOS DE PAGINACIÓN
  changePagination(pag: Pagination) {
    this.pagination = pag;
    this.fn_getRepVentasDetailWithPage();
  }

  onChangeEvent(event: any){
    this.pagination.search = event.target.value;
    this.pagination.pageIndex = 0;
    this.fn_getRepVentasDetailWithPage();
  }
  ////************************************************ */

  changeRoute( route: string ): void {
    this.servicesGServ.changeRoute( `/${ this._appMain }/${ route }` );
  }

  fn_ClearFilters(){

    this.parametersForm = {
      idSucursal: 0,
      sucursalDesc: '',

      createDateStart: '',
      createDateEnd: '',

      idCustomer: 0,
      customerDesc: '',
      customerResp: '',

      idSale: '',
      idPayment: '',
      idCorteCaja: '',

      idSeller: 0,
      sellerDesc: '',
      sellerResp: '',

      idFormaPago: 0,
      idSaleType: 0,
      saleTypeDesc: '',
      bSoloIngreso: true

    };

    this.repList = [];
    this.sumPagos = 0;
    this.pagination.length = 0;
    this.fn_limpiarResumen();

  }

  // Buscar desde el botón o con ENTER: siempre desde la primera página.
  fn_buscar(): void {
    this.pagination.pageIndex = 0;
    this.fn_getRepVentasDetailWithPage();
    if( !this.bModoPanel ){
      this.fn_getResumen();
    }
  }

  // El switch y la forma de pago cambian lo que se ve: se vuelve a buscar
  // solo si ya había una búsqueda en pantalla.
  fn_cambioFiltroRapido(): void {
    if( this.oResumen || this.repList?.length > 0 ){
      this.fn_buscar();
    }
  }

  get sIngresoOPagos(): string {
    return this.parametersForm.bSoloIngreso ? 'Ingreso' : 'Pagos';
  }

  // Clic en un renglón de resumen: pone ese filtro y regresa a Detalle.
  fn_filtrarPor( sTipo: 'forma' | 'vendedor' | 'tipo', oFila: any ): void {

    if( sTipo === 'forma' ){
      this.parametersForm.idFormaPago = Number( oFila.id ) || 0;
      // Filtrar por dinero electrónico con el switch encendido daría vacío.
      if( this.parametersForm.idFormaPago === 5 ){
        this.parametersForm.bSoloIngreso = false;
      }
    } else if( sTipo === 'vendedor' ){
      this.parametersForm.idSeller = Number( oFila.id ) || 0;
      this.parametersForm.sellerDesc = oFila.desc;
    } else {
      this.parametersForm.idSaleType = Number( oFila.id ) || 0;
      this.parametersForm.saleTypeDesc = oFila.desc;
    }

    this.iTab = 0;
    this.fn_buscar();

  }

  fn_quitarTipoVenta(): void {
    this.parametersForm.idSaleType = 0;
    this.parametersForm.saleTypeDesc = '';
    this.fn_cambioFiltroRapido();
  }

  fn_clicBarraVendedor( i: number ): void {
    const o = this.oResumen?.porVendedor?.[ i ];
    if( o ){ this.fn_filtrarPor( 'vendedor', o ); }
  }

  fn_clicBarraTipo( i: number ): void {
    const o = this.oResumen?.porTipoVenta?.[ i ];
    if( o ){ this.fn_filtrarPor( 'tipo', o ); }
  }

  fn_movVisibles( B: any ): any[] {
    return ( B?.movimientos || [] ).slice( 0, this.iMovVisibles );
  }

  fn_limpiarResumen(): void {
    this.oResumen = null;
    this.aBarrasVendedor = [];
    this.aBarrasTipo = [];
    this.aBarrasTiempo = [];
    this.iMovVisibles = 100;
  }

  private fn_armarGraficas(): void {
    const r = this.oResumen;
    this.aBarrasVendedor = ( r?.porVendedor || [] ).map( ( x: any ) => ({ etiqueta: x.desc, valor: x.monto, sTooltip: `${ x.pagos } ${ x.pagos === 1 ? 'pago' : 'pagos' } · ${ x.porcentaje }%` }) );
    this.aBarrasTipo = ( r?.porTipoVenta || [] ).map( ( x: any ) => ({ etiqueta: x.desc, valor: x.monto, sTooltip: `${ x.pagos } ${ x.pagos === 1 ? 'pago' : 'pagos' } · ${ x.porcentaje }%` }) );
    this.aBarrasTiempo = ( r?.enElTiempo?.puntos || [] ).map( ( x: any ) => ({ etiqueta: x.etiqueta, valor: x.monto }) );
  }

  fn_totalDe( aFilas: any[] ): { pagos: number; monto: number } {
    const aF = aFilas || [];
    return {
      pagos: aF.reduce( ( s, x ) => s + ( Number( x.pagos ) || 0 ), 0 ),
      monto: Math.round( aF.reduce( ( s, x ) => s + ( Number( x.monto ) || 0 ), 0 ) * 100 ) / 100
    };
  }

  fn_claseVariacion( n: number | null ): string {
    if( n === null || n === undefined ){ return ''; }
    return n > 0 ? 'rpg-var--sube' : ( n < 0 ? 'rpg-var--baja' : '' );
  }

  fn_variacionDesc( n: number | null ): string {
    if( n === null || n === undefined ){ return 'sin comparativo'; }
    return `${ n > 0 ? '+' : '' }${ n }% vs. periodo anterior`;
  }

  // ── Exportar a Excel la pestaña visible ──
  fn_exportar(): void {

    const sFecha = new Date().toISOString().replace(/[:.]/g, '-');
    const r = this.oResumen;
    const fn_resumen = ( aFilas: any[], sColumna: string ) => ( aFilas || [] ).map( ( x: any ) => ({
      [ sColumna ]: x.desc,
      'Pagos': x.pagos,
      'Monto': x.monto,
      '%': x.porcentaje
    }) );
    const aFmtResumen = [ { col: 2, currencyFormat: true, textAlignment: 'right' } ];

    switch( this.iTab ){
      case 1:
        this.servicesGServ.exportToExcel( fn_resumen( r?.porFormaPago, 'Forma de pago' ), `${ this.sIngresoOPagos }PorFormaPago_${ sFecha }.xlsx`, aFmtResumen as any );
        return;
      case 2:
        this.servicesGServ.exportToExcel( fn_resumen( r?.porVendedor, 'Vendedor' ), `${ this.sIngresoOPagos }PorVendedor_${ sFecha }.xlsx`, aFmtResumen as any );
        return;
      case 3:
        this.servicesGServ.exportToExcel( fn_resumen( r?.porTipoVenta, 'Tipo de venta' ), `${ this.sIngresoOPagos }PorTipoVenta_${ sFecha }.xlsx`, aFmtResumen as any );
        return;
      case 4:
        this.servicesGServ.exportToExcel( ( r?.balance?.movimientos || [] ).map( ( m: any ) => ({
          'Tipo': m.tipo === 'I' ? 'Ingreso manual' : 'Egreso',
          'Folio': m.id,
          'Fecha': m.fechaDesc,
          'Descripción': m.descripcion,
          'Caja': m.cajaDesc,
          'Registró': m.usuarioDesc,
          'Monto': m.tipo === 'I' ? m.monto : -m.monto
        }) ), `MovimientosDeCaja_${ sFecha }.xlsx`, [ { col: 6, currencyFormat: true, textAlignment: 'right' } ] as any );
        return;
    }

    // Detalle: todos los pagos del filtro, no solo la página.
    this.bShowSpinner = true;
    const oParams = { ...this.parametersForm, bExportar: true };
    this.salesServ.CGetRepPagosWithPage( { ...this.pagination, pageIndex: 0 }, oParams )
    .subscribe({
      next: ( resp: ResponseGet ) => {
        this.bShowSpinner = false;
        if( resp.status !== 0 ){
          this.servicesGServ.showAlert( 'W', 'Exportar a Excel', resp.message, false );
          return;
        }
        this.servicesGServ.exportToExcel( ( resp.data.rows || [] ).map( ( x: any ) => ({
          '# Pago': x.idPayment,
          'Monto': Number( x.totalPago ) || 0,
          'Forma de pago': x.formaPagoDesc,
          'Folio de venta': x.idSale,
          'Tipo de venta': x.saleTypeDesc,
          'Corte de caja': x.idCorteCaja,
          'Fecha': `${ x.createDateDate } ${ x.createDateHours }`,
          'Cliente': x.customerName,
          'Vendedor': x.sellerName
        }) ), `${ this.sIngresoOPagos }Detalle_${ sFecha }.xlsx`, [ { col: 1, currencyFormat: true, textAlignment: 'right' } ] as any );
      },
      error: ( ex: HttpErrorResponse ) => {
        this.bShowSpinner = false;
        this.servicesGServ.showSnakbar( ex.error?.data || 'No se pudo exportar' );
      }
    });

  }

  fn_ShowCorteCajaDetail( idCorteCaja: any ){

    var paramsMDL: any = {
      idCorteCaja: idCorteCaja
    }

    this.servicesGServ.showModalWithParams( CortecajadetailComponent, paramsMDL, '2000px')
    .afterClosed().subscribe({
      next: ( resp ) =>{

      }
    });


  }


//#region CONEXIONES AL BACK

fn_getRepVentasDetailWithPage() {

  // En modo panel toda recarga vuelve a pedir el conjunto.
  if( this.bModoPanel ){
    this.fn_getPagosConjunto();
    return;
  }

  this.repList = [];
  this.sumPagos = 0;
  this.pagination.length = 0;

  this.bShowSpinner = true;
  this.salesServ.CGetRepPagosWithPage( this.pagination, this.parametersForm )
  .subscribe({
    next: (resp: ResponseGet) => {

      if( resp.status === 0 ){

        this.repList = resp.data.rows;
        this.sumPagos = resp.data.OSQL_Sum ? resp.data.OSQL_Sum[0].sumPagos : 0;
        this.pagination.length = resp.data.count;

      }

      this.bShowSpinner = false;
    },
    error: (ex: HttpErrorResponse) => {
      this.servicesGServ.showSnakbar( ex.error.data );
      this.bShowSpinner = false;
    }
  })

}

// Tarjetas, pestañas, gráficas y balance (analisis/057). Se pide al
// Buscar, no al cambiar de página.
fn_getResumen() {

  this.fn_limpiarResumen();
  this.bCargandoResumen = true;

  this.salesServ.CGetRepPagosResumen( { ...this.parametersForm } )
  .subscribe({
    next: ( resp: ResponseGet ) => {
      this.bCargandoResumen = false;
      if( resp.status === 0 ){
        this.oResumen = resp.data;
        this.fn_armarGraficas();
        // La pestaña de movimientos desaparece si ya no hay balance.
        if( this.iTab === 4 && !this.oResumen.balance ){
          this.iTab = 0;
        }
      }
    },
    error: ( ex: HttpErrorResponse ) => {
      this.bCargandoResumen = false;
      this.servicesGServ.showSnakbar( ex.error?.data || 'No se pudo cargar el resumen' );
    }
  });

}

fn_cargarFormasPago() {
  this.formaPagoServ.CCbxGetFormaPagoCombo( '', 0, 0, 20 )
  .subscribe({
    next: ( resp: ResponseGet ) => {
      this.aFormasPago = resp.status === 0 ? ( resp.data || [] ) : [];
    },
    error: () => { this.aFormasPago = []; }
  });
}

// Los pagos que el panel sumó (analisis/015).
fn_getPagosConjunto() {

  if( !this.oConsultaPanel ){
    return;
  }

  this.repList = [];
  this.sumPagos = 0;
  this.pagination.length = 0;

  this.bShowSpinner = true;
  this.dashboardServ.CGetPagosConjunto( this.oConsultaPanel, this.pagination )
  .subscribe({
    next: (resp: ResponseGet) => {

      if( resp.status === 0 ){
        this.sErrorPanel = '';
        this.oMetaPanel = resp.data.meta;
        this.repList = resp.data.rows;
        this.sumPagos = resp.data.OSQL_Sum ? resp.data.OSQL_Sum[0].sumPagos : 0;
        this.pagination.length = resp.data.count;
      }else{
        this.sErrorPanel = resp.message;
        this.oMetaPanel = null;
      }

      this.bShowSpinner = false;
    },
    error: (ex: HttpErrorResponse) => {
      this.sErrorPanel = 'No se pudo cargar la consulta del panel.';
      this.servicesGServ.showSnakbar( ex.error?.data || this.sErrorPanel );
      this.bShowSpinner = false;
    }
  })

}

//#end region


  //#region ComboBox

  //--------------------------------------------------------------------------
// MÉTODOS PARA COMBO DE ÁREAS

// Combo de clientes con scroll infinito (de 10 en 10, tope de 100) y
// pie con página y total (regla de combos, analisis/046).
readonly oCbxCustomers = new ComboPaginado(
  ( start, limit ) => this.customersServ.CCbxGetCustomersCombo( this.parametersForm.customerDesc, this.idUserLogON, start, limit )
  , ( resp, bPrimera ) => {
      if( bPrimera ){
        this.parametersForm.customerResp = resp.status === 0 ? '' : resp.message;
      }
    }
  , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
);

// Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
get cbxCustomers(): any[] {
  return this.oCbxCustomers.aItems;
}
set cbxCustomers( aValor: any[] ) {
  if( !aValor || aValor.length === 0 ){
    this.oCbxCustomers.fn_limpiar();
  }else{
    this.oCbxCustomers.aItems = aValor;
  }
}

CBXskeyup( iOption: number, txt: string ){

  let cbxKeyUp: any = {
    iOption: iOption,
    txt: txt
  }

  this.timeCBXskeyup.next( cbxKeyUp );
}

cbxCustomers_Search() {
  this.oCbxCustomers.fn_buscar( this.parametersForm.customerDesc );
}

readonly fn_txtCliente = fn_textoCombo( 'name' );

cbxCustomers_SelectedOption( event: MatAutocompleteSelectedEvent ) {

  this.cbxCustomers_Clear();

  const ODataCbx: any = event.option.value;

  this.parametersForm.idCustomer =  ODataCbx.idCustomer;
  this.parametersForm.customerDesc = ODataCbx.name;

}

cbxCustomers_Clear(){
  this.parametersForm.idCustomer = 0;
  this.parametersForm.customerDesc = '';
  this.parametersForm.customerResp = '';
}
//--------------------------------------------------------------------------
// MÉTODOS PARA COMBO DE VENDEDORES

// Combo de vendedores con scroll infinito (de 10 en 10, tope de 100) y
// pie con página y total (regla de combos, analisis/046).
readonly oCbxSellers = new ComboPaginado(
  ( start, limit ) => this.usersServ.CCbxGetSellersCombo( this.parametersForm.sellerDesc, this.idUserLogON, start, limit )
  , ( resp, bPrimera ) => {
      if( bPrimera ){
        this.parametersForm.sellerResp = resp.status === 0 ? '' : resp.message;
      }
    }
  , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
);

// Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
get cbxSellers(): any[] {
  return this.oCbxSellers.aItems;
}
set cbxSellers( aValor: any[] ) {
  if( !aValor || aValor.length === 0 ){
    this.oCbxSellers.fn_limpiar();
  }else{
    this.oCbxSellers.aItems = aValor;
  }
}

cbxSellers_Search() {
  this.oCbxSellers.fn_buscar( this.parametersForm.sellerDesc );
}

readonly fn_txtVendedor = fn_textoCombo( 'name' );

cbxSellers_SelectedOption( event: MatAutocompleteSelectedEvent ) {

  this.cbxSellers_Clear();

  const ODataCbx: any = event.option.value;

  this.parametersForm.idSeller = ODataCbx.idUser;
  this.parametersForm.sellerDesc = ODataCbx.name;

}

cbxSellers_Clear(){
  this.parametersForm.idSeller = 0;
  this.parametersForm.sellerDesc = '';
  this.parametersForm.sellerResp = '';
}
//--------------------------------------------------------------------------

//#end region


}
