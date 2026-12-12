import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, Inject, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { DateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, Subscription, debounceTime } from 'rxjs';
import { AuthService } from 'src/app/auth/services/auth.service';
import { Pagination, ResponseGet } from 'src/app/interfaces/general.interfaces';
import { CustomersService } from 'src/app/protected/services/customers.service';
import { SalesService } from 'src/app/protected/services/sales.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { environment } from 'src/environments/environment';
import { NsaleComponent } from '../mdl/nsale/nsale.component';
import { ResponseDB_CRUD } from 'src/app/protected/interfaces/global.interfaces';
import { CajaImpresoraService } from 'src/app/protected/services/caja-impresora.service';
import { ChangepwdsecretwordComponent } from '../../security/mdl/changepwdsecretword/changepwdsecretword.component';
import { PrintTicketService } from 'src/app/protected/services/print-ticket.service';
import { ActionAuthorizationComponent } from '../../security/users/mdl/action-authorization/action-authorization.component';
import { SalestypeService } from 'src/app/protected/services/salestype.service';
import { UsersService } from 'src/app/protected/services/users.service';
import { QuestionCancelSalePaymentsComponent } from '../mdl/question-cancel-sale-payments/question-cancel-sale-payments.component';
import { TallerComponent } from '../mdl/taller/taller.component';
import { TallerFirmaHistorialModalComponent } from '../mdl/taller/taller-firma-historial-modal.component';
import { GarantiaComponent } from '../mdl/garantia/garantia.component';
import { PageTitleService } from 'src/app/protected/services/page-title.service';
import { TallerCancelacionService } from 'src/app/protected/services/taller-cancelacion.service';
import { VistaLista } from 'src/app/protected/utils/vista-lista';
import { ComboPaginado } from 'src/app/protected/utils/combo-paginado';
import { fn_trackIndice, fn_trackPor } from 'src/app/protected/utils/track-by';
import { fn_textoCombo } from 'src/app/protected/utils/combo-texto.util';
import { DashboardService } from 'src/app/protected/services/dashboard.service';
import {
  ConsultaPanel,
  fn_leerConsultaPanel,
  fn_etiquetasConsultaPanel,
  fn_avisosConsultaPanel,
  fn_limpiarQueryParamsURL
} from 'src/app/protected/utils/query-filtros.util';

@Component({
  selector: 'app-taller-list',
  templateUrl: './taller-list.component.html',
  styleUrls: ['../../estilos/vio-lista.css', './taller-list.component.css']
})
export class TallerListComponent implements OnInit, OnDestroy {

  // trackBy de las tablas (analisis/047).
  readonly trackTaller = fn_trackPor('idTaller', 'idSale');
//////////////////////////////////////////////////////////////////////////////////////////////////
// SECCIÓN DE VARIABLES
//////////////////////////////////////////////////////////////////////////////////////////////////

  private _appMain: string = environment.appMain;
  public _idSucursal: number = environment.idSucursal;

  private timeCBXskeyup: Subject<any> = new Subject<any>();

  @ViewChild('cbxCustomerCBX') cbxCustomerCBX!: ElementRef;
  @ViewChild('cbxTecnicosCBX') cbxTecnicosCBX!: ElementRef;

  oTallerStatus: any[] = [];
  // Combo de técnicos con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxTecnicos = new ComboPaginado(
    ( start, limit ) => this.usersServ.CCbxGetTecnicosCombo( this.parametersForm.tecnicoDesc, start, limit )
    , () => {}
    , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
  );

  // Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
  get cbxTecnicos(): any[] {
    return this.oCbxTecnicos.aItems;
  }
  set cbxTecnicos( aValor: any[] ) {
    if( !aValor || aValor.length === 0 ){
      this.oCbxTecnicos.fn_limpiar();
    }else{
      this.oCbxTecnicos.aItems = aValor;
    }
  }

  title: string = 'Taller';

  oVista = new VistaLista( 'tallerList' );
  bShowSpinner: boolean = false;

  panelOpenState: boolean = false;

  idUserLogON: number = 0;
  _actionsPermisionList: any;

  saleslist: any[] = [];

  // Selección masiva para firma
  firmaSeleccionados: any[] = [];

  //-------------------------------
  // VARIABLES PARA LA PAGINACIÓN
  iRows: number = 0;
  pagination: Pagination = {
    search:'',
    length: 10,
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

    idTallerStatus: 0,
    idTecnico: 0,
    tecnicoDesc: '',

    // Tipo de folio (analisis/052): 0 todos, 1 taller, 2 rápida, 3 interno.
    iTipoFolio: 0,

    idSale: '',

    bCancel: false,
    bPending: false,
    bPagada: false,
    bVencidos: false

  };

  // ── Filtros colapsables (analisis/024) ──
  // Folio, cliente, estatus, la casilla Vencidas y los botones se quedan
  // a la vista; el resto vive detrás del botón "Filtros". Lo que el usuario
  // deja abierto o cerrado se recuerda en este navegador.
  private readonly _sClaveFiltros: string = 'taller-list.filtros-abiertos';
  bFiltrosAbiertos: boolean = false;

  // Cuántos de los filtros ESCONDIDOS están puestos. Folio, cliente,
  // estatus y Vencidas no cuentan: se ven siempre.
  get iFiltrosActivos(): number {
    const p = this.parametersForm;
    return [
      !!p.createDateStart,
      !!p.createDateEnd,
      Number( p.idTecnico ) > 0,
      Number( p.iTipoFolio ) > 0,
      !!p.bCancel,
      !!p.bPending,
      !!p.bPagada
    ].filter( ( b ) => b ).length;
  }

  fn_toggleFiltros(): void {
    this.bFiltrosAbiertos = !this.bFiltrosAbiertos;
    try {
      localStorage.setItem( this._sClaveFiltros, this.bFiltrosAbiertos ? '1' : '0' );
    } catch ( e ) { }
  }

  // Al entrar: como se dejaron la última vez, pero abiertos si ya hay
  // algo filtrando de lo que está escondido.
  private fn_iniciarFiltros(): void {
    let bGuardado = false;
    try {
      bGuardado = localStorage.getItem( this._sClaveFiltros ) === '1';
    } catch ( e ) { }
    this.bFiltrosAbiertos = bGuardado || this.iFiltrosActivos > 0;
  }

  // Caja e impresora del usuario: se eligen en "Mi cuenta" y viven en
  // CajaImpresoraService (mismos objetos en todas las pantallas).
  get selectPrinter(): any {
    return this.cajaImpServ.selectPrinter;
  }

  get selectCajas(): any {
    return this.cajaImpServ.selectCajas;
  }

  // Lo que falta, para el aviso que abre "Mi cuenta". La caja solo se
  // reclama a quien puede abrirla.
  get sAvisoCajaImpresora(): string {
    if( !this.cajaImpServ.bCargado ) return '';
    const aFalta: string[] = [];
    if( !this.cajaImpServ.bCajaAbierta && this._idSucursal > 0 && this.hasPermissionAction('ventas_abrirCaja') ){
      aFalta.push('caja');
    }
    if( !this.cajaImpServ.bConImpresora ){
      aFalta.push('impresora');
    }
    return aFalta.length ? 'Sin ' + aFalta.join(' ni ') : '';
  }

  fn_abrirMiCuentaCaja(): void {
    this.servicesGServ.showModalWithParams( ChangepwdsecretwordComponent, { sAbrir: 'caja' }, '560px' );
  }

  // ── Modo panel (analisis/053) ──
  // Se llega desde el bloque Taller del panel del director: la pantalla
  // muestra EXACTAMENTE los folios nuevos que el panel contó ese día, sin
  // filtros. La consulta vive en la URL (panel, fecha, n), igual que en
  // Ventas (analisis/015).
  oConsultaPanel: ConsultaPanel | null = null;
  oMetaPanel: any = null;
  sErrorPanel: string = '';

  private subQueryParams?: Subscription;

  get bModoPanel(): boolean {
    return this.oConsultaPanel !== null;
  }

  get aEtiquetasPanel(): string[] {
    return this.sErrorPanel ? [ 'No se pudo cargar' ] : fn_etiquetasConsultaPanel( this.oMetaPanel, 'folios' );
  }

  get aAvisosPanel(): string[] {
    return this.sErrorPanel ? [ this.sErrorPanel ] : fn_avisosConsultaPanel( this.oMetaPanel, this.oConsultaPanel );
  }



//////////////////////////////////////////////////////////////////////////////////////////////////
// FIN SECCIÓN DE VARIABLES
//////////////////////////////////////////////////////////////////////////////////////////////////

constructor(
  private servicesGServ: ServicesGService

  , private _adapter: DateAdapter<any>
  , @Inject(MAT_DATE_LOCALE) private _locale: string

  , private authServ: AuthService
  , private customersServ: CustomersService
  , private salesServ: SalesService
  , private printTicketServ: PrintTicketService
  , private salesTypeServ: SalestypeService
  , private cajaImpServ: CajaImpresoraService
  , private router: Router
  , private usersServ: UsersService
  , private pageTitleServ: PageTitleService
  , private tallerCancelacionServ: TallerCancelacionService
  , private activatedRoute: ActivatedRoute
  , private dashboardServ: DashboardService

  ) { }

  fn_puedeEliminarOCancelarTaller(): boolean {
    return this.tallerCancelacionServ.fn_puedeEliminarOCancelar();
  }

  // Fecha prometida vencida (el Back solo la calcula para Cotización,
  // Pedido y Asignado).
  fn_textoVencido( item: any ): string {
    const iDias = Number( item.diasVencido ) || 0;
    return 'Vencido ' + iDias + ( iDias === 1 ? ' día' : ' días' );
  }

  /**
   * Etiqueta del folio (analisis/032). Un folio ENTREGADO se distingue
   * por su saldo: "En crédito" si todavía debe, "Entregado / Pagado" si
   * ya se cobró.
   *
   * No son estatus guardados: se deducen del pendiente que ya trae el
   * renglón. Así, si se cancela un pago, el folio vuelve solo a "En
   * crédito" sin que nadie mueva nada.
   */
  fn_statusDesc( item: any ): string {

    // Un trabajo interno termina en mostrador (analisis/052).
    if( this.fn_internoTerminado( item ) ){
      return ( item?.statusName || 'Mostrador' ) + ' · Terminado';
    }

    if( Number( item?.idTallerStatus ) !== 5 ){
      return item?.statusName || '';
    }

    return this.fn_enCredito( item ) ? 'En crédito' : 'Entregado / Pagado';
  }

  // Trabajo interno ya en mostrador: ahí termina, no se entrega.
  fn_internoTerminado( item: any ): boolean {
    return Number( item?.bTrabajoInterno ) === 1 && Number( item?.idTallerStatus ) === 4;
  }

  // Entregado y debiendo. La tolerancia de un centavo es la misma que usa
  // la comisión del vendedor (analisis/028): lo que falta por redondeo no
  // es una deuda.
  fn_enCredito( item: any ): boolean {
    return Number( item?.idTallerStatus ) === 5
        && Math.round( ( parseFloat( item?.pendingAmount ) || 0 ) * 100 ) / 100 >= 0.01;
  }

  // Los cancelados antes de analisis/022 no tienen fecha ni motivo.
  fn_tooltipCancelacion( item: any ): string {
    if( !item.cancelDateDesc ){
      return 'Cancelado antes de registrar fecha y motivo';
    }
    return 'Cancelado el ' + item.cancelDateDesc
      + ( item.cancelUserDesc ? ' — autorizó ' + item.cancelUserDesc : '' )
      + ( item.motivoCancelacion ? ' — Motivo: ' + item.motivoCancelacion : '' );
  }

  ngOnDestroy(): void {
    this.pageTitleServ.clear();
    this.subQueryParams?.unsubscribe();
  }

  async ngOnInit() {

    this.authServ.checkSession();
    this.pageTitleServ.set('build', 'Taller', 'Órdenes de servicio y aprobaciones de firma');
    this.idUserLogON = await this.authServ.getIdUserSession();
    // this._actionsPermisionList = await this.authServ.CGetActionsPermissionPromise(this.idUserLogON);
    // console.log(this._actionsPermisionList)


    this._locale = 'mx';
    this._adapter.setLocale(this._locale);

    this.fn_iniciarFiltros();

    this.timeCBXskeyup
    .pipe(
      debounceTime(500)
    )
    .subscribe( value => {
      if(value.iOption == 1){
        this.cbxCustomers_Search();
      } else if (value.iOption == 2) {
        this.cbxTecnicos_Search();
      }
    })


    // setTimeout (() => {
    //   this.cbxCustomerCBX.nativeElement.focus();
    // }, 1000);

    // La URL manda (igual que en Ventas): se escucha el cambio de query
    // params porque Angular reutiliza el componente al salir del modo
    // panel o volver a él con el botón de atrás. La primera emisión llega
    // de inmediato y hace la carga inicial.
    this.subQueryParams = this.activatedRoute.queryParams
    .subscribe( ( queryParams ) => this.fn_aplicarQueryParams( queryParams ) );

    this.cajaImpServ.fn_cargar( this.idUserLogON );
    this.fn_getTallerStatusCat();

  }

  // Modo panel si la URL trae `panel`; si no, la lista normal como siempre.
  private fn_aplicarQueryParams( queryParams: any ): void {

    this.oConsultaPanel = fn_leerConsultaPanel( queryParams );
    this.oMetaPanel = null;
    this.sErrorPanel = '';

    this.pagination.pageIndex = 0;
    this.fn_getVentasListWithPage();

  }

  // La "×" de la leyenda: limpia la URL y la suscripción vuelve a la
  // lista normal.
  fn_salirModoPanel(): void {
    fn_limpiarQueryParamsURL( this.router, this.activatedRoute );
  }

////************************************************ */
    // MÉTODOS DE PAGINACIÓN
    // Buscar con filtros: siempre desde la primera página; si no, se pide
    // la página en la que se estaba y puede salir vacía.
    fn_buscar() {
      this.pagination.pageIndex = 0;
      this.fn_getVentasListWithPage();
    }

    changePagination(pag: Pagination) {
      this.pagination = pag;
      this.fn_getVentasListWithPage();
    }

    onChangeEvent(event: any){
      this.pagination.search = event.target.value;
      this.pagination.pageIndex = 0;
      this.fn_getVentasListWithPage();
    }
    ////************************************************ */

    changeRoute( route: string ): void {
      this.servicesGServ.changeRoute( `/${ this._appMain }/${ route }` );
    }

    hasPermissionAction( action: string ): boolean{
      return this.authServ.hasPermissionAction(action);
    }

  fn_openFirmaHistorial( item: any ): void {
    this.servicesGServ.showModalWithParams(
      TallerFirmaHistorialModalComponent,
      { idTaller: item.idTaller, idSale: item.idSale },
      '960px'
    );
  }

  // Muestra el checkbox en items con firma pendiente (status 0) sin importar permisos.
  // El estatus 8 (Encargado de taller) queda fuera a propósito: esa firma
  // no se aprueba en masa, la resuelve el encargado aceptando o
  // rechazando el folio desde el modal (analisis/029).
  fn_canFirmarItem( item: any ): boolean {
    return item.firmaStatus === 0
        && ( item.idTallerStatus === 3 || item.idTallerStatus === 4 || item.idTallerStatus === 5 );
  }

  fn_toggleFirmaSeleccion( item: any ): void {
    const idx = this.firmaSeleccionados.findIndex( s => s.idTaller === item.idTaller );
    if ( idx >= 0 ) {
      this.firmaSeleccionados.splice( idx, 1 );
      return;
    }

    if ( item.idTallerStatus === 3 && ( !item.totalTecnicos || item.totalTecnicos === 0 ) ) {
      this.servicesGServ.showSnakbar( `El folio #${item.idSale} no tiene técnicos asignados.` );
      return;
    }

    this.firmaSeleccionados.push({ idTaller: item.idTaller, idSale: item.idSale, idTallerStatus: item.idTallerStatus });
  }

  fn_isFirmaSeleccionado( item: any ): boolean {
    return this.firmaSeleccionados.some( s => s.idTaller === item.idTaller );
  }

  fn_firmasCountByStatus( idTallerStatus: number ): number {
    return this.firmaSeleccionados.filter( s => s.idTallerStatus === idTallerStatus ).length;
  }

  fn_aprobarFirmasMasivoByStatus( idTallerStatus: number ): void {
    const firmasDelStatus = this.firmaSeleccionados.filter( s => s.idTallerStatus === idTallerStatus );
    if ( firmasDelStatus.length === 0 || this.bShowActionAuthorization ) return;

    const actionMap: any  = { 3: 'tall_FirmaAsignado', 4: 'tall_FirmaFinalizado', 5: 'tall_FirmaEntregado' };
    const statusLabel: any = { 3: 'Asignados', 4: 'Finalizados', 5: 'Entregados' };

    this.bShowActionAuthorization = true;
    const paramsMDL: any = { actionName: actionMap[idTallerStatus], bShowAlert: false };

    this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px')
    .afterClosed().subscribe({
      next: ( auth_idUser: any ) => {
        this.bShowActionAuthorization = false;
        if ( !auth_idUser ) return;

        this.bShowSpinner = true;
        const oParams = {
          firmas: firmasDelStatus,
          idUserFirma: auth_idUser,
          comentario: `Aprobación masiva - ${statusLabel[idTallerStatus]}`
        };

        this.salesServ.CInsertUpdateTallerFirmasMasivo( oParams )
          .subscribe({
            next: ( resp: ResponseDB_CRUD ) => {
              this.bShowSpinner = false;
              this.servicesGServ.showAlertIA( resp, false );
              if ( resp.status === 0 ) {
                this.firmaSeleccionados = this.firmaSeleccionados.filter( s => s.idTallerStatus !== idTallerStatus );
                this.fn_getVentasListWithPage();
              }
            },
            error: ( ex: HttpErrorResponse ) => {
              this.servicesGServ.showSnakbar( ex.error?.message || 'Error al aprobar firmas' );
              this.bShowSpinner = false;
            }
          });
      }
    });
  }

    ev_fn_search_keyup_enter(event: any){
      if(event.keyCode == 13) { // PRESS ENTER

        this.pagination.pageIndex = 0;
        this.fn_getVentasListWithPage()

      }
    }

//////////////////////////////////////////////////////////////////////////////////////////////////
// SECCIÓN DE CONEXIONES AL BACK
//////////////////////////////////////////////////////////////////////////////////////////////////

fn_getVentasListWithPage() {

  // En modo panel toda recarga (paginar, cancelar, firmar) vuelve a pedir
  // los folios del panel, nunca la lista normal.
  if( this.bModoPanel ){
    this.fn_getTallerConjunto();
    return;
  }

  let OServParams: any = {
    createDateStart: this.parametersForm.createDateStart
    , createDateEnd: this.parametersForm.createDateEnd
    , idCustomer: this.parametersForm.idCustomer
    , idTallerStatus: this.parametersForm.idTallerStatus
    , idTecnico: this.parametersForm.idTecnico
    , iTipoFolio: this.parametersForm.iTipoFolio
    , idSale: this.parametersForm.idSale

    , bCancel: this.parametersForm.bCancel
    , bPending: this.parametersForm.bPending
    , bPagada: this.parametersForm.bPagada
    , bVencidos: this.parametersForm.bVencidos
  }

  this.bShowSpinner = true;
  this.salesServ.getTallerPaginado( this.pagination, OServParams )
  .subscribe({
    next: (resp: ResponseGet) => {
      this.saleslist = resp.data.rows;
      this.pagination.length = resp.data.count;
      this.firmaSeleccionados = [];
      this.bShowSpinner = false;
    },
    error: (ex: HttpErrorResponse) => {
      this.servicesGServ.showSnakbar( ex.error.data );
      this.bShowSpinner = false;
    }
  })

}

// Los folios nuevos que el panel contó (analisis/053).
fn_getTallerConjunto() {

  if( !this.oConsultaPanel ){
    return;
  }

  this.bShowSpinner = true;
  this.dashboardServ.CGetTallerConjunto( this.oConsultaPanel, this.pagination )
  .subscribe({
    next: (resp: ResponseGet) => {

      if( resp.status === 0 ){
        this.sErrorPanel = '';
        this.oMetaPanel = resp.data.meta;
        this.saleslist = resp.data.rows;
        this.pagination.length = resp.data.count;
      }else{
        // Sin permiso, clave desconocida, fecha inválida: se dice en la
        // leyenda y no se muestra nada — nunca la lista completa.
        this.sErrorPanel = resp.message;
        this.oMetaPanel = null;
        this.saleslist = [];
        this.pagination.length = 0;
      }

      this.firmaSeleccionados = [];
      this.bShowSpinner = false;
    },
    error: (ex: HttpErrorResponse) => {
      this.sErrorPanel = 'No se pudo cargar la consulta del panel.';
      this.saleslist = [];
      this.pagination.length = 0;
      this.servicesGServ.showSnakbar( ex.error?.data || this.sErrorPanel );
      this.bShowSpinner = false;
    }
  })

}



fn_CDisabledSale( idSale: number, auth_idUser: number ){

  var oParams: any = {
    idSale: idSale,
    auth_idUser: auth_idUser
  }

  this.salesServ.CDisabledSale( oParams )
  .subscribe({
    next: async (resp: ResponseDB_CRUD) => {

      this.servicesGServ.showAlertIA( resp );
      this.bShowSpinner = false;

      this.fn_getVentasListWithPage();

    },
    error: (ex) => {

      this.servicesGServ.showSnakbar( ex.error.message );
      this.bShowSpinner = false;

    }
  });

}

//////////////////////////////////////////////////////////////////////////////////////////////////
// FIN SECCIÓN DE CONEXIONES AL BACK
//////////////////////////////////////////////////////////////////////////////////////////////////

//////////////////////////////////////////////////////////////////////////////////////////////////
// SECCIÓN DE MÉTODOS CON EL FRONT
//////////////////////////////////////////////////////////////////////////////////////////////////

fn_ShowSale( idTaller: number, bRapida: boolean = false, bTrabajoInterno: boolean = false ){

  var paramsMDL: any = {
    idTaller: idTaller,
    bRapida: bRapida,
    // Trabajo interno (analisis/052): "Taller interno".
    bTrabajoInterno: bTrabajoInterno,
    selectPrinter: this.selectPrinter,
    selectCajas: this.selectCajas
  }

  this.servicesGServ.showModalWithParamsv2( TallerComponent, paramsMDL, { width: '100vw', height: '100vh', maxWidth: '100vw', panelClass: 'full-screen-modal' })
  .afterClosed().subscribe({
    next: ( resp ) =>{

      // El detalle puede pedir saltar a otro folio (de una garantía a su
      // taller de origen y al revés). Se reabre el modal con el otro id
      // en vez de dejar al usuario en la lista buscándolo a mano.
      if( resp && resp.irATaller ){
        this.fn_ShowSale( resp.irATaller );
        return;
      }

      this.fn_getVentasListWithPage();
    }
  });

}


// Levanta una garantía sobre un taller ya entregado. El modal trae su
// propio buscador porque desde aquí no hay un folio seleccionado.
// Al crearla, se abre directo el folio nuevo para capturarle el trabajo.
fn_ShowGarantia(){

  this.servicesGServ.showModalWithParams( GarantiaComponent, {}, '820px')
  .afterClosed().subscribe({
    next: ( resp ) =>{

      if( resp && resp.idTaller ){
        this.fn_ShowSale( resp.idTaller );
      }else{
        this.fn_getVentasListWithPage();
      }

    }
  });

}








bShowActionAuthorization: boolean = false;
fn_disabledSale( data: any ){

  if(this.bShowActionAuthorization){
    return;
  }

  this.bShowActionAuthorization = true;

  // Taller: elimina si está vacío o cancela si tiene datos (analisis/022).
  if( data.idSaleType == 5 ){
    this.tallerCancelacionServ.fn_eliminarOCancelar( data, ( b ) => this.bShowSpinner = b )
    .subscribe({
      next: ( bCambio ) => {
        this.bShowActionAuthorization = false;
        if( bCambio ){
          this.fn_getVentasListWithPage();
        }
      }
    });
    return;
  }

  this.servicesGServ.showDialog('¿Estás seguro?'
  , 'Está apunto de cancelar la venta #' + data.idSale
  , '¿Desea continuar?'
  , 'Si', 'No' )
  .afterClosed().subscribe({
    next: ( resp ) =>{

      if(resp){

        this.bShowActionAuthorization = false;

        if( data.pagosYaEnCorte > 0 ){

          var paramsQuestionMDL: any = {
            pagosYaEnCorte: data.pagosYaEnCorte
          }

          this.servicesGServ.showModalWithParams( QuestionCancelSalePaymentsComponent, paramsQuestionMDL, '600px')
            .afterClosed().subscribe({
              next: ( sOption ) =>{

                if(sOption){

                  var paramsMDL: any = {
                    actionName: ( data.idSaleType == 5 ? 'ventas_CancelarTaller' : 'ventas_Cancelar' )
                    , bShowAlert: false
                  }

                  this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px')
                  .afterClosed().subscribe({
                    next: ( auth_idUser ) =>{

                      if( auth_idUser ){

                        this.bShowActionAuthorization = false;

                        this.bShowSpinner = true;

                        var oParams: any = {
                          sOption: sOption,
                          idSale: data.idSale,
                          auth_idUser: auth_idUser
                        }

                        this.salesServ.CDisabledSale( oParams )
                        .subscribe({
                          next: async (resp: ResponseDB_CRUD) => {

                            this.servicesGServ.showAlertIA( resp );
                            this.bShowSpinner = false;

                            this.fn_getVentasListWithPage();

                          },
                          error: (ex) => {

                            this.servicesGServ.showSnakbar( ex.error.message );
                            this.bShowSpinner = false;

                          }

                        });

                      }
                      else{
                        this.bShowActionAuthorization = false;
                      }

                    }
                  });

                }
              }
            });

        }else{

          var paramsMDL: any = {
            actionName: ( data.idSaleType == 5 ? 'ventas_CancelarTaller' : 'ventas_Cancelar' )
            , bShowAlert: false
          }

          this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px')
          .afterClosed().subscribe({
            next: ( auth_idUser ) =>{

              if( auth_idUser ){

                this.bShowActionAuthorization = false;

                this.bShowSpinner = true;

                var oParams: any = {
                  idSale: data.idSale,
                  auth_idUser: auth_idUser
                }

                this.salesServ.CDisabledSale( oParams )
                .subscribe({
                  next: async (resp: ResponseDB_CRUD) => {

                    this.servicesGServ.showAlertIA( resp );
                    this.bShowSpinner = false;

                    this.fn_getVentasListWithPage();

                  },
                  error: (ex) => {

                    this.servicesGServ.showSnakbar( ex.error.message );
                    this.bShowSpinner = false;

                  }

                });

              }
              else{
                this.bShowActionAuthorization = false;
              }

            }
          });

        }

      }else{
        this.bShowActionAuthorization = false;
      }
    }

  });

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

    idTallerStatus: 0,
    idTecnico: 0,
    tecnicoDesc: '',

    // Tipo de folio (analisis/052): 0 todos, 1 taller, 2 rápida, 3 interno.
    iTipoFolio: 0,

    idSale: '',

    bCancel: false,
    bPending: false,
    bPagada: false,
    bVencidos: false

  };

  // Sin filtros la lista vuelve a mostrar todo desde la primera página;
  // antes se quedaba con el resultado anterior hasta dar Buscar.
  this.cbxCustomers = [];
  this.cbxTecnicos = [];
  this.pagination.pageIndex = 0;
  this.fn_getVentasListWithPage();

}



//////////////////////////////////////////////////////////////////////////////////////////////////
// FIN SECCIÓN DE MÉTODOS CON EL FRONT
//////////////////////////////////////////////////////////////////////////////////////////////////

//////////////////////////////////////////////////////////////////////////////////////////////////
// SECCIÓN DE EVENTOS
//////////////////////////////////////////////////////////////////////////////////////////////////







//////////////////////////////////////////////////////////////////////////////////////////////////
// FIN SECCIÓN DE EVENTOS
//////////////////////////////////////////////////////////////////////////////////////////////////

//////////////////////////////////////////////////////////////////////////////////////////////////
// SECCIÓN DE COMBOS
//////////////////////////////////////////////////////////////////////////////////////////////////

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

  //--------------------------------------------------------------------------
  // MÉTODOS PARA ESTATUS DE TALLER

  fn_getTallerStatusCat() {
    this.salesServ.CTallerGetStatusCat()
      .subscribe({
        next: (resp: ResponseGet) => {
          this.oTallerStatus = resp.status === 0 ? resp.data : [];
        },
        error: () => {}
      });
  }
  //--------------------------------------------------------------------------

  //--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE TÉCNICOS

  cbxTecnicos_Search() {
    this.oCbxTecnicos.fn_buscar( this.parametersForm.tecnicoDesc );
  }

  readonly fn_txtTecnico = fn_textoCombo( 'nombre' );

  cbxTecnicos_SelectedOption( event: MatAutocompleteSelectedEvent ) {
    this.cbxTecnicos = [];
    const ODataCbx: any = event.option.value;
    this.parametersForm.idTecnico = ODataCbx.id;
    this.parametersForm.tecnicoDesc = ODataCbx.nombre;
  }

  cbxTecnicos_Clear() {
    this.parametersForm.idTecnico = 0;
    this.parametersForm.tecnicoDesc = '';
    this.cbxTecnicos = [];
  }
  //--------------------------------------------------------------------------




//////////////////////////////////////////////////////////////////////////////////////////////////
// NAVEGACIÓN
//////////////////////////////////////////////////////////////////////////////////////////////////

goToSaleList(){
  this.router.navigate(['/VioletaSistem/saleList']);
}

//////////////////////////////////////////////////////////////////////////////////////////////////
// FIN SECCIÓN DE NAVEGACIÓN
//////////////////////////////////////////////////////////////////////////////////////////////////

}
