import { Component, ElementRef, Inject, ViewChild } from '@angular/core';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { AuthService } from 'src/app/auth/services/auth.service';
import { ResponseGet } from 'src/app/interfaces/general.interfaces';
import { ResponseDB_CRUD } from 'src/app/protected/interfaces/global.interfaces';
import { FormapagoService } from 'src/app/protected/services/formapago.service';
import { PrintTicketService } from 'src/app/protected/services/print-ticket.service';
import { SalesService } from 'src/app/protected/services/sales.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { ComboPaginado } from 'src/app/protected/utils/combo-paginado';
import { fn_textoCombo } from 'src/app/protected/utils/combo-texto.util';

@Component({
  selector: 'app-payments',
  templateUrl: './payments.component.html',
  styleUrls: ['../nsale/nsale.component.css', './payments.component.css']
})
export class PaymentsComponent {

//////////////////////////////////////////////////////////////////////////////////////////////////
// SECCIÓN DE VARIABLES
//////////////////////////////////////////////////////////////////////////////////////////////////

  bShowSpinner: boolean = false;
  bPago: boolean = false;

  @ViewChild('cbxFormasPagoC') cbxFormasPagoC!: ElementRef;
  @ViewChild('tbxPaga') tbxPaga!: ElementRef;
  @ViewChild('tbxPagaCon') tbxPagaCon!: ElementRef;
  @ViewChild('tbxReferencia') tbxReferencia!: ElementRef;
  @ViewChild('tbxCambio') tbxCambio!: ElementRef;
  @ViewChild('btnSaveSale') btnSaveSale!: ElementRef;

  pendingAmount: number = 0;
  saldoACubrir: number = 0;

  // Aviso que se pinta debajo del input de "Paga" (sustituye a la
  // alerta modal, que obligaba a cerrar una ventana en cada intento).
  sMensajePaga: string = '';
  showPending: boolean = false;
  idSale: any = 0;
  idTaller: number = 0;

  paymentList: any = [];

  paymentForm: any = {

    idCaja: 0,
    idCustomer: 0,

    idFormaPago: 0,
    formaPagoDesc: '',
    needRef: 0,
    needFxRate: 0,
    idFxRate: 0,
    fxRate: 0,
    electronicMoneySum: 0,

    paga: 0,
    pagaF: 0,

    pagaCon: 0,
    cambio: 0,

    referencia: ''

  };

  interface: any = {
    showReferencia: false,
    showFxRate: false
  }

  selectCajas: any = {
    idSucursal: 0,
    idCaja: 0,
    cajaDesc: '',
    impresoraName: ''
  }

//////////////////////////////////////////////////////////////////////////////////////////////////
// FIN SECCIÓN DE VARIABLES
//////////////////////////////////////////////////////////////////////////////////////////////////

constructor(
  private dialogRef: MatDialogRef<PaymentsComponent>
  ,@Inject(MAT_DIALOG_DATA) public ODataP: any

  , private servicesGServ: ServicesGService
  , private authServ: AuthService

  , private salesServ: SalesService

  ,private formaPagoServ: FormapagoService
  , private printTicketServ: PrintTicketService
) { }

ngOnInit(): void {

  console.log( this.ODataP )

  this.paymentList = [];

  this.idSale = this.ODataP.idSale;
  this.idTaller = this.ODataP.idTaller || 0;

  this.paymentForm.idCaja = this.ODataP.idCaja;
  this.paymentForm.idCustomer = this.ODataP.idCustomer;

  if(this.ODataP.pendingAmount > 0){

    this.ODataP.pendingAmount = parseFloat( this.ODataP.pendingAmount.toFixed(2) );

    this.pendingAmount = this.ODataP.pendingAmount;
    this.saldoACubrir = this.ODataP.pendingAmount;
    this.showPending = true;
  }

  setTimeout (() => {
    this.cbxFormasPagoC.nativeElement.focus();
  }, 1000);

  this.selectCajas = this.ODataP.selectCajas;

}

//////////////////////////////////////////////////////////////////////////////////////////////////
// SECCIÓN DE CONEXIONES AL BACK
//////////////////////////////////////////////////////////////////////////////////////////////////

async fn_savePayment() {

  if( this.ODataP.idSaleType != 2
    ||
    this.pendingAmount == 0 ){
      if(!this.bPago){
        this.bPago = true;

        this.servicesGServ.showDialog('¿Estás seguro?'
        , 'Está a punto de guardar el pago'
        , '¿Desea continuar?'
        , 'Si', 'No')
        .afterClosed().subscribe({
          next: async( resp ) =>{
            if(resp){

              this.bPago = false;

              this.bShowSpinner = true;

              this.salesServ.CInsertPayments( this.paymentList, this.paymentForm.idCaja, this.paymentForm.idCustomer )
                .subscribe({
                  next: async (resp: ResponseDB_CRUD) => {

                    if( resp.status === 0 ){

                      var sumCambio = this.paymentList.reduce((sum: any, x: any) => sum + x.cambio, 0);
                      if(this.idTaller > 0){
                        this.printTicketServ.printTicketTallerPago("Payments", this.idTaller, this.selectCajas.idPrinter, 1, this.paymentList.length, '', sumCambio);
                      }else{
                        this.printTicketServ.printTicket("Payments", this.idSale, this.selectCajas.idPrinter, 1, this.paymentList.length, '', sumCambio);
                      }
                      console.log(this.idSale)
                      this.dialogRef.close( this.idSale );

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
              this.bPago = false;
              if(this.pendingAmount > 0){
                setTimeout (() => {
                  this.cbxFormasPagoC.nativeElement.focus();
                }, 200);
              }
            }
          }
        });
      }
    }else{
      setTimeout (() => {
        this.cbxFormasPagoC.nativeElement.focus();
      }, 200);
    }
}

//////////////////////////////////////////////////////////////////////////////////////////////////
// FIN SECCIÓN DE CONEXIONES AL BACK
//////////////////////////////////////////////////////////////////////////////////////////////////

//////////////////////////////////////////////////////////////////////////////////////////////////
// SECCIÓN DE MÉTODOS CON EL FRONT
//////////////////////////////////////////////////////////////////////////////////////////////////

saveAndPrint(){
  //this.fn_saveSale();
}

close(){
  this.dialogRef.close();
}

public inputFocus(idInput: any) {
  if(idInput != null) { // PRESS ENTER
    idInput.focus();
  }
}

addPayment(){

  // El pago quedó registrado: el aviso ya no aplica.
  this.sMensajePaga = '';

  var Payment: any = {
    idRelation: this.ODataP.idSale,
    relationType: this.ODataP.relationType,
    idSeller_idUser: this.ODataP.idSeller_idUser,

    idFormaPago: this.paymentForm.idFormaPago,
    formaPagoDesc: this.paymentForm.formaPagoDesc,
    paga: this.paymentForm.paga,
    pagaF: this.paymentForm.pagaF,
    referencia: this.paymentForm.referencia,
    description: 'Pago',
    idFxRate: this.paymentForm.idFxRate,
    fxRate: this.paymentForm.fxRate,
    cambio: this.paymentForm.cambio
  }

  this.paymentList.push(Payment);

  this.ev_showInterface();

}


fn_CerrarMDL(){
  this.dialogRef.close( this.ODataP.idSale );
}

public nextInputFocus( idInput: any, milliseconds: number ) {
  setTimeout (() => {
    idInput.nativeElement.focus();
  }, milliseconds);
}

//////////////////////////////////////////////////////////////////////////////////////////////////
// FIN SECCIÓN DE MÉTODOS CON EL FRONT
//////////////////////////////////////////////////////////////////////////////////////////////////

//////////////////////////////////////////////////////////////////////////////////////////////////
// SECCIÓN DE EVENTOS
//////////////////////////////////////////////////////////////////////////////////////////////////

// Los inputs de Paga y Paga con son de texto (para poder capturar
// "105.50" tal cual, sin arrancar desde los centavos), así que ngModel
// entrega STRING. Hay que volverlos número antes de compararlos: con
// strings, "9" >= "100" daría verdadero y dejaría pasar un pago menor
// al que se debe cubrir.
fn_toNumber( x: any ): number {
  const n = parseFloat( x );
  return isNaN( n ) ? 0 : n;
}

event_fn_Paga( event: any ){

  // Aviso en línea (debajo del input) en lugar de una alerta modal: el
  // cajero lo ve mientras teclea, sin tener que cerrar una ventana.
  // Se evalúa en cada tecla, pero SOLO se lee el valor — no se escribe
  // el modelo, o se borraría el punto decimal al capturarlo.
  const nPagaEnCaptura = this.fn_toNumber( this.paymentForm.paga );

  this.sMensajePaga = nPagaEnCaptura > this.pendingAmount
    ? 'Saldas con $' + this.pendingAmount.toFixed(2)
    : '';

  if(event.keyCode == 13) { // PRESS ENTER

    // Se normaliza AQUÍ y no al inicio del handler: este método corre en
    // cada tecla, y convertir a número mientras se escribe borraría el
    // punto decimal (parseFloat("91.") es 91, y el input se repintaría
    // como "91" justo al teclear el punto).
    this.paymentForm.paga = this.fn_toNumber( this.paymentForm.paga );

    if(
      this.paymentForm.paga > 0
      && this.pendingAmount > 0
      && this.paymentForm.paga <= this.pendingAmount ){


      /// SI ES PAGO EN EFECTIVO
      if( this.paymentForm.idFormaPago == 1 || this.paymentForm.idFormaPago == 3 ){
        this.tbxPagaCon.nativeElement.focus();

      }else if( this.paymentForm.needRef == 1 ){
        this.tbxReferencia.nativeElement.focus();

      }else if( this.paymentForm.idFormaPago == 5 ){

        if( this.ev_getSumElectronicCurrency() >= this.paymentForm.paga ){

          this.pendingAmount -= this.paymentForm.paga;
          this.pendingAmount = parseFloat( this.pendingAmount.toFixed(2) );

          this.addPayment();

          this.paymentForm.idFormaPago = 0;
          this.paymentForm.formaPagoDesc = '';
          this.paymentForm.needRef = 0;
          this.paymentForm.needFxRate = 0;
          this.paymentForm.idFxRate = 0;
          this.paymentForm.fxRate = 0;
          this.paymentForm.electronicMoneySum = 0;

          this.paymentForm.paga = 0;
          this.paymentForm.pagaF = 0;

          this.paymentForm.pagaCon = 0;
          this.paymentForm.cambio = 0;

          this.paymentForm.referencia = '';

          //this.cbxFormasPagoC.nativeElement.focus();

          this.fn_savePayment();

        }else{
          this.servicesGServ.showAlert('W', 'Alerta!', "Solo tienes " + ( this.ev_getSumElectronicCurrency() ) + " de dinero electrónico", true);
        }

      }


    }
    else{
      // Mismo aviso en línea: no se abre alerta modal.
      this.sMensajePaga = this.paymentForm.paga <= 0
        ? 'Indica cuánto paga'
        : 'Saldas con $' + this.pendingAmount.toFixed(2);
    }

  }

}

event_fn_PagaCon_GetCambio( event: any ){

  if(event.keyCode == 13) { // PRESS ENTER

    // Igual que en event_fn_Paga: normalizar solo al confirmar, para no
    // borrar el punto decimal mientras se escribe.
    this.paymentForm.paga = this.fn_toNumber( this.paymentForm.paga );
    this.paymentForm.pagaCon = this.fn_toNumber( this.paymentForm.pagaCon );

    if( this.paymentForm.needFxRate && this.paymentForm.pagaCon > 0 && this.paymentForm.paga > 0){
      this.paymentForm.pagaF = this.paymentForm.pagaCon;
      this.paymentForm.pagaCon = this.paymentForm.pagaCon * this.paymentForm.fxRate;
    }

    if( this.paymentForm.paga > 0 && this.paymentForm.pagaCon >= this.paymentForm.paga && this.paymentForm.paga <= this.pendingAmount ){
      this.paymentForm.cambio = this.paymentForm.pagaCon - this.paymentForm.paga;

      this.pendingAmount -= this.paymentForm.paga;
      this.pendingAmount = parseFloat( this.pendingAmount.toFixed(2) );


      this.addPayment();

      this.paymentForm.paga = 0;
      this.paymentForm.pagaCon = 0;

      this.tbxCambio.nativeElement.focus();
    }else{
      this.servicesGServ.showAlert('W', 'Alerta!',
      !( this.paymentForm.pagaCon >= this.paymentForm.paga ) ? "No está cubriendo el monto a pagar: " + this.paymentForm.paga :
        this.paymentForm.paga == 0 ? "Debe indicar cuanto paga" :
        this.paymentForm.paga > this.pendingAmount ? "Saldas con " + this.pendingAmount : "", true);
    }

  }

}

event_fn_Referencia( event: any ){

  if(event.keyCode == 13) { // PRESS ENTER

    this.paymentForm.paga = this.fn_toNumber( this.paymentForm.paga );

    /// SI ES PAGO EN EFECTIVO
    if( this.paymentForm.referencia != '' ){

      if( this.paymentForm.idFormaPago > 0 && this.paymentForm.paga > 0 && this.paymentForm.paga <= this.pendingAmount ){

        this.pendingAmount -= this.paymentForm.paga;
        this.pendingAmount = parseFloat( this.pendingAmount.toFixed(2) );

        this.addPayment();

        this.paymentForm.idFormaPago = 0;
        this.paymentForm.formaPagoDesc = '';
        this.paymentForm.needRef = 0;
        this.paymentForm.needFxRate = 0;
        this.paymentForm.idFxRate = 0;
        this.paymentForm.fxRate = 0;
        this.paymentForm.electronicMoneySum = 0;

        this.paymentForm.paga = 0;
        this.paymentForm.pagaF = 0;

        this.paymentForm.pagaCon = 0;
        this.paymentForm.cambio = 0;

        this.paymentForm.referencia = '';

        // if(this.pendingAmount > 0){
        //   setTimeout (() => {
        //     this.cbxFormasPagoCBX.nativeElement.focus();
        //   }, 500);
        // }else{
        //     this.fn_savePayment()
        // }

        this.fn_savePayment();

      }
      else{
        this.servicesGServ.showAlert('W', 'Alerta!',
        this.paymentForm.idFormaPago == 0 ? "Selecciona forma de pago" :
        this.paymentForm.paga == 0 ? "Debe indicar cuanto paga" :
        this.paymentForm.paga > this.pendingAmount ? "Saldas con " + this.pendingAmount : "", true);
      }

    }

  }

}

event_fn_Cambio( event: any ){

  if(event.keyCode == 13) { // PRESS ENTER

      this.paymentForm.idFormaPago = 0;
      this.paymentForm.formaPagoDesc = '';
      this.paymentForm.needRef = 0;
      this.paymentForm.needFxRate = 0;
      this.paymentForm.idFxRate = 0;
      this.paymentForm.fxRate = 0;
      this.paymentForm.electronicMoneySum = 0;

      this.paymentForm.paga = 0;
      this.paymentForm.pagaF = 0;

      this.paymentForm.pagaCon = 0;
      this.paymentForm.cambio = 0;

      this.paymentForm.referencia = '';

      // if(this.pendingAmount > 0){
      //   setTimeout (() => {
      //     this.cbxFormasPagoCBX.nativeElement.focus();
      //   }, 500);
      // }else{
      //   this.fn_savePayment()
      // }

      this.fn_savePayment()



  }

}



event_fnClick_DeleteSalesPaymentFromList( index: number ){

  this.paymentList.splice( index, 1 );

  var acumulado = this.paymentList.reduce((sum: any, x: any) => sum + x.paga, 0);

  this.pendingAmount = this.saldoACubrir - acumulado;
  this.pendingAmount = parseFloat( this.pendingAmount.toFixed(2) );
}

ev_showInterface(){

  this.interface.showReferencia = this.paymentList.filter(function( item: any ) {
    return item.referencia.length > 0
  }).length > 0;

  this.interface.showFxRate = this.paymentList.filter(function( item: any ) {
    return item.idFxRate > 0
  }).length > 0;

}

ev_getSumElectronicCurrency(){
  var sumElectronicCurrency: number = 0;

  var electronicCurrencyList = this.paymentList.filter(function( item: any ) {
    return item.idFormaPago == 5
  });

  sumElectronicCurrency = electronicCurrencyList.reduce((sum: any, x: any) => sum + x.paga, 0);

  return this.paymentForm.electronicMoneySum - sumElectronicCurrency;
}





//////////////////////////////////////////////////////////////////////////////////////////////////
// FIN SECCIÓN DE EVENTOS
//////////////////////////////////////////////////////////////////////////////////////////////////

//////////////////////////////////////////////////////////////////////////////////////////////////
// SECCIÓN DE COMBOS
//////////////////////////////////////////////////////////////////////////////////////////////////


//--------------------------------------------------------------------------
// MÉTODOS PARA COMBO DE ÁREAS

// Combo de formas de pago con scroll infinito (de 10 en 10, tope de 100) y
// pie con página y total (regla de combos, analisis/046).
readonly oCbxFormasPago = new ComboPaginado(
  ( start, limit ) => this.formaPagoServ.CCbxGetFormaPagoCombo( this.paymentForm.formaPagoDesc, this.paymentForm.idCustomer, start, limit )
  , () => {}
  , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
);

// Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
get cbxFormasPago(): any[] {
  return this.oCbxFormasPago.aItems;
}
set cbxFormasPago( aValor: any[] ) {
  if( !aValor || aValor.length === 0 ){
    this.oCbxFormasPago.fn_limpiar();
  }else{
    this.oCbxFormasPago.aItems = aValor;
  }
}

cbxFormasPago_Search() {
  this.oCbxFormasPago.fn_buscar( this.paymentForm.formaPagoDesc );
}

// Al escribir: espera 500 ms después de la última tecla.
cbxFormasPago_Search_Escribiendo() {
  this.oCbxFormasPago.fn_buscarDespues( this.paymentForm.formaPagoDesc );
}

readonly fn_txtFormaPago = fn_textoCombo( 'name' );

cbxFormasPago_SelectedOption( event: MatAutocompleteSelectedEvent ) {

  if(!event.option.value){
    return;
  }

  const ODataCbx: any = event.option.value;

  this.paymentForm.idFormaPago = ODataCbx.id;
  this.paymentForm.formaPagoDesc = ODataCbx.name;
  this.paymentForm.needRef = ODataCbx.needRef;
  this.paymentForm.needFxRate = ODataCbx.needFxRate;
  this.paymentForm.idFxRate = ODataCbx.idFxRate;
  this.paymentForm.fxRate = ODataCbx.fxRate;
  this.paymentForm.electronicMoneySum = ODataCbx.electronicMoneySum;

  // Al escoger la forma de pago, precargar "Paga" con el saldo que
  // falta por cubrir: el caso normal es que el cliente pague justo eso,
  // así el cajero solo da ENTER. El texto se deja seleccionado (ver el
  // (focus) del input) para que teclear otro importe lo reemplace sin
  // tener que borrar.
  this.paymentForm.paga = this.pendingAmount;

  // En efectivo, "Paga con" suele ser también el saldo (paga justo) o
  // más si va a recibir cambio. Se precarga igual para que el flujo sea
  // ENTER, ENTER cuando paga exacto.
  if( this.paymentForm.idFormaPago == 1 ){
    this.paymentForm.pagaCon = this.pendingAmount;
  }

    setTimeout (() => {
      this.tbxPaga.nativeElement.focus();
    }, 500);

}

// Selecciona el contenido del input al recibir el foco, para que el
// cajero pueda dejar el importe con ENTER o teclear otro encima sin
// borrar primero. El setTimeout deja que el navegador termine de
// colocar el cursor antes de seleccionar; si no, la selección se
// deshace sola.
event_fn_SeleccionarTexto( event: any ){

  const oInput = event?.target;

  if( !oInput ) return;

  setTimeout(() => {
    oInput.select();
  }, 0);

}

cbxFormasPago_Clear(){
  this.sMensajePaga = '';
  this.paymentForm.idFormaPago = 0;
  this.paymentForm.formaPagoDesc = '';
  this.paymentForm.needRef = 0;
  this.paymentForm.needFxRate = 0;
  this.paymentForm.idFxRate = 0;
  this.paymentForm.fxRate = 0;

  this.paymentForm.paga = 0;
  this.paymentForm.pagaF = 0;
  this.paymentForm.pagaCon = 0;
  this.paymentForm.cambio = 0;
  this.paymentForm.referencia = '';
}
//--------------------------------------------------------------------------

//////////////////////////////////////////////////////////////////////////////////////////////////
// FIN SECCIÓN DE COMBOS
//////////////////////////////////////////////////////////////////////////////////////////////////
}
