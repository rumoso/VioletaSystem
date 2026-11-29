import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Pagination, ResponseGet } from 'src/app/interfaces/general.interfaces';
import { AuthService } from 'src/app/auth/services/auth.service';
import { environment } from 'src/environments/environment';

// Bitácora de comisiones por empleado (analisis/008).

@Injectable({
  providedIn: 'root'
})
export class ComisionesTrackService {

  private baseURL: string = environment.baseUrl;
  private idSucursal: number = environment.idSucursal;

  _api: string = 'api/comisionesTrack';

  constructor(
    private http: HttpClient
    , private authServ: AuthService
    ) { }

  // Filtros del resumen: fechas, empleado, puesto actual (idRol) y las
  // casillas combinables Pendientes / Pagadas (pagada = ya en nómina).
  CGetResumen( pagination: Pagination, filtros: { startDate?: string; endDate?: string; idUser?: number; idRol?: number; bPendientes?: boolean; bPagadas?: boolean } = {} ): Observable<ResponseGet> {
    const data = {
      pageSize: pagination.pageSize,
      pageIndex: pagination.pageIndex,
      startDate: filtros.startDate || '',
      endDate: filtros.endDate || '',
      idUser: filtros.idUser || 0,
      idRol: filtros.idRol || 0,
      bPendientes: filtros.bPendientes !== false,
      bPagadas: filtros.bPagadas !== false
    };
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getComisionesResumen`, data );
  }

  CGetList( pagination: Pagination, filtros: { idUser?: number; tipo?: string; estatus?: string; aEstatus?: string[]; startDate?: string; endDate?: string } = {} ): Observable<ResponseGet> {
    const data = {
      search: pagination.search,
      pageSize: pagination.pageSize,
      pageIndex: pagination.pageIndex,
      idUser: filtros.idUser || 0,
      tipo: filtros.tipo || '',
      estatus: filtros.estatus || '',
      aEstatus: filtros.aEstatus || [],
      startDate: filtros.startDate || '',
      endDate: filtros.endDate || ''
    };
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getComisionesTrackList`, data );
  }

  CInsertManual( data: any ): Observable<any> {
    data.idUserLogON = this.authServ.getIdUserSession();
    return this.http.post<any>( `${ this.baseURL }/${ this._api }/insertComisionManual`, data );
  }

  CCancelar( id: number, motivo: string, auth_idUser: number ): Observable<any> {
    const data: any = { id, motivo, auth_idUser };
    data.idUserLogON = this.authServ.getIdUserSession();
    return this.http.post<any>( `${ this.baseURL }/${ this._api }/cancelarComisionTrack`, data );
  }

  CGenerarComisionesVenta( startDate: string, endDate: string, idSeller_idUser: number ): Observable<any> {
    const data: any = { startDate, endDate, idSeller_idUser };
    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;
    return this.http.post<any>( `${ this.baseURL }/${ this._api }/generarComisionesVenta`, data );
  }

}
