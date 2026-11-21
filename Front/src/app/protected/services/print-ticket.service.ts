import { Injectable } from '@angular/core';
import { SucursalesService } from './sucursales.service';
import { Observable, async } from 'rxjs';
import { SalesService } from './sales.service';
import { CustomersService } from './customers.service';
import { ResponseGet } from '../interfaces/global.interfaces';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { HttpClient } from '@angular/common/http';
import { environment } from 'src/environments/environment';
import { CajasService } from './cajas.service';
import { PrintersService } from './printers.service';
import { ProductsService } from './products.service';

@Injectable({
  providedIn: 'root'
})
export class PrintTicketService {

  _api: string = 'http://localhost/printT/Print';


  constructor(
    private http: HttpClient
    , private sucursalesServ: SucursalesService
    , private salesServ: SalesService
    , private customersServ: CustomersService
    , private servicesG: ServicesGService
    , private cajasServ: CajasService
    , private printersServ: PrintersService
    , private productsServ: ProductsService
  ) { }

  async printTicket( type: string, idRelation: any, idPrinter: number, iCopy: number, iPayments: number = 0, idPayment: any = '', sumCambio: number = 0 ): Promise<any> {

    var bOK = false;
    var sBarCode = '';

    let USDollar = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    });

    var oLinesP: any = [];

    if(type == "Venta"){

      const sale = await this.salesServ.CGetSaleByIDPromise( idRelation );

      console.log(sale);

      // CONSTRUYO EL HEADER
      const HeaderSuc = await this.sucursalesServ.CGetPrintTicketSuc( sale.data.idSucursal, "Header");

      var oLines: any = [];

      oLines = [];
      var oLine: any = { bImage: true, base64Image: await this.fn_logoBase64(), iHeight: this.iHeightLogo, ticketWidth: this.ticketWidth }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      // oLines = [];
      // var oLine: any = { aling: "Left", size: 7, text: "ABCDEFGHIJKLMNOPQRSTUVWXYZABCDEFGHIJKLMNO" }
      // oLines.push( oLine );
      // oLinesP.push( { oLines: oLines } );

      // oLines = [];
      // var oLine: any = { aling: "Left", size: 7, text: "abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcd" }
      // oLines.push( oLine );
      // oLinesP.push( { oLines: oLines } );

      // oLines = [];
      // var oLine: any = { aling: "Left", size: 7, text: "12345678901234567890123456789012345678901234567890" }
      // oLines.push( oLine );
      // oLinesP.push( { oLines: oLines } );

      // oLines = [];
      // var oLine: any = { bImage: true  }
      // oLines.push( oLine );
      // oLinesP.push( { oLines: oLines } );


      oLines = [];
      var oLine: any = { aling: "Center", size: 15, text: "NOTA: " + sale.data.saleTypeDesc }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Center", size: 15, text: "Folio: #" + sale.data.idSale }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      if( sale.data.fechaEntrega ){
        oLines = [];
        var oLine: any = { aling: "Center", size: 15, text: "Fecha de entrega: " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 15, text: sale.data.fechaEntrega }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );
      }

      if( sale.data.statusSobreDesc == 'Entregado' ){

        oLines = [];
        var oLine: any = { aling: "Center", size: 15, text: "ENTREGADO" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );
      }

      if(sale.data.active == 0){

        oLines = [];
        var oLine: any = { aling: "Center", size: 20, text: "CANCELADA" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );
      }

      oLines = [];
      var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      for(var i = 0; i < HeaderSuc.length; i++){

        oLines = [];

        var oLine: any = {
          aling: HeaderSuc[i].aling
          , size: HeaderSuc[i].size
          , text: HeaderSuc[i].text
        }

        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );
      }

      // AGREGO LA INFORMACIÓN DEL CLIENTE
      const OCustomerData = await this.customersServ.CGetCustomerByIDPromise( sale.data.idCustomer );

      if( OCustomerData != null ){

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "CLIENTE: " + OCustomerData.lastName + " " + OCustomerData.name }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "DIRECCIÓN: " + OCustomerData.address }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "TELEFONO: " + OCustomerData.tel }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );
      }

      // AGREGO LA INFORMACIÓN DELA OPERACIÓN
      if( sale != null ){

        oLines = [];
        var oLine: any = { aling: "Center", size: 7, text: "OPERACIÓN: Venta de " + sale.data.saleTypeDesc }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "Folio: #" + sale.data.idSale }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "FECHA: " + sale.data.createDateString }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "ATENDIÓ: " + sale.data.sellerDesc }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

      }

      if( sale.data.idSaleType == 5 ){

        oLines = [];
        var oLine: any = { aling: "Left", size: 5, style: "Bold", text: "DESCRIPCIÓN", iWith: 100 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        for(var i = 0; i < sale.dataDetail.length; i++){

          var ODataDetail = sale.dataDetail[i];

          oLines = [];
          var oLine: any = { aling: "Left", size: 7, text: ODataDetail.productDesc, iWith: 100 }
          oLines.push( oLine );
          oLinesP.push( { oLines: oLines } );

        }

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

      }else{

        oLines = [];
        var oLine: any = { aling: "Left", size: 5, style: "Bold", text: "DESCRIPCIÓN", iWith: 42 }
        oLines.push( oLine );
        var oLine: any = { aling: "Center", size: 5, style: "Bold", text: "CAN", iWith: 8 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 5, style: "Bold", text: "PRECIO", iWith: 25 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 5, style: "Bold", text: "IMPORTE", iWith: 25 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        for(var i = 0; i < sale.dataDetail.length; i++){

          var ODataDetail = sale.dataDetail[i];

          oLines = [];
          var oLine: any = { aling: "Left", size: 7, text: ODataDetail.barCode + '-' + ODataDetail.productDesc, iWith: 42 }
          oLines.push( oLine );
          var oLine: any = { aling: "Center", size: 7, text: ODataDetail.cantidad, iWith: 8 }
          oLines.push( oLine );
          var oLine: any = { aling: "Right", size: 7, text: USDollar.format( ODataDetail.precio ), iWith: 25 }
          oLines.push( oLine );
          var oLine: any = { aling: "Right", size: 7, text: USDollar.format( ODataDetail.importe ), iWith: 25 }
          oLines.push( oLine );
          oLinesP.push( { oLines: oLines } );

        }

      }

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Right", size: 7, style: "Bold", text: "SUBTOTAL:", iWith: 75 }
      oLines.push( oLine );
      var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( sale.data.saleTotal ), iWith: 25 }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Right", size: 7, style: "Bold", text: "IVA:", iWith: 75 }
      oLines.push( oLine );
      var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( 0 ), iWith: 25 }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Right", size: 7, style: "Bold", text: "TOTAL:", iWith: 75 }
      oLines.push( oLine );
      var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( sale.data.saleTotal ), iWith: 25 }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      //SI ES DE CONSIGNACIÓN, DEBE FIRMAR EL CLIENTE
      if(sale.data.idSaleType == 4 || sale.data.idSaleType == 1){

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 7, text: "---------------------------------------------------- " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 7, text: "CLIENTE: " + OCustomerData.lastName + " " + OCustomerData.name }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

      }

      if( sale.data.idSaleType == 6 ){

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 7, text: "EL PRECIO Y LAS CONDICIONES PUEDEN VARIAR SI SE PRESENTAN CAMBIOS EN LAS CARACTERÍSTICAS DEL PRODUCTO O SERVICIO EN UN PLAZO DE 7 DÍAS, O EN FUNCIÓN DE LA DISPONIBILIDAD. POR FAVOR, CONFIRME LA DISPONIBILIDAD Y PRECIO ANTES DE REALIZAR SU PEDIDO." }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 7, text: "CONSERVE SU TICKET PARA ACLARACIONES" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

      }else{

        // CONSTRUYO EL FOOTER
        const FooterSuc = await this.sucursalesServ.CGetPrintTicketSuc( sale.data.idSucursal, "footer");

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        for(var i = 0; i < FooterSuc.length; i++){

          oLines = [];

          var oLine: any = {
            aling: FooterSuc[i].aling
            , size: FooterSuc[i].size
            , text: FooterSuc[i].text
          }

          oLines.push( oLine );
          oLinesP.push( { oLines: oLines } );
        }

      }

    }
    else if(type == "Payments" || type == "RePayment"){

      var sale = await this.salesServ.CGetSaleByIDPromise( idRelation );

      console.log(sale);

      // CONSTRUYO EL HEADER
      const HeaderSuc = await this.sucursalesServ.CGetPrintTicketSuc( sale.data.idSucursal, "Header");

      var oLines: any = [];

      oLines = [];
      var oLine: any = { bImage: true, base64Image: await this.fn_logoBase64(), iHeight: this.iHeightLogo, ticketWidth: this.ticketWidth }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Center", size: 20, text: "PAGO" }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      // Renglón en blanco: el agente de impresión avanza con un alto
      // FIJO y "PAGO", que va en 20, se monta sobre lo que siga.
      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      // Folio al que se le está pagando: sin esto el papel del pago no
      // dice de qué venta es.
      oLines = [];
      var oLine: any = { aling: "Center", size: 15, text: "Folio: #" + sale.data.idSale }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      for(var i = 0; i < HeaderSuc.length; i++){

        oLines = [];

        var oLine: any = {
          aling: HeaderSuc[i].aling
          , size: HeaderSuc[i].size
          , text: HeaderSuc[i].text
        }

        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );
      }

      // AGREGO LA INFORMACIÓN DEL CLIENTE
      const OCustomerData = await this.customersServ.CGetCustomerByIDPromise( sale.data.idCustomer );

      if( OCustomerData != null ){

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "CLIENTE: " + OCustomerData.lastName + " " + OCustomerData.name }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "DIRECCIÓN: " + OCustomerData.address }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "TELEFONO: " + OCustomerData.tel }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );
      }

      // AGREGO LA INFORMACIÓN DELA OPERACIÓN
      if( sale != null ){

        oLines = [];
        var oLine: any = { aling: "Center", size: 7, text: "OPERACIÓN: "
        + ( sale.data.idSaleType == "1" ? "Abono al crédito #" : sale.data.idSaleType == "2" ? "Pago de la venta #" : sale.data.idSaleType == "3" ? "Abono al apartado #" : "Pago al #" ) +  sale.data.idSale }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "FECHA: " + sale.dataPayments[0].createDateString }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "ATENDIÓ: " + sale.data.sellerDesc }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

      }

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 5, style: "Bold", text: "# PAGO", iWith: 25 }
      oLines.push( oLine );
      var oLine: any = { aling: "Center", size: 5, style: "Bold", text: "FORMA DE PAGO", iWith: 45 }
      oLines.push( oLine );
      var oLine: any = { aling: "Right", size: 5, style: "Bold", text: "PAGO", iWith: 30 }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      var dataPayments = [];

      if(type == "RePayment"){
        dataPayments = sale.dataPayments.filter( ( item: any ) => item.idPayment === idPayment);
      }
      else{
        dataPayments = sale.dataPayments;
      }

      for(var i = 0; i < iPayments; i++){

        oLines = [];
        var oLine: any = { aling: "Center", size: 7, text: dataPayments[i].idPayment, iWith: 20 }
        oLines.push( oLine );
        var oLine: any = { aling: "Center", size: 7, text: ( dataPayments[i].fxRate > 0 ?
          dataPayments[i].formaPagoDesc + '(' + USDollar.format( dataPayments[i].pagoF ) + ')'
          : dataPayments[i].formaPagoDesc ), iWith: 50 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 7, text: USDollar.format( dataPayments[i].pago ), iWith: 30 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

      }

      oLines = [];
      var oLine: any = { aling: "Right", size: 7, style: "Bold", text: "PAGADO:", iWith: 75 }
      oLines.push( oLine );
      var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( sale.data.pagado ), iWith: 25 }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Right", size: 7, style: "Bold", text: "PENDIENTE:", iWith: 75 }
      oLines.push( oLine );
      var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( sale.data.pendingAmount ), iWith: 25 }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Right", size: 7, style: "Bold", text: "CAMBIO:", iWith: 75 }
      oLines.push( oLine );
      var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( sumCambio ), iWith: 25 }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      if(sale.data.pendingAmount <= 0){
        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 20, text: "PAGADO" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );
      }

      // CONSTRUYO EL FOOTER
      // const FooterSuc = await this.sucursalesServ.CGetPrintTicketSuc( sale.data.idSucursal, "footer");

      // oLines = [];
      // var oLine: any = { aling: "Left", size: 7, text: " " }
      // oLines.push( oLine );
      // oLinesP.push( { oLines: oLines } );

      // for(var i = 0; i < FooterSuc.length; i++){

      //   oLines = [];

      //   var oLine: any = {
      //     aling: FooterSuc[i].aling
      //     , size: FooterSuc[i].size
      //     , text: FooterSuc[i].text
      //   }

      //   oLines.push( oLine );
      //   oLinesP.push( { oLines: oLines } );
      // }

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Center", size: 7, text: "GRACIAS POR SU PAGO" }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );
      oLines = [];
      var oLine: any = { aling: "Center", size: 7, text: "CONSERVE SU TICKET PARA ACLARACIONES" }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

    }
    else if(type == "CorteCaja"){

      var idCorteCaja = idRelation;

      const oCorteCaja = await this.salesServ.CGetCorteCajaByIDPromise( idCorteCaja );

      console.log( oCorteCaja )

      const HeaderSuc = await this.sucursalesServ.CGetPrintTicketSuc( oCorteCaja.data.idSucursal, "Header");

      var oLines: any = [];

      oLines = [];
      var oLine: any = { bImage: true, base64Image: await this.fn_logoBase64(), iHeight: this.iHeightLogo, ticketWidth: this.ticketWidth }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Center", size: 20, text: "CORTE DE CAJA" }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      for(var i = 0; i < HeaderSuc.length; i++){

        oLines = [];

        var oLine: any = {
          aling: HeaderSuc[i].aling
          , size: HeaderSuc[i].size
          , text: HeaderSuc[i].text
        }

        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

      }


      if( oCorteCaja != null ){

        oLines = [];
        var oLine: any = { aling: "Center", size: 7, text: "OPERACIÓN: Corte de Caja" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "Folio: #" + idCorteCaja }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "FECHA: " + oCorteCaja.data.createDateString }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "CREADO POR: " + oCorteCaja.data.createUserName }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, style: "Bold", text: "INGRESOS:", iWith: 100 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 7, style: "Bold", text: "VENTA:", iWith: 33 }
        oLines.push( oLine );
        var oLine: any = { aling: "Center", size: 7, style: "Bold", text: "TALLER:", iWith: 33 }
        oLines.push( oLine );
        var oLine: any = { aling: "Center", size: 7, style: "Bold", text: "INGRESO TOTAL:", iWith: 34 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 7, style: "Bold", text: USDollar.format( oCorteCaja.data.sales ), iWith: 33 }
        oLines.push( oLine );
        var oLine: any = { aling: "Center", size: 7, style: "Bold", text: USDollar.format( oCorteCaja.data.tallerSales ), iWith: 33 }
        oLines.push( oLine );
        var oLine: any = { aling: "Center", size: 7, style: "Bold", text: USDollar.format( oCorteCaja.data.ingresoTotal ), iWith: 34 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 7, style: "Bold", text: "EGRESOS:", iWith: 33 }
        oLines.push( oLine );
        var oLine: any = { aling: "Center", size: 7, style: "Bold", text: "INGR MANUALES:", iWith: 33 }
        oLines.push( oLine );
        var oLine: any = { aling: "Center", size: 7, style: "Bold", text: "INGRESO TOTAL:", iWith: 34 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 7, style: "Bold", text: USDollar.format( oCorteCaja.data.egresos ), iWith: 33 }
        oLines.push( oLine );
        var oLine: any = { aling: "Center", size: 7, style: "Bold", text: USDollar.format( oCorteCaja.data.ingresosManuales ), iWith: 33 }
        oLines.push( oLine );
        var oLine: any = { aling: "Center", size: 7, style: "Bold", text: USDollar.format( oCorteCaja.data.ingresoReal ), iWith: 34 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, style: "Bold", text: "DESGLOSE SISTEMA", iWith: 50 }
        oLines.push( oLine );
        var oLine: any = { aling: "Left", size: 7, style: "Bold", text: "EXISTENCIA EN CAJA", iWith: 50 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 6, style: "Bold", text: "PESOS", iWith: 25 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( oCorteCaja.data.pesos ), iWith: 25 }
        oLines.push( oLine );
        var oLine: any = { aling: "Left", size: 6, style: "Bold", text: "PESOS", iWith: 25 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( oCorteCaja.data.pesosCaja ), iWith: 25 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 6, style: "Bold", text: "DÓLARES (TC: "+ oCorteCaja.data.fxRate +")", iWith: 25 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( oCorteCaja.data.dolares ), iWith: 25 }
        oLines.push( oLine );
        var oLine: any = { aling: "Left", size: 6, style: "Bold", text: "DÓLARES", iWith: 25 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( oCorteCaja.data.dolaresCaja ), iWith: 25 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 6, style: "Bold", text: "VOUCHERS", iWith: 25 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( oCorteCaja.data.vouchers ), iWith: 25 }
        oLines.push( oLine );
        var oLine: any = { aling: "Left", size: 6, style: "Bold", text: "VOUCHERS", iWith: 25 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( oCorteCaja.data.vouchersCaja ), iWith: 25 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 6, style: "Bold", text: "TRANSFER", iWith: 25 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( oCorteCaja.data.transferencias ), iWith: 25 }
        oLines.push( oLine );
        var oLine: any = { aling: "Left", size: 6, style: "Bold", text: "TRANSFER", iWith: 25 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( oCorteCaja.data.transferenciasCaja ), iWith: 25 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 6, style: "Bold", text: " ", iWith: 25 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 6, style: "Bold", text: "TOTAL EN CAJA", iWith: 50 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( oCorteCaja.data.totalCaja ), iWith: 25 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 6, style: "Bold", text: " ", iWith: 25 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 7, style: "Bold", text: " ", iWith: 25 }
        oLines.push( oLine );
        var oLine: any = { aling: "Left", size: 6, style: "Bold", text: "DIFERENCIA", iWith: 25 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( oCorteCaja.data.diferencia ), iWith: 25 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );


        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 7, style: "Bold", text: "SI CUADRÓ", iWith: 50 }
        oLines.push( oLine );
        var oLine: any = { aling: "Center", size: 7, style: "Bold", text: "NO CUADRÓ", iWith: 50 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 7, style: "Bold", text: ( oCorteCaja.data.bCuadro == 1 ? "X" : " " ), iWith: 50 }
        oLines.push( oLine );
        var oLine: any = { aling: "Center", size: 7, style: "Bold", text: ( oCorteCaja.data.bCuadro == 2 ? "X" : " " ), iWith: 50 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, style: "Bold", text: "COMENTARIOS:", iWith: 100 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, style: "Bold", text: oCorteCaja.data.observaciones, iWith: 100 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        const oEgresos = await this.salesServ.CGetEgresosByIDCorteCaja( idCorteCaja );

        if( oEgresos.data.length > 0 ){

          oLines = [];
          var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
          oLines.push( oLine );
          oLinesP.push( { oLines: oLines } );

          oLines = [];
          var oLine: any = { aling: "Left", size: 7, style: "Bold", text: "LISTA DE EGRESOS:", iWith: 100 }
          oLines.push( oLine );
          oLinesP.push( { oLines: oLines } );

          oLines = [];
          var oLine: any = { aling: "Center", size: 10, text: " " }
          oLines.push( oLine );
          oLinesP.push( { oLines: oLines } );

          oLines = [];
          var oLine: any = { aling: "Left", size: 5, style: "Bold", text: "# EGRESO", iWith: 20 }
          oLines.push( oLine );
          var oLine: any = { aling: "Left", size: 5, style: "Bold", text: "DESCRIPCIÓN", iWith: 60 }
          oLines.push( oLine );
          var oLine: any = { aling: "Right", size: 5, style: "Bold", text: "MONTO", iWith: 20 }
          oLines.push( oLine );
          oLinesP.push( { oLines: oLines } );

          for(var i = 0; i < oEgresos.data.length; i++){

            oLines = [];
            var oLine: any = { aling: "Left", size: 7, text: oEgresos.data[i].idEgreso, iWith: 20 }
            oLines.push( oLine );
            var oLine: any = { aling: "Left", size: 7, text: oEgresos.data[i].description, iWith: 60 }
            oLines.push( oLine );
            var oLine: any = { aling: "Right", size: 7, text: USDollar.format( oEgresos.data[i].amount ), iWith: 20 }
            oLines.push( oLine );
            oLinesP.push( { oLines: oLines } );

          }

        }

        const oIngresos = await this.salesServ.CGetIngresosByIDCorteCaja( idCorteCaja );

        if( oIngresos.data.length > 0 ){

          oLines = [];
          var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
          oLines.push( oLine );
          oLinesP.push( { oLines: oLines } );

          oLines = [];
          var oLine: any = { aling: "Left", size: 7, style: "Bold", text: "LISTA DE INGRESOS MANUALES:", iWith: 100 }
          oLines.push( oLine );
          oLinesP.push( { oLines: oLines } );

          oLines = [];
          var oLine: any = { aling: "Center", size: 10, text: " " }
          oLines.push( oLine );
          oLinesP.push( { oLines: oLines } );

          oLines = [];
          var oLine: any = { aling: "Left", size: 5, style: "Bold", text: "# Ingreso", iWith: 20 }
          oLines.push( oLine );
          var oLine: any = { aling: "Left", size: 5, style: "Bold", text: "DESCRIPCIÓN", iWith: 50 }
          oLines.push( oLine );
          var oLine: any = { aling: "Right", size: 5, style: "Bold", text: "MONTO", iWith: 30 }
          oLines.push( oLine );
          oLinesP.push( { oLines: oLines } );

          for(var i = 0; i < oIngresos.data.length; i++){

            oLines = [];
            var oLine: any = { aling: "Left", size: 7, text: oIngresos.data[i].idIngreso, iWith: 20 }
            oLines.push( oLine );
            var oLine: any = { aling: "Left", size: 7, text: oIngresos.data[i].description, iWith: 50 }
            oLines.push( oLine );
            var oLine: any = { aling: "Right", size: 7, text: USDollar.format( oIngresos.data[i].amount ), iWith: 30 }
            oLines.push( oLine );
            oLinesP.push( { oLines: oLines } );

          }

        }

      }



    }
    else if(type == "Egreso"){

      const egreso = await this.salesServ.CGetEgresoByIDPromise( idRelation );

      console.log(egreso);

      // CONSTRUYO EL HEADER
      const HeaderSuc = await this.sucursalesServ.CGetPrintTicketSuc( egreso.data.idSucursal, "Header");

      var oLines: any = [];

      oLines = [];
      var oLine: any = { bImage: true, base64Image: await this.fn_logoBase64(), iHeight: this.iHeightLogo, ticketWidth: this.ticketWidth }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Center", size: 20, text: "EGRESO" }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      for(var i = 0; i < HeaderSuc.length; i++){

        oLines = [];

        var oLine: any = {
          aling: HeaderSuc[i].aling
          , size: HeaderSuc[i].size
          , text: HeaderSuc[i].text
        }

        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );
      }

      // AGREGO LA INFORMACIÓN DELA OPERACIÓN
      if( egreso != null ){

        oLines = [];
        var oLine: any = { aling: "Center", size: 7, text: "OPERACIÓN: EGRESO #" +  egreso.data.idEgreso }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "FECHA: " + egreso.data.createDateString }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

      }

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 5, style: "Bold", text: "DESCRIPCIÓN", iWith: 75 }
      oLines.push( oLine );
      var oLine: any = { aling: "Right", size: 5, style: "Bold", text: "MONTO", iWith: 25 }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, style: "Bold", text: egreso.data.description, iWith: 75 }
      oLines.push( oLine );
      var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( egreso.data.amount ), iWith: 25 }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Center", size: 7, text: "---------------------------------------------------- " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Center", size: 7, text: "FIRMA DE QUIEN EXPIDE" }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Center", size: 7, text: "---------------------------------------------------- " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Center", size: 7, text: "FIRMA DE QUIEN RECIBE" }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

    }
    else if(type == "Ingreso"){

      const ingreso = await this.salesServ.CGetIngresoByIDPromise( idRelation );

      // CONSTRUYO EL HEADER
      const HeaderSuc = await this.sucursalesServ.CGetPrintTicketSuc( ingreso.data.idSucursal, "Header");

      var oLines: any = [];

      oLines = [];
      var oLine: any = { bImage: true, base64Image: await this.fn_logoBase64(), iHeight: this.iHeightLogo, ticketWidth: this.ticketWidth }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Center", size: 20, text: "INGRESO" }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      for(var i = 0; i < HeaderSuc.length; i++){

        oLines = [];

        var oLine: any = {
          aling: HeaderSuc[i].aling
          , size: HeaderSuc[i].size
          , text: HeaderSuc[i].text
        }

        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );
      }

      // AGREGO LA INFORMACIÓN DELA OPERACIÓN
      if( ingreso != null ){

        oLines = [];
        var oLine: any = { aling: "Center", size: 7, text: "OPERACIÓN: INGRESO #" +  ingreso.data.idIngreso }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "FECHA: " + ingreso.data.createDateString }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

      }

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 5, style: "Bold", text: "DESCRIPCIÓN", iWith: 75 }
      oLines.push( oLine );
      var oLine: any = { aling: "Right", size: 5, style: "Bold", text: "MONTO", iWith: 25 }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, style: "Bold", text: ingreso.data.description, iWith: 75 }
      oLines.push( oLine );
      var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( ingreso.data.amount ), iWith: 25 }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

    }
    else if(type == "ConsHistory"){

      const sale = await this.salesServ.CGetSaleByIDPromise( idRelation );

      // CONSTRUYO EL HEADER
      const HeaderSuc = await this.sucursalesServ.CGetPrintTicketSuc( sale.data.idSucursal, "Header");

      var oLines: any = [];

      oLines = [];
      var oLine: any = { bImage: true, base64Image: await this.fn_logoBase64(), iHeight: this.iHeightLogo, ticketWidth: this.ticketWidth }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      for(var i = 0; i < HeaderSuc.length; i++){

        oLines = [];

        var oLine: any = {
          aling: HeaderSuc[i].aling
          , size: HeaderSuc[i].size
          , text: HeaderSuc[i].text
        }

        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );
      }

      var OConsHistory = await this.salesServ.CGetConsHistoryPromise( idRelation );

      OConsHistory.data.rows[0].createDateString

      // AGREGO LA INFORMACIÓN DELA OPERACIÓN
      if( OConsHistory != null ){

        oLines = [];
        var oLine: any = { aling: "Center", size: 7, text: "OPERACIÓN: Movimientos de #" +  sale.data.idSale }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 6, style: "Bold", text: "PRODUCTO", iWith: 25 }
        oLines.push( oLine );
        var oLine: any = { aling: "Center", size: 6, style: "Bold", text: "CANT", iWith: 10 }
        oLines.push( oLine );
        var oLine: any = { aling: "Left", size: 6, style: "Bold", text: "DESCRIPCIÓN", iWith: 40 }
        oLines.push( oLine );
        var oLine: any = { aling: "Left", size: 6, style: "Bold", text: "FECHA", iWith: 25 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        for(var i = 0; i < OConsHistory.data.rows.length; i++){

          var oConsHistoryLine = OConsHistory.data.rows[i];

          oLines = [];
          var oLine: any = { aling: "Left", size: 7, text: oConsHistoryLine.name, iWith: 25 }
          oLines.push( oLine );
          var oLine: any = { aling: "Center", size: 7, text: oConsHistoryLine.consCantidad, iWith: 10 }
          oLines.push( oLine );
          var oLine: any = { aling: "Left", size: 7, text: oConsHistoryLine.description, iWith: 40 }
          oLines.push( oLine );
          var oLine: any = { aling: "Left", size: 7, text: oConsHistoryLine.createDateString, iWith: 25 }
          oLines.push( oLine );

          oLinesP.push( { oLines: oLines } );

        }

      }

    }
    else if(type == "DineroElectronico"){

      // AGREGO LA INFORMACIÓN DEL CLIENTE
      const OCustomerData = await this.customersServ.CGetCustomerByIDPromise( idRelation );

      oLines = [];
      var oLine: any = { bImage: true, base64Image: await this.fn_logoBase64(), iHeight: this.iHeightLogo, ticketWidth: this.ticketWidth }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      if( OCustomerData != null ){

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "CLIENTE: " + OCustomerData.lastName + " " + OCustomerData.name }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "DIRECCIÓN: " + OCustomerData.address }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "TELEFONO: " + OCustomerData.tel }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

      }


      oLines = [];
      var oLine: any = { aling: "Left", size: 7, style: "Bold", text: "DESCRIPCIÓN", iWith: 60 }
      oLines.push( oLine );
      var oLine: any = { aling: "Right", size: 7, style: "Bold", text: "SALDO", iWith: 40 }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 9, text: 'Dinero Electrónico', iWith: 60 }
      oLines.push( oLine );
      var oLine: any = { aling: "Right", size: 9, text: USDollar.format( iPayments ), iWith: 40 }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

    }
    else if(type == "codigoBarras"){

      var oProduct = await this.productsServ.CGetProductByIDPromise( idRelation )
      console.log(oProduct)

      var sCodeProduct = '';
      sCodeProduct += this.safeSubstring(oProduct.groupDesc, 0, 1);
      sCodeProduct += this.safeSubstring(oProduct.familyDesc, 0, 2);
      sCodeProduct += oProduct.qualityValue > 0 ? oProduct.qualityValue : '';
      sCodeProduct += this.safeSubstring(oProduct.originDesc, 0, 1);
      sCodeProduct += oProduct.gramos > 0 ? oProduct.gramos : '';

      console.log(sCodeProduct)

      sBarCode = oProduct.barCode;

      oLines = [];
      var oLine: any = { aling: "Center", size: 6, style: "Regular", text: sCodeProduct, iWith: 33 }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Center", size: 6, style: "Regular", text: USDollar.format( oProduct.price ), iWith: 33 }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

    }
    // else if(type == "calification"){

    //   const sale = await this.salesServ.CGetSaleByIDPromise( idRelation );

    //   console.log(sale);

    //   // CONSTRUYO EL HEADER
    //   const HeaderSuc = await this.sucursalesServ.CGetPrintTicketSuc( sale.data.idSucursal, "Header");

    //   var oLines: any = [];

    //   oLines = [];
    //   var oLine: any = { aling: "Center", size: 15, text: "NOTA: " + sale.data.saleTypeDesc }
    //   oLines.push( oLine );
    //   oLinesP.push( { oLines: oLines } );

    //   oLines = [];
    //   var oLine: any = { aling: "Left", size: 7, text: " " }
    //   oLines.push( oLine );
    //   oLinesP.push( { oLines: oLines } );

    //   oLines = [];
    //   var oLine: any = { aling: "Center", size: 15, text: "Folio: #" + sale.data.idSale }
    //   oLines.push( oLine );
    //   oLinesP.push( { oLines: oLines } );

    //   oLines = [];
    //   var oLine: any = { aling: "Left", size: 7, text: " " }
    //   oLines.push( oLine );
    //   oLinesP.push( { oLines: oLines } );

    //   // AGREGO LA INFORMACIÓN DEL CLIENTE
    //   const OCustomerData = await this.customersServ.CGetCustomerByIDPromise( sale.data.idCustomer );

    //   if( OCustomerData != null ){

    //     oLines = [];
    //     var oLine: any = { aling: "Left", size: 7, text: "CLIENTE: " + OCustomerData.lastName + " " + OCustomerData.name }
    //     oLines.push( oLine );
    //     oLinesP.push( { oLines: oLines } );

    //     oLines = [];
    //     var oLine: any = { aling: "Left", size: 7, text: "DIRECCIÓN: " + OCustomerData.address }
    //     oLines.push( oLine );
    //     oLinesP.push( { oLines: oLines } );

    //     oLines = [];
    //     var oLine: any = { aling: "Left", size: 7, text: "TELEFONO: " + OCustomerData.tel }
    //     oLines.push( oLine );
    //     oLinesP.push( { oLines: oLines } );

    //     oLines = [];
    //     var oLine: any = { aling: "Left", size: 7, text: " " }
    //     oLines.push( oLine );
    //     oLinesP.push( { oLines: oLines } );
    //   }

    //   // AGREGO LA INFORMACIÓN DELA OPERACIÓN
    //   if( sale != null ){

    //     oLines = [];
    //     var oLine: any = { aling: "Center", size: 7, text: "OPERACIÓN: Venta de " + sale.data.saleTypeDesc }
    //     oLines.push( oLine );
    //     oLinesP.push( { oLines: oLines } );

    //     oLines = [];
    //     var oLine: any = { aling: "Left", size: 7, text: "Folio: #" + sale.data.idSale }
    //     oLines.push( oLine );
    //     oLinesP.push( { oLines: oLines } );

    //     oLines = [];
    //     var oLine: any = { aling: "Left", size: 7, text: "FECHA: " + sale.data.createDateString }
    //     oLines.push( oLine );
    //     oLinesP.push( { oLines: oLines } );

    //     oLines = [];
    //     var oLine: any = { aling: "Left", size: 7, text: "ATENDIÓ: " + sale.data.sellerDesc }
    //     oLines.push( oLine );
    //     oLinesP.push( { oLines: oLines } );

    //     oLines = [];
    //     var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
    //     oLines.push( oLine );
    //     oLinesP.push( { oLines: oLines } );

    //   }

    //   oLines = [];
    //   var oLine: any = { aling: "Center", size: 10, text: "De manera honesta, me gustaría que calificara mi servicio. Su opinión es muy importante para nosotros. ¡Gracias!" }
    //   oLines.push( oLine );
    //   oLinesP.push( { oLines: oLines } );


    //   oLines = [];
    //   var oLine: any = { bImage: true  }
    //   oLines.push( oLine );
    //   oLinesP.push( { oLines: oLines } );

    // }



    if(idPrinter > 0){

      var oPrinterData = await this.printersServ.CGetPrinterByIDPromise( idPrinter );

      if( oPrinterData.status == 0 && oLinesP.length > 0 ){

        let oPrinter: any = {
          printerName: oPrinterData.data.printerName,
          maxMargen: oPrinterData.data.maxMargen,
          sBarCode: sBarCode
        };

        let printParameters: any = {
          oPrinter: oPrinter,
          oLinesP: oLinesP
        }

        console.log(printParameters);

        for( var pri = 0; pri < iCopy; pri++ ){
          bOK = await this.CPrintTicketAwait( oPrinterData.data._api, printParameters );
        }

        return new Promise((resolve, reject) => {
          resolve( bOK )
        });

      }

    }


  }

  // El folio de taller se imprime para tres destinatarios: el cliente, el
  // sobre del taller y cada técnico. El contenido es EXACTAMENTE el mismo
  // para los tres (se arma una sola vez, así no hay tres plantillas que se
  // desincronicen); lo único que cambia es el encabezado que dice para
  // quién es. Los parámetros nuevos van al final y con default para no
  // romper las llamadas que ya existían (analisis/030).
  // Parte un texto en renglones de a lo más `iMax` caracteres, cortando
  // por palabras. Una palabra más larga que el renglón se corta a lo
  // bruto: más vale partirla que encimarla sobre la línea siguiente.
  private fn_partirEnRenglones( sTexto: string, iMax: number ): string[] {

    const aPalabras = String( sTexto || '' ).trim().split( /\s+/ ).filter( s => s.length > 0 );
    const aRenglones: string[] = [];
    let sActual = '';

    for( let sPalabra of aPalabras ){

      while( sPalabra.length > iMax ){
        if( sActual.length > 0 ){
          aRenglones.push( sActual );
          sActual = '';
        }
        aRenglones.push( sPalabra.substring( 0, iMax ) );
        sPalabra = sPalabra.substring( iMax );
      }

      if( sActual.length === 0 ){
        sActual = sPalabra;
      }else if( ( sActual + ' ' + sPalabra ).length <= iMax ){
        sActual += ' ' + sPalabra;
      }else{
        aRenglones.push( sActual );
        sActual = sPalabra;
      }

    }

    if( sActual.length > 0 ){
      aRenglones.push( sActual );
    }

    return aRenglones.length > 0 ? aRenglones : [ '' ];

  }

  async printTicketTaller( type: string, idRelation: any, idPrinter: number, iCopy: number, bShowTotales: boolean = false, bFirma: boolean = false, sDestinatario: 'CLIENTE' | 'TALLER' | 'TECNICO' = 'CLIENTE', sTecnicoNombre: string = '' ): Promise<any> {

    var bOK = false;
    var sBarCode = '';

    let USDollar = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    });

    var oLinesP: any = [];

    if(type == "TallerHeader"){

      const tallerResp = await this.salesServ.CGetTallerByIDPromise( idRelation );
      let sale = tallerResp.data.oTaller;
      const metalesCliente: any[] = tallerResp.data.metalesCliente || [];
      const metalesAgranel: any[] = tallerResp.data.metalesAgranel || [];
      const refacciones: any[] = tallerResp.data.refaccionesDetail || [];
      const serviciosExternos: any[] = tallerResp.data.serviciosExternos || [];
      const manoObra: any[] = tallerResp.data.oManoObra || [];

      console.log(sale);

      // CONSTRUYO EL HEADER
      const HeaderSuc = await this.sucursalesServ.CGetPrintTicketSuc( sale.idSucursal, "Header");

      var oLines: any = [];

      oLines = [];
      var oLine: any = { bImage: true, base64Image: await this.fn_logoBase64(), iHeight: this.iHeightLogo, ticketWidth: this.ticketWidth }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      // ── DESTINATARIO ──────────────────────────────────────────
      // Va arriba y en grande porque los tres papeles son idénticos:
      // sin este renglón no hay forma de saber cuál es de quién.
      let sTituloDestinatario = 'CLIENTE';
      if( sDestinatario === 'TALLER' ){
        sTituloDestinatario = 'TALLER';
      }else if( sDestinatario === 'TECNICO' ){
        sTituloDestinatario = 'TÉCNICO';
      }

      // El agente de impresión avanza los renglones con un alto FIJO: una
      // letra grande se monta sobre la línea de abajo. Por eso el ticket
      // del técnico usa tamaños chicos y mete aire entre renglones, en vez
      // de confiar en que el alto crezca con la fuente.
      const bEsTecnico = ( sDestinatario === 'TECNICO' );

      oLines = [];
      var oLine: any = { aling: "Center", size: bEsTecnico ? 12 : 20, style: "Bold", text: sTituloDestinatario }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      // El nombre va en SU PROPIO renglón y se parte por palabras: en el
      // mismo renglón que "TÉCNICO" un nombre largo ("JOSE MARTIN CASTRO
      // BUELNA") se encimaba con el folio.
      if( bEsTecnico ){

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        const aNombre = this.fn_partirEnRenglones( ( sTecnicoNombre || 'SIN ASIGNAR' ).toUpperCase(), 24 );

        for( const sRenglon of aNombre ){
          oLines = [];
          var oLine: any = { aling: "Center", size: 10, style: "Bold", text: sRenglon }
          oLines.push( oLine );
          oLinesP.push( { oLines: oLines } );
        }

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

      }

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      // Un folio cancelado se reimprime solo para consulta: el papel lo
      // dice igual que la pantalla, para que no se confunda con uno vivo.
      if( Number( sale.idTallerStatus ) === 7 ){
        oLines = [];
        var oLine: any = { aling: "Center", size: 15, style: "Bold", text: "*** FOLIO CANCELADO ***" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );
      }

      oLines = [];
      var oLine: any = { aling: "Center", size: 15, text: "Folio: #" + sale.idSale }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      if( sale.fechaEntrega ){
        oLines = [];
        var oLine: any = { aling: "Center", size: 15, text: "Fecha de entrega: " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 15, text: String(sale.fechaEntrega).slice(0, 10) }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );
      }

      oLines = [];
      var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      for(var i = 0; i < HeaderSuc.length; i++){

        oLines = [];

        var oLine: any = {
          aling: HeaderSuc[i].aling
          , size: HeaderSuc[i].size
          , text: HeaderSuc[i].text
        }

        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );
      }

      // AGREGO LA INFORMACIÓN DEL CLIENTE
      const OCustomerData = await this.customersServ.CGetCustomerByIDPromise( sale.idCustomer );

      if( OCustomerData != null ){

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "CLIENTE: " + OCustomerData.lastName + " " + OCustomerData.name }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "DIRECCIÓN: " + OCustomerData.address }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "TELEFONO: " + OCustomerData.tel }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );
      }

      // AGREGO LA INFORMACIÓN DELA OPERACIÓN
      if( sale != null ){

        oLines = [];
        var oLine: any = { aling: "Center", size: 7, text: "OPERACIÓN: Venta de Taller" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "Folio: #" + sale.idSale }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "FECHA: " + sale.createDateString }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "ATENDIÓ: " + sale.sellerDesc }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

      }

      oLines = [];
      var oLine: any = { aling: "Left", size: 5, style: "Bold", text: "DESCRIPCIÓN", iWith: 100 }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: sale.descripcion, iWith: 100 }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      // ── MANO DE OBRA ──────────────────────────────────────────
      // Ya no se imprime: el cliente pidió que las secciones del ticket
      // no lleven importes, y esta sección era únicamente un importe
      // (2026-10-06). Lo que se cobra va en el TOTAL del cierre.

      // ── REFACCIONES ───────────────────────────────────────────
      // Lo que se le pone a la pieza y se le cobra al cliente. Se imprime
      // el PRECIO, nunca el costo.
      if( refacciones && refacciones.length > 0 ){

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, style: "Bold", text: "REFACCIONES:", iWith: 100 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 5, style: "Bold", text: "DESCRIPCIÓN", iWith: 80 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 5, style: "Bold", text: "CANT", iWith: 20 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        for( var re = 0; re < refacciones.length; re++ ){

          const rei = refacciones[re];

          // La descripción trae código y nombre del producto: se parte en
          // renglones para que no se encime con las columnas de la
          // derecha.
          const aDesc = this.fn_partirEnRenglones( String( rei.productDesc || '' ).toUpperCase(), 32 );

          oLines = [];
          var oLine: any = { aling: "Left", size: 7, text: aDesc[0] || '', iWith: 80 }
          oLines.push( oLine );
          var oLine: any = { aling: "Right", size: 7, text: String( Number( rei.cantidad ) || 0 ), iWith: 20 }
          oLines.push( oLine );
          oLinesP.push( { oLines: oLines } );

          for( var rd = 1; rd < aDesc.length; rd++ ){
            oLines = [];
            var oLine: any = { aling: "Left", size: 7, text: aDesc[rd], iWith: 100 }
            oLines.push( oLine );
            oLinesP.push( { oLines: oLines } );
          }

        }

      }

      // ── METAL AGRANEL (metal de la joyeria) ───────────────────
      if( metalesAgranel.length > 0 ){

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, style: "Bold", text: "METAL DE LA JOYERIA:", iWith: 100 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 5, style: "Bold", text: "TIPO", iWith: 40 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 5, style: "Bold", text: "GRAMOS", iWith: 30 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 5, style: "Bold", text: "KT/LEY", iWith: 30 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        for( var ma = 0; ma < metalesAgranel.length; ma++ ){
          const mai = metalesAgranel[ma];
          oLines = [];
          var oLine: any = { aling: "Left", size: 7, text: (mai.tipo || '').toUpperCase(), iWith: 40 }
          oLines.push( oLine );
          var oLine: any = { aling: "Right", size: 7, text: parseFloat((Number(mai.gramos) || 0).toFixed(1)) + ' gr', iWith: 30 }
          oLines.push( oLine );
          var oLine: any = { aling: "Right", size: 7, text: ( mai.tipo === 'plata' ? 'Ley ' + (Number(mai.kilates) || 0) : (Number(mai.kilates) || 0) + 'K' ), iWith: 30 }
          oLines.push( oLine );
          oLinesP.push( { oLines: oLines } );
        }

      }

      // ── METAL DEL CLIENTE (activo) ────────────────────────────
      if( metalesCliente.length > 0 ){

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, style: "Bold", text: "METAL DEL CLIENTE:", iWith: 100 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 5, style: "Bold", text: "TIPO", iWith: 40 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 5, style: "Bold", text: "GRAMOS", iWith: 30 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 5, style: "Bold", text: "KT/LEY", iWith: 30 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        // Sin valor ni total: el metal es del cliente, no se cobra.
        for( var mc = 0; mc < metalesCliente.length; mc++ ){
          const mci = metalesCliente[mc];
          oLines = [];
          var oLine: any = { aling: "Left", size: 7, text: (mci.tipo || '').toUpperCase(), iWith: 40 }
          oLines.push( oLine );
          var oLine: any = { aling: "Right", size: 7, text: parseFloat((Number(mci.gramos) || 0).toFixed(1)) + ' gr', iWith: 30 }
          oLines.push( oLine );
          var oLine: any = { aling: "Right", size: 7, text: ( mci.tipo === 'plata' ? 'Ley ' + (Number(mci.kilates) || 0) : (Number(mci.kilates) || 0) + 'K' ), iWith: 30 }
          oLines.push( oLine );
          oLinesP.push( { oLines: oLines } );
        }

      }

      // ── OTROS SERVICIOS (servicios externos) ──────────────────
      // Se imprime lo que se le cobra al cliente; el costo del proveedor
      // NUNCA sale en el ticket.
      if( serviciosExternos && serviciosExternos.length > 0 ){

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, style: "Bold", text: "OTROS SERVICIOS:", iWith: 100 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 5, style: "Bold", text: "DESCRIPCIÓN", iWith: 80 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 5, style: "Bold", text: "CANT", iWith: 20 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        for( var se = 0; se < serviciosExternos.length; se++ ){

          const sei = serviciosExternos[se];

          const aDescSE = this.fn_partirEnRenglones( String( sei.servicioExtName || '' ).toUpperCase(), 32 );

          oLines = [];
          var oLine: any = { aling: "Left", size: 7, text: aDescSE[0] || '', iWith: 80 }
          oLines.push( oLine );
          var oLine: any = { aling: "Right", size: 7, text: String( Number( sei.cantidad ) || 0 ), iWith: 20 }
          oLines.push( oLine );
          oLinesP.push( { oLines: oLines } );

          for( var sd = 1; sd < aDescSE.length; sd++ ){
            oLines = [];
            var oLine: any = { aling: "Left", size: 7, text: aDescSE[sd], iWith: 100 }
            oLines.push( oLine );
            oLinesP.push( { oLines: oLines } );
          }

        }

      }

      // ── CIERRE: TOTAL, ABONADO Y PENDIENTE ────────────────────
      // Nunca se imprimen costos (refacciones, servicios externos, metal
      // ni destajo): el ticket cierra únicamente con lo que el cliente
      // debe. Se imprime siempre, sin depender de bShowTotales, porque
      // los tres destinatarios llevan el mismo contenido (analisis/030);
      // bShowTotales se conserva solo por compatibilidad de la firma.
      // Los importes ya vienen redondeados del Back (getTallerByID).
      {
        const nTotalFolio = Number( sale.saleTotal ) || 0;
        const nAbonado = Number( sale.pagado ) || 0;
        const nPendiente = Number( sale.pendingAmount ) || 0;

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Right", size: 7, style: "Bold", text: "TOTAL DEL FOLIO:", iWith: 75 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( nTotalFolio ), iWith: 25 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        // Garantía reabierta (analisis/034): el ticket es de la vuelta
        // actual, y lo que quedó pendiente de la anterior se cobra aquí.
        const nSaldoAnterior = Number( sale.saldoAnterior ) || 0;
        if( nSaldoAnterior >= 0.01 ){
          oLines = [];
          var oLine: any = { aling: "Right", size: 7, style: "Bold", text: "SALDO ANTERIOR:", iWith: 75 }
          oLines.push( oLine );
          var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( nSaldoAnterior ), iWith: 25 }
          oLines.push( oLine );
          oLinesP.push( { oLines: oLines } );
        }

        oLines = [];
        var oLine: any = { aling: "Right", size: 7, style: "Bold", text: "ABONADO:", iWith: 75 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( nAbonado ), iWith: 25 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Right", size: 7, style: "Bold", text: "PENDIENTE:", iWith: 75 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( nPendiente ), iWith: 25 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );
      }

      //SI ES DE CONSIGNACIÓN, DEBE FIRMAR EL CLIENTE
      if(bFirma){

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 7, text: "---------------------------------------------------- " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 7, text: "NOMBRE Y FIRMA DE QUIEN RECIBE" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 7, text: "---------------------------------------------------- " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 7, text: "NOMBRE Y FIRMA DE QUIEN ENTREGA" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

      }else{
        // CONSTRUYO EL FOOTER
        const FooterSuc = await this.sucursalesServ.CGetPrintTicketSuc( sale.idSucursal, "footer");

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        for(var i = 0; i < FooterSuc.length; i++){

          oLines = [];

          var oLine: any = {
            aling: FooterSuc[i].aling
            , size: FooterSuc[i].size
            , text: FooterSuc[i].text
          }

          oLines.push( oLine );
          oLinesP.push( { oLines: oLines } );
        }
      }
    }

    if(idPrinter > 0){

      var oPrinterData = await this.printersServ.CGetPrinterByIDPromise( idPrinter );

      if( oPrinterData.status == 0 && oLinesP.length > 0 ){

        let oPrinter: any = {
          printerName: oPrinterData.data.printerName,
          maxMargen: oPrinterData.data.maxMargen,
          sBarCode: sBarCode
        };

        let printParameters: any = {
          oPrinter: oPrinter,
          oLinesP: oLinesP
        }

        console.log(printParameters);

        for( var pri = 0; pri < iCopy; pri++ ){
          bOK = await this.CPrintTicketAwait( oPrinterData.data._api, printParameters );
        }

        return new Promise((resolve, reject) => {
          resolve( bOK )
        });

      }

    }


  }

  async printTicketTallerPago( type: string, idRelation: any, idPrinter: number, iCopy: number, iPayments: number = 0, idPayment: any = '', sumCambio: number = 0 ): Promise<any> {

    var bOK = false;
    var sBarCode = '';

    let USDollar = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    });

    var oLinesP: any = [];

    if(type == "Payments" || type == "RePayment"){

      let oSale = await this.salesServ.CGetTallerByIDPromise( idRelation );
      let sale = oSale.data.oTaller;

      let oPayments = oSale.data.oPagos;

      console.log(sale);

      // CONSTRUYO EL HEADER
      const HeaderSuc = await this.sucursalesServ.CGetPrintTicketSuc( sale.idSucursal, "Header");

      var oLines: any = [];

      oLines = [];
      var oLine: any = { bImage: true, base64Image: await this.fn_logoBase64(), iHeight: this.iHeightLogo, ticketWidth: this.ticketWidth }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Center", size: 20, text: "PAGO" }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      // Renglón en blanco: el agente de impresión avanza con un alto
      // FIJO y "PAGO", que va en 20, se monta sobre lo que siga.
      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      // Folio al que se le está pagando: sin esto el papel del pago no
      // dice de qué folio de taller es.
      oLines = [];
      var oLine: any = { aling: "Center", size: 15, text: "Folio: #" + sale.idSale }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      for(var i = 0; i < HeaderSuc.length; i++){

        oLines = [];

        var oLine: any = {
          aling: HeaderSuc[i].aling
          , size: HeaderSuc[i].size
          , text: HeaderSuc[i].text
        }

        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );
      }

      // AGREGO LA INFORMACIÓN DEL CLIENTE
      const OCustomerData = await this.customersServ.CGetCustomerByIDPromise( sale.idCustomer );

      if( OCustomerData != null ){

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "CLIENTE: " + OCustomerData.lastName + " " + OCustomerData.name }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "DIRECCIÓN: " + OCustomerData.address }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "TELEFONO: " + OCustomerData.tel }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );
      }

      // AGREGO LA INFORMACIÓN DELA OPERACIÓN
      if( sale != null ){

        oLines = [];
        var oLine: any = { aling: "Center", size: 7, text: "OPERACIÓN: Pago al taller #" + sale.idSale }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "FECHA: " + oPayments[0].createDateString }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: "ATENDIÓ: " + sale.sellerDesc }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 10, text: "---------------------------------------------------------" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

      }

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Left", size: 5, style: "Bold", text: "# PAGO", iWith: 25 }
      oLines.push( oLine );
      var oLine: any = { aling: "Center", size: 5, style: "Bold", text: "FORMA DE PAGO", iWith: 45 }
      oLines.push( oLine );
      var oLine: any = { aling: "Right", size: 5, style: "Bold", text: "PAGO", iWith: 30 }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      var dataPayments = [];

      if(type == "RePayment"){
        dataPayments = oPayments.filter( ( item: any ) => item.idPayment === idPayment);
      }
      else{
        dataPayments = oPayments;
      }

      for(var i = 0; i < iPayments; i++){

        oLines = [];
        var oLine: any = { aling: "Center", size: 7, text: dataPayments[i].idPayment, iWith: 20 }
        oLines.push( oLine );
        var oLine: any = { aling: "Center", size: 7, text: ( dataPayments[i].fxRate > 0 ?
          dataPayments[i].formaPagoDesc + '(' + USDollar.format( dataPayments[i].pagoF ) + ')'
          : dataPayments[i].formaPagoDesc ), iWith: 50 }
        oLines.push( oLine );
        var oLine: any = { aling: "Right", size: 7, text: USDollar.format( dataPayments[i].pago ), iWith: 30 }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

      }

      oLines = [];
      var oLine: any = { aling: "Right", size: 7, style: "Bold", text: "PAGADO:", iWith: 75 }
      oLines.push( oLine );
      var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( sale.pagado ), iWith: 25 }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Right", size: 7, style: "Bold", text: "PENDIENTE:", iWith: 75 }
      oLines.push( oLine );
      var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( sale.pendingAmount ), iWith: 25 }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Right", size: 7, style: "Bold", text: "CAMBIO:", iWith: 75 }
      oLines.push( oLine );
      var oLine: any = { aling: "Right", size: 7, style: "Bold", text: USDollar.format( sumCambio ), iWith: 25 }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      if(sale.pendingAmount <= 0){
        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Center", size: 20, text: "PAGADO" }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );

        oLines = [];
        var oLine: any = { aling: "Left", size: 7, text: " " }
        oLines.push( oLine );
        oLinesP.push( { oLines: oLines } );
      }

      oLines = [];
      var oLine: any = { aling: "Left", size: 7, text: " " }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

      oLines = [];
      var oLine: any = { aling: "Center", size: 7, text: "GRACIAS POR SU PAGO" }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );
      oLines = [];
      var oLine: any = { aling: "Center", size: 7, text: "CONSERVE SU TICKET PARA ACLARACIONES" }
      oLines.push( oLine );
      oLinesP.push( { oLines: oLines } );

    }

    if(idPrinter > 0){

      var oPrinterData = await this.printersServ.CGetPrinterByIDPromise( idPrinter );

      if( oPrinterData.status == 0 && oLinesP.length > 0 ){

        let oPrinter: any = {
          printerName: oPrinterData.data.printerName,
          maxMargen: oPrinterData.data.maxMargen,
          sBarCode: sBarCode
        };

        let printParameters: any = {
          oPrinter: oPrinter,
          oLinesP: oLinesP
        }

        console.log(printParameters);

        for( var pri = 0; pri < iCopy; pri++ ){
          bOK = await this.CPrintTicketAwait( oPrinterData.data._api, printParameters );
        }

        return new Promise((resolve, reject) => {
          resolve( bOK )
        });

      }

    }


  }

  CPrintTicketAwait( _api:string, data : any ): Promise<any> {

    return new Promise((resolve, reject) => {

      this.http.post<ResponseGet>( `${ _api }/printTicket`, data)
      .subscribe({
        next: ( resp: ResponseGet ) => {
          resolve( resp );
        }
        , error: ( err: any ) => {
          reject( err );
        }
      });

    });

  }

  safeSubstring(input: string | null | undefined, start: number, length?: number): string {
    if (input == null || input == 'N/A') {
        return '';
    }

    return input.substring(start, length).toUpperCase();
  }

  iHeightLogo: number = 90;
  ticketWidth: number = 280;//280;
  // Logo del ticket (analisis 047, T30). Antes vivía aquí como ~145 KB de texto
  // base64 dentro del bundle; ahora es un PNG en assets que se descarga solo al
  // imprimir el primer ticket y se convierte a base64 una sola vez por sesión.
  // Se cachea la PROMESA (no el string) para que dos tickets simultáneos no
  // disparen dos descargas. El resultado es el mismo base64 sin prefijo "data:"
  // que espera el servicio de impresión local.
  private _logoBase64$: Promise<string> | null = null;

  private fn_logoBase64(): Promise<string> {
    if (!this._logoBase64$) {
      this._logoBase64$ = fetch('assets/img/ticket/logo-violeta-ticket.png')
        .then(resp => {
          if (!resp.ok) throw new Error(`Logo del ticket: HTTP ${resp.status}`);
          return resp.blob();
        })
        .then(blob => new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            // readAsDataURL entrega "data:image/png;base64,XXXX"; nos quedamos con XXXX.
            const sDataUrl = reader.result as string;
            resolve(sDataUrl.substring(sDataUrl.indexOf(',') + 1));
          };
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        }))
        .catch(err => {
          // Si falla, se olvida la promesa para reintentar en el siguiente ticket,
          // y este ticket sale sin logo en vez de no imprimirse.
          console.error(err);
          this._logoBase64$ = null;
          return '';
        });
    }
    return this._logoBase64$;
  }


}
