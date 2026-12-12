import { HttpErrorResponse } from '@angular/common/http';
import { Component, Inject, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { DateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { AuthService } from 'src/app/auth/services/auth.service';
import { Pagination, ResponseGet } from 'src/app/interfaces/general.interfaces';
import { ColumnFormat } from 'src/app/protected/interfaces/global.interfaces';
import { FamiliesService } from 'src/app/protected/services/families.service';
import { GroupsService } from 'src/app/protected/services/groups.service';
import { OriginService } from 'src/app/protected/services/origin.service';
import { ProductsService } from 'src/app/protected/services/products.service';
import { QualityService } from 'src/app/protected/services/quality.service';
import { SucursalesService } from 'src/app/protected/services/sucursales.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { PageTitleService } from 'src/app/protected/services/page-title.service';
import { environment } from 'src/environments/environment';
import { VistaLista } from 'src/app/protected/utils/vista-lista';
import { ComboPaginado } from 'src/app/protected/utils/combo-paginado';
import { fn_textoCombo } from '../../../utils/combo-texto.util';



@Component({
  selector: 'app-inventary',
  templateUrl: './inventary.component.html',
  styleUrls: ['../../estilos/vio-lista.css', './inventary.component.css']
})
export class InventaryComponent implements OnInit, OnDestroy {

  oVista = new VistaLista( 'repinventario' );


  private _appMain: string = environment.appMain;

  idUserLogON: number = 0;
  rep_costosProductos: boolean = false;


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
    ) { }

    ngOnDestroy(): void {
      this.pageTitleServ.clear();
    }

    async ngOnInit() {

      this.authServ.checkSession();
      this.idUserLogON = await this.authServ.getIdUserSession();

      this.pageTitleServ.set('inventory', 'Inventario', 'Existencias por producto y sucursal');

      this.rep_costosProductos = this.authServ.hasPermissionAction( 'rep_costosProductos' );
      //console.log(this.rep_costosProductos)

      this._locale = 'mx';
      this._adapter.setLocale(this._locale);

      this.fn_getInventaryListWithPage();
    }

    ////************************************************ */
    // MÉTODOS DE PAGINACIÓN
    // Buscar con filtros: siempre desde la primera página; si no, se pide
    // la página en la que se estaba y puede salir vacía.
    fn_buscar() {
      this.pagination.pageIndex = 0;
      this.fn_getInventaryListWithPage();
    }

    changePagination(pag: Pagination) {
      this.pagination = pag;
      this.fn_getInventaryListWithPage();
    }

    onChangeEvent(event: any){
      this.pagination.search = event.target.value;
      this.pagination.pageIndex = 0;
      this.fn_getInventaryListWithPage();
    }
    ////************************************************ */

    changeRoute( route: string ): void {
      this.servicesGServ.changeRoute( `/${ this._appMain }/${ route }` );
    }

  title = 'Lista de Products';
  bShowSpinner: boolean = false;
  catlist: any[] = [];
  inventaryBySucursalList: any[] = [];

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

  parametersForm: FormGroup = this.fb.group({
    idUser: 0,
    idSucursal: 0,
    sucursalDesc: '',
    createDateStart: '',
    createDateEnd: '',
    barCode: '',
    name: '',
    idFamily: 0,
    familyDesc: [''],
    idGroup: 0,
    groupDesc: [''],
    idQuality: 0,
    qualityDesc: [''],
    idOrigin: 0,
    originDesc: [''],
    iConInventario: true,
    iInventarioNegativo: false
  });

  // "Con existencias" (> 0) e "Inventario negativo" se excluyen: marcar uno
  // desmarca el otro para no dejar la búsqueda siempre vacía.
  fn_toggleExistencias( sMarcado: 'iConInventario' | 'iInventarioNegativo' ) {
    if( this.parametersForm.get( sMarcado )?.value ){
      const sOtro = sMarcado === 'iConInventario' ? 'iInventarioNegativo' : 'iConInventario';
      this.parametersForm.get( sOtro )?.setValue( false );
    }
  }

  // fn_gerReport()
  // {
  //   this.fn_getInventaryListWithPage();
  //   this.fn_getInventaryBySucursal();
  // }

  exportDataToExcel( bCostos: boolean ): void {

    this.bShowSpinner = true;

    var Newpagination: Pagination = {
      search:'',
      length: 10000000,
      pageSize: 10000000,
      pageIndex: 0,
      pageSizeOptions: [5, 10, 25, 100]
    }

    this.productsServ.CGetInventaryListWithPage( Newpagination, this.parametersForm.value )
    .subscribe({
      next: (resp: ResponseGet) => {
        console.log(resp)

        if(resp.status == 0){

          if( bCostos ){

            if(this.rep_costosProductos){

              const columnFormats: ColumnFormat[] = [
                { col: 0, currencyFormat: false, textAlignment: 'left' },
                { col: 1, currencyFormat: false, textAlignment: 'left' },
                { col: 2, numberFormat: '#,##0', textAlignment: 'right' },
                { col: 3, numberFormat: '#,##0', textAlignment: 'right' },
                { col: 4, numberFormat: '#,##0', textAlignment: 'right' },
                { col: 5, currencyFormat: true, textAlignment: 'right' },
                { col: 6, currencyFormat: true, textAlignment: 'right' },
              ];

              var NewObj = resp.data.rows.map((originalItem: any) => {
                return {
                  'Código de barras	': originalItem.barCode,
                  'Nombre': originalItem.name,
                  'Apartado': originalItem.catInventaryApart,
                  'Consignación': originalItem.catInventaryCons,
                  'Mostrador': originalItem.catInventary,
                  'cost': originalItem.cost,
                  'price': originalItem.price
                };
              });

              const currentDateTime = new Date();
              const formattedDateTime = currentDateTime.toISOString().replace(/[:.]/g, '-');

              this.servicesGServ.exportToExcel(NewObj, `RepInventarioConCostos_${formattedDateTime}.xlsx`, columnFormats);

            }else{

              const columnFormats: ColumnFormat[] = [
                { col: 0, currencyFormat: false, textAlignment: 'left' },
                { col: 1, currencyFormat: false, textAlignment: 'left' },
                { col: 2, numberFormat: '#,##0', textAlignment: 'right' },
                { col: 3, numberFormat: '#,##0', textAlignment: 'right' },
                { col: 4, numberFormat: '#,##0', textAlignment: 'right' },
                { col: 5, currencyFormat: true, textAlignment: 'right' },
              ];

              var NewObj = resp.data.rows.map((originalItem: any) => {
                return {
                  'Código de barras	': originalItem.barCode,
                  'Nombre': originalItem.name,
                  'Apartado': originalItem.catInventaryApart,
                  'Consignación': originalItem.catInventaryCons,
                  'Mostrador': originalItem.catInventary,
                  'price': originalItem.price
                };
              });

              const currentDateTime = new Date();
              const formattedDateTime = currentDateTime.toISOString().replace(/[:.]/g, '-');

              this.servicesGServ.exportToExcel(NewObj, `RepInventarioConCostos_${formattedDateTime}.xlsx`, columnFormats);

            }

          }else{

            const columnFormats: ColumnFormat[] = [
              { col: 0, currencyFormat: false, textAlignment: 'left' },
              { col: 1, currencyFormat: false, textAlignment: 'left' },
              { col: 2, numberFormat: '#,##0', textAlignment: 'right' },
              { col: 3, numberFormat: '#,##0', textAlignment: 'right' },
              { col: 4, numberFormat: '#,##0', textAlignment: 'right' },
            ];

            var NewObj = resp.data.rows.map((originalItem: any) => {
              return {
                'Código de barras	': originalItem.barCode,
                'Nombre': originalItem.name,
                'Apartado': originalItem.catInventaryApart,
                'Consignación': originalItem.catInventaryCons,
                'Mostrador': originalItem.catInventary,
              };
            });

            const currentDateTime = new Date();
            const formattedDateTime = currentDateTime.toISOString().replace(/[:.]/g, '-');

            this.servicesGServ.exportToExcel(NewObj, `RepInventario_${formattedDateTime}.xlsx`, columnFormats);

          }

        }

        this.bShowSpinner = false;

      },
      error: (ex: HttpErrorResponse) => {
        console.log( ex )
        this.servicesGServ.showSnakbar( ex.error.data );
        this.bShowSpinner = false;
      }
    })


  }

  fn_getInventaryListWithPage() {

    this.catlist = [];
    this.inventaryBySucursalList = [];

    this.parametersForm.get('idUser')?.setValue( this.idUserLogON );

    this.bShowSpinner = true;
    this.productsServ.CGetInventaryListWithPage( this.pagination, this.parametersForm.value )
    .subscribe({
      next: (resp: ResponseGet) => {
        console.log(resp)
        this.catlist = resp.data.rows;
        this.pagination.length = resp.data.count;
        this.bShowSpinner = false;

        this.fn_getInventaryBySucursal();
      },
      error: (ex: HttpErrorResponse) => {
        console.log( ex )
        this.servicesGServ.showSnakbar( ex.error.data );
        this.bShowSpinner = false;
      }
    })
  }

  fn_getInventaryBySucursal() {

    this.parametersForm.get('idUser')?.setValue( this.idUserLogON );

    this.productsServ.CGetInventaryBySucursal( this.parametersForm.value )
    .subscribe({
      next: (resp: ResponseGet) => {
        console.log(resp)
        this.inventaryBySucursalList = resp.data.rows;
      },
      error: (ex: HttpErrorResponse) => {
        console.log( ex )
        this.servicesGServ.showSnakbar( ex.error.data );
      }
    })
  }

  parametersForm_Clear(){
    this.parametersForm.get('createDateStart')?.setValue( '' );
    this.parametersForm.get('createDateEnd')?.setValue( '' );
    this.parametersForm.get('barCode')?.setValue( '' );
    this.parametersForm.get('name')?.setValue( '' );
    this.parametersForm.get('description')?.setValue( '' );
    this.parametersForm.get('idFamily')?.setValue( 0 );
    this.parametersForm.get('familyDesc')?.setValue( '' );
    this.parametersForm.get('idGroup')?.setValue( 0 );
    this.parametersForm.get('groupDesc')?.setValue( '' );
    this.parametersForm.get('idQuality')?.setValue( 0 );
    this.parametersForm.get('qualityDesc')?.setValue( '' );
    this.parametersForm.get('idOrigin')?.setValue( 0 );
    this.parametersForm.get('originDesc')?.setValue( '' );

    this.parametersForm.get('idSucursal')?.setValue( 0 );
    this.parametersForm.get('sucursalDesc')?.setValue( '' );
    this.parametersForm.get('iConInventario')?.setValue( true );
    this.parametersForm.get('iInventarioNegativo')?.setValue( false );

    this.pagination.pageIndex = 0;
    this.fn_getInventaryListWithPage();
  }

  edit( id: number ){
    this.servicesGServ.changeRouteWithParameter(`/${ this._appMain }/editProduct`, id)
  }

  //--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE Familias

  // Combo de familias con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxFamilies = new ComboPaginado(
    ( start, limit ) => this.familiesServ.CCbxGetFamiliesCombo( this.parametersForm.value.familyDesc, start, limit )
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
    this.oCbxFamilies.fn_buscar( this.parametersForm.value.familyDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla.
  cbxFamilies_Search_Escribiendo() {
    this.oCbxFamilies.fn_buscarDespues( this.parametersForm.value.familyDesc );
  }

  readonly fn_txtFamilia = fn_textoCombo( 'name' );

  cbxFamilies_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    if(!event.option.value){
      return;
    }

    const rol: any = event.option.value;

    this.parametersForm.get('idFamily')?.setValue( rol.idFamily )
    this.parametersForm.get('familyDesc')?.setValue( rol.name )

  }

  cbxFamilies_Clear(){
    this.parametersForm.get('idFamily')?.setValue( 0 );
    this.parametersForm.get('familyDesc')?.setValue( '' );
  }
  //--------------------------------------------------------------------------

  //--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE GRUPOS

  // Combo de grupos con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxGroups = new ComboPaginado(
    ( start, limit ) => this.groupsServ.CCbxGetGroupsCombo( this.parametersForm.value.groupDesc, start, limit )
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
    this.oCbxGroups.fn_buscar( this.parametersForm.value.groupDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla.
  cbxGroups_Search_Escribiendo() {
    this.oCbxGroups.fn_buscarDespues( this.parametersForm.value.groupDesc );
  }

  readonly fn_txtGrupo = fn_textoCombo( 'name' );

  cbxGroups_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    if(!event.option.value){
      return;
    }

    const rol: any = event.option.value;

    this.parametersForm.get('idGroup')?.setValue( rol.idGroup )
    this.parametersForm.get('groupDesc')?.setValue( rol.name )

  }

  cbxGroups_Clear(){
    this.parametersForm.get('idGroup')?.setValue( 0 );
    this.parametersForm.get('groupDesc')?.setValue( '' );
  }
  //--------------------------------------------------------------------------

  //--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE CALIDAD

  // Combo de calidades con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxQuality = new ComboPaginado(
    ( start, limit ) => this.qualityServ.CCbxGetQualityCombo( this.parametersForm.value.qualityDesc, start, limit )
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
    this.oCbxQuality.fn_buscar( this.parametersForm.value.qualityDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla.
  cbxQuality_Search_Escribiendo() {
    this.oCbxQuality.fn_buscarDespues( this.parametersForm.value.qualityDesc );
  }

  readonly fn_txtCalidad = fn_textoCombo( 'name' );

  cbxQuality_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    if(!event.option.value){
      return;
    }

    const rol: any = event.option.value;

    this.parametersForm.get('idQuality')?.setValue( rol.idQuality )
    this.parametersForm.get('qualityDesc')?.setValue( rol.name )

  }

  cbxQuality_Clear(){
    this.parametersForm.get('idQuality')?.setValue( 0 );
    this.parametersForm.get('qualityDesc')?.setValue( '' );
  }
  //--------------------------------------------------------------------------

  //--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE ORIGEN

  // Combo de orígenes con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxOrigin = new ComboPaginado(
    ( start, limit ) => this.originServ.CCbxGetOriginCombo( this.parametersForm.value.originDesc, start, limit )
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
    this.oCbxOrigin.fn_buscar( this.parametersForm.value.originDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla.
  cbxOrigin_Search_Escribiendo() {
    this.oCbxOrigin.fn_buscarDespues( this.parametersForm.value.originDesc );
  }

  readonly fn_txtOrigen = fn_textoCombo( 'name' );

  cbxOrigin_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    if(!event.option.value){
      return;
    }

    const rol: any = event.option.value;

    this.parametersForm.get('idOrigin')?.setValue( rol.idOrigin )
    this.parametersForm.get('originDesc')?.setValue( rol.name )

  }

  cbxOrigin_Clear(){
    this.parametersForm.get('idOrigin')?.setValue( 0 );
    this.parametersForm.get('originDesc')?.setValue( '' );
  }
  //--------------------------------------------------------------------------

  //--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE ÁREAS

  // Combo de sucursales con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxSucursales = new ComboPaginado(
    ( start, limit ) => this.sucursalesServ.CCbxGetSucursalesCombo( this.parametersForm.value.sucursalDesc, this.idUserLogON, start, limit )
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
    this.oCbxSucursales.fn_buscar( this.parametersForm.value.sucursalDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla.
  cbxSucursales_Search_Escribiendo() {
    this.oCbxSucursales.fn_buscarDespues( this.parametersForm.value.sucursalDesc );
  }

  readonly fn_txtSucursal = fn_textoCombo( 'name' );

  cbxSucursales_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    if(!event.option.value){
      return;
    }

    const ODataCbx: any = event.option.value;

    console.log(ODataCbx)

    this.parametersForm.get('idSucursal')?.setValue( ODataCbx.idSucursal )
    this.parametersForm.get('sucursalDesc')?.setValue( ODataCbx.name )

  }

  cbxSucursales_Clear(){
    this.parametersForm.get('idSucursal')?.setValue( 0 );
    this.parametersForm.get('sucursalDesc')?.setValue( '' );
  }
  //--------------------------------------------------------------------------

}
