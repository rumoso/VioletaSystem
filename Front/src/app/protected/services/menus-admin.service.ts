import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { ResponseGet } from '../interfaces/global.interfaces';

// Administración de menús (analisis/048). Todas las rutas exigen sesión
// (el token va en `x-token`) y que el usuario tenga la pantalla Menús
// (`menusList`); el servidor lo revisa.

export interface PantallaAdmin {
  idMenu: number;
  idMenuPadre: number;
  name: string;
  description: string | null;
  icon: string | null;
  linkList: string | null;
  lugar: number;
  active: number;
  // Calculado en el Front al recibirlo (menu-estilo.util).
  sIcono?: string;
}

export interface SeccionAdmin {
  idMenu: number;
  name: string;
  description: string | null;
  icon: string | null;
  color: string | null;
  lugar: number;
  active: number;
  pantallas: PantallaAdmin[];
  // Calculados en el Front al recibirla (menu-estilo.util).
  sIcono?: string;
  oEstilo?: { [sVariable: string]: string };
  sPantallas?: string;
  bTieneMenus?: boolean;
}

export interface SeccionGuardar {
  idMenu: number;
  name: string;
  description: string;
  icon: string;
  color: string;
  lugar: number;
}

export interface PantallaGuardar {
  idMenu: number;
  idMenuPadre: number;
  name: string;
  description: string;
  icon: string;
  linkList: string;
  lugar: number;
}

@Injectable({
  providedIn: 'root'
})
export class MenusAdminService {

  private baseURL: string = environment.baseUrl;

  _api: string = 'api/menusAdmin';

  constructor(
    private http: HttpClient
  ) { }

  private fn_headersSesion(): HttpHeaders {
    return new HttpHeaders({ 'x-token': localStorage.getItem('token') || '' });
  }

  CGetMenusAdmin(): Observable<ResponseGet> {
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getMenusAdmin`, {}, { headers: this.fn_headersSesion() } );
  }

  CSaveSeccion( data: SeccionGuardar ): Observable<ResponseGet> {
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/saveSeccion`, data, { headers: this.fn_headersSesion() } );
  }

  CSavePantalla( data: PantallaGuardar ): Observable<ResponseGet> {
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/savePantalla`, data, { headers: this.fn_headersSesion() } );
  }

  CSetMenuActivo( idMenu: number, active: number ): Observable<ResponseGet> {
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/setMenuActivo`, { idMenu, active }, { headers: this.fn_headersSesion() } );
  }

}
