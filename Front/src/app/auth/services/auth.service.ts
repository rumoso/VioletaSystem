import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, firstValueFrom, of, tap } from 'rxjs';
import { Login, ResponseGet } from 'src/app/interfaces/general.interfaces';
import { ResponseDB_CRUD } from 'src/app/protected/interfaces/global.interfaces';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { environment } from 'src/environments/environment';

@Injectable({
  providedIn: 'root'
})
export class AuthService {

  private baseURL: string = environment.baseUrl;
  private idSucursal: number = environment.idSucursal;

  _api: string = 'api/auth';

  private _userLogin: any | undefined;

  // Menú lateral del usuario, tal como lo manda el Back en la última
  // consulta (lo refresca fn_refrescarPermisos en cada pantalla).
  private _menu$ = new BehaviorSubject<any[] | null>( null );
  readonly menu$ = this._menu$.asObservable();

  constructor(
    private http: HttpClient
    , private servicesGServ: ServicesGService
    ) { }

    CLogin( login: Login ): Observable<ResponseGet> {

      return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/login`, login )
        .pipe(
          tap( async userLogin => this.fn_persistirSesion( userLogin ) )
        );
    }

    // Login con reconocimiento facial (analisis/020): el servidor ya
    // comparó el rostro y entregó un comprobante de un solo uso. Aquí solo
    // se manda ese comprobante; quién inicia sesión lo decide el servidor
    // a partir de él, no de un idUser que mande el navegador.
    CLoginByFace( ticket: string ): Observable<ResponseGet> {

      const data = { ticket };

      return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/loginByFace`, data )
        .pipe(
          tap( async userLogin => this.fn_persistirSesion( userLogin ) )
        );
    }

    private async fn_persistirSesion( userLogin: ResponseGet ) {
      if(userLogin.status == 0){
        this._userLogin = userLogin.data!.user;
        localStorage.setItem('idUser', JSON.stringify( userLogin.data.user.idUser ));
        localStorage.setItem('user', JSON.stringify( userLogin.data.user ));
        localStorage.setItem('token', JSON.stringify( userLogin.data.token ));

        var oActions = await this.CGetActionsPermissionPromise(userLogin.data.user.idUser)
        if(oActions)
          localStorage.setItem('oActions', JSON.stringify(oActions));
      }
    }

    // El encabezado lo lee en cada pintado (analisis/047): solo se vuelve a
    // parsear si el texto guardado cambió (otro inicio de sesión).
    private _sUserGuardado: string | null = null;
    private _oUserGuardado: any = undefined;

    get userLogin(): any | undefined{

      const sUser = localStorage.getItem('user');
      if( !sUser ) {
        this._sUserGuardado = null;
        this._oUserGuardado = undefined;
        return undefined;
      }

      if( sUser !== this._sUserGuardado ) {
        this._oUserGuardado = JSON.parse( sUser );
        this._sUserGuardado = sUser;
      }

      return this._oUserGuardado;
    }



  logout( bRedirect: boolean ) {
    localStorage.removeItem('user');
    localStorage.removeItem('idUser');
    localStorage.removeItem('token');
    localStorage.removeItem('oActions');
    this._menu$.next( null );

    if(bRedirect)
      this.servicesGServ.changeRoute( '/login' );
  }

  validaAuth(): Observable<boolean> {
    if( !localStorage.getItem('user') ){
      return of(false);
    }

    return of(true);
  }

  getMenuByPermissions( idUser : number ): Observable<ResponseGet> {
    const data = {
      idUser: idUser
    };
    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getMenuByPermissions`, data );
  }

  async checkSession() {

    let idUser = this.getIdUserSession();

    if( idUser == 0 ){
      this.logout(false);
      this.servicesGServ.changeRoute( '/' );
      return;
    }

    // Token ya vencido al entrar (por ejemplo, la pestaña quedó abierta días).
    if( this.fn_tokenVencido() ){
      this.fn_cerrarPorSesionVencida();
    }
  }

  // Cierra la sesión del navegador y manda al login con aviso. La usan
  // checkSession y el interceptor de sesión vencida.
  fn_cerrarPorSesionVencida(): void {
    this.logout(false);
    this.servicesGServ.changeRoute( '/auth/login' );
    // Con un poco de espera: la pantalla que se estaba abriendo puede mostrar
    // su propio aviso de error, y este debe quedar encima.
    setTimeout( () => this.servicesGServ.showSnakbar( 'Tu sesión venció. Vuelve a iniciar sesión.' ), 800 );
  }

  // true si el token guardado ya expiró. Solo lee la fecha de vencimiento
  // del token (exp); la firma la valida el Back.
  fn_tokenVencido(): boolean {
    try {
      const sToken = JSON.parse( localStorage.getItem('token') || 'null' );
      if( !sToken ) return false;
      const sPayload = String( sToken ).split('.')[1];
      if( !sPayload ) return false;
      const oPayload = JSON.parse( atob( sPayload.replace(/-/g, '+').replace(/_/g, '/') ) );
      if( !oPayload?.exp ) return false;
      return Date.now() >= Number( oPayload.exp ) * 1000;
    } catch {
      return false;
    }
  }

  getIdUserSession(): number{
    if( localStorage.getItem('idUser') ) {
      let idUser: number = + localStorage.getItem('idUser')!.toString();
      return idUser;
    }

    return 0;
  }

  async getUserSession() {
      if( localStorage.getItem('user') ) {
        let u: any = await JSON.parse(localStorage.getItem('user')!.toString());
        return u;
      }

      return undefined;
  }

  async CGetActionsPermissionPromise( idUser: number ): Promise<any> {
    var data: any = {
      idUser: idUser
    }

    data.idUserLogON = this.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return new Promise((resolve, reject) => {

      this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getActionsPermissionByUser`, data)
      .subscribe({
        next: ( resp: ResponseGet ) => {
            resolve( resp.data );
        }
        , error: ( err: any ) => {
          reject( err );
        }
      });

    });

  }

  // REGLA (Rubén, 2026-12-03): cada vez que se entra a una pantalla o se
  // recarga con F5 se vuelven a pedir al Back los permisos de acciones y el
  // menú. Un permiso dado o quitado se nota al cambiar de pantalla, sin
  // cerrar sesión. Lo llama permisosGuard antes de abrir cualquier pantalla
  // del sistema, así la pantalla ya lee la lista nueva en su ngOnInit.
  //
  // Si el Back no responde se queda la lista anterior: no se bloquea la
  // navegación ni se borra lo que había.
  async fn_refrescarPermisos(): Promise<void> {

    const idUser = this.getIdUserSession();
    if( !idUser ) return;

    const [ oActions, oMenu ] = await Promise.all([
      this.CGetActionsPermissionPromise( idUser ).catch( () => null ),
      firstValueFrom( this.getMenuByPermissions( idUser ) ).catch( () => null )
    ]);

    // La sesión pudo cerrarse mientras llegaba la respuesta.
    if( this.getIdUserSession() !== idUser ) return;

    if( Array.isArray( oActions ) ){
      localStorage.setItem('oActions', JSON.stringify( oActions ));
    }
    if( oMenu && oMenu.status == 0 && Array.isArray( oMenu.data ) ){
      this._menu$.next( oMenu.data );
    }
  }

  // Permisos de la sesión: los guardados en localStorage, que
  // fn_refrescarPermisos renueva al abrir cada pantalla. Solo si no están
  // se piden al Back y se guardan.
  async fn_getActionsSesion( idUser: number ): Promise<any[]> {
    try {
      const sGuardados = localStorage.getItem('oActions');
      if( sGuardados ){
        const aGuardados = JSON.parse( sGuardados );
        if( Array.isArray( aGuardados ) ) return aGuardados;
      }
    } catch( e ) { }
    const oActions = await this.CGetActionsPermissionPromise( idUser );
    if( Array.isArray( oActions ) ){
      localStorage.setItem('oActions', JSON.stringify( oActions ));
      return oActions;
    }
    return [];
  }

  hasPermissionAction( name: string ): boolean {
    if( localStorage.getItem('oActions') ) {
      var oActions = JSON.parse(localStorage.getItem('oActions')!);
      return oActions.some( (action:any) => action.name === name);
    }

    return false;
  }

  CGetMenuForPermissions( data : any ): Observable<ResponseGet> {

    data.idUserLogON = this.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseGet>( `${ this.baseURL }/${ this._api }/getMenuForPermissions`, data);

  }

  CInsertMenusPermisionsByIdRelation( data : any ): Observable<ResponseDB_CRUD> {

    data.idUserLogON = this.getIdUserSession();
    data.idSucursalLogON = this.idSucursal;

    return this.http.post<ResponseDB_CRUD>( `${ this.baseURL }/${ this._api }/insertMenusPermisionsByIdRelation`, data );
  }

}
