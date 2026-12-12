import { HttpErrorResponse } from '@angular/common/http';
import { Component, Inject, OnDestroy, OnInit } from '@angular/core';
import { DateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { AuthService } from 'src/app/auth/services/auth.service';
import { Pagination, ResponseGet } from 'src/app/interfaces/general.interfaces';
import { PrintTicketService } from 'src/app/protected/services/print-ticket.service';
import { PrintersService } from 'src/app/protected/services/printers.service';
import { SalesService } from 'src/app/protected/services/sales.service';
import { UsersService } from 'src/app/protected/services/users.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { PageTitleService } from 'src/app/protected/services/page-title.service';
import { environment } from 'src/environments/environment';
import { VistaLista } from 'src/app/protected/utils/vista-lista';
import { CajaImpresoraService } from 'src/app/protected/services/caja-impresora.service';

@Component({
  selector: 'app-egresos-list',
  templateUrl: './egresos-list.component.html',
  styleUrls: ['../../estilos/vio-lista.css', './egresos-list.component.css']
})
export class EgresosListComponent implements OnInit, OnDestroy {

  oVista = new VistaLista( 'egresosList' );

// #region VARIABLES

private _appMain: string = environment.appMain;

idUserLogON: number = 0;

bShowSpinner: boolean = false;
oData: any[] = [];
panelOpenState: boolean = false;

egresoForm: any = {
  date: '',
  description: '',
  amount: 0
};

selectPrinter: any = {
  idSucursal: 0,
  idPrinter: 0,
  printerName: ''
}

//-------------------------------
// VARIABLES PARA LA PAGINACIÓN
iRows: number = 0;
pagination: Pagination = {
  search:'',
  length: 0,
  pageSize: 10,
  pageIndex: 0,
  pageSizeOptions: [5, 10, 25, 100]
}
//-------------------------------

// #endregion

constructor(
    private cajaImpServ: CajaImpresoraService,
  private servicesGServ: ServicesGService

  , private _adapter: DateAdapter<any>
  , @Inject(MAT_DATE_LOCALE) private _locale: string

  , private authServ: AuthService
  , private userServ: UsersService
  , private salesServ: SalesService
  , private printersServ: PrintersService
  , private printTicketServ: PrintTicketService
  , private pageTitleServ: PageTitleService
  ) { }

ngOnDestroy(): void {
  this.pageTitleServ.clear();
}

async ngOnInit() {

  this.authServ.checkSession();
  this.pageTitleServ.set('money_off', 'Egresos', 'Salidas de dinero registradas en caja');
  this.idUserLogON = await this.authServ.getIdUserSession();

  this._locale = 'mx';
  this._adapter.setLocale(this._locale);

  this.fn_getSelectPrintByIdUser( this.idUserLogON );
  this.fn_getEgresosListWithPage();
}



// #region MÉTODOS DEL FRONT

////************************************************ */
    // MÉTODOS DE PAGINACIÓN
    changePagination(pag: Pagination) {
      this.pagination = pag;
      this.fn_getEgresosListWithPage();
    }

    onChangeEvent(event: any){
      this.pagination.search = event.target.value;
      this.pagination.pageIndex = 0;
      this.fn_getEgresosListWithPage();
    }
    ////************************************************ */

fn_btnRePrinter( idEgreso: any ){

  if( this.selectPrinter.idPrinter > 0 ){

    this.servicesGServ.showDialog('¿Estás seguro?'
    , 'Estás apunto de reimprimir'
    , '¿Desea continuar?'
    , 'Si', 'No')
    .afterClosed().subscribe({
      next: ( resp ) =>{

        if(resp){

          this.printTicketServ.printTicket("Egreso", idEgreso, this.selectPrinter.idPrinter, 1);

        }

      }

    });

  }

}

// Buscar desde el botón o con Enter: siempre desde la primera página.
fn_buscar(){

  this.pagination.pageIndex = 0;
  this.fn_getEgresosListWithPage();

}

fn_ClearFilters(){

  this.parametersForm_Clear();
  this.fn_buscar();

}

parametersForm_Clear(){

  this.egresoForm = {
    date: '',
    description: '',
    amount: 0
  };

  this.oData = [];

}

changeRoute( route: string ): void {
  this.servicesGServ.changeRoute( `/${ this._appMain }/${ route }` );
}

//#endregion






edit( id: number ){
  this.servicesGServ.changeRouteWithParameter(`/${ this._appMain }/editProduct`, id)
}


// #region CONEXIONES AL BACK

fn_getEgresosListWithPage() {

  this.oData = [];

  this.bShowSpinner = true;

  // El SP compara solo el día: CAST( createDate AS DATE ) = CAST( p_date AS DATE ).
  // El <input type="date"> ya entrega 'YYYY-MM-DD' (sin desfase de zona horaria
  // como pasaba al serializar el Date del datepicker a UTC). Se manda una copia
  // para que el servicio no agregue search/start/limiter al formulario.
  let OServParams: any = {
    date: this.egresoForm.date || ''
    , description: ( this.egresoForm.description || '' ).trim()
    , amount: this.egresoForm.amount || 0
  }

  this.salesServ.CGetEgresosListWithPage( this.pagination, OServParams )
  .subscribe({
    next: ( resp: any ) => {

      if(resp.status == 0){

        this.oData = resp.data.rows || [];
        this.pagination.length = resp.data.count || 0;

      }

      this.bShowSpinner = false;

    },
    error: (ex: HttpErrorResponse) => {
      this.servicesGServ.showSnakbar( ex.error?.data || 'Problemas con el servicio' );
      this.bShowSpinner = false;
    }
  }  );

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

// #endregion


}
