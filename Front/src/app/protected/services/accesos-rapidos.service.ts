import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { ResponseGet } from '../interfaces/global.interfaces';

// Accesos rápidos del encabezado (analisis/045): las pantallas que el
// usuario en sesión más visita. Exige sesión: el token va en `x-token`.

export interface AccesoRapido {
  idMenu: number;
  name: string;
  linkList: string;
  imgDash: string | null;
  // Ícono de la pantalla, e ícono y color de su sección (analisis/048).
  icon?: string | null;
  iconSeccion?: string | null;
  color?: string | null;
  visitas: number;
  // Calculados en el Front al recibirlos (menu-estilo.util).
  sIcono?: string;
  oEstilo?: { [sVariable: string]: string };
}

@Injectable({
  providedIn: 'root'
})
export class AccesosRapidosService {

  private baseURL: string = environment.baseUrl;

  _api: string = 'api/menusVisitas';

  constructor(
    private http: HttpClient
  ) { }

  private fn_headersSesion(): HttpHeaders {
    return new HttpHeaders({ 'x-token': localStorage.getItem('token') || '' });
  }

  // Suma 1 a la visita de hoy de la pantalla cuyo `linkList` es `ruta`
  // (si es una pantalla del menú y el usuario la tiene permitida) y
  // regresa los accesos rápidos ya actualizados.
  CRegistrarVisita( ruta: string ): Observable<ResponseGet> {
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/registrarVisita`, { ruta }, { headers: this.fn_headersSesion() } );
  }

}
