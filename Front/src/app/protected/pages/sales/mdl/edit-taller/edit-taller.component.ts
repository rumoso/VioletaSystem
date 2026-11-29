import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, Inject } from '@angular/core';
import { DateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { AuthService } from 'src/app/auth/services/auth.service';
import { ResponseGet } from 'src/app/interfaces/general.interfaces';
import { PrintTicketService } from 'src/app/protected/services/print-ticket.service';
import { PrintersService } from 'src/app/protected/services/printers.service';
import { SalesService } from 'src/app/protected/services/sales.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { ActionAuthorizationComponent } from '../../../security/users/mdl/action-authorization/action-authorization.component';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { ComboPaginado } from 'src/app/protected/utils/combo-paginado';
import { CajaImpresoraService } from 'src/app/protected/services/caja-impresora.service';
import { fn_textoCombo } from 'src/app/protected/utils/combo-texto.util';

@Component({
  selector: 'app-edit-taller',
  templateUrl: './edit-taller.component.html',
  styleUrls: ['../../../estilos/vio-lista.css', '../../../estilos/vio-modal.css', './edit-taller.component.css']
})
export class EditTallerComponent {

  // true si el modal guardó algo; el listado que lo abrió solo recarga
  // en ese caso (analisis/047).
  bGuardado: boolean = false;


  //#region VARIABLES

  idUserLogON: number = 0;
  bShowSpinner: boolean = false;

  selectPrinter: any = {
    idSucursal: 0,
    idPrinter: 0,
    printerName: ''
  }

  oDataSale: any = {

    importe: '',
    descriptionTaller: '',
    idStatusSobre: 0,
    statusSobreDesc: '',
    fechaEntrega: ''

  }

  constructor(
    private cajaImpServ: CajaImpresoraService,
    private dialogRef: MatDialogRef<EditTallerComponent>
    ,@Inject(MAT_DIALOG_DATA) public ODataP: any

    , private _adapter: DateAdapter<any>
    , @Inject(MAT_DATE_LOCALE) private _locale: string

    , private servicesGServ: ServicesGService
    , private authServ: AuthService

    , private salesServ: SalesService

    , private printTicketServ: PrintTicketService
    , private printersServ: PrintersService
    ) { }

    async ngOnInit() {

      this.authServ.checkSession();
      this.idUserLogON = await this.authServ.getIdUserSession();

      this._locale = 'mx';
      this._adapter.setLocale(this._locale);

      //this.idCaja = this.ODataP.idSale;

      if( this.ODataP.idSale.length > 0 ){

        this.fn_getSaleByID( this.ODataP.idSale );
        this.fn_getSelectPrintByIdUser( this.idUserLogON );

      }

    }

  //#endregion

  //#region MÉTODOS PARA EL FRONT
    fn_CerrarMDL( id: number ){
      this.dialogRef.close( id );
    }
  //#endregion

  //#region CONEXIONES AL BACK

  fn_getSaleByID( idSale: any ) {

    this.bShowSpinner = true;

    this.salesServ.CGetSaleByID( idSale )
      .subscribe( ( resp: any ) => {

        console.log(resp)

          if(resp.status == 0){

            this.oDataSale.descriptionTaller = resp.dataDetail[0].productDesc;
            this.oDataSale.importe = resp.dataDetail.reduce((sum: any, x: any) => sum + x.importe, 0);
            this.oDataSale.idStatusSobre = resp.data.idStatusSobre;
            this.oDataSale.statusSobreDesc = resp.data.statusSobreDesc;
            this.oDataSale.fechaEntrega = resp.data.fechaEntrega ? resp.data.fechaEntrega + 'T10:27:51.000Z' : '';

          }else{
            this.servicesGServ.showSnakbar(resp.message);
          }
          this.bShowSpinner = false;
      } );

  }

  bShowAction: boolean = false;
  fn_editTaller(){

    if(!this.bShowAction){

      this.bShowAction = true;

      this.servicesGServ.showDialog('¿Estás seguro?'
      , 'Está apunto de editar el sobre de taller: #' + this.ODataP.idSale
      , '¿Desea continuar?'
      , 'Si', 'No', '500px' )
      .afterClosed().subscribe({
        next: ( resp ) =>{

          if(resp){

            var paramsMDL: any = {
              actionName: 'ventas_ChangeTaller'
              , bShowAlert: false
            }

            this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px')
            .afterClosed().subscribe({
              next: ( auth_idUser ) =>{

                if( auth_idUser ){

                  this.bShowAction = false;

                  this.bShowSpinner = true;

                  var oParams: any = {
                    auth_idUser: auth_idUser,
                    idSale: this.ODataP.idSale,
                    importe: this.oDataSale.importe,
                    descriptionTaller: this.oDataSale.descriptionTaller,
                    idStatusSobre: this.oDataSale.idStatusSobre,
                    fechaEntrega: this.oDataSale.fechaEntrega
                  }

                  this.salesServ.CEditSobreTaller( oParams )
                  .subscribe({
                    next: (resp: any) => {
                      this.bGuardado = true; // hubo escritura: al cerrar, el listado se recarga (analisis/047)

                      if( resp.status === 0 ){

                        //this.printTicketServ.printTicket("Venta", this.ODataP.idSale, this.selectPrinter.idPrinter, 1);
                        this.fn_CerrarMDL( this.ODataP.idSale )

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
                  this.bShowAction = false;
                }

              }
            });

          }
          else{
            this.bShowAction = false;
          }

        }
      });

    }

  }

  fn_getSelectPrintByIdUser( idUser: number ) {
    // La impresora del usuario sale de CajaImpresoraService, que la pide
    // una vez por sesión (analisis/047). Con caja abierta y sin impresora
    // elegida, queda la de la caja (misma regla que Ventas y Taller).
    this.cajaImpServ.fn_cargar( idUser ).then( () => {
      this.selectPrinter.idSucursal = this.cajaImpServ.selectPrinter.idSucursal;
      this.selectPrinter.idPrinter = this.cajaImpServ.selectPrinter.idPrinter;
      this.selectPrinter.printerName = this.cajaImpServ.selectPrinter.printerName;
    });
  }

  //#endregion


//--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE ÁREAS

  // Combo de estatus del sobre con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxSobreStatus = new ComboPaginado(
    ( start, limit ) => this.salesServ.CCbxGetSobreTellerStatusCombo( { search: this.oDataSale.statusSobreDesc, start, limit } )
    , () => {}
    , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
  );

  // Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
  get cbxSobreTallerStatus(): any[] {
    return this.oCbxSobreStatus.aItems;
  }
  set cbxSobreTallerStatus( aValor: any[] ) {
    if( !aValor || aValor.length === 0 ){
      this.oCbxSobreStatus.fn_limpiar();
    }else{
      this.oCbxSobreStatus.aItems = aValor;
    }
  }

  cbxSobreTallerStatus_Search() {
    this.oCbxSobreStatus.fn_buscar( this.oDataSale.statusSobreDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla.
  cbxSobreTallerStatus_Search_Escribiendo() {
    this.oCbxSobreStatus.fn_buscarDespues( this.oDataSale.statusSobreDesc );
  }

  readonly fn_txtEstatusSobre = fn_textoCombo( 'name' );

  cbxSobreTallerStatus_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    this.cbxSobreTallerStatus_Clear();

    const ODataCbx: any = event.option.value;

    this.oDataSale.idStatusSobre = ODataCbx.id;
    this.oDataSale.statusSobreDesc = ODataCbx.name;

    //alert(this.salesHeaderForm.idSaleType)


  }

  cbxSobreTallerStatus_Clear(){
    this.oDataSale.idStatusSobre = 0;
    this.oDataSale.statusSobreDesc = '';
  }
  //--------------------------------------------------------------------------

}
