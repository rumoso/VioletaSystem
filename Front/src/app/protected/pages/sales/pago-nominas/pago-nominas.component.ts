import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { AuthService } from 'src/app/auth/services/auth.service';
import { Pagination, ResponseGet } from 'src/app/interfaces/general.interfaces';
import { CajaImpresoraService } from 'src/app/protected/services/caja-impresora.service';
import { NominaService } from 'src/app/protected/services/nomina.service';
import { PageTitleService } from 'src/app/protected/services/page-title.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { PagoNominaCajaComponent } from './mdl/pago-nomina-caja/pago-nomina-caja.component';

// Pago de nóminas en caja (analisis/054): recibos APROBADOS en efectivo de
// los empleados de la sucursal de la caja seleccionada. A propósito NO se
// muestra ningún importe ni total (la respuesta del Back tampoco los
// trae): solo empleado y periodo. El neto se ve únicamente en el modal de
// pago, en el tooltip de un ícono discreto.
@Component({
  selector: 'app-pago-nominas',
  templateUrl: './pago-nominas.component.html',
  styleUrls: ['../../estilos/vio-lista.css', '../egresos-list/egresos-list.component.css', './pago-nominas.component.css']
})
export class PagoNominasComponent implements OnInit, OnDestroy {

  idUserLogON: number = 0;
  bShowSpinner: boolean = false;
  oData: any[] = [];
  sBuscar: string = '';

  pagination: Pagination = {
    search: '',
    length: 0,
    pageSize: 10,
    pageIndex: 0,
    pageSizeOptions: [5, 10, 25, 100]
  };

  private subCaja?: Subscription;

  constructor(
    private authServ: AuthService
    , private nominaServ: NominaService
    , public cajaImpServ: CajaImpresoraService
    , private servicesGServ: ServicesGService
    , private pageTitleServ: PageTitleService
  ) { }

  get idCaja(): number {
    return Number( this.cajaImpServ.selectCajas.idCaja ) || 0;
  }

  async ngOnInit() {

    this.authServ.checkSession();
    this.pageTitleServ.set('payments', 'Pago de nóminas', 'Recibos aprobados por pagar en efectivo en esta caja');
    this.idUserLogON = await this.authServ.getIdUserSession();

    // Si abren o cierran la caja en "Mi cuenta", la lista se recarga.
    this.subCaja = this.cajaImpServ.cambio$.subscribe( () => this.fn_cargar() );
    this.cajaImpServ.fn_cargar( this.idUserLogON );
  }

  ngOnDestroy(): void {
    this.subCaja?.unsubscribe();
    this.pageTitleServ.clear();
  }

  fn_buscar(): void {
    this.pagination.search = String( this.sBuscar || '' ).trim();
    this.pagination.pageIndex = 0;
    this.fn_cargar();
  }

  fn_limpiar(): void {
    this.sBuscar = '';
    this.fn_buscar();
  }

  changePagination( pag: Pagination ): void {
    this.pagination = pag;
    this.fn_cargar();
  }

  fn_cargar(): void {

    if( !( this.idCaja > 0 ) ){
      this.oData = [];
      this.pagination.length = 0;
      return;
    }

    this.bShowSpinner = true;
    this.nominaServ.CGetRecibosPorPagarEnCaja(
      this.idCaja
      , this.pagination.search
      , this.pagination.pageIndex * this.pagination.pageSize
      , this.pagination.pageSize
    ).subscribe({
      next: ( resp: ResponseGet ) => {
        this.bShowSpinner = false;
        if( resp.status === 0 ){
          this.oData = resp.data?.rows || [];
          this.pagination.length = Number( resp.data?.count ) || 0;
        }else{
          this.oData = [];
          this.pagination.length = 0;
          this.servicesGServ.showAlertIA( resp );
        }
      },
      error: ( ex: HttpErrorResponse ) => {
        console.log( ex );
        this.bShowSpinner = false;
        this.servicesGServ.showSnakbar( 'Problemas con el servicio.' );
      }
    });
  }

  fn_pagar( item: any ): void {

    if( !( this.idCaja > 0 ) ){
      this.servicesGServ.showSnakbar( 'Abre una caja en "Mi cuenta" para pagar nóminas.' );
      return;
    }

    this.servicesGServ.showModalWithParams( PagoNominaCajaComponent, {
      idCaja: this.idCaja,
      idUserLogON: this.idUserLogON,
      recibo: item
    }, '480px')
    .afterClosed().subscribe({
      next: ( idEgreso: any ) => {
        if( idEgreso ){
          // El renglón sale de la lista: ya no está por pagar.
          this.oData = this.oData.filter( r => r.id !== item.id );
          this.pagination.length = Math.max( 0, this.pagination.length - 1 );
          if( this.oData.length === 0 && this.pagination.length > 0 ){
            this.pagination.pageIndex = Math.max( 0, this.pagination.pageIndex - 1 );
            this.fn_cargar();
          }
        }
      }
    });
  }

  fn_periodo( item: any ): string {
    return `${ item.fechaInicioDesc || '' } – ${ item.fechaFinDesc || '' }`;
  }

}
