import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { UsersService } from './users.service';

// Modo del menú del dashboard (analisis/043): 'tradicional' o
// 'secciones', guardado por usuario en `user_preferences` (scope
// 'dashboard'). Se lee una sola vez por sesión y queda en memoria para
// que el dashboard y la flecha del header lean lo mismo. El estado va
// ligado al usuario y al token de la sesión: si cambia cualquiera de
// los dos (cerrar sesión y entrar con otro usuario en el mismo
// navegador), se vuelve a leer.

@Injectable({
  providedIn: 'root'
})
export class MenuPreferenciaService {

  private readonly sScope: string = 'dashboard';

  sModo: string = 'tradicional';
  bAvisoVisto: boolean = false;

  // Avisa cada cambio de modo: se elige en el modal "Mi cuenta" y el
  // dashboard, si está abierto detrás, se acomoda al momento.
  readonly modo$ = new Subject<string>();

  private _pCarga: Promise<void> | null = null;
  private _sLlaveSesion: string = '';

  constructor(
    private usersServ: UsersService
    , private servicesGServ: ServicesGService
  ) { }

  fn_cargar( idUser: number ): Promise<void> {

    const sLlave = `${ idUser }|${ localStorage.getItem('token') || '' }`;

    if( this._pCarga && this._sLlaveSesion === sLlave ){
      return this._pCarga;
    }

    this.fn_limpiar();
    this._sLlaveSesion = sLlave;

    this._pCarga = new Promise<void>( ( resolve ) => {
      this.usersServ.CGetUserPreferences( idUser, this.sScope )
      .subscribe({
        next: ( resp: any ) => {
          if( resp.status == 0 ){
            const aPrefs: any[] = resp.data || [];
            const oModo = aPrefs.find( p => p.prefKey === 'menuModo' );
            this.sModo = oModo?.prefValue === 'secciones' ? 'secciones' : 'tradicional';
            this.bAvisoVisto = aPrefs.some( p => p.prefKey === 'menuAvisoVisto' && String( p.prefValue ) === '1' );
          } else {
            // Sin poder leer (ej. la tabla aún no existe): Tradicional y
            // sin aviso, para no mostrarlo en cada entrada.
            this.bAvisoVisto = true;
          }
          resolve();
        }
        , error: () => {
          this.bAvisoVisto = true;
          resolve();
        }
      });
    });

    return this._pCarga;
  }

  fn_guardarModo( idUser: number, sModo: string ): void {

    this.sModo = sModo === 'secciones' ? 'secciones' : 'tradicional';
    this.modo$.next( this.sModo );

    this.usersServ.CInsertUpdateUserPreferences({
      idUser: idUser
      , scope: this.sScope
      , prefKey: 'menuModo'
      , prefValue: this.sModo
    })
    .subscribe({
      next: ( resp: any ) => {
        if( resp.status != 0 ){
          this.fn_avisarNoGuardado();
        }
      }
      , error: () => this.fn_avisarNoGuardado()
    });
  }

  fn_marcarAvisoVisto( idUser: number ): void {

    this.bAvisoVisto = true;

    this.usersServ.CInsertUpdateUserPreferences({
      idUser: idUser
      , scope: this.sScope
      , prefKey: 'menuAvisoVisto'
      , prefValue: '1'
    })
    .subscribe({ error: () => {} });
  }

  fn_limpiar(): void {
    this.sModo = 'tradicional';
    this.bAvisoVisto = false;
    this._pCarga = null;
    this._sLlaveSesion = '';
  }

  private fn_avisarNoGuardado(): void {
    this.servicesGServ.showAlert( 'W', 'Alerta!', 'No se pudo guardar tu preferencia' );
  }

}
