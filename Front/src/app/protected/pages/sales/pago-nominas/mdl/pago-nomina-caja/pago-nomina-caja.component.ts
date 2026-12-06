import { HttpErrorResponse } from '@angular/common/http';
import { Component, Inject, OnInit } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ResponseGet } from 'src/app/interfaces/general.interfaces';
import { NominaService } from 'src/app/protected/services/nomina.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { ActionAuthorizationComponent } from '../../../../security/users/mdl/action-authorization/action-authorization.component';

// Pagar en caja un recibo de nómina aprobado (analisis/054).
//
// - Muestra el nombre y el periodo; el neto NO se muestra: solo va en el
//   tooltip de un ícono discreto, y se pide al abrir el modal (la lista no
//   lo trae).
// - Dos firmas, cada una con código o rostro: quien recibe (el empleado) y
//   quien entrega (el cajero). Si el usuario conectado ES el empleado del
//   recibo, una sola firma vale por las dos.
// - Las firmas no se guardan en el componente: se capturan al final y se
//   mandan en ese mismo momento. El servidor valida quién firmó.
//
// Cierra con el folio del egreso si se pagó.
@Component({
  selector: 'app-pago-nomina-caja',
  templateUrl: './pago-nomina-caja.component.html',
  styleUrls: ['../../../../estilos/vio-lista.css', '../../../../estilos/vio-modal.css', './pago-nomina-caja.component.css']
})
export class PagoNominaCajaComponent implements OnInit {

  bShowSpinner: boolean = false;
  sError: string = '';
  sNetoTooltip: string = '';

  constructor(
    private dialogRef: MatDialogRef<PagoNominaCajaComponent>
    , @Inject(MAT_DIALOG_DATA) public ODataP: any
    , private nominaServ: NominaService
    , private servicesGServ: ServicesGService
  ) { }

  get recibo(): any {
    return this.ODataP?.recibo || {};
  }

  // El cajero cobra su propia nómina: una sola firma.
  get bUnaFirma(): boolean {
    return Number( this.ODataP?.idUserLogON ) > 0
      && Number( this.ODataP?.idUserLogON ) === Number( this.recibo.idUser );
  }

  get sPeriodo(): string {
    return `${ this.recibo.fechaInicioDesc || '' } – ${ this.recibo.fechaFinDesc || '' }`;
  }

  ngOnInit(): void {
    this.fn_cargarNeto();
  }

  private fn_cargarNeto(): void {

    this.nominaServ.CGetNetoParaPago( this.recibo.id, this.ODataP.idCaja )
      .subscribe({
        next: ( resp: ResponseGet ) => {
          if( resp.status === 0 ){
            const nNeto = Math.round( ( Number( resp.data?.neto ) || 0 ) * 100 ) / 100;
            this.sNetoTooltip = nNeto.toLocaleString( 'es-MX', { style: 'currency', currency: 'MXN' } );
          }else{
            this.sError = resp.message;
          }
        },
        error: ( ex: HttpErrorResponse ) => {
          console.log( ex );
          this.sError = 'Problemas con el servicio.';
        }
      });
  }

  private fn_pedirFirma( sTitulo: string ): Promise<any> {
    return new Promise<any>( ( resolve ) => {
      this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, {
        bIdentificar: true,
        sTitulo
      }, '400px')
      .afterClosed().subscribe({
        next: ( oFirma: any ) => resolve( oFirma && ( oFirma.authorizationCode || oFirma.ticket ) ? oFirma : null ),
        error: () => resolve( null )
      });
    });
  }

  async fn_firmarYPagar(): Promise<void> {

    this.sError = '';

    if( this.bUnaFirma ){
      const oFirma = await this.fn_pedirFirma( 'Firma como quien recibe y quien entrega' );
      if( !oFirma ) { return; }
      this.fn_pagar( oFirma, null );
      return;
    }

    const oFirmaEmpleado = await this.fn_pedirFirma( `Firma de quien recibe (empleado): ${ this.recibo.nombreEmpleado || '' }` );
    if( !oFirmaEmpleado ) { return; }

    const oFirmaCajero = await this.fn_pedirFirma( 'Firma de quien entrega (cajero)' );
    if( !oFirmaCajero ) { return; }

    this.fn_pagar( oFirmaEmpleado, oFirmaCajero );
  }

  private fn_pagar( oFirmaEmpleado: any, oFirmaCajero: any ): void {

    this.bShowSpinner = true;
    this.nominaServ.CPagarEnCaja( this.recibo.id, this.ODataP.idCaja, oFirmaEmpleado, oFirmaCajero )
      .subscribe({
        next: ( resp: any ) => {
          this.bShowSpinner = false;
          if( resp.status === 0 ){
            this.servicesGServ.showSnakbar( resp.message );
            this.dialogRef.close( resp.data?.idEgreso || true );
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
    this.dialogRef.close( null );
  }

}
