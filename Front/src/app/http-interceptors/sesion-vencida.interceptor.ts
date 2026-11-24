import { Injectable, Injector } from '@angular/core';
import { HttpErrorResponse, HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { Observable, catchError, throwError } from 'rxjs';
import { AuthService } from '../auth/services/auth.service';

// Sesión vencida: si el Back responde 401 porque el token venció o ya no
// es válido (middleware validar-sesion.js), se cierra la sesión del
// navegador y se manda al login. Antes cada pantalla solo mostraba un aviso
// y el usuario seguía "adentro" con un token muerto.
//
// Solo reacciona a los mensajes de sesión de validar-sesion.js: otros 401
// (por ejemplo, falta de rol) siguen llegando a la pantalla como antes.
@Injectable()
export class SesionVencidaInterceptor implements HttpInterceptor {

  // Varias peticiones pueden fallar a la vez: se cierra la sesión una sola vez.
  private bCerrando = false;

  // AuthService usa HttpClient: pedirlo en el constructor haría un ciclo
  // HttpClient → interceptor → AuthService → HttpClient. Se pide al usarlo.
  constructor( private injector: Injector ) {}

  intercept( req: HttpRequest<any>, next: HttpHandler ): Observable<HttpEvent<any>> {
    return next.handle( req ).pipe(
      catchError( ( ex: HttpErrorResponse ) => {
        if( this.fn_esSesionVencida( ex ) ){
          this.fn_cerrarSesion();
        }
        return throwError( () => ex );
      })
    );
  }

  private fn_esSesionVencida( ex: HttpErrorResponse ): boolean {
    if( ex?.status !== 401 ) return false;
    if( !localStorage.getItem('token') ) return false; // sin sesión: nada que cerrar
    const sMsg = String( ex.error?.message || '' );
    return sMsg.startsWith('Tu sesión venció') || sMsg.startsWith('Tu sesión no es válida');
  }

  private fn_cerrarSesion(): void {
    if( this.bCerrando ) return;
    this.bCerrando = true;

    this.injector.get( AuthService ).fn_cerrarPorSesionVencida();

    // Si vuelve a iniciar sesión sin recargar la página, que funcione otra vez.
    setTimeout( () => this.bCerrando = false, 3000 );
  }
}
