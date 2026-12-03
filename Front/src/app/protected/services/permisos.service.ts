import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { ResponseGet } from '../interfaces/global.interfaces';

// Asignación de permisos de menús y de acciones (analisis/056). Todas las
// rutas exigen sesión (`x-token`); el servidor revisa la acción que hace
// falta y, para las acciones especiales, la de especiales.

export type RelationType = 'R' | 'U';

@Injectable({
  providedIn: 'root'
})
export class PermisosService {

  private baseURL: string = environment.baseUrl;
  private _api: string = 'api/permisos';

  constructor( private http: HttpClient ) { }

  private fn_headersSesion(): HttpHeaders {
    return new HttpHeaders({ 'x-token': localStorage.getItem('token') || '' });
  }

  private fn_post( sRuta: string, body: any ): Observable<ResponseGet> {
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/${ sRuta }`, body, { headers: this.fn_headersSesion() } );
  }

  CGetAccionesAsignadas( relationType: RelationType, idRelation: number ): Observable<ResponseGet> {
    return this.fn_post( 'getAccionesAsignadas', { relationType, idRelation } );
  }

  CToggleAccionAsignada( relationType: RelationType, idRelation: number, idAction: number ): Observable<ResponseGet> {
    return this.fn_post( 'toggleAccionAsignada', { relationType, idRelation, idAction } );
  }

  CGetMenusAsignados( relationType: RelationType, idRelation: number ): Observable<ResponseGet> {
    return this.fn_post( 'getMenusAsignados', { relationType, idRelation } );
  }

  CToggleMenuAsignado( relationType: RelationType, idRelation: number, idMenu: number ): Observable<ResponseGet> {
    return this.fn_post( 'toggleMenuAsignado', { relationType, idRelation, idMenu } );
  }

}
