import { HttpErrorResponse } from '@angular/common/http';
import { Component, Inject, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { DateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { AuthService } from 'src/app/auth/services/auth.service';
import { Pagination, ResponseGet } from 'src/app/interfaces/general.interfaces';
import { FamiliesService } from 'src/app/protected/services/families.service';
import { GroupsService } from 'src/app/protected/services/groups.service';
import { OriginService } from 'src/app/protected/services/origin.service';
import { ProductsService } from 'src/app/protected/services/products.service';
import { QualityService } from 'src/app/protected/services/quality.service';
import { SucursalesService } from 'src/app/protected/services/sucursales.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { PageTitleService } from 'src/app/protected/services/page-title.service';
import { environment } from 'src/environments/environment';
import { ActionAuthorizationComponent } from '../../security/users/mdl/action-authorization/action-authorization.component';
import { PhysicalInventoryComponent } from '../physical-inventory/physical-inventory.component';
import { PhysicalInventoryAuditComponent } from '../physical-inventory-audit/physical-inventory-audit.component';
import { VistaLista } from 'src/app/protected/utils/vista-lista';
import { ComboPaginado } from 'src/app/protected/utils/combo-paginado';
import { fn_textoCombo } from '../../../utils/combo-texto.util';

@Component({
  selector: 'app-physical-inventory-list',
  templateUrl: './physical-inventory-list.component.html',
  styleUrls: ['../../estilos/vio-lista.css', './physical-inventory-list.component.css']
})
export class PhysicalInventoryListComponent implements OnInit, OnDestroy {

  private _appMain: string = environment.appMain;
  public _idSucursal: number = environment.idSucursal;

// #region VARIABLES

  idUserLogON: number = 0;

  title = 'Lista de Products';
  bShowSpinner: boolean = false;
  catlist: any[] = [];
  physicalInventoryHeaderBySucursal: any[] = [];

  panelOpenState: boolean = false;

  oVista = new VistaLista( 'inventarioFisicoList' );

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
    startDate: '',
    endDate: '',
    idFamily: 0,
    familyDesc: '',
    idGroup: 0,
    groupDesc: '',
  };

  showCostPrice: boolean = false;
  bCanDelete: boolean = false;

// #endregion

  constructor(
    private servicesGServ: ServicesGService
    , private productsServ: ProductsService
    , private fb: FormBuilder

    , private _adapter: DateAdapter<any>
    , @Inject(MAT_DATE_LOCALE) private _locale: string

    , private familiesServ: FamiliesService
    , private groupsServ: GroupsService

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
      this.pageTitleServ.set('fact_check', 'Inventario Físico', 'Conteos físicos y sus diferencias');

      this.showCostPrice = this.authServ.hasPermissionAction('invF_showCostPrice');
      this.bCanDelete = this.authServ.hasPermissionAction('inv_Delete');

      this._locale = 'mx';
      this._adapter.setLocale(this._locale);

      //this.fn_getPhysicalInventoryListWithPage();
    }



// #region MÉTODOS PARA EL FRONT

  parametersForm_Clear(){

    this.parametersForm = {
      idSucursal: 0,
      sucursalDesc: '',
      startDate: '',
      endDate: '',
      idFamily: 0,
      familyDesc: '',
      idGroup: 0,
      groupDesc: '',
    };

    this.pagination.pageIndex = 0;
    this.fn_getPhysicalInventoryListWithPage();
  }

////************************************************ */
    // MÉTODOS DE PAGINACIÓN
    // Buscar con filtros: siempre desde la primera página; si no, se pide
    // la página en la que se estaba y puede salir vacía.
    fn_buscar() {
      this.pagination.pageIndex = 0;
      this.fn_getPhysicalInventoryListWithPage();
    }

    changePagination(pag: Pagination) {
      this.pagination = pag;
      this.fn_getPhysicalInventoryListWithPage();
    }

    onChangeEvent(event: any){
      this.pagination.search = event.target.value;
      this.pagination.pageIndex = 0;
      this.fn_getPhysicalInventoryListWithPage();
    }
    ////************************************************ */

    changeRoute( route: string ): void {
      this.servicesGServ.changeRoute( `/${ this._appMain }/${ route }` );
    }

    edit( id: number ){
      this.servicesGServ.changeRouteWithParameter(`/${ this._appMain }/editInventarioFisico`, id)
    }

    fn_ShowPhysicalInventory( idPhysicalInventory: any ){

      var paramsMDL: any = {
        idPhysicalInventory: idPhysicalInventory
      }

      this.servicesGServ.showModalWithParams( PhysicalInventoryComponent, paramsMDL, '2500px')
      .afterClosed().subscribe({
        next: ( resp ) =>{
          this.fn_getPhysicalInventoryListWithPage();
        }
      });


    }

    fn_showAudit(){

      this.servicesGServ.showModalWithParams( PhysicalInventoryAuditComponent, {}, '950px')
      .afterClosed().subscribe({
        next: ( resp ) =>{
          if( resp ){
            this.fn_getPhysicalInventoryListWithPage();
          }
        }
      });

    }

    fn_deletePhysicalInventory( idPhysicalInventory: any ){

      this.servicesGServ.showDialog('¿Estás seguro?'
      , 'Está a punto de eliminar este inventario físico'
      , '¿Desea continuar?'
      , 'Si', 'No')
      .afterClosed().subscribe({
        next: ( resp ) =>{

          if(resp){

            this.bShowSpinner = true;

            this.productsServ.CDeletePhysicalInventory( idPhysicalInventory )
            .subscribe({
              next: (resp: any) => {

                if( resp.status === 0 ){
                  this.fn_getPhysicalInventoryListWithPage();
                }

                this.servicesGServ.showAlertIA( resp );

                this.bShowSpinner = false;

              },
              error: (ex: HttpErrorResponse) => {
                console.log( ex )
                this.servicesGServ.showSnakbar( ex.error.data );
                this.bShowSpinner = false;
              }
            });

          }
        }
      });

    }

// #endregion

// #region CONEXIONES AL BACK

fn_getPhysicalInventoryHeaderBySucursal() {

  this.productsServ.CGetPhysicalInventoryHeaderBySucursal( this.parametersForm )
  .subscribe({
    next: (resp: ResponseGet) => {

      if( resp.status === 0 ){
        console.log(resp)
        this.physicalInventoryHeaderBySucursal = resp.data.rows;
      }

    },
    error: (ex: HttpErrorResponse) => {
      console.log( ex )
      this.servicesGServ.showSnakbar( ex.error.data );
    }
  })
}

bShowActionAuthorization: boolean = false;
fn_startPhysicInventory(){

  if(!this.bShowActionAuthorization){

    this.bShowActionAuthorization = true;

    this.servicesGServ.showDialog('¿Estás seguro?'
    , 'Está a punto de iniciar un inventario físico con estos filtros'
    , '¿Desea continuar?'
    , 'Si', 'No')
    .afterClosed().subscribe({
      next: ( resp ) =>{

        if(resp){

          var paramsMDL: any = {
            actionName: 'inv_CrearInventarioFisico'
            , bShowAlert: false
          }

          this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px')
          .afterClosed().subscribe({
            next: ( resp ) =>{

              if( resp ){

                this.bShowActionAuthorization = false;

                this.bShowSpinner = true;

                this.productsServ.CStartPhysicInventory( this.parametersForm )
                .subscribe({
                  next: (resp: any) => {

                    if( resp.status === 0 ){

                      this.parametersForm.idGroup = 0;
                      this.parametersForm.groupDesc = '';
                      this.parametersForm.idFamily = 0;
                      this.parametersForm.familyDesc = '';

                      this.fn_ShowPhysicalInventory( resp.insertID );
                      this.fn_getPhysicalInventoryListWithPage();

                    }
                    else{
                      this.servicesGServ.showAlertIA( resp );
                    }




                    this.bShowSpinner = false;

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
        else{
          this.bShowActionAuthorization = false;
        }

      }
    });

  }

}

fn_getPhysicalInventoryListWithPage() {

  this.catlist = [];
  this.physicalInventoryHeaderBySucursal = [];

  this.bShowSpinner = true;
  this.productsServ.CGetPhysicalInventoryListWithPage( this.pagination, this.parametersForm )
  .subscribe({
    next: (resp: ResponseGet) => {
      console.log(resp)
      this.catlist = resp.data.rows;
      this.pagination.length = resp.data.count;
      this.bShowSpinner = false;

      this.fn_getPhysicalInventoryHeaderBySucursal();

    },
    error: (ex: HttpErrorResponse) => {
      console.log( ex )
      this.servicesGServ.showSnakbar( ex.error.data );
      this.bShowSpinner = false;
    }
  })
}

// #endregion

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
    this.parametersForm.familyDesc =  rol.name;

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
