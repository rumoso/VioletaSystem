import { HttpErrorResponse } from '@angular/common/http';
import { Component, Inject } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { TimecardService } from 'src/app/protected/services/timecard.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';

// Comentario de RH sobre el día de un empleado (analisis/062). Los
// marcajes no se tocan: el comentario solo deja constancia (ej. "se le
// permitió el retardo") y no cambia horas ni retardos. No se edita ni se
// borra: si hay que aclarar, se agrega otro.
// Parámetros: idEmpleado, nombreEmpleado, fecha (YYYY-MM-DD) y fechaDesc.
// Cierra con true si se guardó.
@Component({
  selector: 'app-timecard-comentar',
  templateUrl: './timecard-comentar.component.html',
  styleUrls: ['../../../estilos/vio-lista.css', '../../../estilos/vio-modal.css', './timecard-comentar.component.css']
})
export class TimecardComentarComponent {

  readonly iMaxComentario: number = 500;

  comentarioForm: FormGroup;
  bGuardando: boolean = false;

  constructor(
    private dialogRef: MatDialogRef<TimecardComentarComponent>
    , @Inject(MAT_DIALOG_DATA) public ODataP: any
    , private fb: FormBuilder
    , private timecardServ: TimecardService
    , private servicesGServ: ServicesGService
  ) {
    this.comentarioForm = this.fb.group({
      comentario: [ '', [ Validators.required, Validators.maxLength( this.iMaxComentario ), this.fn_noSoloEspacios ] ]
    });
  }

  get iCaracteres(): number {
    return String( this.comentarioForm.get('comentario')?.value || '' ).length;
  }

  fn_noSoloEspacios( control: any ): any {
    return String( control.value || '' ).trim().length === 0 ? { soloEspacios: true } : null;
  }

  fn_guardar(): void {

    if( this.comentarioForm.invalid || this.bGuardando ){
      this.comentarioForm.markAllAsTouched();
      return;
    }

    this.bGuardando = true;

    const comentario = String( this.comentarioForm.value.comentario ).trim();

    this.timecardServ.CInsertComentarioAsistencia( this.ODataP.idEmpleado, this.ODataP.fecha, comentario )
      .subscribe({
        next: (resp: any) => {
          this.bGuardando = false;
          this.servicesGServ.showSnakbar( resp.message );
          if( resp.status === 0 ){
            this.dialogRef.close( true );
          }
        },
        error: (ex: HttpErrorResponse) => {
          console.log( ex );
          this.bGuardando = false;
          this.servicesGServ.showSnakbar( 'Problemas con el servicio' );
        }
      });

  }

  fn_cerrar(): void {
    this.dialogRef.close();
  }

}
