import { HttpErrorResponse } from '@angular/common/http';
import { Component, Inject } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { NominaService } from 'src/app/protected/services/nomina.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { ActionAuthorizationComponent } from '../../../security/users/mdl/action-authorization/action-authorization.component';

// Registrar el pago por transferencia de un recibo aprobado (analisis/054):
// referencia obligatoria y la firma de conformidad del empleado (código o
// rostro). La firma se pide al final y se manda en ese momento: no se
// guarda en el componente. Sin egreso de caja. Cierra con true si se
// registró.
@Component({
  selector: 'app-nomina-pago-transferencia',
  templateUrl: './nomina-pago-transferencia.component.html',
  styleUrls: ['../../../estilos/vio-lista.css', '../../../estilos/vio-modal.css']
})
export class NominaPagoTransferenciaComponent {

  readonly iMaxReferencia: number = 100;

  bShowSpinner: boolean = false;
  sError: string = '';

  pagoForm: FormGroup;

  constructor(
    private dialogRef: MatDialogRef<NominaPagoTransferenciaComponent>
    , @Inject(MAT_DIALOG_DATA) public ODataP: any
    , private fb: FormBuilder
    , private nominaServ: NominaService
    , private servicesGServ: ServicesGService
  ) {
    this.pagoForm = this.fb.group({
      referenciaPago: [ '', [ Validators.required, Validators.maxLength( this.iMaxReferencia ) ] ]
    });
  }

  fn_firmarYRegistrar(): void {

    this.sError = '';
    if( this.pagoForm.invalid || !String( this.pagoForm.value.referenciaPago || '' ).trim() ){
      this.pagoForm.markAllAsTouched();
      return;
    }

    this.servicesGServ.showModalWithParams(ActionAuthorizationComponent, {
      bIdentificar: true,
      sTitulo: `Firma del empleado: ${ this.ODataP?.nombreEmpleado || '' }`
    }, '400px')
    .afterClosed().subscribe({
      next: ( oFirma: any ) => {
        if( oFirma && ( oFirma.authorizationCode || oFirma.ticket ) ){
          this.fn_registrar( oFirma );
        }
      }
    });
  }

  private fn_registrar( oFirma: any ): void {

    this.bShowSpinner = true;
    this.nominaServ.CPagarTransferencia( this.ODataP.idNominaRecibo, String( this.pagoForm.value.referenciaPago ).trim(), oFirma )
      .subscribe({
        next: ( resp: any ) => {
          this.bShowSpinner = false;
          if( resp.status === 0 ){
            this.servicesGServ.showSnakbar( resp.message );
            this.dialogRef.close( true );
          }else{
            this.sError = resp.message;
          }
        },
        error: ( ex: HttpErrorResponse ) => {
          console.log( ex );
          this.bShowSpinner = false;
          this.sError = 'Problemas con el servicio.';
        }
      });
  }

  fn_cerrar(): void {
    this.dialogRef.close( false );
  }

}
