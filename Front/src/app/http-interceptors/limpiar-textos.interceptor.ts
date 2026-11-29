import { Injectable } from '@angular/core';
import { HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { Observable } from 'rxjs';
import { fnLimpiarObjeto } from '../protected/utils/limpiar-texto.util';

// Textos sin espacios sobrantes (analisis/049): todo body JSON que sale al
// Back va sin espacios al inicio/fin ni dobles entre palabras. FormData
// (archivos), Blob y textos sueltos pasan igual. El Back aplica la misma
// regla (middleware limpiar-textos.js); esto es para que el Front mande lo
// mismo que se guarda.
@Injectable()
export class LimpiarTextosInterceptor implements HttpInterceptor {

  intercept( req: HttpRequest<any>, next: HttpHandler ): Observable<HttpEvent<any>> {

    const oBody = req.body;
    const bJSON = oBody && typeof oBody === 'object'
      && ( Array.isArray( oBody ) || Object.getPrototypeOf( oBody ) === Object.prototype );

    return next.handle( bJSON ? req.clone({ body: fnLimpiarObjeto( oBody ) }) : req );
  }
}
