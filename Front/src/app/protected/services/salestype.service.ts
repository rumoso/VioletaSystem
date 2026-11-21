import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { ResponseGet } from '../interfaces/global.interfaces';

@Injectable({
  providedIn: 'root'
})
export class SalestypeService {

  private baseURL: string = environment.baseUrl;

  _api: string = 'api/salesType';

  constructor(
    private http: HttpClient
  ) { }

  // start/limit opcionales: el combo con scroll infinito pide por páginas;
  // sin ellos el Back regresa el mismo tope de antes (analisis/046).
  CCbxGetSalesTypeCombo( search: string, start?: number, limit?: number ): Observable<ResponseGet> {
    var data: any = {
      search: search
    }
    if( limit ){
      data.start = start || 0;
      data.limit = limit;
    }
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/cbxGetSalesTypeCombo`, data);
  }

  // start/limit opcionales: el combo con scroll infinito pide por páginas;
  // sin ellos el Back regresa el mismo tope de antes (analisis/046).
  cbxGetSalesTypeComboSales( search: string, start?: number, limit?: number ): Observable<ResponseGet> {
    var data: any = {
      search: search
    }
    if( limit ){
      data.start = start || 0;
      data.limit = limit;
    }
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/cbxGetSalesTypeComboSales`, data);
  }

}
