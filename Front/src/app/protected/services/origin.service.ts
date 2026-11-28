import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { ResponseGet } from '../interfaces/global.interfaces';

@Injectable({
  providedIn: 'root'
})
export class OriginService {

  private baseURL: string = environment.baseUrl;

  _api: string = 'api/origin';
  
  constructor(
    private http: HttpClient
  ) { }

  // start/limit opcionales: el combo con scroll infinito pide por páginas;
  // sin ellos el Back regresa el mismo tope de antes (analisis/046).
  // idGroup opcional (analisis/036): con grupo solo salen los
  // relacionados a él; sin grupo (0), todos.
  CCbxGetOriginCombo( search: string, start?: number, limit?: number, idGroup: number = 0 ): Observable<ResponseGet> {
    var data: any = {
      search: search
    }
    if( idGroup > 0 ){
      data.idGroup = idGroup;
    }
    if( limit ){
      data.start = start || 0;
      data.limit = limit;
    }
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/cbxGetOriginCombo`, data);
  }
  
}
