import { HttpErrorResponse } from '@angular/common/http';
import { Component, Inject, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, Validators } from '@angular/forms';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { DateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { AuthService } from 'src/app/auth/services/auth.service';
import { Pagination, ResponseGet } from 'src/app/interfaces/general.interfaces';
import { ResponseDB_CRUD } from 'src/app/protected/interfaces/global.interfaces';
import { FamiliesService } from 'src/app/protected/services/families.service';
import { GroupsService } from 'src/app/protected/services/groups.service';
import { OriginService } from 'src/app/protected/services/origin.service';
import { ProductsService } from 'src/app/protected/services/products.service';
import { QualityService } from 'src/app/protected/services/quality.service';
import { SucursalesService } from 'src/app/protected/services/sucursales.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { PageTitleService } from 'src/app/protected/services/page-title.service';
import { environment } from 'src/environments/environment';
import { InventarylogComponent } from '../mdl/inventarylog/inventarylog.component';
import { ProductComponent } from '../product/product.component';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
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
import { fn_trackIndice, fn_trackPor } from 'src/app/protected/utils/track-by';
import { fn_textoCombo } from '../../../utils/combo-texto.util';

@Component({
  selector: 'app-product-list',
  templateUrl: './product-list.component.html',
  styleUrls: ['../../estilos/vio-lista.css', './product-list.component.css']
})
export class ProductListComponent implements OnInit, OnDestroy {

  // trackBy de las tablas (analisis/047).
  readonly trackProducto = fn_trackPor('idProduct');

  oVista = new VistaLista( 'productList' );


  private _appMain: string = environment.appMain;

  idUserLogON: number = 0;

  constructor(
    private servicesGServ: ServicesGService
    , private productsServ: ProductsService
    , private fb: FormBuilder

    , private _adapter: DateAdapter<any>
    , @Inject(MAT_DATE_LOCALE) private _locale: string

    , private familiesServ: FamiliesService
    , private groupsServ: GroupsService
    , private originServ: OriginService
    , private qualityServ: QualityService

    , private sucursalesServ: SucursalesService

    , private authServ: AuthService
    , private pageTitleServ: PageTitleService
    , private activatedRoute: ActivatedRoute
    , private router: Router
    , private dashboardServ: DashboardService
    ) { }

    ngOnDestroy(): void {
      this.pageTitleServ.clear();
      this.subQueryParams?.unsubscribe();
    }

    async ngOnInit() {

      this.authServ.checkSession();
      this.idUserLogON = await this.authServ.getIdUserSession();

      this._locale = 'mx';
      this._adapter.setLocale(this._locale);

      this.pageTitleServ.set('inventory_2', 'Productos', 'Catálogo de productos y precios');

      // La URL manda: se escucha el cambio de query params (y no solo la
      // foto inicial) porque Angular reutiliza el componente al salir del
      // modo panel o volver a él con el botón de atrás. La primera
      // emisión llega de inmediato y hace la carga inicial.
      this.subQueryParams = this.activatedRoute.queryParams
      .subscribe( ( queryParams ) => this.fn_aplicarQueryParams( queryParams ) );
    }

    // ── Modo panel (analisis/015) ──
    // Se llega desde un clic en "Capital dormido" del panel del director:
    // la pantalla muestra EXACTAMENTE los productos que el panel contó,
    // con los filtros deshabilitados. La consulta vive en la URL.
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
      return this.sErrorPanel ? [ 'No se pudo cargar' ] : fn_etiquetasConsultaPanel( this.oMetaPanel, 'productos' );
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

    private fn_aplicarQueryParams( queryParams: any ): void {

      this.oConsultaPanel = fn_leerConsultaPanel( queryParams );
      this.oMetaPanel = null;
      this.sErrorPanel = '';

      // En modo panel el panel de filtros queda cerrado y bloqueado.
      if( this.oConsultaPanel ){
        this.panelOpenState = false;
      }

      this.pagination.pageIndex = 0;
      this.fn_getProductsListWithPage();

    }

    // La "×" de la leyenda: sale del modo panel. La suscripción a los
    // query params vuelve a consultar el catálogo normal.
    fn_quitarFiltro(): void {
      fn_limpiarQueryParamsURL( this.router, this.activatedRoute );
    }

    showCat( id: number ){

        var OParamsIN: any = {
          id: id
        }

        const oRefMdl = this.servicesGServ.showModalWithParamsv2( ProductComponent, OParamsIN, { width: '100vw', height: '100vh', maxWidth: '100vw', panelClass: 'full-screen-modal', autoFocus: false });
        oRefMdl.afterClosed().subscribe({
          next: ( resp: any ) =>{

            if( ( oRefMdl.componentInstance as any )?.bGuardado ){ this.fn_getProductsListWithPage(); } // solo si guardó (analisis/047)

          }
        });
      }

    ////************************************************ */
    // MÉTODOS DE PAGINACIÓN
    // Buscar con filtros: siempre desde la primera página; si no, se pide
    // la página en la que se estaba y puede salir vacía.
    fn_buscar() {
      this.pagination.pageIndex = 0;
      this.fn_getProductsListWithPage();
    }

    changePagination(pag: Pagination) {
      this.pagination = pag;
      this.fn_getProductsListWithPage();
    }

    onChangeEvent(event: any){
      this.pagination.search = event.target.value;
      this.pagination.pageIndex = 0;
      this.fn_getProductsListWithPage();
    }
    ////************************************************ */

    changeRoute( route: string ): void {
      this.servicesGServ.changeRoute( `/${ this._appMain }/${ route }` );
    }

    fn_ShowInsertInventaryLog( idProduct: number ){

      var paramsMDL: any = {
        idProduct: idProduct
      }

      const oRefMdl = this.servicesGServ.showModalWithParams( InventarylogComponent, paramsMDL, '620px');
      oRefMdl.afterClosed().subscribe({
        next: ( resp ) =>{

          if( ( oRefMdl.componentInstance as any )?.bGuardado ){ this.fn_getProductsListWithPage(); } // solo si guardó (analisis/047)

        }
      });

    }

  title = 'Lista de Products';
  bShowSpinner: boolean = false;
  catlist: any[] = [];

  panelOpenState: boolean = false;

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
    idUser: 0,
    idSucursal: 0,
    sucursalDesc: '',
    createDateStart: '',
    createDateEnd: '',
    barCode: '',
    name: '',
    idFamily: 0,
    familyDesc: '',
    idGroup: 0,
    groupDesc: '',
    idQuality: 0,
    qualityDesc: '',
    idOrigin: 0,
    originDesc: ''
  };

  fn_getProductsListWithPage() {

    // En modo panel toda recarga (paginar, editar un producto, registrar
    // inventario) vuelve a pedir el conjunto, nunca el catálogo completo.
    if( this.bModoPanel ){
      this.fn_getProductosConjunto();
      return;
    }

    this.parametersForm.idUser = this.idUserLogON;

    // Fechas de <input type="date"> ('YYYY-MM-DD'). El SP compara
    // CAST( createDate AS DATE ) BETWEEN inicio AND fin y solo filtra si
    // hay inicio: si falta un extremo se abre el rango (sin fin = hoy,
    // sin inicio = desde siempre) para no mandar un BETWEEN con ''.
    const oParams: any = { ...this.parametersForm };
    if( oParams.createDateStart || oParams.createDateEnd ){
      oParams.createDateStart = oParams.createDateStart || '1900-01-01';
      oParams.createDateEnd = oParams.createDateEnd || this.fn_hoyISO();
    }

    this.bShowSpinner = true;
    this.productsServ.CGetProductsListWithPage( this.pagination, oParams )
    .subscribe({
      next: (resp: ResponseGet) => {
        console.log(resp)
        this.catlist = resp.data.rows;
        this.pagination.length = resp.data.count;
        this.bShowSpinner = false;
      },
      error: (ex: HttpErrorResponse) => {
        console.log( ex )
        this.servicesGServ.showSnakbar( ex.error.data );
        this.bShowSpinner = false;
      }
    })
  }

  // Fecha local de hoy en 'YYYY-MM-DD' (no toISOString: eso es UTC).
  private fn_hoyISO(): string {
    const d = new Date();
    const mm = String( d.getMonth() + 1 ).padStart( 2, '0' );
    const dd = String( d.getDate() ).padStart( 2, '0' );
    return `${ d.getFullYear() }-${ mm }-${ dd }`;
  }

  // Los productos que el panel contó (analisis/015).
  fn_getProductosConjunto() {

    if( !this.oConsultaPanel ){
      return;
    }

    this.bShowSpinner = true;
    this.dashboardServ.CGetProductosConjunto( this.oConsultaPanel, this.pagination )
    .subscribe({
      next: (resp: ResponseGet) => {

        if( resp.status === 0 ){
          this.sErrorPanel = '';
          this.oMetaPanel = resp.data.meta;
          this.catlist = resp.data.rows;
          this.pagination.length = resp.data.count;
        }else{
          // Sin permiso de costos, clave desconocida, fecha inválida: se
          // dice en la leyenda y no se muestra nada — nunca el catálogo.
          this.sErrorPanel = resp.message;
          this.oMetaPanel = null;
          this.catlist = [];
          this.pagination.length = 0;
        }

        this.bShowSpinner = false;
      },
      error: (ex: HttpErrorResponse) => {
        this.sErrorPanel = 'No se pudo cargar la consulta del panel.';
        this.catlist = [];
        this.pagination.length = 0;
        this.servicesGServ.showSnakbar( ex.error?.data || this.sErrorPanel );
        this.bShowSpinner = false;
      }
    })
  }

  fn_disableProduct( idProduct: number ){

    this.servicesGServ.showDialog('¿Estás seguro?'
                                      , 'Está a punto de deshabilitar el producto'
                                      , '¿Desea continuar?'
                                      , 'Si', 'No')
    .afterClosed().subscribe({
      next: ( resp ) =>{
        if(resp){
          this.bShowSpinner = true;

          this.productsServ.CDisableProduct( idProduct )
          .subscribe({
            next: (resp: ResponseDB_CRUD) => {

              if( resp.status === 0 ){
                this.fn_getProductsListWithPage();
              }

              this.servicesGServ.showAlertIA( resp );
              this.bShowSpinner = false;
            },
            error: (ex: HttpErrorResponse) => {
              console.log( ex )
              this.servicesGServ.showSnakbar( ex.error.data );
              this.bShowSpinner = false;
            }

          })

        }
      }
    });
  }

  parametersForm_Clear(){
      this.parametersForm.createDateStart =  '';
      this.parametersForm.createDateEnd =  '';
      this.parametersForm.barCode =  '';
      this.parametersForm.name =  '';
      this.parametersForm.description =  '';
      this.parametersForm.idFamily =  0;
      this.parametersForm.familyDesc =  '';
      this.parametersForm.idGroup =  0;
      this.parametersForm.groupDesc =  '';
      this.parametersForm.idQuality =  0;
      this.parametersForm.qualityDesc =  '';
      this.parametersForm.idOrigin =  0;
      this.parametersForm.originDesc =  '';

      this.parametersForm.idSucursal =  0;
      this.parametersForm.sucursalDesc =  '';

    this.pagination.pageIndex = 0;
    this.fn_getProductsListWithPage();
  }

  parametersSecound_Clear(){
    this.parametersForm.barCode =  '';
    this.parametersForm.name =  '';
    this.pagination.pageIndex = 0;
    this.fn_getProductsListWithPage();
  }

  edit( id: number ){
    this.servicesGServ.changeRouteWithParameter(`/${ this._appMain }/editProduct`, id)
  }

  //--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE Familias

  // Combo de familias con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxFamilies = new ComboPaginado(
    ( start, limit ) => this.familiesServ.CCbxGetFamiliesCombo( this.parametersForm.familyDesc, start, limit )
    , () => {}
    , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
  );

  // Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
  get cbxFamiliesList(): any[] {
    return this.oCbxFamilies.aItems;
  }
  set cbxFamiliesList( aValor: any[] ) {
    if( !aValor || aValor.length === 0 ){
      this.oCbxFamilies.fn_limpiar();
    }else{
      this.oCbxFamilies.aItems = aValor;
    }
  }

  cbxFamilies_Search() {
    this.oCbxFamilies.fn_buscar( this.parametersForm.familyDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla.
  cbxFamilies_Search_Escribiendo() {
    this.oCbxFamilies.fn_buscarDespues( this.parametersForm.familyDesc );
  }

  readonly fn_txtFamilia = fn_textoCombo( 'name' );

  cbxFamilies_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    if(!event.option.value){
      return;
    }

    const rol: any = event.option.value;

    this.parametersForm.idFamily = rol.idFamily;
    this.parametersForm.familyDesc = rol.name;

  }

  cbxFamilies_Clear(){
    this.parametersForm.idFamily = 0;
    this.parametersForm.familyDesc = '';
  }
  //--------------------------------------------------------------------------

  //--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE GRUPOS

  // Combo de grupos con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxGroups = new ComboPaginado(
    ( start, limit ) => this.groupsServ.CCbxGetGroupsCombo( this.parametersForm.groupDesc, start, limit )
    , () => {}
    , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
  );

  // Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
  get cbxGroupsList(): any[] {
    return this.oCbxGroups.aItems;
  }
  set cbxGroupsList( aValor: any[] ) {
    if( !aValor || aValor.length === 0 ){
      this.oCbxGroups.fn_limpiar();
    }else{
      this.oCbxGroups.aItems = aValor;
    }
  }

  cbxGroups_Search() {
    this.oCbxGroups.fn_buscar( this.parametersForm.groupDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla.
  cbxGroups_Search_Escribiendo() {
    this.oCbxGroups.fn_buscarDespues( this.parametersForm.groupDesc );
  }

  readonly fn_txtGrupo = fn_textoCombo( 'name' );

  cbxGroups_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    if(!event.option.value){
      return;
    }

    const rol: any = event.option.value;

    this.parametersForm.idGroup = rol.idGroup;
    this.parametersForm.groupDesc = rol.name;

  }

  cbxGroups_Clear(){
    this.parametersForm.idGroup = 0;
    this.parametersForm.groupDesc = '';
  }
  //--------------------------------------------------------------------------

  //--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE CALIDAD

  // Combo de calidades con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxQuality = new ComboPaginado(
    ( start, limit ) => this.qualityServ.CCbxGetQualityCombo( this.parametersForm.qualityDesc, start, limit )
    , () => {}
    , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
  );

  // Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
  get cbxQualityList(): any[] {
    return this.oCbxQuality.aItems;
  }
  set cbxQualityList( aValor: any[] ) {
    if( !aValor || aValor.length === 0 ){
      this.oCbxQuality.fn_limpiar();
    }else{
      this.oCbxQuality.aItems = aValor;
    }
  }

  cbxQuality_Search() {
    this.oCbxQuality.fn_buscar( this.parametersForm.qualityDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla.
  cbxQuality_Search_Escribiendo() {
    this.oCbxQuality.fn_buscarDespues( this.parametersForm.qualityDesc );
  }

  readonly fn_txtCalidad = fn_textoCombo( 'name' );

  cbxQuality_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    if(!event.option.value){
      return;
    }

    const rol: any = event.option.value;

    this.parametersForm.idQuality = rol.idQuality;
    this.parametersForm.qualityDesc = rol.name;

  }

  cbxQuality_Clear(){
    this.parametersForm.idQuality = 0;
    this.parametersForm.qualityDesc = '';
  }
  //--------------------------------------------------------------------------

  //--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE ORIGEN

  // Combo de orígenes con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxOrigin = new ComboPaginado(
    ( start, limit ) => this.originServ.CCbxGetOriginCombo( this.parametersForm.originDesc, start, limit )
    , () => {}
    , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
  );

  // Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
  get cbxOriginList(): any[] {
    return this.oCbxOrigin.aItems;
  }
  set cbxOriginList( aValor: any[] ) {
    if( !aValor || aValor.length === 0 ){
      this.oCbxOrigin.fn_limpiar();
    }else{
      this.oCbxOrigin.aItems = aValor;
    }
  }

  cbxOrigin_Search() {
    this.oCbxOrigin.fn_buscar( this.parametersForm.originDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla.
  cbxOrigin_Search_Escribiendo() {
    this.oCbxOrigin.fn_buscarDespues( this.parametersForm.originDesc );
  }

  readonly fn_txtOrigen = fn_textoCombo( 'name' );

  cbxOrigin_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    if(!event.option.value){
      return;
    }

    const rol: any = event.option.value;

    this.parametersForm.idOrigin = rol.idOrigin;
    this.parametersForm.originDesc = rol.name;

  }

  cbxOrigin_Clear(){
    this.parametersForm.idOrigin = 0;
    this.parametersForm.originDesc = '';
  }
  //--------------------------------------------------------------------------

  //--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE ÁREAS

  // Combo de sucursales con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxSucursales = new ComboPaginado(
    ( start, limit ) => this.sucursalesServ.CCbxGetSucursalesCombo( this.parametersForm.sucursalDesc, this.idUserLogON, start, limit )
    , () => {}
    , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
  );

  // Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
  get cbxSucursales(): any[] {
    return this.oCbxSucursales.aItems;
  }
  set cbxSucursales( aValor: any[] ) {
    if( !aValor || aValor.length === 0 ){
      this.oCbxSucursales.fn_limpiar();
    }else{
      this.oCbxSucursales.aItems = aValor;
    }
  }

  cbxSucursales_Search() {
    this.oCbxSucursales.fn_buscar( this.parametersForm.sucursalDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla.
  cbxSucursales_Search_Escribiendo() {
    this.oCbxSucursales.fn_buscarDespues( this.parametersForm.sucursalDesc );
  }

  readonly fn_txtSucursal = fn_textoCombo( 'name' );

  cbxSucursales_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    if(!event.option.value){
      return;
    }

    const ODataCbx: any = event.option.value;

    console.log(ODataCbx)

    this.parametersForm.idSucursal = ODataCbx.idSucursal;
    this.parametersForm.sucursalDesc = ODataCbx.name;

  }

  cbxSucursales_Clear(){
    this.parametersForm.idSucursal = 0;
    this.parametersForm.sucursalDesc = '';
  }
  //--------------------------------------------------------------------------

}
