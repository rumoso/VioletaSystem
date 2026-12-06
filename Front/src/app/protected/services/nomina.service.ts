import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Pagination, ResponseGet } from 'src/app/interfaces/general.interfaces';
import { AuthService } from 'src/app/auth/services/auth.service';
import { environment } from 'src/environments/environment';

// Pago de nómina (analisis/007).

@Injectable({
  providedIn: 'root'
})
export class NominaService {

  private baseURL: string = environment.baseUrl;

  _api: string = 'api/nomina';

  constructor(
    private http: HttpClient
    , private authServ: AuthService
    ) { }

  CGenerar( fechaInicio: string, fechaFin: string, idsEmpleados: number[] = [] ): Observable<any> {
    const data: any = { fechaInicio, fechaFin, idsEmpleados };
    data.idUserLogON = this.authServ.getIdUserSession();
    return this.http.post<any>( `${ this.baseURL }/${ this._api }/generarNomina`, data );
  }

  CGetList( pagination: Pagination, estatus: string = '', idsEmpleados: number[] = [] ): Observable<ResponseGet> {
    const data = {
      pageSize: pagination.pageSize,
      pageIndex: pagination.pageIndex,
      estatus,
      idsEmpleados
    };
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getNominasList`, data );
  }

  CGetDetalle( id: number ): Observable<ResponseGet> {
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getNominaDetalle`, { id } );
  }

  CGetRecibo( idNominaRecibo: number ): Observable<ResponseGet> {
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getRecibo`, { idNominaRecibo } );
  }

  CInsertUpdateReciboDetalle( data: any ): Observable<any> {
    data.idUserLogON = this.authServ.getIdUserSession();
    return this.http.post<any>( `${ this.baseURL }/${ this._api }/insertUpdateReciboDetalle`, data );
  }

  CDeleteReciboDetalle( id: number, auth_idUser: number ): Observable<any> {
    return this.http.post<any>( `${ this.baseURL }/${ this._api }/deleteReciboDetalle`, { id, auth_idUser } );
  }

  // Ajuste por horas (analisis/019): "Volver al cálculo" tras haberlo
  // editado o quitado a mano. Pide la misma autorización que editar.
  CRestablecerAjusteHoras( idNominaRecibo: number, auth_idUser: number ): Observable<any> {
    return this.http.post<any>( `${ this.baseURL }/${ this._api }/restablecerAjusteHoras`, { idNominaRecibo, auth_idUser } );
  }

  CExcluirRecibo( idNominaRecibo: number ): Observable<any> {
    return this.http.post<any>( `${ this.baseURL }/${ this._api }/excluirRecibo`, { idNominaRecibo } );
  }

  // Aprobar UN recibo (analisis/054) con la autorización súper especial
  // nomina_Aprobar: una por recibo, nunca guardada. Sin lote.
  CAprobarRecibo( idNominaRecibo: number, auth_idUser: number ): Observable<any> {
    const data: any = { idNominaRecibo, auth_idUser };
    data.idUserLogON = this.authServ.getIdUserSession();
    return this.http.post<any>( `${ this.baseURL }/${ this._api }/aprobarRecibo`, data );
  }

  // Efectivo (1) o Transferencia (6), mientras no esté pagado.
  CCambiarFormaPago( idNominaRecibo: number, idFormaPago: number ): Observable<any> {
    const data: any = { idNominaRecibo, idFormaPago };
    data.idUserLogON = this.authServ.getIdUserSession();
    return this.http.post<any>( `${ this.baseURL }/${ this._api }/cambiarFormaPagoRecibo`, data );
  }

  // Firma = { authorizationCode } o { ticket } (rostro). El servidor
  // identifica a la persona; nunca se manda un idUser.
  CPagarTransferencia( idNominaRecibo: number, referenciaPago: string, firmaEmpleado: any ): Observable<any> {
    const data: any = { idNominaRecibo, referenciaPago, firmaEmpleado };
    data.idUserLogON = this.authServ.getIdUserSession();
    return this.http.post<any>( `${ this.baseURL }/${ this._api }/pagarReciboTransferencia`, data );
  }

  // ---- Caja: "Pago de nóminas" (analisis/054). La lista no trae importes. ----

  CGetRecibosPorPagarEnCaja( idCaja: number, search: string, start: number, limiter: number ): Observable<ResponseGet> {
    const data: any = { idCaja, search, start, limiter };
    data.idUserLogON = this.authServ.getIdUserSession();
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getRecibosPorPagarEnCaja`, data );
  }

  CGetNetoParaPago( idNominaRecibo: number, idCaja: number ): Observable<ResponseGet> {
    const data: any = { idNominaRecibo, idCaja };
    data.idUserLogON = this.authServ.getIdUserSession();
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getNetoReciboParaPago`, data );
  }

  CPagarEnCaja( idNominaRecibo: number, idCaja: number, firmaEmpleado: any, firmaCajero: any ): Observable<any> {
    const data: any = { idNominaRecibo, idCaja, firmaEmpleado, firmaCajero };
    data.idUserLogON = this.authServ.getIdUserSession();
    return this.http.post<any>( `${ this.baseURL }/${ this._api }/pagarReciboEnCaja`, data );
  }

  CCancelarRecibo( idNominaRecibo: number, motivo: string ): Observable<any> {
    const data: any = { idNominaRecibo, motivo };
    data.idUserLogON = this.authServ.getIdUserSession();
    return this.http.post<any>( `${ this.baseURL }/${ this._api }/cancelarRecibo`, data );
  }

  CCancelar( id: number, motivo: string ): Observable<any> {
    const data: any = { id, motivo };
    data.idUserLogON = this.authServ.getIdUserSession();
    return this.http.post<any>( `${ this.baseURL }/${ this._api }/cancelarNomina`, data );
  }

  CDelete( id: number ): Observable<any> {
    return this.http.post<any>( `${ this.baseURL }/${ this._api }/deleteNomina`, { id } );
  }

  CGetNominasByEmpleado( idEmpleado: number ): Observable<ResponseGet> {
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getNominasByEmpleado`, { idEmpleado } );
  }

}
