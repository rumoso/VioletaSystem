import { HttpErrorResponse } from '@angular/common/http';
import { Component, Inject, OnDestroy, OnInit } from '@angular/core';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { DateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { debounceTime, Subject } from 'rxjs';
import { AuthService } from 'src/app/auth/services/auth.service';
import { Pagination, ResponseGet } from 'src/app/interfaces/general.interfaces';
import { FinanzasService } from 'src/app/protected/services/finanzas.service';
import { GroupsService } from 'src/app/protected/services/groups.service';
import { ProductsService } from 'src/app/protected/services/products.service';
import { RepUtilidadesService } from 'src/app/protected/services/rep-utilidades.service';
import { SucursalesService } from 'src/app/protected/services/sucursales.service';
import { UsersService } from 'src/app/protected/services/users.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { PageTitleService } from 'src/app/protected/services/page-title.service';
import { environment } from 'src/environments/environment';

import { VistaLista } from 'src/app/protected/utils/vista-lista';
import { ComboPaginado } from 'src/app/protected/utils/combo-paginado';
import { fn_textoCombo } from '../../../utils/combo-texto.util';

@Component({
  selector: 'app-inf-financiera',
  templateUrl: './inf-financiera.component.html',
  styleUrls: ['../../estilos/vio-lista.css', './inf-financiera.component.css']
})
export class InfFinancieraComponent implements OnInit, OnDestroy {

  oVista = new VistaLista( 'inffinanciera' );

  private _appMain: string = environment.appMain;

  idUserLogON: number = 0;

  private timeCBXskeyup: Subject<any> = new Subject<any>();

  panelPagosDetailState: boolean = false;

  chartValues: any = [];

  chartBarValues: any = [];

  constructor(
    private servicesGServ: ServicesGService

    , private _adapter: DateAdapter<any>
    , @Inject(MAT_DATE_LOCALE) private _locale: string

    , private groupsServ: GroupsService
    , private sucursalesServ: SucursalesService
    , private authServ: AuthService
    , private userServ: UsersService
    , private finanzasServ: FinanzasService
    , private pageTitleServ: PageTitleService
    ) { }

    ngOnDestroy(): void {
      this.pageTitleServ.clear();
    }

    async ngOnInit() {

      this.authServ.checkSession();
      this.pageTitleServ.set('account_balance', 'Información Financiera', 'Costo, precio y márgenes de utilidad');
      this.idUserLogON = await this.authServ.getIdUserSession();

      this._locale = 'mx';
      this._adapter.setLocale(this._locale);

      //this.fn_getInventaryListWithPage();

      this.timeCBXskeyup
      .pipe(
        debounceTime(500)
      )
      .subscribe( value => {
        if(value.iOption == 1){
          this.cbxSellers_Search();
        }
      })
    }

    changeRoute( route: string ): void {
      this.servicesGServ.changeRoute( `/${ this._appMain }/${ route }` );
    }

  title = 'Lista de Products';
  bShowSpinner: boolean = false;
  oData: any[] = [];

  panelOpenState: boolean = false;

  sumUtilidad: number = 0;
  sumCostoDeLoVendido: number = 0;
  sumPriceDeLoVendido: number = 0;
  margenUtilidad: number = 0;
  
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
    startDate: '',
    endDate: '',

    idSeller_idUser: 0,
    sellerDesc: '',
    sellerResp: '',
    comision: 0,

    idGroup: 0,
    groupDesc: '',
  };

  fn_CGetInfFinanciera() {
    
    this.sumUtilidad = 0;
    this.sumCostoDeLoVendido = 0;
    this.sumPriceDeLoVendido = 0;
    this.margenUtilidad = 0;

    this.bShowSpinner = true;
    this.finanzasServ.CGetInfFinanciera( this.parametersForm )
    .subscribe({
      next: (resp: ResponseGet) => {
        console.log(resp)
        this.oData = resp.data.rows;
        this.bShowSpinner = false;

        if( resp?.data?.rows?.length > 0 ){
          this.sumUtilidad = resp.data.rows[0].sumUtilidad;
          this.sumCostoDeLoVendido = resp.data.rows[0].sumCostoDeLoVendido;
          this.sumPriceDeLoVendido = resp.data.rows[0].sumPriceDeLoVendido;
          this.margenUtilidad = resp.data.rows[0].margenUtilidad;

          this.chartValues = [
            { label: 'Costo', value: this.sumCostoDeLoVendido },
            { label: 'Utilidad', value: this.sumUtilidad },
          ];

          this.chartBarValues = [
            { label: 'Margen de utilidad: ' + this.margenUtilidad + '%', costo: this.sumCostoDeLoVendido, precio: this.sumPriceDeLoVendido, utilidad: this.sumUtilidad },
          ];

        }

      },
      error: (ex: HttpErrorResponse) => {
        console.log( ex )
        this.servicesGServ.showSnakbar( ex.error.data );
        this.bShowSpinner = false;
      }
    })
  }

  parametersForm_Clear(){
    
    this.parametersForm = {
      idUser: 0,
      idSucursal: 0,
      sucursalDesc: '',
      createDateStart: '',
      createDateEnd: '',
  
      idCustomer: 0,
      customerDesc: '',
      customerResp: '',
  
      idGroup: 0,
      groupDesc: [''],
    };

    this.fn_CGetInfFinanciera();
  }

  edit( id: number ){
    this.servicesGServ.changeRouteWithParameter(`/${ this._appMain }/editProduct`, id)
  }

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

  //--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE ÁREAS

  // Combo de vendedores con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxSellers = new ComboPaginado(
    ( start, limit ) => this.userServ.CCbxGetSellersCombo( this.parametersForm.sellerDesc, this.idUserLogON, start, limit )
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

  CBXskeyup( iOption: number, txt: string ){

    let cbxKeyUp: any = {
      iOption: iOption,
      txt: txt
    }

    this.timeCBXskeyup.next( cbxKeyUp );
  }

  cbxSellers_Search() {
    this.oCbxSellers.fn_buscar( this.parametersForm.sellerDesc );
  }

  readonly fn_txtVendedor = fn_textoCombo( 'name' );

  cbxSellers_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    if(!event.option.value){
      return;
    }

    const ODataCbx: any = event.option.value;

    this.parametersForm.idSeller_idUser =  ODataCbx.idUser;
    this.parametersForm.sellerDesc = ODataCbx.name;
    this.parametersForm.sellerResp = '';
    this.parametersForm.comision = ODataCbx.comision;

  }

  cbxSellers_Clear(){
    this.cbxSellers = [];
    this.parametersForm.idSeller_idUser = 0;
    this.parametersForm.sellerDesc = '';
    this.parametersForm.sellerResp = '';
    this.parametersForm.comision = 0;
  }
  //--------------------------------------------------------------------------
}
