import { HttpErrorResponse } from '@angular/common/http';
import { Component, Inject, OnDestroy, OnInit } from '@angular/core';
import { DateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { AuthService } from 'src/app/auth/services/auth.service';
import { Pagination, ResponseGet } from 'src/app/interfaces/general.interfaces';
import { CajasService } from 'src/app/protected/services/cajas.service';
import { PrintTicketService } from 'src/app/protected/services/print-ticket.service';
import { SalesService } from 'src/app/protected/services/sales.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { PageTitleService } from 'src/app/protected/services/page-title.service';
import { environment } from 'src/environments/environment';
import { CajaImpresoraService } from 'src/app/protected/services/caja-impresora.service';
import { ChangepwdsecretwordComponent } from '../../security/mdl/changepwdsecretword/changepwdsecretword.component';
import { ResponseDB_CRUD } from 'src/app/protected/interfaces/global.interfaces';
import { CortecajadetailComponent } from '../mdl/cortecajadetail/cortecajadetail.component';
import { VistaLista } from 'src/app/protected/utils/vista-lista';

@Component({
  selector: 'app-cortes-caja',
  templateUrl: './cortes-caja.component.html',
  styleUrls: ['../../estilos/vio-lista.css', './cortes-caja.component.css']
})
export class CortesCajaComponent implements OnInit, OnDestroy {

  oVista = new VistaLista( 'cortesCaja' );

  //////////////////////////////////////////////////////////////////////////////////////////////////
// SECCIÓN DE VARIABLES
//////////////////////////////////////////////////////////////////////////////////////////////////

private _appMain: string = environment.appMain;

title: string = 'Cortes de caja';
bShowSpinner: boolean = false;

panelOpenState: boolean = false;

idUserLogON: number = 0;

cortesCajaList: any[] = [];

// Importes de los cortes (analisis/059). Solo llegan con el permiso
// especial `cortecaja_VerIngresoReal`: el servidor decide.
bVerIngresoReal: boolean = false;
oTotales: any = null;

//-------------------------------
// VARIABLES PARA LA PAGINACIÓN
iRows: number = 0;
pagination: Pagination = {
  search:'',
  length: 10,
  pageSize: 10,
  pageIndex: 0,
  pageSizeOptions: [5, 10, 25, 100]
}
//-------------------------------

parametersForm: any = {
  idSucursal: 0,
  sucursalDesc: '',

  idCaja: 0,
  cajaDesc: '',

  createDateStart: '',
  createDateEnd: '',

};

// Impresora del usuario: se elige en "Mi cuenta" y vive en
// CajaImpresoraService (mismo objeto en todas las pantallas).
get selectPrinter(): any {
  return this.cajaImpServ.selectPrinter;
}

get bAvisoSinImpresora(): boolean {
  return this.cajaImpServ.bCargado && !this.cajaImpServ.bConImpresora;
}

fn_abrirMiCuentaCaja(): void {
  this.servicesGServ.showModalWithParams( ChangepwdsecretwordComponent, { sAbrir: 'caja' }, '560px' );
}


//////////////////////////////////////////////////////////////////////////////////////////////////
// FIN SECCIÓN DE VARIABLES
//////////////////////////////////////////////////////////////////////////////////////////////////

constructor(
private servicesGServ: ServicesGService

, private _adapter: DateAdapter<any>
, @Inject(MAT_DATE_LOCALE) private _locale: string

, private authServ: AuthService
, private salesServ: SalesService
, private cajasServ: CajasService
, private printTicketServ: PrintTicketService
, private cajaImpServ: CajaImpresoraService
, private pageTitleServ: PageTitleService

) { }

ngOnDestroy(): void {
  this.pageTitleServ.clear();
}

async ngOnInit() {

  this.authServ.checkSession();
  this.idUserLogON = await this.authServ.getIdUserSession();

  this.pageTitleServ.set('point_of_sale', 'Cortes de Caja', 'Historial de cortes por caja y sucursal');

  this._locale = 'mx';
  this._adapter.setLocale(this._locale);

  this.fn_getCorteCajaListWithPage();
  this.cajaImpServ.fn_cargar( this.idUserLogON, true );

}

////************************************************ */
  // MÉTODOS DE PAGINACIÓN
  changePagination(pag: Pagination) {
    this.pagination = pag;
    this.fn_getCorteCajaListWithPage();
  }

  onChangeEvent(event: any){
    this.pagination.search = event.target.value;
    this.pagination.pageIndex = 0;
    this.fn_getCorteCajaListWithPage();
  }
  ////************************************************ */

  changeRoute( route: string ): void {
    this.servicesGServ.changeRoute( `/${ this._appMain }/${ route }` );
  }


//////////////////////////////////////////////////////////////////////////////////////////////////
// SECCIÓN DE CONEXIONES AL BACK
//////////////////////////////////////////////////////////////////////////////////////////////////

  fn_getCorteCajaListWithPage() {

    // El SP compara `createDate BETWEEN inicio AND fin` sobre un DATETIME:
    // el fin va hasta las 23:59:59 para incluir los cortes de ese día. Con
    // una sola fecha capturada se busca solo ese día.
    const sInicio = this.parametersForm.createDateStart || this.parametersForm.createDateEnd || '';
    const sFin = this.parametersForm.createDateEnd || this.parametersForm.createDateStart || '';

    let OServParams: any = {
      createDateStart: sInicio ? `${ sInicio } 00:00:00` : ''
      , createDateEnd: sFin ? `${ sFin } 23:59:59` : ''
      , idSucursal: this.parametersForm.idSucursal
      , idCaja: this.parametersForm.idCaja
    }

    this.bShowSpinner = true;
    this.salesServ.CGetCorteCajaListWithPage( this.pagination, OServParams )
    .subscribe({
      next: (resp: ResponseGet) => {
        this.cortesCajaList = resp.data.rows || [];
        this.pagination.length = resp.data.count || 0;
        this.bVerIngresoReal = !!resp.data.bVerIngresoReal;
        this.oTotales = resp.data.totales || null;
        this.bShowSpinner = false;
      },
      error: (ex: HttpErrorResponse) => {
        this.servicesGServ.showSnakbar( ex.error.data );
        this.bShowSpinner = false;
      }
    })

  }

//////////////////////////////////////////////////////////////////////////////////////////////////
// FIN SECCIÓN DE CONEXIONES AL BACK
//////////////////////////////////////////////////////////////////////////////////////////////////

//////////////////////////////////////////////////////////////////////////////////////////////////
// SECCIÓN DE MÉTODOS CON EL FRONT
//////////////////////////////////////////////////////////////////////////////////////////////////


// Buscar desde el botón o con Enter: siempre desde la primera página.
fn_buscar(){

  if( this.parametersForm.createDateStart && this.parametersForm.createDateEnd
    && this.parametersForm.createDateStart > this.parametersForm.createDateEnd ){
    this.servicesGServ.showSnakbar( 'La fecha "desde" no puede ser mayor que la fecha "hasta".' );
    return;
  }

  this.pagination.pageIndex = 0;
  this.fn_getCorteCajaListWithPage();

}

fn_ClearFilters(){

  this.parametersForm = {
    idSucursal: 0,
    sucursalDesc: '',

    idCaja: 0,
    cajaDesc: '',

    createDateStart: '',
    createDateEnd: '',
  };

  this.fn_buscar();

}

fn_btnRePrinter( idCorteCaja: any ){

  if( this.selectPrinter.idPrinter > 0 ){

    this.servicesGServ.showDialog('¿Estás seguro?'
    , 'Estás apunto de reimprimir este corte de caja'
    , '¿Desea continuar?'
    , 'Si', 'No')
    .afterClosed().subscribe({
      next: ( resp ) =>{

        if(resp){

          this.printTicketServ.printTicket("CorteCaja", idCorteCaja, this.selectPrinter.idPrinter, 1);

        }

      }

    });

  }

}


//////////////////////////////////////////////////////////////////////////////////////////////////
// FIN SECCIÓN DE MÉTODOS CON EL FRONT
//////////////////////////////////////////////////////////////////////////////////////////////////

//////////////////////////////////////////////////////////////////////////////////////////////////
// SECCIÓN DE EVENTOS
//////////////////////////////////////////////////////////////////////////////////////////////////

fn_ShowCorteCajaDetail( idCorteCaja: any ){

  var paramsMDL: any = {
    idCorteCaja: idCorteCaja
  }

  this.servicesGServ.showModalWithParams( CortecajadetailComponent, paramsMDL, '2000px')
  .afterClosed().subscribe({
    next: ( resp ) =>{

    }
  });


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
