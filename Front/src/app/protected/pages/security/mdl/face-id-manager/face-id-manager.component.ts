import { Component, Inject, OnInit } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ResponseGet } from 'src/app/interfaces/general.interfaces';
import { FaceReferenceService, fn_faceReferenciaEstado } from 'src/app/protected/services/face-reference.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { FaceVerificationComponent } from '../face-verification/face-verification.component';

// Administración del Face ID de una persona (usuario, cliente o
// empleado) — modal reutilizado desde los tres lugares que hoy lo
// necesitan, abierto siempre con un solo botón "Face ID". Consulta su
// propio estado al abrir (no depende de que el padre se lo pase).
//
// Autorización de la persona (analisis/042): casilla que se guarda al
// cambiarla, con quién y cuándo. Sin ella no se registra el Face ID, y con
// un Face ID registrado no se puede retirar. Si el servidor todavía no la
// maneja (`bConsentimientoDisponible` en false), la casilla no aparece.

@Component({
  selector: 'app-face-id-manager',
  templateUrl: './face-id-manager.component.html',
  styleUrls: ['./face-id-manager.component.css']
})
export class FaceIdManagerComponent implements OnInit {

  // true si el modal guardó algo; el listado que lo abrió solo recarga
  // en ese caso (analisis/047).
  bGuardado: boolean = false;

  tipoPersona: string = '';
  idPersona: number = 0;
  nombrePersona: string = '';
  bSoloLectura: boolean = false;

  bTieneFaceId: boolean = false;
  bCargando: boolean = false;

  bConsentimientoDisponible: boolean = false;
  bAutorizado: boolean = false;
  consentimientoPor: string = '';
  consentimientoFecha: string = '';
  bGuardandoConsentimiento: boolean = false;

  get bFaltaAutorizacion(): boolean {
    return this.bConsentimientoDisponible && !this.bAutorizado;
  }

  constructor(
    private dialogRef: MatDialogRef<FaceIdManagerComponent>
    , @Inject(MAT_DIALOG_DATA) public ODataP: any

    , private faceReferenceServ: FaceReferenceService
    , private servicesGServ: ServicesGService
    ) { }

  ngOnInit(): void {

    this.tipoPersona = this.ODataP.tipoPersona;
    this.idPersona = this.ODataP.idPersona;
    this.nombrePersona = this.ODataP.nombrePersona || '';
    this.bSoloLectura = !!this.ODataP.bSoloLectura;

    this.fn_cargarEstado();

  }

  private fn_cargarEstado() {

    if (!this.idPersona || !this.tipoPersona) {
      return;
    }

    this.bCargando = true;

    this.faceReferenceServ.CGetFaceReference( this.tipoPersona, this.idPersona )
    .subscribe({
      next: (resp: ResponseGet) => {
        const oEstado = fn_faceReferenciaEstado( resp.status === 0 ? resp.data : null );
        this.bTieneFaceId = !!oEstado.referencia;
        this.bConsentimientoDisponible = oEstado.bConsentimientoDisponible;
        this.bAutorizado = !!oEstado.consentimiento?.bAutorizado;
        this.consentimientoPor = oEstado.consentimiento?.por || '';
        this.consentimientoFecha = this.fn_fechaCorta( oEstado.consentimiento?.fecha || '' );
        this.bCargando = false;
      },
      error: () => { this.bCargando = false; }
    });

  }

  // Se guarda en el momento. Si el servidor lo rechaza (p. ej. retirar la
  // autorización con un Face ID registrado), la casilla regresa.
  fn_cambiarConsentimiento( bAutorizado: boolean ) {

    const bAnterior = this.bAutorizado;
    this.bAutorizado = bAutorizado;

    if ( !bAutorizado && this.bTieneFaceId ) {
      setTimeout(() => this.bAutorizado = bAnterior);
      this.servicesGServ.showSnakbar( 'Para retirar la autorización, primero elimina el Face ID.' );
      return;
    }

    this.bGuardandoConsentimiento = true;

    this.faceReferenceServ.CSaveFaceConsentimiento( this.tipoPersona, this.idPersona, bAutorizado )
    .subscribe({
      next: (resp: any) => {
        this.bGuardado = true; // hubo escritura: al cerrar, el listado se recarga (analisis/047)
        this.bGuardandoConsentimiento = false;
        this.servicesGServ.showSnakbar( resp.message );
        if ( resp.status === 0 ) {
          this.fn_cargarEstado();
        } else {
          this.bAutorizado = bAnterior;
        }
      },
      error: () => {
        this.bGuardandoConsentimiento = false;
        this.bAutorizado = bAnterior;
        this.servicesGServ.showSnakbar( "Problemas con el servicio" );
      }
    });

  }

  // 'YYYY-MM-DD HH:mm[:ss]' → 'DD/MM/YYYY HH:mm'; otro formato se deja igual.
  private fn_fechaCorta( sFecha: string ): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec( sFecha );
    if ( !m ) {
      return sFecha;
    }
    return `${ m[3] }/${ m[2] }/${ m[1] }${ m[4] ? ` ${ m[4] }:${ m[5] }` : '' }`;
  }

  fn_crearActualizar() {

    if ( this.bFaltaAutorizacion ) {
      return;
    }

    this.servicesGServ.showModalWithParams( FaceVerificationComponent, {
      modo: 'ENROLAR',
      tipoPersona: this.tipoPersona,
      idPersona: this.idPersona,
      nombrePersona: this.nombrePersona
    }, '480px')
    .afterClosed().subscribe({
      next: ( resp: any ) => {
        if ( resp?.ok ) {
          this.bTieneFaceId = true;
          this.bGuardado = true; // hubo escritura: al cerrar, el listado se recarga (analisis/047)
        }
      }
    });

  }

  fn_eliminar() {

    this.servicesGServ.showDialog('¿Estás seguro?'
      , 'Está a punto de eliminar el Face ID registrado. Ya no podrá usarse para identificar a esta persona (checador, login, autorizaciones).'
      , '¿Desea continuar?'
      , 'Si', 'No')
    .afterClosed().subscribe({
      next: ( resp: any ) => {
        if ( resp ) {

          this.bCargando = true;

          this.faceReferenceServ.CDeleteFaceReference( this.tipoPersona, this.idPersona )
          .subscribe({
            next: (resp2: any) => {
              this.bGuardado = true; // hubo escritura: al cerrar, el listado se recarga (analisis/047)
              this.servicesGServ.showSnakbar( resp2.message );
              this.bCargando = false;
              if ( resp2.status === 0 ) {
                this.bTieneFaceId = false;
              }
            },
            error: () => {
              this.servicesGServ.showSnakbar( "Problemas con el servicio" );
              this.bCargando = false;
            }
          });

        }
      }
    });

  }

  fn_close() {
    this.dialogRef.close();
  }

}
