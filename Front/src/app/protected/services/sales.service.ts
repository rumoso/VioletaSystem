import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { Pagination, ResponseDB_CRUD, ResponseGet } from '../interfaces/global.interfaces';
import { AuthService } from 'src/app/auth/services/auth.service';

@Injectable({
  providedIn: 'root'
})
export class SalesService {


  private baseURL: string = environment.baseUrl;
  private idSucursal: number = environment.idSucursal;

  public getIdSucursal(): number {
    return this.idSucursal;
  }

  _api: string = 'api/sales';

  constructor(
    private http: HttpClient
    , private authServ: AuthService
  ) { }

  CInsertSale( params: any ): Observable<ResponseDB_CRUD> {

    const data: any = {
      idSeller_idUser: params.idSeller_idUser
      , idCustomer: params.idCustomer
      , idSaleType: params.idSaleType
      , fechaEntrega: params.fechaEntrega

      , saleDetail: params.saleDetail
    };

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/insertSale`, data);

  }

  CGetVentasListWithPage( pagination: Pagination, params: any ): Observable<ResponseGet> {

    let start = pagination.pageIndex * pagination.pageSize;
    let limiter = pagination.pageSize;

    var bPending = params.bPending;
    var bPagada = params.bPagada;

    // Validar si los filtros están vacíos
    const isEmpty = (
      (!params.search || params.search.trim() === '') &&
      (!params.idCustomer || params.idCustomer === '' || params.idCustomer == 0) &&
      (!params.idSaleType || params.idSaleType === '' || params.idSaleType == 0) &&
      (!params.bCancel && !params.bPending && !params.bPagada) &&
      (!params.createDateStart || params.createDateStart === '') &&
      (!params.createDateEnd || params.createDateEnd === '')
    );

    // Si están vacíos, asignar fecha de hoy en formato ddMMyyyy
    if (isEmpty) {
      const today = new Date();
      const pad = (n: number) => n.toString().padStart(2, '0');
      const fechaFin = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;

      const threeDaysAgo = new Date();
      threeDaysAgo.setDate(today.getDate() - 3);
      const fechaInicio = `${threeDaysAgo.getFullYear()}-${pad(threeDaysAgo.getMonth() + 1)}-${pad(threeDaysAgo.getDate())}`;

      params.createDateStart = fechaInicio;
      params.createDateEnd = fechaFin;
    }

    const data: any = {
      createDateStart: params.createDateStart
      , createDateEnd: params.createDateEnd
      , idCustomer: params.idCustomer
      , idSaleType: params.idSaleType

      , bCancel: params.bCancel
      , bPending: params.bPending
      , bPagada: params.bPagada

      ,search: params.search
      ,start: start
      ,limiter: limiter

    };

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getVentasListWithPage`, data );

  }

  CGetSaleByID( idSale: any ): Observable<ResponseGet> {

    var data: any = {
      idSale: idSale
    };

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getSaleByID`, data);

  }

  async CGetSaleByIDPromise( idSale: any ): Promise<any> {
    var data: any = {
      idSale: idSale
    };

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return new Promise((resolve, reject) => {

      this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getSaleByID`, data)
      .subscribe({
        next: ( resp: ResponseGet ) => {
          resolve( resp );
        }
        , error: ( err: any ) => {
          reject( err );
        }
      });

    });

  }

  CInsertPayments( params: any, idCaja: number, idCustomer: number ): Observable<ResponseDB_CRUD> {

    const data: any = {
      idCaja: idCaja,
      idCustomer: idCustomer,
      paymentList: params
    };

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/insertPayments`, data);

  }

  CGetPaymentsByIdSaleListWithPage( pagination: Pagination, idSale: any ): Observable<ResponseGet> {

    let start = pagination.pageIndex * pagination.pageSize;
    let limiter = pagination.pageSize;

    var data: any = {
      idSale: idSale

      ,search: pagination.search
      ,start: start
      ,limiter: limiter
    };

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getPaymentsByIdSaleListWithPage`, data);

  }

  CInsertSaleByConsignation( data: any ): Observable<ResponseDB_CRUD> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/insertSaleByConsignation`, data);

  }

  CRegresarProductoDeConsignacion( data: any ): Observable<ResponseDB_CRUD> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/regresarProductoDeConsignacion`, data);

  }

  CGetPreCorteCaja( data: any ): Observable<ResponseGet> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getPreCorteCaja`, data);

  }

  CInsertCorteCaja( data: any ): Observable<ResponseDB_CRUD> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/insertCorteCaja`, data);

  }

  CGetPreEgresosCorteCaja( idCaja: number ): Observable<ResponseGet> {

    const data: any = {
      idCaja: idCaja
    };

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getPreEgresosCorteCaja`, data);

  }

  CInsertEgresos( data: any ): Observable<ResponseDB_CRUD> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/insertEgresos`, data);

  }

  CDisabledEgresos( idEgreso : any ): Observable<ResponseDB_CRUD> {
    var data: any = {
      idEgreso: idEgreso
    }

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/disabledEgresos`, data );
  }

  async CGetCorteCajaByIDPromise( idCorteCaja: any ): Promise<any> {
    var data: any = {
      idCorteCaja: idCorteCaja
    };

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return new Promise((resolve, reject) => {

      this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getCorteCajaByID`, data)
      .subscribe({
        next: ( resp: ResponseGet ) => {
          resolve( resp );
        }
        , error: ( err: any ) => {
          reject( err );
        }
      });

    });

  }

  async CGetCorteCajaDetailByIDPromise( idCorteCaja: number ): Promise<any> {
    var data: any = {
      idCorteCaja: idCorteCaja
    };

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return new Promise((resolve, reject) => {

      this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getCorteCajaDetailByID`, data)
      .subscribe({
        next: ( resp: ResponseGet ) => {
          resolve( resp );
        }
        , error: ( err: any ) => {
          reject( err );
        }
      });

    });

  }

  async CGetEgresosByIDCorteCaja( idCorteCaja: number ): Promise<any> {
    var data: any = {
      idCorteCaja: idCorteCaja
    };

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return new Promise((resolve, reject) => {

      this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getEgresosByIDCorteCaja`, data)
      .subscribe({
        next: ( resp: ResponseGet ) => {
          resolve( resp );
        }
        , error: ( err: any ) => {
          reject( err );
        }
      });

    });

  }

  CGetCorteCajaListWithPage( pagination: Pagination, params: any ): Observable<ResponseGet> {

    let start = pagination.pageIndex * pagination.pageSize;
    let limiter = pagination.pageSize;

    const data: any = {
      createDateStart: params.createDateStart
      ,createDateEnd: params.createDateEnd
      ,idSucursal: params.idSucursal
      ,idCaja: params.idCaja

      ,search: pagination.search
      ,start: start
      ,limiter: limiter
    };

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getCorteCajaListWithPage`, data);

  }

  CDisabledSale( data: any ): Observable<ResponseDB_CRUD> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/disabledSale`, data);

  }

  CEntregarApartado( idSale: string, auth_idUser: number ): Observable<ResponseDB_CRUD> {
    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/entregarApartado`, { idSale, auth_idUser } );
  }

  CGetCorteCajaByID( idCorteCaja: any ): Observable<ResponseGet> {
    var data: any = {
      idCorteCaja: idCorteCaja
    };

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getCorteCajaByID`, data);

  }

  CGetConsHistory( idSale: any ): Observable<ResponseGet> {
    var data: any = {
      idSale: idSale
    };

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getConsHistory`, data);

  }

  async CGetConsHistoryPromise( idSale: any ): Promise<any> {
    var data: any = {
      idSale: idSale
    };

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return new Promise((resolve, reject) => {

      this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getConsHistory`, data)
      .subscribe({
        next: ( resp: ResponseGet ) => {
          resolve( resp );
        }
        , error: ( err: any ) => {
          reject( err );
        }
      });

    });

  }

  async CGetEgresoByIDPromise( idEgreso: any ): Promise<any> {
    var data: any = {
      idEgreso: idEgreso
    };

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return new Promise((resolve, reject) => {

      this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getEgresoByID`, data)
      .subscribe({
        next: ( resp: ResponseGet ) => {
          resolve( resp );
        }
        , error: ( err: any ) => {
          reject( err );
        }
      });

    });

  }

  CDisabledPayment( data : any ): Observable<ResponseDB_CRUD> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/disabledPayment`, data );
  }

  CGetEgresosListWithPage( pagination: Pagination, data: any ): Observable<ResponseGet> {

    let start = pagination.pageIndex * pagination.pageSize;
    let limiter = pagination.pageSize;

    data.start = start;
    data.limiter = limiter;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getEgresosListWithPage`, data);

  }

  // Resumen de lo que pasaría al quitar un renglón (analisis/064): total,
  // pagado, saldo a favor y el permiso que se va a pedir. No modifica nada.
  CGetResumenQuitarRenglon( idSaleDetail: number ): Observable<ResponseGet> {

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getResumenQuitarRenglon`, { idSaleDetail } );
  }

  CDisableSaleDetail( data : any ): Observable<ResponseDB_CRUD> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/disableSaleDetail`, data );
  }

  CEditSobreTaller( data : any ): Observable<ResponseDB_CRUD> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/editSobreTaller`, data );
  }

  CGetRepVentasDetailWithPage( pagination: Pagination, data: any ): Observable<ResponseGet> {

    let start = pagination.pageIndex * pagination.pageSize;
    let limiter = pagination.pageSize;

    data.search = pagination.search;
    data.start = start;
    data.limiter = limiter;

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getRepVentasDetailWithPage`, data );

  }

  CCbxGetSobreTellerStatusCombo( data : any ): Observable<ResponseGet> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/cbxGetSobreTellerStatusCombo`, data );
  }

  CInsertIngresos( data: any ): Observable<ResponseDB_CRUD> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/insertIngresos`, data);

  }

  CGetPreIngresosCorteCaja( idCaja: number ): Observable<ResponseGet> {

    const data: any = {
      idCaja: idCaja
    };

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getPreIngresosCorteCaja`, data);

  }

  CDisabledIngresos( idIngreso : any ): Observable<ResponseDB_CRUD> {
    var data: any = {
      idIngreso: idIngreso
    }

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/disabledIngresos`, data );
  }

  async CGetIngresoByIDPromise( idIngreso: any ): Promise<any> {
    var data: any = {
      idIngreso: idIngreso
    };

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return new Promise((resolve, reject) => {

      this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getIngresoByID`, data)
      .subscribe({
        next: ( resp: ResponseGet ) => {
          resolve( resp );
        }
        , error: ( err: any ) => {
          reject( err );
        }
      });

    });

  }

  async CGetIngresosByIDCorteCaja( idCorteCaja: number ): Promise<any> {
    var data: any = {
      idCorteCaja: idCorteCaja
    };

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return new Promise((resolve, reject) => {

      this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getIngresosByIDCorteCaja`, data)
      .subscribe({
        next: ( resp: ResponseGet ) => {
          resolve( resp );
        }
        , error: ( err: any ) => {
          reject( err );
        }
      });

    });

  }

  CGetIngresosListWithPage( pagination: Pagination, data: any ): Observable<ResponseGet> {

    let start = pagination.pageIndex * pagination.pageSize;
    let limiter = pagination.pageSize;

    data.start = start;
    data.limiter = limiter;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getIngresosListWithPage`, data);

  }

  CGetDatosRelacionadosByIDCorteCaja( data: any ): Observable<ResponseGet> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getDatosRelacionadosByIDCorteCaja`, data);

  }

  CGetRepPagosCanceladosWithPage( pagination: Pagination, data: any ): Observable<ResponseGet> {

    let start = pagination.pageIndex * pagination.pageSize;
    let limiter = pagination.pageSize;

    data.search = pagination.search;
    data.start = start;
    data.limiter = limiter;

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getRepPagosCanceladosWithPage`, data );

  }

  CGetRepPagosWithPage( pagination: Pagination, data: any ): Observable<ResponseGet> {

    let start = pagination.pageIndex * pagination.pageSize;
    let limiter = pagination.pageSize;

    data.search = pagination.search;
    data.start = start;
    data.limiter = limiter;

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getRepPagosWithPage`, data );

  }

  // Tarjetas, pestañas, gráficas y balance del Reporte de Pagos / Ingresos
  // (analisis/057), con los mismos filtros que CGetRepPagosWithPage.
  CGetRepPagosResumen( data: any ): Observable<ResponseGet> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getRepPagosResumen`, data );

  }

  CAddRefaccionTaller( data: any ): Observable<ResponseGet> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/addRefaccionTaller`, data );

  }

  CDeleteRefaccionTaller( data: any ): Observable<ResponseDB_CRUD> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/deleteRefaccionTaller`, data );

  }

  CGetTallerByID( data: any ): Observable<ResponseGet> {
    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getTallerByID`, data);
  }

  async CGetTallerByIDPromise( idTaller: any ): Promise<any> {
    var data: any = {
      idTaller: idTaller
    };

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return new Promise((resolve, reject) => {

      this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getTallerByID`, data)
      .subscribe({
        next: ( resp: ResponseGet ) => {
          resolve( resp );
        }
        , error: ( err: any ) => {
          reject( err );
        }
      });

    });

  }

  getTallerPaginado( pagination: Pagination, params: any ): Observable<ResponseGet> {

    let start = pagination.pageIndex * pagination.pageSize;
    let limiter = pagination.pageSize;

    // Validar si los filtros están vacíos
    const isEmpty = (
      (!params.idSale || params.idSale.trim() === '') &&
      (!params.idCustomer || params.idCustomer === '' || params.idCustomer == 0) &&
      (!params.bCancel && !params.bPending && !params.bPagada) &&
      (!params.createDateStart || params.createDateStart === '') &&
      (!params.createDateEnd || params.createDateEnd === '') &&
      (!params.idTallerStatus || params.idTallerStatus == 0) &&
      (!params.idTecnico || params.idTecnico == 0)
    );

    // Si están vacíos, asignar fecha de hoy en formato ddMMyyyy
    if (isEmpty) {
      const today = new Date();
      const pad = (n: number) => n.toString().padStart(2, '0');
      const fechaFin = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;

      const threeDaysAgo = new Date();
      threeDaysAgo.setDate(today.getDate() - 3);
      const fechaInicio = `${threeDaysAgo.getFullYear()}-${pad(threeDaysAgo.getMonth() + 1)}-${pad(threeDaysAgo.getDate())}`;

      // params.createDateStart = fechaInicio;
      // params.createDateEnd = fechaFin;
    }

    const data: any = {
      createDateStart: params.createDateStart
      , createDateEnd: params.createDateEnd
      , idCustomer: params.idCustomer
      , idSale: params.idSale
      , idTallerStatus: params.idTallerStatus || 0
      , idTecnico: params.idTecnico || 0

      , bCancel: params.bCancel
      , bPending: params.bPending
      , bPagada: params.bPagada
      , bVencidos: params.bVencidos

      ,start: start
      ,limiter: limiter

    };

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getTallerPaginado`, data );

  }

  CTallerGetStatusCat(): Observable<ResponseGet> {
    const data: any = {};
    data.idUserLogON = this.authServ.getIdUserSession();
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getTallerStatusCat`, data);
  }

  getTallerRefaccciones( data: any ): Observable<ResponseGet> {
    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getTallerRefaccciones`, data);
  }

  // start/limit opcionales: el combo con scroll infinito pide por páginas;
  // sin ellos el Back regresa el mismo tope de antes (analisis/046).
  CCbxGetServiciosExternosCombo( search: string, start?: number, limit?: number ): Observable<ResponseGet> {
    const data: any = {
      search: search
    };
    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;
    if( limit ){
      data.start = start || 0;
      data.limit = limit;
    }
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/cbxGetServiciosExternosCombo`, data);
  }

  CAddServicioExternoTaller( data: any ): Observable<ResponseGet> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/addServicioExternoTaller`, data );

  }

  CSaveTallerHeader( data: any ): Observable<ResponseGet> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/saveTallerHeader`, data );

  }

  CUpdateTallerStatus( data: any ): Observable<any> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<any>( `${ this.baseURL }/${ this._api }/updateTallerStatus`, data );

  }

  // ── Borrador interno de taller (analisis/041) ──
  CCrearTallerInterno( data: any ): Observable<ResponseGet> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/crearTallerInterno`, data );

  }

  CConvertirTallerInterno( data: any ): Observable<ResponseGet> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/convertirTallerInterno`, data );

  }

  CDescartarTallerInterno( idTaller: number ): Observable<ResponseDB_CRUD> {

    const data: any = {
      idTaller,
      idUserLogON: this.authServ.getIdUserSession(),
      idSucursalLogON: this.idSucursal
    };

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/descartarTallerInterno`, data );

  }

  // ── Encargado de taller y desbloqueo (analisis/029) ──
  // El servidor resuelve quién es el encargado a partir de la sucursal
  // DEL FOLIO, no de la sucursal del usuario conectado: un encargado
  // puede cubrir varias sucursales.

  CGetEncargadosByTaller( data: any ): Observable<ResponseGet> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getEncargadosByTaller`, data );

  }

  CAceptarTallerComoEncargado( data: any ): Observable<any> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<any>( `${ this.baseURL }/${ this._api }/aceptarTallerComoEncargado`, data );

  }

  CRechazarTallerComoEncargado( data: any ): Observable<any> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<any>( `${ this.baseURL }/${ this._api }/rechazarTallerComoEncargado`, data );

  }

  CRegresarEstatusTaller( data: any ): Observable<any> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<any>( `${ this.baseURL }/${ this._api }/regresarEstatusTaller`, data );

  }

  // Reabrir una garantía entregada en una vuelta nueva (analisis/034).
  CReabrirGarantiaTaller( data: any ): Observable<any> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<any>( `${ this.baseURL }/${ this._api }/reabrirGarantiaTaller`, data );

  }

  CInsertUpdateTallerFirma( data: any ): Observable<ResponseDB_CRUD> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/insertUpdateTallerFirma`, data );

  }

  CInsertUpdateTallerFirmasMasivo( data: any ): Observable<ResponseDB_CRUD> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/insertUpdateTallerFirmasMasivo`, data );

  }

  CGetTallerFirmasHistorial( data: any ): Observable<ResponseGet> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getTallerFirmasHistorial`, data );

  }

  getTallerServiciosExternos( data: any ): Observable<ResponseGet> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getTallerServiciosExternos`, data);

  }

  CDeleteServicioExternoTaller( data: any ): Observable<ResponseDB_CRUD> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/deleteServicioExternoTaller`, data );

  }

  CAddMetalAgranel( data: any ): Observable<ResponseGet> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/addMetalAgranel`, data );

  }

  CDeleteMetalAgranel( data: any ): Observable<ResponseDB_CRUD> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/deleteMetalAgranel`, data );

  }

  getTallerMetalesAgranel( data: any ): Observable<ResponseGet> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getTallerMetalesAgranel`, data);

  }

  // Advertencia de "Poner metal" (analisis/044): fino que el folio
  // necesita contra el fino de su sucursal. Solo lectura.
  CGetTallerAlertaMetalSucursal( data: any ): Observable<ResponseGet> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getTallerAlertaMetalSucursal`, data );

  }

  // Metal entregado por el técnico (analisis/044): se guarda en
  // taller_metal_final, sin costo ni precio.
  CAddMetalFinal( data: any ): Observable<ResponseGet> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/addMetalFinal`, data );

  }

  CDeleteMetalFinal( data: any ): Observable<ResponseDB_CRUD> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/deleteMetalFinal`, data );

  }

  getTallerMetalesFinal( data: any ): Observable<ResponseGet> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getTallerMetalesFinal`, data);

  }

  CAddMetalCliente( data: any ): Observable<ResponseGet> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/addMetalCliente`, data );

  }

  CDeleteMetalCliente( data: any ): Observable<ResponseDB_CRUD> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/deleteMetalCliente`, data );

  }

  getTallerMetalesCliente( data: any ): Observable<ResponseGet> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getTallerMetalesCliente`, data);

  }

  uploadMetalClienteImage(file: File, idMetalCliente: number): Observable<ResponseGet> {

    var idUserLogON = this.authServ.getIdUserSession();
    const formData = new FormData();
    formData.append('file', file);
    formData.append('idMetalCliente', idMetalCliente.toString());
    formData.append('idUserLogON', idUserLogON.toString());
    formData.append('idSucursalLogON', this.idSucursal.toString());

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/uploadMetalClienteImage`, formData);

  }

  getMetalClienteImages( data: any ): Observable<ResponseGet> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getMetalClienteImages`, data);

  }

  deleteMetalClienteImage( data: any ): Observable<ResponseDB_CRUD> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/deleteMetalClienteImage`, data);
  }

  uploadTallerHeaderImage(file: File, idTaller: number): Observable<ResponseGet> {

    var idUserLogON = this.authServ.getIdUserSession();
    const formData = new FormData();
    formData.append('file', file);
    formData.append('idTaller', idTaller.toString());
    formData.append('idUserLogON', idUserLogON.toString());
    formData.append('idSucursalLogON', this.idSucursal.toString());

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/uploadTallerHeaderImage`, formData);

  }

  // MÉTODOS DE MANO DE OBRA

  CAddManoObraTaller( data: any ): Observable<ResponseGet> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/addManoObraTaller`, data );

  }

  CGetTallerManoObra( data: any ): Observable<ResponseGet> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getTallerManoObra`, data);

  }

  CDeleteManoObraTaller( data: any ): Observable<ResponseDB_CRUD> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/deleteManoObraTaller`, data );

  }

  CUpdateManoObraPrecio( data: any ): Observable<ResponseGet> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/updateManoObraPrecio`, data );

  }

  // MÉTODOS DE SERVICIOS EXTERNOS (CRUD)

  CGetServiciosExternosListWithPage( pagination: Pagination, search: string = '' ): Observable<ResponseGet> {

    let start = pagination.pageIndex * pagination.pageSize;
    let limiter = pagination.pageSize;

    const data: any = {
      search: search,
      start: start,
      limiter: limiter
    };

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/api/serviciosExternos/getServiciosExternosListWithPage`, data );

  }

  CGetServicioExternoByID( idServicioExterno: number ): Observable<ResponseGet> {

    const data: any = {
      idServicioExterno: idServicioExterno
    };

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/api/serviciosExternos/getServicioExternoByID`, data );

  }

  CInsertUpdateServicioExterno( data: any ): Observable<ResponseGet> {

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/api/serviciosExternos/insertUpdateServicioExterno`, data );

  }

  CDeleteServicioExterno( idServicioExterno: number ): Observable<ResponseDB_CRUD> {

    const data: any = {
      idServicioExterno: idServicioExterno
    };

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/api/serviciosExternos/deleteServicioExterno`, data );

  }

  CCbxGetServiciosExternos( search: string = '' ): Observable<ResponseGet> {

    const data: any = {
      search: search
    };

    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/api/serviciosExternos/cbxGetServiciosExternos`, data );

  }

  // RESPONSABLES DE DEVOLUCIÓN

  CGetTallerResponsablesDevolucion( idTaller: number ): Observable<ResponseGet> {
    const data: any = { idTaller };
    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getTallerResponsablesDevolucion`, data );
  }

  CInsertResponsableDevolucion( data: any ): Observable<ResponseDB_CRUD> {
    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;
    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/insertResponsableDevolucion`, data );
  }

  CUpdateResponsableDevolucion( data: any ): Observable<ResponseDB_CRUD> {
    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;
    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/updateResponsableDevolucion`, data );
  }

  CDeleteResponsableDevolucion( idResponsablesDevolucion: number ): Observable<ResponseDB_CRUD> {
    const data: any = { idResponsablesDevolucion };
    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;
    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/deleteResponsableDevolucion`, data );
  }

  // ── Garantías de taller (analisis/016) ──

  // Talleres ENTREGADOS que pueden recibir una garantía. El Back ya
  // excluye los que son garantía: una garantía no genera otra.
  CGetTalleresParaGarantia( search: string, start: number = 0, limiter: number = 10 ): Observable<ResponseGet> {
    const data: any = {
      search,
      start,
      limiter,
      idUserLogON: this.authServ.getIdUserSession(),
      idSucursalLogON: this.idSucursal
    };
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getTalleresParaGarantia`, data );
  }

  // Crea la garantía. Cliente y vendedor NO se mandan: el Back los
  // hereda del taller de origen para que no se puedan alterar.
  CInsertGarantiaByTaller( idTallerOrigen: number, descripcion: string ): Observable<ResponseGet> {
    const data: any = {
      idTallerOrigen,
      descripcion,
      idUserLogON: this.authServ.getIdUserSession(),
      idSucursalLogON: this.idSucursal
    };
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/insertGarantiaByTaller`, data );
  }

  // ── Eliminar o cancelar taller (analisis/022) ──

  // Qué tiene capturado el taller además del encabezado: decide si el
  // ícono de cancelar elimina (sin datos) o cancela (con datos).
  CGetTallerDatosCancelacion( idSale: string ): Observable<ResponseGet> {
    const data: any = {
      idSale,
      idUserLogON: this.authServ.getIdUserSession(),
      idSucursalLogON: this.idSucursal
    };
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getTallerDatosCancelacion`, data );
  }

  CDeleteTallerVacio( idSale: string ): Observable<ResponseDB_CRUD> {
    const data: any = {
      idSale,
      idUserLogON: this.authServ.getIdUserSession(),
      idSucursalLogON: this.idSucursal
    };
    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/deleteTallerVacio`, data );
  }

  CCancelarTaller( idSale: string, sOption: string, auth_idUser: number, motivo: string ): Observable<ResponseDB_CRUD> {
    const data: any = {
      idSale,
      sOption,
      auth_idUser,
      motivo,
      idUserLogON: this.authServ.getIdUserSession(),
      idSucursalLogON: this.idSucursal
    };
    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/cancelarTaller`, data );
  }

}
