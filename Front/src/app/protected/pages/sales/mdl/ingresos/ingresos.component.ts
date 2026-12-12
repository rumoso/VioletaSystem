import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, Inject, ViewChild } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { AuthService } from 'src/app/auth/services/auth.service';
import { ResponseDB_CRUD, ResponseGet } from 'src/app/protected/interfaces/global.interfaces';
import { FormapagoService } from 'src/app/protected/services/formapago.service';
import { PrintTicketService } from 'src/app/protected/services/print-ticket.service';
import { PrintersService } from 'src/app/protected/services/printers.service';
import { SalesService } from 'src/app/protected/services/sales.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { ActionAuthorizationComponent } from '../../../security/users/mdl/action-authorization/action-authorization.component';
import { CajaImpresoraService } from 'src/app/protected/services/caja-impresora.service';

@Component({
  selector: 'app-ingresos',
  templateUrl: './ingresos.component.html',
  styleUrls: ['../../../estilos/vio-lista.css', '../../../estilos/vio-modal.css', './ingresos.component.css']
})
export class IngresosComponent {

  // true si el modal guardó algo; el listado que lo abrió solo recarga
  // en ese caso (analisis/047).
  bGuardado: boolean = false;

//////////////////////////////////////////////////////////////////////////////////////////////////
  // SECCIÓN DE VARIABLES
  //////////////////////////////////////////////////////////////////////////////////////////////////

  idUserLogON: number = 0;
  bShowSpinner: boolean = false;
  bPago: boolean = false;

  @ViewChild('tbxDesc') tbxDesc!: ElementRef;
  @ViewChild('tbxMonto') tbxMonto!: ElementRef;

  ingresosList: any = [];

  ingresoForm: any = {
    idCaja: 0,
    idFormaPago: 1,
    amount: '', // texto: se captura sin máscara, se manda como número
    description: ''
  };

  selectPrinter: any = {
    idSucursal: 0,
    idPrinter: 0,
    printerName: ''
  }

  //////////////////////////////////////////////////////////////////////////////////////////////////
  // FIN SECCIÓN DE VARIABLES
  //////////////////////////////////////////////////////////////////////////////////////////////////

  constructor(
    private cajaImpServ: CajaImpresoraService,
    private dialogRef: MatDialogRef<IngresosComponent>
    ,@Inject(MAT_DIALOG_DATA) public ODataP: any

    , private servicesGServ: ServicesGService
    , private authServ: AuthService

    , private salesServ: SalesService

    , private printTicketServ: PrintTicketService
    , private formaPagoServ: FormapagoService
    , private printersServ: PrintersService
  ) { }

  async ngOnInit() {

    // Al abrir, el cursor queda en la descripción (tras la animación del modal).
    // tbxDesc aún no existe en ngOnInit: se lee dentro del timeout.
    setTimeout( () => this.tbxDesc?.nativeElement.focus(), 300 );

    this.authServ.checkSession();
    this.idUserLogON = await this.authServ.getIdUserSession();

    console.log( this.ODataP )

    this.ingresosList = [];

    this.ingresoForm.idCaja = this.ODataP.idCaja;

    if( this.ODataP.idCaja > 0 ){

      this.fn_getSelectPrintByIdUser( this.idUserLogON );
      this.fn_getPreIngresosCorteCaja( this.ODataP.idCaja );

    }

  }

  //////////////////////////////////////////////////////////////////////////////////////////////////
  // SECCIÓN DE CONEXIONES AL BACK
  //////////////////////////////////////////////////////////////////////////////////////////////////

  fn_getPreIngresosCorteCaja( idCaja: number ) {

    this.ingresosList = [];

    this.bShowSpinner = true;

    this.salesServ.CGetPreIngresosCorteCaja( idCaja )
    .subscribe({
      next: ( resp: any ) => {

        if(resp.status == 0){

          this.ingresosList = resp.data.rows;

        }

        this.bShowSpinner = false;

      },
      error: (err: any) => {
        this.bShowSpinner = false;
      }
    }  );

  }

  bInsertEgreso: boolean = false;

  fn_InsertIngreso(){

    if(this.bInsertEgreso){
      return;
    }
    this.bInsertEgreso = true;

    this.servicesGServ.showDialog('¿Estás seguro?'
    , 'Está a punto de guardar el Ingreso'
    , '¿Desea continuar?'
    , 'Si', 'No')
    .afterClosed().subscribe({
      next: ( resp ) =>{

        if(resp){

          this.bShowSpinner = true;

          this.salesServ.CInsertIngresos( { ...this.ingresoForm, amount: Number( this.ingresoForm.amount ) } )
            .subscribe({
              next: (resp: ResponseDB_CRUD) => {
                this.bGuardado = true; // hubo escritura: al cerrar, el listado se recarga (analisis/047)

                if( resp.status === 0 ){
                  //this.idSale = resp.insertID;

                  this.ingresoForm.amount = '';
                  this.ingresoForm.description = '';

                  if(this.selectPrinter.idPrinter > 0){
                    this.printTicketServ.printTicket("Ingreso", resp.insertID, this.selectPrinter.idPrinter, 1);
                  }

                  this.fn_CerrarMDL();

                }

                this.servicesGServ.showSnakbar(resp.message);
                this.bShowSpinner = false;

              },
              error: (ex) => {

                this.servicesGServ.showSnakbar( ex.error.message );
                this.bShowSpinner = false;

              }
            });

        }else{
          this.bInsertEgreso = false;
        }

      }

    });

  }

  fn_disabledIngresos( idIngreso: any ){

    this.servicesGServ.showDialog('¿Estás seguro?'
                                      , 'Está a punto de deshabilitar el Ingreso'
                                      , '¿Desea continuar?'
                                      , 'Si', 'No')
    .afterClosed().subscribe({
      next: ( resp ) =>{
        if(resp){

          var paramsMDL: any = {
            actionName: 'ventas_cancelIngresoManual'
          }

          this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px')
          .afterClosed().subscribe({
            next: ( resp ) =>{

              if( resp ){

                this.bShowSpinner = true;
                this.salesServ.CDisabledIngresos( idIngreso )
                  .subscribe({
                    next: (resp: ResponseDB_CRUD) => {
                      this.bGuardado = true; // hubo escritura: al cerrar, el listado se recarga (analisis/047)
                      this.fn_getPreIngresosCorteCaja(this.ODataP.idCaja);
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

      }
    });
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

  //////////////////////////////////////////////////////////////////////////////////////////////////
  // FIN SECCIÓN DE CONEXIONES AL BACK
  //////////////////////////////////////////////////////////////////////////////////////////////////

  //////////////////////////////////////////////////////////////////////////////////////////////////
  // SECCIÓN DE EVENTOS
  //////////////////////////////////////////////////////////////////////////////////////////////////



  fn_btnRePrinter( idIngreso: any ){

    if( this.selectPrinter.idPrinter > 0 ){

      this.servicesGServ.showDialog('¿Estás seguro?'
      , 'Estás apunto de reimprimir'
      , '¿Desea continuar?'
      , 'Si', 'No')
      .afterClosed().subscribe({
        next: ( resp ) =>{

          if(resp){

            this.printTicketServ.printTicket("Ingreso", idIngreso, this.selectPrinter.idPrinter, 1);

          }

        }

      });

    }

  }

  nextInputFocus( idInput: any, milliseconds: number ) {
    setTimeout (() => {
      idInput.nativeElement.focus();
    }, milliseconds);
  }

  fn_CerrarMDL(){
    this.dialogRef.close( false );
  }

  ev_fn_description_keyup_enter(event: any){

    if(event.keyCode == 13) { // PRESS ENTER

        this.nextInputFocus( this.tbxMonto, 0 );

    }

  }

  event_fn_Amount( event: any ){

    if(event.keyCode == 13) { // PRESS ENTER

      if(this.ingresoForm.amount > 0){

        this.fn_InsertIngreso();

      }

    }

  }

  ev_fn_enableBtnSave(){

    if(this.ingresoForm.amount > 0){
        return true;
      }

      return false;

  }

  //////////////////////////////////////////////////////////////////////////////////////////////////
  // FIN SECCIÓN DE EVENTOS
  //////////////////////////////////////////////////////////////////////////////////////////////////

}
