import { Component, ElementRef, Inject, ViewChild } from '@angular/core';
import { FormBuilder } from '@angular/forms';
import { DateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { Subject, debounceTime } from 'rxjs';
import { AuthService } from 'src/app/auth/services/auth.service';
import { Pagination, ResponseGet } from 'src/app/interfaces/general.interfaces';
import { CustomersService } from 'src/app/protected/services/customers.service';
import { FormapagoService } from 'src/app/protected/services/formapago.service';
import { ProductsService } from 'src/app/protected/services/products.service';
import { SalesService } from 'src/app/protected/services/sales.service';
import { SalestypeService } from 'src/app/protected/services/salestype.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { environment } from 'src/environments/environment';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { CustomerComponent } from '../../../catssales/customer/customer.component';
import { ResponseDB_CRUD } from 'src/app/protected/interfaces/global.interfaces';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { PaymentsComponent } from '../payments/payments.component';
import { UsersService } from 'src/app/protected/services/users.service';
import { PrintTicketService } from 'src/app/protected/services/print-ticket.service';
import { ActionAuthorizationComponent } from '../../../security/users/mdl/action-authorization/action-authorization.component';
import { QuestionCancelPaymentComponent } from '../question-cancel-payment/question-cancel-payment.component';
import { AuthorizationActionService } from 'src/app/protected/services/authorization-action.service';
import { ComboPaginado } from 'src/app/protected/utils/combo-paginado';
import { fn_trackIndice } from 'src/app/protected/utils/track-by';
import { fn_textoCombo } from 'src/app/protected/utils/combo-texto.util';
import { fn_redondear } from 'src/app/protected/utils/numero.util';

@Component({
  selector: 'app-nsale',
  templateUrl: './nsale.component.html',
  styleUrls: ['./nsale.component.css']
})
export class NsaleComponent {

  // trackBy de las tablas (analisis/047).
  readonly trackIndice = fn_trackIndice;

  //////////////////////////////////////////////////////////////////////////////////////////////////
  // SECCIÓN DE VARIABLES
  //////////////////////////////////////////////////////////////////////////////////////////////////
  private _appMain: string = environment.appMain;
  public _idSucursal: number = environment.idSucursal;

  @ViewChild('cbxSellerCBX') cbxSellerCBX!: ElementRef;
  @ViewChild('cbxCustomerCBX') cbxCustomerCBX!: ElementRef;
  @ViewChild('cbxSaleTypeCBX') cbxSaleTypeCBX!: ElementRef;
  @ViewChild('barCode') barCode!: ElementRef;
  @ViewChild('cbxProductss') cbxProductss!: ElementRef;
  @ViewChild('tbxCantidad') tbxCantidad!: ElementRef;
  @ViewChild('cbxDescuentoEnPorcentaje') cbxDescuentoEnPorcentaje!: ElementRef;
  @ViewChild('cbxDescuentoEnPesos') cbxDescuentoEnPesos!: ElementRef;
  @ViewChild('total') total!: ElementRef;
  //@ViewChild('btnAdd') btnAdd!: ElementRef;

  private timeCBXskeyup: Subject<any> = new Subject<any>();

  title: string = 'Venta';
  bShowSpinner: boolean = false;
  idSale: any = '';

  dialogAbierto: boolean = false;
  isPrecioUnitarioEditable: boolean = true;

  showPaymentsAtStart: boolean = true;

  idUserLogON: number = 0;

  dataStone: any = {
    idSale: '',

    idSeller_idUser: 0,
    sellerDesc: '',
    sellerResp: '',

    idCustomer: 0,
    customerDesc: '',
    customerResp: '',

    idSaleType: 0,
    saleTypeDesc: '',

    total: 0,
    pendingAmount: 0,
    pagado: 0,
  }

  salesHeaderForm: any = {
    idSale: '',

    idSeller_idUser: 0,
    sellerDesc: '',
    sellerResp: '',

    idCustomer: 0,
    customerDesc: '',
    customerResp: '',

    idSaleType: 0,
    saleTypeDesc: '',

    total: 0,
    pendingAmount: 0,
    pagado: 0,
    fechaEntrega: 0,

    saleDetail: [],
    paymentList: [],
    ConsHistoryList: [],
    autorizacionesList: []

  };

  // Aviso en línea debajo de "Precio unitario" cuando el precio no
  // alcanza el piso de costo+30% — antes era una alerta modal con el
  // nombre del producto, que la hacía muy larga y había que cerrar.
  sMensajePrecioMinimo: string = '';

  salesDetailForm: any = {
    barCode: '',
    idProduct: 0,
    productDesc: '',
    catInventary: 0,

    cantidad: 1,
    precioUnitario: 0,
    // Precio de catálogo tal como vino del producto, SIN tocar — sirve de
    // techo real para el piso de costo+30%. precioUnitario sí se puede
    // editar (botón "cambiar precio", con código de autorización), así que
    // no es seguro usarlo como límite: si se usara, editar el precio a algo
    // bajo también bajaría el propio límite y la validación se anularía a
    // sí misma.
    precioCatalogo: 0,
    descuento: '',
    descuentoEnPesos: '',
    cost: 0,
    costPlusPorcent: 0,
    precio: 0,
    importe: 0,

    description: '',
    precioSobre: 0
  }

  interface: any = {
    showDescuento: false,
    showReferencia: false,
    showFxRate: false
  }

  selectCajas: any = {
    idSucursal: 0,
    idCaja: 0,
    cajaDesc: '',
    idPrinter: 0
  }

  selectPrinter: any = {
    idSucursal: 0,
    idPrinter: 0,
    printerName: ''
  }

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

  //////////////////////////////////////////////////////////////////////////////////////////////////
  // FIN SECCIÓN DE VARIABLES
  //////////////////////////////////////////////////////////////////////////////////////////////////

  constructor(
    private dialogRef: MatDialogRef<NsaleComponent>
    ,@Inject(MAT_DIALOG_DATA) public ODataP: any

    , private servicesGServ: ServicesGService
    , private fb: FormBuilder

    , private _adapter: DateAdapter<any>
    , @Inject(MAT_DATE_LOCALE) private _locale: string

    , private authServ: AuthService

    , private productsServ: ProductsService
    , private customersServ: CustomersService
    , private salesTypeServ: SalestypeService
    , private formaPagoServ: FormapagoService
    , private saleServ: SalesService
    , private userServ: UsersService

    , private authorizationActionServ: AuthorizationActionService

    , private printTicketServ: PrintTicketService
    ) { }

    async ngOnInit() {

      this.authServ.checkSession();
      this.idUserLogON = await this.authServ.getIdUserSession();

      this._locale = 'mx';
      this._adapter.setLocale(this._locale);

      //this.fn_getProductsListWithPage();

      this.timeCBXskeyup
      .pipe(
        debounceTime(500)
      )
      .subscribe( value => {
        if(value.iOption == 1){
          this.cbxCustomers_Search();
        }else if(value.iOption == 2){
          this.cbxSellers_Search();
        }
      })


      this.nextInputFocus( this.cbxSellerCBX, 500 );

      if( this.ODataP.idSale.length > 0 ){

        this.fn_getSaleByID( this.ODataP.idSale );
        this.fn_getAutorizacionesByRelation( this.ODataP.idSale );

      }

      this.selectCajas = this.ODataP.selectCajas;
      this.selectPrinter = this.ODataP.selectPrinter;

    }

    fn_EditDetalle( item: any, index: number ) {
      this.salesDetailForm.barCode = item.barCode;
      this.fn_getProductByBarCode();

      this.nextInputFocus( this.tbxCantidad, 500);

      this.event_fnClick_DeleteProductFromList( index );
    }

    ////************************************************ */
    // MÉTODOS DE PAGINACIÓN
    changePagination(pag: Pagination) {
      this.pagination = pag;
      this.fn_getPaymentsByIdSaleListWithPage( this.idSale );
    }

    onChangeEvent(event: any){
      this.pagination.search = event.target.value;
      this.pagination.pageIndex = 0;
      this.fn_getPaymentsByIdSaleListWithPage( this.idSale );
    }
    ////************************************************ */

    hasPermissionAction( action: string ): boolean{
      return this.authServ.hasPermissionAction(action);
    }
//////////////////////////////////////////////////////////////////////////////////////////////////
// SECCIÓN DE CONEXIONES AL BACK
//////////////////////////////////////////////////////////////////////////////////////////////////

  bShowAction: boolean = false;
  // Quitar un producto de una venta ya guardada (analisis/064).
  // El servidor dice si la venta está cerrada (pagada completa), qué
  // permiso se pide y cuánto quedaría a favor del cliente; aquí no se
  // hacen restas.
  fn_disableSaleDetail( item: any ){

    if( this.bShowAction ){
      return;
    }

    this.bShowAction = true;

    this.saleServ.CGetResumenQuitarRenglon( item.idSaleDetail )
    .subscribe({
      next: ( resp: any ) => {

        if( resp.status !== 0 || !resp.data ){
          this.bShowAction = false;
          this.servicesGServ.showAlertIA( resp );
          return;
        }

        this.fn_confirmarQuitarRenglon( item, resp.data );

      },
      error: ( ex ) => {
        this.bShowAction = false;
        this.servicesGServ.showSnakbar( ex.error?.message || 'No se pudo consultar la venta' );
      }
    });

  }

  private fn_moneda( n: number ): string {
    return new Intl.NumberFormat( 'es-MX', { style: 'currency', currency: 'MXN' } ).format( n );
  }

  private fn_confirmarQuitarRenglon( item: any, oResumen: any ){

    this.servicesGServ.showDialog('¿Estás seguro?'
    , 'Está apunto de eliminar el producto: ' + item.productDesc + ' de la venta #' + this.idSale
      + ( oResumen.bCerrada ? '. La venta ya está cerrada (pagada completa): se pedirá el permiso especial.' : '' )
    , '¿Desea continuar?'
    , 'Si', 'No', '500px' )
    .afterClosed().subscribe({
      next: ( resp ) =>{

        if( !resp ){
          this.bShowAction = false;
          return;
        }

        if( oResumen.saldoAFavor > 0 ){

          // Lo pagado supera el nuevo total: se advierte antes de pedir código.
          this.servicesGServ.showDialog('Lo pagado supera el nuevo total'
          , 'Producto que se quita: ' + this.fn_moneda( oResumen.importeRenglon )
            + ' · Pagado: ' + this.fn_moneda( oResumen.pagado )
            + ' · Nuevo total: ' + this.fn_moneda( oResumen.totalNuevo )
            + '. Quedarían ' + this.fn_moneda( oResumen.saldoAFavor ) + ' a favor del cliente.'
          , '¿Desea continuar?'
          , 'Si', 'No', '500px' )
          .afterClosed().subscribe({
            next: ( respSaldo ) =>{

              if( !respSaldo ){
                this.bShowAction = false;
                return;
              }

              this.fn_autorizarQuitarRenglon( item, oResumen );

            }
          });

        }
        else{
          this.fn_autorizarQuitarRenglon( item, oResumen );
        }

      }
    });

  }

  private fn_autorizarQuitarRenglon( item: any, oResumen: any ){

    var paramsMDL: any = {
      actionName: oResumen.actionName
      , bShowAlert: false
    }

    this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px')
    .afterClosed().subscribe({
      next: ( auth_idUser ) =>{

        this.bShowAction = false;

        if( !auth_idUser ){
          return;
        }

        this.bShowSpinner = true;

        var oParams: any = {
          idSaleDetail: item.idSaleDetail
          , auth_idUser: auth_idUser
        }

        this.saleServ.CDisableSaleDetail( oParams )
        .subscribe({
          next: (resp: any) => {

            if( resp.status === 0 ){

              this.fn_getSaleByID( this.idSale );

            }

            this.servicesGServ.showAlertIA( resp );

            this.bShowSpinner = false;

          },
          error: (ex) => {

            this.servicesGServ.showSnakbar( ex.error.message );
            this.bShowSpinner = false;

          }
        });

      }
    });

  }

  bShowActionAuthorization: boolean = false;
  fn_disablePayment( item: any ){

    if(!this.bShowActionAuthorization){

      this.bShowActionAuthorization = true;

      this.servicesGServ.showDialog('¿Estás seguro?'
      , 'Está apunto de cancelar el pago #' + item.idPayment
      , '¿Desea continuar?'
      , 'Si', 'No' )
      .afterClosed().subscribe({
        next: ( resp ) =>{

          if(resp){

            this.bShowActionAuthorization = false;

            if( item.iPagoCortado > 0 ){

              this.servicesGServ.showModalWithParams( QuestionCancelPaymentComponent, item, '600px')
              .afterClosed().subscribe({
                next: ( sOption ) =>{

                  if(sOption){

                    var paramsMDL: any = {
                      actionName: ( item.iPagoCortado > 0 ? 'ventas_CancelarPagoCortado' : 'ventas_CancelarPago' )
                      , bShowAlert: false
                    }

                    this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px')
                    .afterClosed().subscribe({
                      next: ( auth_idUser ) =>{

                        if( auth_idUser ){

                          this.bShowSpinner = true;

                          var oParams: any = {
                            idSale: this.idSale,
                            idPayment: item.idPayment,
                            sOption: sOption,
                            auth_idUser: auth_idUser
                          }

                          this.saleServ.CDisabledPayment( oParams )
                          .subscribe({
                            next: (resp: any) => {

                              if( resp.status === 0 ){

                                this.fn_getSaleByID( this.idSale );

                              }

                              this.servicesGServ.showAlertIA( resp );

                              this.bShowSpinner = false;

                            },
                            error: (ex) => {

                              this.servicesGServ.showSnakbar( ex.error.message );
                              this.bShowSpinner = false;

                            }
                          });

                        }

                      }
                    });

                  }

                }
              });

            }else{

              var paramsMDL: any = {
                actionName: ( item.iPagoCortado > 0 ? 'ventas_CancelarPagoCortado' : 'ventas_CancelarPago' )
                , bShowAlert: false
              }

              this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px')
              .afterClosed().subscribe({
                next: ( auth_idUser ) =>{

                  if( auth_idUser ){

                    this.bShowActionAuthorization = false;

                    this.bShowSpinner = true;

                    var oParams: any = {
                      idSale: this.idSale,
                      idPayment: item.idPayment,
                      sOption: '',
                      auth_idUser: auth_idUser
                    }

                    this.saleServ.CDisabledPayment( oParams )
                    .subscribe({
                      next: (resp: any) => {

                        if( resp.status === 0 ){

                          this.fn_getSaleByID( this.idSale );

                        }

                        this.servicesGServ.showAlertIA( resp );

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

          }
          else{
            this.bShowActionAuthorization = false;
          }

        }
      });

    }

  }

    fn_getProductByBarCode() {

      if(this.salesDetailForm.barCode.length > 0){

        // Leer un código no oscurece la pantalla (analisis/047): es una
        // lectura y el cajero sigue capturando.


        this.productsServ.CGetProductByBarCode( this.salesDetailForm.barCode, this.idUserLogON, true )
          .subscribe({
            next: (resp: ResponseGet) => {

              if( resp.status === 0 ){

                this.salesDetailForm.idProduct = resp.data.idProduct ;
                this.salesDetailForm.productDesc = resp.data.name;
                this.salesDetailForm.cost = resp.data.cost;
                this.salesDetailForm.costPlusPorcent = parseFloat( ( resp.data.costPlusPorcent ).toFixed(2) );
                this.salesDetailForm.precioUnitario = resp.data.price;
                this.salesDetailForm.precioCatalogo = resp.data.price;

                this.salesDetailForm.catInventary = resp.data.catInventary;

                this.nextInputFocus( this.tbxCantidad, 500);

                setTimeout (() => {
                  this.isPrecioUnitarioEditable = false;
                }, 1);

              }else{

                this.salesDetailForm.barCode = '';
                this.salesDetailForm.idProduct = 0;
                this.salesDetailForm.productDesc = '';
                this.salesDetailForm.cost = 0;
                this.salesDetailForm.costPlusPorcent = 0;
                this.salesDetailForm.precioUnitario = 0;
                this.salesDetailForm.precioCatalogo = 0;

                this.salesDetailForm.catInventary = 0;

                setTimeout (() => {
                  this.isPrecioUnitarioEditable = false;
                }, 1);

              }

              this.servicesGServ.showAlertIA(resp, false);

            },
            error: (ex) => {

              this.servicesGServ.showSnakbar( "Problemas con el servicio" );

            }
          })

      }

    }

  fn_getSaleByID( idSale: any ) {

    this.bShowSpinner = true;

    this.saleServ.CGetSaleByID( idSale )
      .subscribe( ( resp: any ) => {

        console.log(resp)

          if(resp.status == 0){

            this.idSale = resp.data.idSale;

            this.salesHeaderForm.idSale = resp.data.idSale;
            this.salesHeaderForm.idSeller_idUser = resp.data.idSeller_idUser;
            this.salesHeaderForm.sellerDesc = resp.data.sellerDesc;
            this.salesHeaderForm.sellerResp = '';

            this.salesHeaderForm.idCustomer = resp.data.idCustomer;
            this.salesHeaderForm.customerDesc = resp.data.customerDesc;
            this.salesHeaderForm.customerResp = '';

            this.salesHeaderForm.idSaleType = resp.data.idSaleType;
            this.salesHeaderForm.saleTypeDesc = resp.data.saleTypeDesc;
            this.salesHeaderForm.fechaEntrega = resp.data.fechaEntrega ? resp.data.fechaEntrega + 'T10:27:51.000Z' : '';

            this.salesHeaderForm.pendingAmount = resp.data.pendingAmount;
            this.salesHeaderForm.pagado = resp.data.pagado;

            this.salesHeaderForm.saleDetail = resp.dataDetail;

            this.salesHeaderForm.total = this.salesHeaderForm.saleDetail.reduce((sum: any, x: any) => sum + x.importe, 0);
            var sumDescuento = this.salesHeaderForm.saleDetail.reduce((sum: any, x: any) => sum + x.descuento, 0)
            this.interface.showDescuento = sumDescuento > 0;


            this.dataStone.idSale = resp.data.idSale;
            this.dataStone.idSeller_idUser = resp.data.idSeller_idUser;
            this.dataStone.sellerDesc = resp.data.sellerDesc;
            this.dataStone.sellerResp = '';

            this.dataStone.idCustomer = resp.data.idCustomer;
            this.dataStone.customerDesc = resp.data.customerDesc;
            this.dataStone.customerResp = '';

            this.dataStone.idSaleType = resp.data.idSaleType;
            this.dataStone.saleTypeDesc = resp.data.saleTypeDesc;

            this.dataStone.pendingAmount = resp.data.pendingAmount;
            this.dataStone.pagado = resp.data.pagado;

            this.fn_getPaymentsByIdSaleListWithPage( this.idSale );

            if( this.salesHeaderForm.idSaleType != 4 && this.salesHeaderForm.idSaleType != 6 && this.showPaymentsAtStart && this.dataStone.pendingAmount > 0 && this._idSucursal > 0 ){
              this.showPaymentsAtStart = false;
              this.fn_ShowPayments();
            }

            if( this.salesHeaderForm.idSaleType == 4 ){
              this.fn_getConsHistory( this.salesHeaderForm.idSale );
            }

          }else{
            this.servicesGServ.showSnakbar(resp.message);
          }
          this.bShowSpinner = false;
      } );

  }

  fn_getAutorizacionesByRelation( idSale: any ) {

    this.bShowSpinner = true;

    var oParams: any = {
      idRelation: idSale
      , idRelation2: ''
      , relationType: 'Sales'
    }

    this.authorizationActionServ.CGetAutorizacionesByRelation( oParams )
      .subscribe( ( resp: any ) => {

          if(resp.status == 0){

            this.salesHeaderForm.autorizacionesList = resp.data.rows;
            console.log(resp)

          }else{
            this.servicesGServ.showSnakbar(resp.message);
          }
          this.bShowSpinner = false;
      } );

  }

  fn_getPaymentsByIdSaleListWithPage( idSale: any ) {

    this.bShowSpinner = true;

    this.saleServ.CGetPaymentsByIdSaleListWithPage( this.pagination, idSale )
      .subscribe( ( resp: any ) => {

          if(resp.status == 0){
            this.salesHeaderForm.paymentList = resp.data.rows;
            this.pagination.length = resp.data.count;

            this.ev_showInterface()
          }else{
            this.salesHeaderForm.paymentList = []
          }
          this.bShowSpinner = false;
      } );

  }

  fn_getConsHistory( idSale: any ) {

    this.bShowSpinner = true;

    this.saleServ.CGetConsHistory( idSale )
      .subscribe( ( resp: any ) => {

          if(resp.status == 0){
            this.salesHeaderForm.ConsHistoryList = resp.data.rows;
          }else{
            this.salesHeaderForm.ConsHistoryList = []
          }

          this.bShowSpinner = false;

      } );

  }

//////////////////////////////////////////////////////////////////////////////////////////////////
// FIN SECCIÓN DE CONEXIONES AL BACK
//////////////////////////////////////////////////////////////////////////////////////////////////

//////////////////////////////////////////////////////////////////////////////////////////////////
// SECCIÓN DE MÉTODOS CON EL FRONT
//////////////////////////////////////////////////////////////////////////////////////////////////

fn_habilitarPrice(  ){

  if( !this.isPrecioUnitarioEditable && this.salesDetailForm.precioUnitario > 0 ){

    this.servicesGServ.showDialog('¿Estás seguro?'
    , 'Quieres cambiar el precio del producto?'
    , '¿Desea continuar?'
    , 'Si', 'No')
    .afterClosed().subscribe({
      next: ( resp ) =>{

        if( resp ){

          var paramsMDL: any = {
            actionName: 'ventas_changePrice'
          }

          this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px')
          .afterClosed().subscribe({
            next: ( resp ) =>{

              if( resp ){

                this.isPrecioUnitarioEditable = true;

              }

            }

          });

        }

      }

     });

   }

}

fn_changeDescuentoEnPesos(  ){

  if( !this.dialogAbierto ){

    if( this.salesDetailForm.descuentoEnPesos > 0 ){
      this.dialogAbierto = true;
      this.servicesGServ.showDialog('¿Estás seguro?'
      , 'Quieres agregar un descuento de $' + this.salesDetailForm.descuentoEnPesos
      , '¿Desea continuar?'
      , 'Si', 'No')
      .afterClosed().subscribe({
        next: ( resp ) =>{

          this.dialogAbierto = false;

          if(!resp){

            this.salesDetailForm.descuentoEnPesos = '';

          }else{
            this.addSaleDetail();
          }

        }

      });

    }else{
      this.addSaleDetail();
    }

  }

}

fn_btnRePrinter( idPayment: any ){

  if( this.selectPrinter.idPrinter > 0 ){

    this.servicesGServ.showDialog('¿Estás seguro?'
    , 'Estás apunto de reimprimir este Pago'
    , '¿Desea continuar?'
    , 'Si', 'No')
    .afterClosed().subscribe({
      next: ( resp ) =>{

        if(resp){

          this.printTicketServ.printTicket("RePayment", this.idSale, this.selectPrinter.idPrinter, 1, 1, idPayment);

        }

      }

    });

  }

}

public nextInputFocus( idInput: any, milliseconds: number ) {
        setTimeout (() => {
          idInput.nativeElement.focus();
        }, milliseconds);
    }

    addSaleDetail(bTaller: boolean = false){

      if(this.ev_fnShowBtnAddSaleDetail()){

        if( this.salesHeaderForm.idSaleType != 5 && !bTaller){

          var totalCantidadAgregada = this.salesHeaderForm.saleDetail
          .filter((item: any) => item.idProduct === this.salesDetailForm.idProduct)
          .reduce((sum: any, item: any) => sum + item.cantidad, 0);

          if( ( this.salesDetailForm.catInventary - totalCantidadAgregada ) >= this.salesDetailForm.cantidad){

            //SACO EL PREIMPORTE
            var preImporte = this.salesDetailForm.precioUnitario * this.salesDetailForm.cantidad;

            //SACO EL DESCUENTO
            // CONVIERTO EN DECIMAL LE PORCENTAJE
            var porcentajeDescuento = ( this.salesDetailForm.descuento ? this.salesDetailForm.descuento : 0 ) / 100;
            var precioDescuento = porcentajeDescuento * this.salesDetailForm.precioUnitario;
            precioDescuento += this.salesDetailForm.descuentoEnPesos ? this.salesDetailForm.descuentoEnPesos : 0;
            precioDescuento = Math.floor( parseFloat( precioDescuento.toFixed(2) ) );

            var precio = this.salesDetailForm.precioUnitario - precioDescuento;

            var importe = precio * this.salesDetailForm.cantidad;

            // PISO DE COSTO + 30%: ningún producto con costo puede bajar
            // de costPlusPorcent (ya viene calculado de la BD).
            // El precio de lista gana sobre el piso: si el producto ya se
            // vende por debajo de su piso (costo mal capturado), su límite
            // es su propio precio, no el piso — así no se traba su venta
            // normal, solo se le impide recibir descuento.
            //
            // OJO: el techo debe ser precioCatalogo (el precio tal como
            // vino del producto), NUNCA precioUnitario. precioUnitario se
            // puede editar a mano con el botón "cambiar precio" (previa
            // autorización con código) — si se usara como techo, editarlo
            // a un valor bajo también bajaría el propio límite y la
            // validación se anularía a sí misma, dejando pasar precios por
            // debajo del piso sin ningún aviso.
            var precioMinimo = this.salesDetailForm.costPlusPorcent > 0
              ? ( this.salesDetailForm.precioCatalogo > 0
                  ? Math.min( this.salesDetailForm.costPlusPorcent, this.salesDetailForm.precioCatalogo )
                  : this.salesDetailForm.costPlusPorcent )
              : 0;

            // >= y no >: un producto vendido exactamente en su piso sí es
            // válido. La tolerancia de medio centavo absorbe el redondeo
            // binario del precio (ver numero.util.ts).
            if( precio >= ( precioMinimo - 0.005 ) ){

              this.sMensajePrecioMinimo = '';

              var saleDetail:any = {
                select: false,
                barCode: this.salesDetailForm.barCode,
                idProduct: this.salesDetailForm.idProduct,
                productDesc: this.salesDetailForm.productDesc,
                cantidad: this.salesDetailForm.cantidad,
                cost: this.salesDetailForm.cost,
                costPlusPorcent: this.salesDetailForm.costPlusPorcent,
                precioUnitario: this.salesDetailForm.precioUnitario,
                descuento: precioDescuento,
                precio: precio,
                importe: importe
              };

              this.salesHeaderForm.saleDetail.push(saleDetail);

              if(precioDescuento > 0)
              {
                this.interface.showDescuento = true;
              }

              //VOY SUMANDO LOS IMPORTES
              this.salesHeaderForm.total = this.salesHeaderForm.saleDetail.reduce((sum: any, x: any) => sum + x.importe, 0);
              this.salesHeaderForm.pendingAmount = this.salesHeaderForm.total;

              this.fnClearSalesDetailForm();

            }else{
              // Sin nombre del producto: ya está claro por contexto (es
              // la línea que se está capturando) y así el mensaje no se
              // hace tan largo. Además dice el número exacto, que el
              // "No se puede aplicar tanto descuento." nunca dijo.
              this.sMensajePrecioMinimo = 'No puede venderse en $' + precio.toFixed(2)
                + ', el precio mínimo permitido es $' + precioMinimo.toFixed(2) + '.';
            }


          }else{
              this.servicesGServ.showAlert('W', 'Alerta!', "Solo hay " + this.salesDetailForm.catInventary + " en existencia.", true);
          }

        }else{

          if(this.salesHeaderForm?.saleDetail?.length == 0)
          {

            var saleDetail:any = {
              select: false,
              barCode: 'SOBRE001',
              idProduct: 0,
              productDesc: this.salesDetailForm.description,
              cantidad: 1,
              cost: this.salesDetailForm.precioSobre,
              costPlusPorcent: 0,
              precioUnitario: this.salesDetailForm.precioSobre,
              descuento: 0,
              descuentoEnPesos: 0,
              precio: this.salesDetailForm.precioSobre,
              importe: this.salesDetailForm.precioSobre
            };

            this.salesHeaderForm.saleDetail.push(saleDetail);

            this.interface.showDescuento = false;

            //VOY SUMANDO LOS IMPORTES
            this.salesHeaderForm.total = this.salesHeaderForm.saleDetail.reduce((sum: any, x: any) => sum + x.importe, 0);
            this.salesHeaderForm.pendingAmount = this.salesHeaderForm.total;

            this.fnClearSalesDetailForm();

          }

        }

      }

    }

    fnClearSalesDetailForm(){
      this.sMensajePrecioMinimo = '';
      this.salesDetailForm.idProduct = 0;
      this.salesDetailForm.barCode = '';
      this.salesDetailForm.productDesc = '';
      this.salesDetailForm.cantidad = 1;
      this.salesDetailForm.precioUnitario = 0;
      this.salesDetailForm.precioCatalogo = 0;
      this.salesDetailForm.descuento = '';
      this.salesDetailForm.descuentoEnPesos = '';
      this.salesDetailForm.cost = 0;
      this.salesDetailForm.costPlusPorcent = 0;
      this.salesDetailForm.precio = 0;
      this.salesDetailForm.importe = 0;

      this.salesDetailForm.description = '';
      this.salesDetailForm.precioSobre = 0;

      this.nextInputFocus( this.cbxProductss , 0);

      this.isPrecioUnitarioEditable = false;
    }

  fn_ShowPayments(){
    if(this.event_fnAllOKSaleHeader() && this.selectCajas.idCaja > 0){

      let OParams: any = {
        idCaja: this.ODataP.selectCajas.idCaja,
        idCustomer: this.salesHeaderForm.idCustomer,
        idSale: this.salesHeaderForm.idSale,
        relationType: 'V',
        idSeller_idUser: this.salesHeaderForm.idSeller_idUser,
        idSaleType: this.dataStone.idSaleType,
        saleTypeDesc: this.salesHeaderForm.saleTypeDesc,
        total: this.salesHeaderForm.total,
        pendingAmount: this.salesHeaderForm.pendingAmount,

        selectCajas: this.ODataP.selectCajas
      }

        this.servicesGServ.showModalWithParams( PaymentsComponent, OParams, '1500px')
        .afterClosed().subscribe({
          next: ( resp ) =>{

            if( resp.length > 0 ){

              this.fn_NuevaVenta();

              this.fn_getSaleByID( resp );

            }
          }
      });

    }
  }

  bSaveSale: boolean = false;

  fn_ShowPaymentCreateSale( bShowPayment: boolean ){
    if( this.idSale.length == 0 && !this.bSaveSale){
      this.bSaveSale = true;

      this.servicesGServ.showDialog('¿Estás seguro?'
      , 'Está a punto de guardar la venta'
      , '¿Desea continuar?'
      , 'Si', 'No')
      .afterClosed().subscribe({
        next: ( resp ) =>{


          if(resp){

            if( this.salesHeaderForm.idCustomer == 11447937
              && this.salesHeaderForm.idSaleType == 4 ){

                var paramsMDL: any = {
                  actionName: 'ventas_CrearConsMartin'
                }

                this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px')
                .afterClosed().subscribe({
                  next: ( resp ) =>{

                    if( resp ){

                      this.bShowSpinner = true;

                      this.saleServ.CInsertSale( this.salesHeaderForm )
                        .subscribe({
                          next: (resp: ResponseDB_CRUD) => {

                            if( resp.status === 0 ){

                              if(!(this.idSale > 0))
                                //this.ev_PrintTicketEncuesta(resp.insertID);

                              this.idSale = resp.insertID;
                              this.salesHeaderForm.idSale = resp.insertID;

                              this.salesHeaderForm.pendingAmount = this.salesHeaderForm.total;
                              this.salesHeaderForm.pagado = 0;

                              // if( bShowPayment ){
                              //   this.fn_ShowPayments();
                              // }
                              // else{
                                this.ev_PrintTicket()
                              //}

                            }

                            this.servicesGServ.showAlertIA( resp );

                            this.bShowSpinner = false;

                            this.bSaveSale = false;

                          },
                          error: (ex) => {

                            this.servicesGServ.showSnakbar( ex.error.message );
                            this.bShowSpinner = false;
                            this.bSaveSale = false;

                          }
                        });

                    }
                    else{
                      this.bSaveSale = false;
                    }

                  }
                });

              }
              else{

                this.bShowSpinner = true;

                this.saleServ.CInsertSale( this.salesHeaderForm )
                  .subscribe({
                    next: (resp: ResponseDB_CRUD) => {

                      if( resp.status === 0 ){

                        if(!(this.idSale > 0))
                          //this.ev_PrintTicketEncuesta(resp.insertID);

                        this.idSale = resp.insertID;
                        this.salesHeaderForm.idSale = resp.insertID;

                        this.salesHeaderForm.pendingAmount = this.salesHeaderForm.total;
                        this.salesHeaderForm.pagado = 0;

                        // if( bShowPayment ){
                        //   this.fn_ShowPayments();
                        // }
                        // else{
                          this.ev_PrintTicket()
                        //}

                      }

                      this.servicesGServ.showAlertIA( resp );

                      this.bShowSpinner = false;

                      this.bSaveSale = false;

                    },
                    error: (ex) => {

                      this.servicesGServ.showSnakbar( ex.error.message );
                      this.bShowSpinner = false;
                      this.bSaveSale = false;

                    }
                  });

              }
          }
          else{
            this.bSaveSale = false;
          }

      }
    });

    }
  }

  showCustomerCat( id: number ){

    var OParamsIN: any = {
      id: id
    }

    this.servicesGServ.showModalWithParams( CustomerComponent, OParamsIN, '1500px')
    .afterClosed().subscribe({
      next: ( resp: any ) =>{

        if( resp.bOK ){

          this.salesHeaderForm.idCustomer = resp.id;
          this.salesHeaderForm.customerDesc = resp.name;
          this.salesHeaderForm.customerResp = '';

        }

      }
    });
  }

    fn_QuestionPayment(){

    if(this.ev_fnAllOKToSave()){

        this.servicesGServ.showDialog('¿Estás seguro?'
        , 'Está a punto de pagar'
        , '¿Desea continuar?'
        , 'Si', 'No')
        .afterClosed().subscribe({
          next: ( resp ) =>{

            if(resp){

              this.bShowSpinner = true;

              this.saleServ.CInsertSale( this.salesHeaderForm )
                .subscribe({
                  next: (resp: ResponseDB_CRUD) => {

                    if( resp.status === 0 ){

                      this.salesHeaderForm.idSale = resp.insertID;

                      this.salesHeaderForm.pendingAmount = this.salesHeaderForm.total;
                      this.salesHeaderForm.pagado = 0;
                      //this.dialogRef.close( this.data );
                    }

                    this.servicesGServ.showSnakbar(resp.message);
                    this.bShowSpinner = false;

                  },
                  error: (ex) => {

                    this.servicesGServ.showSnakbar( ex.error.message );
                    this.bShowSpinner = false;

                  }
                });

            }

        }
      });

    }

  }

  fn_CerrarMDL(){
    this.dialogRef.close( true );
  }

  fn_NuevaVenta(){
    this.idSale = '';
    this.salesHeaderForm.idSale = '';
    this.salesHeaderForm.idSeller_idUser = 0;
    this.salesHeaderForm.sellerDesc = '';
    this.salesHeaderForm.sellerResp = '';


    this.salesHeaderForm.idCustomer = 0;
    this.salesHeaderForm.customerDesc = '';
    this.salesHeaderForm.customerResp = '';
    this.salesHeaderForm.idSaleType = 0;
    this.salesHeaderForm.saleTypeDesc = '';
    this.salesHeaderForm.fechaEntrega = '';
    this.salesHeaderForm.total = 0;

    this.salesHeaderForm.pendingAmount = 0;
    this.salesHeaderForm.pagado = 0;

    this.salesHeaderForm.saleDetail = [];
    this.salesHeaderForm.paymentList = [];


    this.salesDetailForm.barCode = '';
    this.salesDetailForm.idProduct = 0;
    this.salesDetailForm.productDesc = '';
    this.salesDetailForm.catInventary = 0;
    this.salesDetailForm.cantidad = 1,
    this.salesDetailForm.precioUnitario = 0;
    this.salesDetailForm.precioCatalogo = 0;
    this.salesDetailForm.descuento = '';
    this.salesDetailForm.descuentoEnPesos = '';
    this.salesDetailForm.cost = 0;
    this.salesDetailForm.costPlusPorcent = 0;
    this.salesDetailForm.precio = 0;
    this.salesDetailForm.importe = 0;

    this.interface.showDescuento = false;

    this.dataStone.idSale = '';
    this.dataStone.idSeller_idUser = 0;
    this.dataStone.sellerDesc = '';
    this.dataStone.sellerResp = '';

    this.dataStone.idCustomer = 0;
    this.dataStone.customerDesc = '';
    this.dataStone.customerResp = '';
    this.dataStone.idSaleType = 0;
    this.dataStone.saleTypeDesc = '';
    this.dataStone.total = 0;
    this.dataStone.pendingAmount = 0;
    this.dataStone.pagado = 0;
  }

  fn_CrearVentaApartirDeConsignacion( idSaleType: number ){

    let productsSelect = this.salesHeaderForm.saleDetail.filter(function( item: any ) {
      return ( item.select == true
        && item.cantidad >= item.consCantidad
        && item.consCantidad > 0 )
    });

    if( productsSelect.length > 0 ){

      this.servicesGServ.showDialog('¿Estás seguro?'
      , 'Está a punto de crear una venta ' + ( idSaleType == 1 ? 'a Crédito' : idSaleType == 2 ? 'de Contado' : idSaleType == 3 ? 'de apartado' : '' )
      , '¿Desea continuar?'
      , 'Si', 'No')
      .afterClosed().subscribe({
        next: ( resp ) =>{

          if(resp){

            var paramsMDL: any = {
              actionName: ( idSaleType == 1 ? 'ventas_consVentaCredito' : idSaleType == 2 ? 'ventas_consVentaContado' : idSaleType == 3 ? 'ventas_consApartado' : '' )
            }

            this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px')
            .afterClosed().subscribe({
              next: ( resp ) =>{

                if( resp ){

                  let ODataHeader: any = {
                    idSaleOld: this.dataStone.idSale
                    , idSeller_idUser: this.dataStone.idSeller_idUser
                    , idCustomer: this.dataStone.idCustomer
                    , idSaleType: idSaleType

                    , saleDetail: productsSelect
                  }

                  this.bShowSpinner = true;

                  this.saleServ.CInsertSaleByConsignation( ODataHeader )
                  .subscribe({
                    next: (resp: any) => {

                      if( resp.status === 0 ){

                          this.fn_getSaleByID( this.idSale );

                          if(this.selectPrinter.idPrinter > 0){
                            this.printTicketServ.printTicket("Venta", resp.idSaleNew, this.selectPrinter.idPrinter, 1);
                          }

                      }

                      this.servicesGServ.showAlertIA( resp );
                      this.bShowSpinner = false;

                    },
                    error: (ex) => {

                      this.servicesGServ.showSnakbar( ex.error.message );
                      this.bShowSpinner = false;

                    }
                  });

                }

              }
            });

          }

        }
      });

    }else{
      this.servicesGServ.showAlert('W', 'Alerta!', "Selecciona almenos un producto de la lista.", false);
    }

  }


  fn_RegresarProductoDeConsignacion(){

    let productsSelect = this.salesHeaderForm.saleDetail.filter(function( item: any ) {
      return item.select == true
    });

    if( productsSelect.length > 0 ){

      this.servicesGServ.showDialog('¿Estás seguro?'
      , 'Está a punto de regresar ' + ( productsSelect.length > 1 ? 'los productos' : 'el producto' ) + ' al inventario'
      , '¿Desea continuar?'
      , 'Si', 'No')
      .afterClosed().subscribe({
        next: ( resp ) =>{

          if(resp){

            var paramsMDL: any = {
              actionName: 'ventas_consRegresarAInventario'
            }

            this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px')
            .afterClosed().subscribe({
              next: ( resp ) =>{

                if( resp ){

                  let ODataHeader: any = {
                    idSaleOld: this.dataStone.idSale
                    , idSeller_idUser: this.dataStone.idSeller_idUser

                    , saleDetail: productsSelect
                  }

                  this.bShowSpinner = true;

                  this.saleServ.CRegresarProductoDeConsignacion( ODataHeader )
                    .subscribe({
                      next: (resp: any) => {

                        if( resp.status === 0 ){

                          if( resp.bBorro == 1 ){
                            this.fn_CerrarMDL();
                          }else{
                            this.fn_getSaleByID( this.idSale );
                          }

                        }

                        this.servicesGServ.showAlertIA( resp );
                        this.bShowSpinner = false;

                      },
                      error: (ex) => {

                        this.servicesGServ.showSnakbar( ex.error.message );
                        this.bShowSpinner = false;

                      }
                    });

                }

              }
            });

          }

        }
      });

    }else{
      this.servicesGServ.showAlert('W', 'Alerta!', "Selecciona almenos un producto de la lista.", true);
    }

  }


//////////////////////////////////////////////////////////////////////////////////////////////////
// FIN SECCIÓN DE MÉTODOS CON EL FRONT
//////////////////////////////////////////////////////////////////////////////////////////////////

//////////////////////////////////////////////////////////////////////////////////////////////////
// SECCIÓN DE EVENTOS
//////////////////////////////////////////////////////////////////////////////////////////////////

onConsDescuentoChange(descuento: number, item: any) {

  // //SACO EL DESCUENTO
  // // CONVIERTO EN DECIMAL LE PORCENTAJE
  var porcentajeDescuento = descuento / 100;
  var precioDescuento = porcentajeDescuento * item.precioUnitario;

  var precio = item.precioUnitario - precioDescuento;

  if(precio < item.costPlusPorcent){
    this.servicesGServ.showAlert('W', 'Alerta!', "No se puede aplicar tanto descuento.", false);
    item.consDescuento = 0;
  }

}

ev_fnShowBtnAddSaleDetail(): boolean {
  let bOK = false;

  if(
    (
      ( this.salesHeaderForm.idSaleType == 5 || this.salesHeaderForm.idSaleType == 6 )

      && this.salesDetailForm.description.length > 0
      && this.salesDetailForm.precioSobre > 0
      && this.salesHeaderForm?.saleDetail?.length == 0
    )
    ||
    (
      this.salesHeaderForm.idSaleType != 5
      && this.salesDetailForm.idProduct > 0
      && this.salesDetailForm.barCode.length > 0
      && this.salesDetailForm.cantidad > 0
      && this.salesDetailForm.precioUnitario > 0
    )
    )
    {
      bOK = true;
    }

  return bOK;
}

ev_fnShowBtnGuardarSinAnticipo(): boolean {
  let bOK = false;

  if( this.salesHeaderForm.idSeller_idUser > 0
    && this.salesHeaderForm.idCustomer > 0
    && this.salesHeaderForm.idSaleType > 0
    && this.salesHeaderForm.saleDetail.length > 0
    )
    {
      bOK = true;
    }

  return bOK;
}

ev_fnShowBtnPagar(): boolean {
  let bOK = false;

  if( this.salesHeaderForm.idCustomer > 0
    && this.salesHeaderForm.saleDetail.length > 0
    && this.salesHeaderForm.idSaleType != 4
    && this.salesHeaderForm.idSaleType != 6
    )
    {
      bOK = true;
    }

  return bOK;
}

ev_fn_barCode_keyup_enter(event: any){
  if(event.keyCode == 13) { // PRESS ENTER

    if( this.salesDetailForm.barCode.length > 0){
      this.fn_getProductByBarCode();
    }
    // else if(this.salesHeaderForm.saleDetail.length > 0 && this.salesDetailForm.barCode.length == 0){
    //   this.fn_ShowPaymentCreateSale( this.salesHeaderForm.idSaleType != 3 && this.salesHeaderForm.idSaleType != 4 && this.selectCajas.idCaja > 0);
    // }

  }
}

ev_fn_cbxCantidad_keyup_enter(event: any){
  if(event.keyCode == 13) { // PRESS ENTER

    if( this.salesDetailForm.cantidad > 0 ){
      this.addSaleDetail();
    }

  }
}

ev_fn_cbxPrecio_keyup_enter(event: any){
  if(event.keyCode == 13) { // PRESS ENTER

    if( this.salesDetailForm.cantidad > 0 ){
      this.nextInputFocus( this.cbxDescuentoEnPorcentaje, 0);
    }

  }
}

ev_fn_cbxDescuentoEnPorcentaje_keyup_enter(event: any){
  if(event.keyCode == 13) { // PRESS ENTER

    if( this.salesDetailForm.cantidad > 0 ){
      this.nextInputFocus( this.cbxDescuentoEnPesos, 0);
    }

  }
}

event_fnAllOKSaleHeader(): boolean {
  let bOK = false;

  if( this.salesHeaderForm.idCustomer > 0 // QUE TENGA CLIENTE
    && this.salesHeaderForm.idSaleType > 0 // QUE TENGA CONDICION DE PAGO
    && this.salesHeaderForm.saleDetail.length > 0 // QUE SE HAYA AGREGADO UN PRODUCTO
    && this.salesHeaderForm.total > 0 // QUE EL TOTAL SEA MAYOR
    )
    {
      bOK = true;
    }

  return bOK;
}

event_fnClick_DeleteProductFromList( index: number ){
  this.salesHeaderForm.saleDetail.splice( index, 1);
  this.salesHeaderForm.total = this.salesHeaderForm.saleDetail.reduce((sum: any, x: any) => sum + x.importe, 0);
}

ev_fnAllOKToSave(): boolean {
  let bOK = false;

  if( this.salesHeaderForm.idCustomer > 0 // QUE TENGA CLIENTE
    && this.salesHeaderForm.idSaleType > 0 // QUE TENGA CONDICION DE PAGO
    && this.salesHeaderForm.saleDetail.length > 0 // QUE SE HAYA AGREGADO UN PRODUCTO
    && this.salesHeaderForm.total > 0 // QUE EL TOTAL SEA MAYOR
    )
    {
      bOK = true;
    }

  return bOK;
}

ev_showInterface(){

  if( this.salesHeaderForm.paymentList?.length > 0 ){
    this.interface.showReferencia = this.salesHeaderForm.paymentList.filter(function( item: any ) {
      return item.referencia?.length > 0
    }).length > 0;

    this.interface.showFxRate = this.salesHeaderForm.paymentList.filter(function( item: any ) {
      return item.fxRate > 0
    }).length > 0;
  }else{
    this.interface.showReferencia = false;
    this.interface.showFxRate = false;
  }

}

async ev_PrintTicket(){
  this.printTicketServ.printTicket("Venta", this.idSale, this.selectPrinter.idPrinter, 1);
}

async ev_PrintTicketEncuesta(idSale: any){
  //this.printTicketServ.printTicket("calification", idSale, this.selectPrinter.idPrinter, 1);
}

async ev_PrintTicketConsHistoryList(){
  this.printTicketServ.printTicket("ConsHistory", this.idSale, this.selectPrinter.idPrinter, 1);
}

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
    ( start, limit ) => this.customersServ.CCbxGetCustomersCombo( this.salesHeaderForm.customerDesc, this.idUserLogON, start, limit )
    , ( resp, bPrimera ) => {
        if( bPrimera ){
          this.salesHeaderForm.customerResp = resp.status === 0 ? '' : resp.message;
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
    this.oCbxCustomers.fn_buscar( this.salesHeaderForm.customerDesc );
  }

  readonly fn_txtCliente = fn_textoCombo( 'name' );

  cbxCustomers_SelectedOption( event: MatAutocompleteSelectedEvent, idInput: any ) {

    const ODataCbx: any = event.option.value;

    this.salesHeaderForm.idCustomer =  ODataCbx.idCustomer;
    this.salesHeaderForm.customerDesc = ODataCbx.name;

    this.nextInputFocus( this.cbxSaleTypeCBX, 500 );

  }

  cbxCustomers_Clear(){
    this.salesHeaderForm.idCustomer = 0;
    this.salesHeaderForm.customerDesc = '';
    this.salesHeaderForm.customerResp = '';
  }
  //--------------------------------------------------------------------------

  //--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE ÁREAS

  // Combo de productos con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxProducts = new ComboPaginado(
    ( start, limit ) => this.productsServ.CCbxGetProductsCombo( { iOption: 2, search: this.salesDetailForm.productDesc, start, limit } )
    , () => {}
    , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
  );

  // Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
  get cbxProducts(): any[] {
    return this.oCbxProducts.aItems;
  }
  set cbxProducts( aValor: any[] ) {
    if( !aValor || aValor.length === 0 ){
      this.oCbxProducts.fn_limpiar();
    }else{
      this.oCbxProducts.aItems = aValor;
    }
  }

  cbxProducts_Search() {
    this.oCbxProducts.fn_buscar( this.salesDetailForm.productDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla.
  cbxProducts_Search_Escribiendo() {
    this.oCbxProducts.fn_buscarDespues( this.salesDetailForm.productDesc );
  }

  readonly fn_txtProducto = fn_textoCombo( 'name' );

  // Existencia disponible en el combo de productos: el Back ya la manda
  // (catInventary). Redondeada, nunca cruda.
  fn_existenciaDesc( item: any ): string {
    const n = fn_redondear(item?.catInventary);
    return n > 0 ? `Disp. ${ n }` : 'Sin existencia';
  }

  fn_existenciaClase( item: any ): string {
    const n = fn_redondear(item?.catInventary);
    if (n <= 0) { return 'cero'; }
    if (n <= 2) { return 'poca'; }
    return 'ok';
  }

  cbxProducts_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    this.cbxProducts_Clear();

    const ODataCbx: any = event.option.value;

    this.salesDetailForm.idProduct = ODataCbx.idProduct;
    this.salesDetailForm.productDesc = ODataCbx.name;
    this.salesDetailForm.barCode = ODataCbx.barCode;

    this.salesDetailForm.cost = ODataCbx.cost;
    this.salesDetailForm.costPlusPorcent = parseFloat( ( ODataCbx.costPlusPorcent ).toFixed(2) );
    this.salesDetailForm.precioUnitario = ODataCbx.price;
    this.salesDetailForm.precioCatalogo = ODataCbx.price;
    this.salesDetailForm.catInventary = ODataCbx.catInventary;

    this.isPrecioUnitarioEditable = false;

    this.nextInputFocus( this.tbxCantidad, 100);

  }

  cbxProducts_Clear(){
    this.salesDetailForm.idProduct = 0;
    this.salesDetailForm.productDesc = '';
    this.salesDetailForm.barCode = '';
    this.salesDetailForm.precioUnitario = 0;
    this.salesDetailForm.precioCatalogo = 0;
    this.salesDetailForm.catInventary = 0;
    this.salesDetailForm.cost = 0;
    this.salesDetailForm.costPlusPorcent = 0;
  }
  //--------------------------------------------------------------------------

  //--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE ÁREAS

  // Combo de tipos de venta con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxSalesType = new ComboPaginado(
    ( start, limit ) => this.salesTypeServ.cbxGetSalesTypeComboSales( this.salesHeaderForm.saleTypeDesc, start, limit )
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
    this.oCbxSalesType.fn_buscar( this.salesHeaderForm.saleTypeDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla. Lo escrito ya no
  // es el tipo elegido, así que se suelta la selección (sin borrar el texto).
  // Al enfocar NO se limpia: Material regresa el foco al input justo después
  // de elegir con el mouse y eso borraba la selección recién hecha.
  cbxSalesType_Search_Escribiendo() {
    this.salesHeaderForm.idSaleType = 0;
    this.oCbxSalesType.fn_buscarDespues( this.salesHeaderForm.saleTypeDesc );
  }

  readonly fn_txtTipoVenta = fn_textoCombo( 'name' );

  cbxSalesType_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    this.cbxSalesType_Clear();

    const ODataCbx: any = event.option.value;

    this.salesHeaderForm.idSaleType = ODataCbx.id;
    this.salesHeaderForm.saleTypeDesc = ODataCbx.name;

    //alert(this.salesHeaderForm.idSaleType)

    if(this.salesHeaderForm.idSaleType == 5 || this.salesHeaderForm.idSaleType == 6){
      setTimeout (() => {

        this.salesHeaderForm.saleDetail = [];
        this.salesHeaderForm.total = 0;
        this.salesHeaderForm.pendingAmount = 0;

        var miInput = document.getElementById('tbxDescription');
        miInput?.focus();
      }, 500);
    }else{
      this.nextInputFocus( this.cbxProductss, 500);
    }

  }

  cbxSalesType_Clear(){
    this.salesHeaderForm.idSaleType = 0;
    this.salesHeaderForm.saleTypeDesc = '';
  }
  //--------------------------------------------------------------------------

  //--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE ÁREAS

  // Combo de vendedores con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxSellers = new ComboPaginado(
    ( start, limit ) => this.userServ.CCbxGetSellersCombo( this.salesHeaderForm.sellerDesc, this.idUserLogON, start, limit )
    , ( resp, bPrimera ) => {
        if( bPrimera ){
          this.salesHeaderForm.sellerResp = resp.status === 0 ? '' : resp.message;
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
    this.oCbxSellers.fn_buscar( this.salesHeaderForm.sellerDesc );
  }

  readonly fn_txtVendedor = fn_textoCombo( 'name' );

  cbxSellers_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    this.cbxSellers_Clear();

    const ODataCbx: any = event.option.value;

    this.salesHeaderForm.idSeller_idUser =  ODataCbx.idUser;
    this.salesHeaderForm.sellerDesc = ODataCbx.name;
    this.salesHeaderForm.sellerResp = '';

    this.nextInputFocus( this.cbxCustomerCBX, 500 );

  }

  cbxSellers_Clear(){
    this.salesHeaderForm.idSeller_idUser = 0;
    this.salesHeaderForm.sellerDesc = '';
    this.salesHeaderForm.sellerResp = '';
  }
  //--------------------------------------------------------------------------



//////////////////////////////////////////////////////////////////////////////////////////////////
// FIN SECCIÓN DE COMBOS
//////////////////////////////////////////////////////////////////////////////////////////////////

}
