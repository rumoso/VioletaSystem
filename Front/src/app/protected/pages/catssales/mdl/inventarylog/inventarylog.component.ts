import { Component, ElementRef, Inject, ViewChild } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { environment } from 'src/environments/environment';
import { ElectronicMoneyMDLComponent } from '../electronic-money-mdl/electronic-money-mdl.component';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { DateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { AuthService } from 'src/app/auth/services/auth.service';
import { ProductsService } from 'src/app/protected/services/products.service';
import { ResponseDB_CRUD, ResponseGet } from 'src/app/protected/interfaces/global.interfaces';
import { HttpErrorResponse } from '@angular/common/http';
import { ActionAuthorizationComponent } from '../../../security/users/mdl/action-authorization/action-authorization.component';

@Component({
  selector: 'app-inventarylog',
  templateUrl: './inventarylog.component.html',
  styleUrls: ['./inventarylog.component.css']
})
export class InventarylogComponent {

  // true si el modal guardó algo; el listado que lo abrió solo recarga
  // en ese caso (analisis/047).
  bGuardado: boolean = false;

//////////////////////////////////////////////////////////////////////////////////////////////////
// SECCIÓN DE VARIABLES
//////////////////////////////////////////////////////////////////////////////////////////////////

private _appMain: string = environment.appMain;

@ViewChild('tbxNoEntrada') tbxNoEntrada!: ElementRef;
@ViewChild('tbxDescription') tbxDescription!: ElementRef;
@ViewChild('tbxCantidad') tbxCantidad!: ElementRef;

title: string = 'Inventario';
bShowSpinner: boolean = false;

idUserLogON: number = 0;

inventaryLogForm: any = {

  idProduct: 0,
  cantidad: null,
  description: '',
  noEntrada: '',
  idUserAutorizante: 0,
  newPrice: null,
  newCost: null

};

// Cantidad, costo y precio se muestran vacíos (placeholder 0); al Back
// siempre viajan como número.
private fn_datosParaGuardar(): any {
  return {
    ...this.inventaryLogForm,
    cantidad: Number( this.inventaryLogForm.cantidad ) || 0,
    newPrice: Number( this.inventaryLogForm.newPrice ) || 0,
    newCost: Number( this.inventaryLogForm.newCost ) || 0
  };
}

//-------------------------------

//////////////////////////////////////////////////////////////////////////////////////////////////
// FIN SECCIÓN DE VARIABLES
//////////////////////////////////////////////////////////////////////////////////////////////////

constructor(
  private dialogRef: MatDialogRef<ElectronicMoneyMDLComponent>
  ,@Inject(MAT_DIALOG_DATA) public ODataP: any


  , private servicesGServ: ServicesGService

  , private _adapter: DateAdapter<any>
  , @Inject(MAT_DATE_LOCALE) private _locale: string

  , private authServ: AuthService

  , private productsServ: ProductsService

  ) { }

  async ngOnInit() {

    this.authServ.checkSession();
    this.idUserLogON = await this.authServ.getIdUserSession();

    this._locale = 'mx';
    this._adapter.setLocale(this._locale);

    this.inventaryLogForm.idProduct = this.ODataP.idProduct;

    // Foco inicial en # Entrada. El input se resuelve al disparar el
    // timeout: aquí el ViewChild puede no existir todavía.
    setTimeout (() => {
      this.tbxNoEntrada?.nativeElement?.focus();
    }, 300);

  }

  public nextInputFocus( idInput: any, milliseconds: number ) {
    setTimeout (() => {
      idInput?.nativeElement?.focus();
    }, milliseconds);
}


//////////////////////////////////////////////////////////////////////////////////////////////////
// SECCIÓN DE CONEXIONES AL BACK
//////////////////////////////////////////////////////////////////////////////////////////////////

bInsertInventaryLog: boolean = false;
bShowActionAuthorization: boolean = false;
fn_insertInventaryLog() {

  if(this.bInsertInventaryLog){
    return;
  }

  if( this.fn_validForm() ){

    this.bInsertInventaryLog = true;

    this.servicesGServ.showDialog('¿Estás seguro?'
    , 'Está a punto de modificar el inventario del producto'
    , '¿Desea continuar?'
    , 'Si', 'No')
      .afterClosed().subscribe({
      next: ( resp: any ) =>{

        this.bInsertInventaryLog = false;

        if(resp){

          if( this.inventaryLogForm.cantidad > 0 ){

            this.bShowSpinner = true;

            this.inventaryLogForm.idUserAutorizante = 0;

            this.productsServ.CInsertInventaryLog( this.fn_datosParaGuardar() )
              .subscribe({
              next: (resp: ResponseDB_CRUD) => {
                this.bGuardado = true; // hubo escritura: al cerrar, el listado se recarga (analisis/047)

                if( resp.status === 0 ){
                  this.servicesGServ.showAlert('S', 'OK!', resp.message, true);
                  this.fn_CerrarMDL();
                }
                else{
                  this.servicesGServ.showAlert('W', 'Alerta!', resp.message, true);
                }

                this.bShowSpinner = false;

                this.event_clear();

              },
              error: (ex) => {

                this.servicesGServ.showSnakbar( "Problemas con el servicio" );
                this.bShowSpinner = false;

              }
            })

          }else{

            var paramsMDL: any = {
              actionName: 'prod_SalidaInventario'
              , bShowAlert: false
            }

            this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px')
            .afterClosed().subscribe({
              next: ( resp ) =>{

                if( resp ){

                  this.bShowActionAuthorization = false;

                  this.bShowSpinner = true;

                  this.inventaryLogForm.idUserAutorizante = resp;

                  this.productsServ.CInsertInventaryLog( this.fn_datosParaGuardar() )
                    .subscribe({
                    next: (resp: ResponseDB_CRUD) => {
                      this.bGuardado = true; // hubo escritura: al cerrar, el listado se recarga (analisis/047)

                      if( resp.status === 0 ){
                        this.servicesGServ.showAlert('S', 'OK!', resp.message, true);
                        this.fn_CerrarMDL();
                      }
                      else{
                        this.servicesGServ.showAlert('W', 'Alerta!', resp.message, true);
                      }

                      this.bShowSpinner = false;

                      this.event_clear();

                    },
                    error: (ex) => {

                      this.servicesGServ.showSnakbar( "Problemas con el servicio" );
                      this.bShowSpinner = false;

                    }
                  })

                }
                else{
                  this.bShowActionAuthorization = false;
                }

              }
            });

          }

        }
      }
    });

  }

}


//////////////////////////////////////////////////////////////////////////////////////////////////
// FIN SECCIÓN DE CONEXIONES AL BACK
//////////////////////////////////////////////////////////////////////////////////////////////////

//////////////////////////////////////////////////////////////////////////////////////////////////
// SECCIÓN DE MÉTODOS CON EL FRONT
//////////////////////////////////////////////////////////////////////////////////////////////////

fn_CerrarMDL(){
  this.dialogRef.close( true );
}

// Válido si hay producto y una cantidad distinta de cero (vacía cuenta como cero)
fn_validForm(): boolean {
  const cantidad = Math.round( Number( this.inventaryLogForm.cantidad ) || 0 );
  return this.inventaryLogForm.idProduct > 0 && cantidad != 0;
}

// Enfoca un input por id (los de costo/precio no tienen ViewChild)
fn_focusById( id: string ){
  setTimeout(() => {
    document.getElementById( id )?.focus();
  }, 0);
}

//////////////////////////////////////////////////////////////////////////////////////////////////
// FIN SECCIÓN DE MÉTODOS CON EL FRONT
//////////////////////////////////////////////////////////////////////////////////////////////////

//////////////////////////////////////////////////////////////////////////////////////////////////
// SECCIÓN DE EVENTOS
//////////////////////////////////////////////////////////////////////////////////////////////////

event_clear(){
  this.inventaryLogForm.description = '';
  this.inventaryLogForm.cantidad = null;
  this.nextInputFocus( this.tbxDescription, 500 );

}

ev_fn_noEntrada_keyup_enter(event: any){

  if(event.keyCode == 13) { // PRESS ENTER

    event.preventDefault();
    this.nextInputFocus( this.tbxDescription, 0 );

  }

}

ev_fn_description_keyup_enter(event: any){

  if(event.keyCode == 13) { // PRESS ENTER

    event.preventDefault();
    if( (this.inventaryLogForm.description || '').length > 0 ){
      this.nextInputFocus( this.tbxCantidad, 0 );
    }

  }

}

ev_fn_amount_keyup_enter(event: any){

  if(event.keyCode == 13) { // PRESS ENTER

    event.preventDefault();
    // Cantidad → Nuevo costo
    if( this.fn_validForm() ){
      this.fn_focusById( 'tbxCostM' );
    }

  }

}

ev_fn_newCost_keyup_enter(event: any){

  if(event.keyCode == 13) { // PRESS ENTER

    event.preventDefault();
    // Nuevo costo → Nuevo precio
    this.fn_focusById( 'tbxPriceM' );

  }

}

ev_fn_newPrice_keyup_enter(event: any){

  if(event.keyCode == 13) { // PRESS ENTER

    event.preventDefault();
    // Último campo: guarda solo si el formulario es válido
    if( this.fn_validForm() ){
      this.fn_insertInventaryLog();
    }

  }

}
//////////////////////////////////////////////////////////////////////////////////////////////////
// FIN SECCIÓN DE EVENTOS
//////////////////////////////////////////////////////////////////////////////////////////////////

//////////////////////////////////////////////////////////////////////////////////////////////////
// SECCIÓN DE COMBOS
//////////////////////////////////////////////////////////////////////////////////////////////////







//////////////////////////////////////////////////////////////////////////////////////////////////
// FIN SECCIÓN DE COMBOS
//////////////////////////////////////////////////////////////////////////////////////////////////


}
