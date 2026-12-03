import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Pagination, ResponseDB_CRUD, ResponseGet } from '../interfaces/global.interfaces';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { AuthService } from 'src/app/auth/services/auth.service';

@Injectable({
  providedIn: 'root'
})
export class UsersService {

  private baseURL: string = environment.baseUrl;
  private idSucursal: number = environment.idSucursal;

  _api: string = 'api/users';

  constructor(
    private http: HttpClient
    , private authServ: AuthService
  ) { }

  // filtros: filterFaceID ('' | 'CON' | 'SIN'), idRol, idTipoRol,
  // filterAcceso ('' | 'CON' | 'SIN'), filterActive ('' | 'ACTIVOS' | 'INACTIVOS')
  CGetUsersListWithPage( pagination: Pagination, filtros: any = {} ): Observable<ResponseGet> {

    let start = pagination.pageIndex * pagination.pageSize;
    let limiter = pagination.pageSize;

    const data = {
      search: pagination.search
      ,start: start
      ,limiter: limiter
      ,filterFaceID: filtros.filterFaceID || ''
      ,idRol: filtros.idRol || 0
      ,idTipoRol: filtros.idTipoRol || 0
      ,filterAcceso: filtros.filterAcceso || ''
      ,filterActive: filtros.filterActive || ''
      ,filterPendiente: filtros.filterPendiente || ''
    };

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getUsersListWithPage`, data);

  }

  CGetUserByID( id: number ): Observable<ResponseGet> {
    var data = {
      idUser: id
    }
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getUserByID`, data);
  }

  CInsertUser( data : any ): Observable<ResponseDB_CRUD> {
    data.idUserLogON = this.authServ.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;
    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/insertUser`, data );
  }

  CUpdateUser( data : any ): Observable<ResponseDB_CRUD> {
    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/updateUser`, data );
  }

  CChangePassword( data : any ): Observable<ResponseDB_CRUD> {
    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/changePassword`, data );
  }

  CDisabledUser( idUser : any ): Observable<ResponseDB_CRUD> {
    var data = {
      idUser: idUser
    }
    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/disabledUser`, data );
  }

  // ¿El nombre de usuario está libre? (único entre quienes tienen acceso)
  CCheckUserNameDisponible( userName: string, idUser: number ): Observable<any> {
    return this.http.post<any>( `${ this.baseURL }/${ this._api }/checkUserNameDisponible`, { userName, idUser } );
  }

  // start/limit opcionales: el combo con scroll infinito pide por páginas;
  // sin ellos el Back regresa los primeros 5, como siempre.
  CCbxGetSellersCombo( search: string, idUser: number, start?: number, limit?: number ): Observable<ResponseGet> {
    var data: any = {
      idUser: idUser,
      search: search
    }
    if( limit ){
      data.start = start || 0;
      data.limit = limit;
    }
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/cbxGetSellersCombo`, data);
  }

  // start/limit opcionales: el combo con scroll infinito pide por páginas;
  // sin ellos el Back regresa hasta 50.
  CCbxGetTecnicosCombo( search: string, start?: number, limit?: number ): Observable<ResponseGet> {
    var data: any = {
      search: search
    }
    if( limit ){
      data.start = start || 0;
      data.limit = limit;
    }
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/cbxGetTecnicosCombo`, data);
  }

  CUpdateAuthorizationCode( data : any ): Observable<ResponseDB_CRUD> {
    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/updateAuthorizationCode`, data );
  }

  // Pestaña "Usuario" de Empleados: credenciales de OTRA persona. Exigen
  // sesión (x-token) y quién autorizó la acción especial (auth_idUser).
  private fn_headersSesion(): HttpHeaders {
    return new HttpHeaders({ 'x-token': localStorage.getItem('token') || '' });
  }

  CChangePasswordEmpleado( data : any ): Observable<ResponseDB_CRUD> {
    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/changePasswordEmpleado`, data, { headers: this.fn_headersSesion() } );
  }

  CUpdateAuthorizationCodeEmpleado( data : any ): Observable<ResponseDB_CRUD> {
    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/updateAuthorizationCodeEmpleado`, data, { headers: this.fn_headersSesion() } );
  }

  // aTiposRol opcional: solo personas con un puesto activo de esos tipos.
  // start/limit opcionales: el combo con scroll infinito pide por páginas;
  // sin ellos el Back regresa hasta 50.
  CCbxGetAllUsersCombo( search: string = '', aTiposRol: number[] = [], start?: number, limit?: number ): Observable<ResponseGet> {
    const data: any = { search, aTiposRol };
    if( limit ){
      data.start = start || 0;
      data.limit = limit;
    }
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/cbxGetAllUsersCombo`, data );
  }

  CGetUserPreferences( idUser: number, scope: string ): Observable<ResponseGet> {
    const data = { idUser, scope };
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getUserPreferences`, data );
  }

  CInsertUpdateUserPreferences( data: any ): Observable<ResponseDB_CRUD> {
    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/insertUpdateUserPreferences`, data );
  }

}
