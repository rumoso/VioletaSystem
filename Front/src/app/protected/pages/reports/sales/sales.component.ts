import { HttpErrorResponse } from '@angular/common/http';
import { Component, Inject, OnDestroy, OnInit } from '@angular/core';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { DateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { Subject, debounceTime } from 'rxjs';
import { AuthService } from 'src/app/auth/services/auth.service';
import { Pagination, ResponseGet } from 'src/app/interfaces/general.interfaces';
import { CustomersService } from 'src/app/protected/services/customers.service';
import { SalesService } from 'src/app/protected/services/sales.service';
import { SalestypeService } from 'src/app/protected/services/salestype.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { PageTitleService } from 'src/app/protected/services/page-title.service';
import { environment } from 'src/environments/environment';
import { VistaLista } from 'src/app/protected/utils/vista-lista';
import { ComboPaginado } from 'src/app/protected/utils/combo-paginado';
import { fn_textoCombo } from '../../../utils/combo-texto.util';

@Component({
  selector: 'app-sales',
  templateUrl: './sales.component.html',
  styleUrls: ['../../estilos/vio-lista.css', './sales.component.css']
})
export class SalesComponent implements OnInit, OnDestroy {

  oVista = new VistaLista( 'rep_sales' );


//#region VARIABLES

  private _appMain: string = environment.appMain;
  public _idSucursal: number = environment.idSucursal;

  private timeCBXskeyup: Subject<any> = new Subject<any>();

  title: string = 'Reporte de Ventas';
  bShowSpinner: boolean = false;

  panelOpenState: boolean = false;

  idUserLogON: number = 0;
  _actionsPermisionList: any;

  saleslist: any[] = [];
  repVentasSumByIdSaleType: any[] = [];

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

    idSaleType: 0,
    saleTypeDesc: '',

    bCancel: false,
    bPending: false,
    bPagada: false

  };

  //#end region

  constructor(
    private servicesGServ: ServicesGService

    , private _adapter: DateAdapter<any>
    , @Inject(MAT_DATE_LOCALE) private _locale: string

    , private authServ: AuthService
    , private customersServ: CustomersService
    , private salesServ: SalesService
    , private salesTypeServ: SalestypeService
    , private pageTitleServ: PageTitleService

    ) { }

    ngOnDestroy(): void {
      this.pageTitleServ.clear();
    }

    async ngOnInit() {

      this.authServ.checkSession();
      this.pageTitleServ.set('receipt_long', 'Reporte de Ventas', 'Detalle de ventas por periodo');
      this.idUserLogON = await this.authServ.getIdUserSession();
      // this._actionsPermisionList = await this.authServ.CGetActionsPermissionPromise(this.idUserLogON);
      // console.log(this._actionsPermisionList)


      this._locale = 'mx';
      this._adapter.setLocale(this._locale);

      this.timeCBXskeyup
      .pipe(
        debounceTime(500)
      )
      .subscribe( value => {
        if(value.iOption == 1){
          this.cbxCustomers_Search();
        }
      })

    }

    ////************************************************ */
    // MÉTODOS DE PAGINACIÓN
    // Buscar con filtros: siempre desde la primera página; si no, se pide
    // la página en la que se estaba y puede salir vacía.
    fn_buscar() {
      this.pagination.pageIndex = 0;
      this.fn_getRepVentasDetailWithPage();
    }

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

      idSaleType: 0,
      saleTypeDesc: '',

      idSale: '',

      bCancel: false,
      bPending: false,
      bPagada: false

    };

    this.saleslist = [];
    this.repVentasSumByIdSaleType = [];

  }


  //#region CONEXIONES AL BACK

  fn_getRepVentasDetailWithPage() {

    this.bShowSpinner = true;
    this.salesServ.CGetRepVentasDetailWithPage( this.pagination, this.parametersForm )
    .subscribe({
      next: (resp: ResponseGet) => {

        if( resp.status === 0 ){

          this.saleslist = resp.data.rows;
          this.repVentasSumByIdSaleType = resp.data.repVentasSumByIdSaleType;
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

  //--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE ÁREAS

  // Combo de tipos de venta con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxSalesType = new ComboPaginado(
    ( start, limit ) => this.salesTypeServ.CCbxGetSalesTypeCombo( this.parametersForm.saleTypeDesc, start, limit )
    , () => {}
    , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
  );

  // Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
  get cbxSalesType(): any[] {
    return this.oCbxSalesType.aItems;
  }
  set cbxSalesType( aValor: any[] ) {
    if( !aValor || aValor.length === 0 ){
      this.oCbxSalesType.fn_limpiar();
    }else{
      this.oCbxSalesType.aItems = aValor;
    }
  }

  cbxSalesType_Search() {
    this.oCbxSalesType.fn_buscar( this.parametersForm.saleTypeDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla.
  cbxSalesType_Search_Escribiendo() {
    this.oCbxSalesType.fn_buscarDespues( this.parametersForm.saleTypeDesc );
  }

  readonly fn_txtTipoVenta = fn_textoCombo( 'name' );

  cbxSalesType_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    this.cbxSalesType_Clear();

    const ODataCbx: any = event.option.value;

    this.parametersForm.idSaleType = ODataCbx.id;
    this.parametersForm.saleTypeDesc = ODataCbx.name;

  }

  cbxSalesType_Clear(){
    this.parametersForm.idSaleType = 0;
    this.parametersForm.saleTypeDesc = '';

  }
  //--------------------------------------------------------------------------

  //#end region


}
