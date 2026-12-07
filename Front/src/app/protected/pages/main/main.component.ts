import { Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { MatSidenav } from '@angular/material/sidenav';
import { AuthService } from 'src/app/auth/services/auth.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { environment } from 'src/environments/environment';
import { SoundService } from '../../services/sound.service';
import { ChangepwdsecretwordComponent } from '../security/mdl/changepwdsecretword/changepwdsecretword.component';
import { TimecardChecadorComponent } from '../personal/timecard-checador/timecard-checador.component';
import { PageTitleService } from '../../services/page-title.service';
import { NavigationEnd, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';
import { MenuPreferenciaService } from '../../services/menu-preferencia.service';
import { AccesoRapido, AccesosRapidosService } from '../../services/accesos-rapidos.service';
import { fn_decorarMenu, fn_estiloSeccion, fn_iconoPantalla } from '../../utils/menu-estilo.util';

@Component({
  selector: 'app-main',
  templateUrl: './main.component.html',
  styleUrls: ['./main.component.css']
})
export class MainComponent implements OnInit, OnDestroy {

  private _appMain: string = environment.appMain;
  public _IconApp: string = environment.iconApp;
  public _appName: string = environment.appName;

  @ViewChild('sidenav') sidenav!: MatSidenav;

  constructor(
    private authService: AuthService,
    private servicesGServ: ServicesGService
    , public pageTitleServ: PageTitleService
    , private router: Router
    , private menuPrefServ: MenuPreferenciaService
    , private accesosRapidosServ: AccesosRapidosService
  ) {
    // Un solo punto para registrar la visita, sin importar si se llegó
    // por el dashboard, el menú lateral, un acceso rápido o la dirección
    // directa. En el constructor para no perder el NavigationEnd de la
    // navegación que crea este componente (entrar o recargar).
    this.subNavegacion = this.router.events
      .pipe( filter( ( e ) => e instanceof NavigationEnd ) )
      .subscribe( ( e ) => this.fn_registrarVisita( ( e as NavigationEnd ).urlAfterRedirects ) );
  }

  // Nombre para el encabezado: sin el " - ROL" que algunos usuarios traen
  // capturado al final del nombre (ej. "RUBEN MORENO SOTO - ADMIN").
  get sNombreUsuario(): string {
    const sNombre = ( this.userLogin?.name || '' ).trim();
    const iCorte = sNombre.lastIndexOf(' - ');
    return iCorte > 0 ? sNombre.substring(0, iCorte).trim() : sNombre;
  }

  get userLogin() {
    return this.authService.userLogin;
  }

  _userLogin: any;
  _menuList: any = []

  MenusList: any[] = [];

  // Accesos rápidos (analisis/045): pantallas que el usuario más visita.
  accesosRapidos: AccesoRapido[] = [];

  // `linkList` de la pantalla actual; también evita contar dos veces la
  // misma pantalla cuando solo cambian los parámetros de la dirección.
  sRutaActual: string = '';

  // Descarta respuestas viejas si dos navegaciones se cruzan.
  private iCargaAccesos: number = 0;

  private subNavegacion?: Subscription;

  async ngOnInit() {

    this.authService.checkSession();

    var idUserLogOn = await localStorage.getItem('idUser');

      if(!(idUserLogOn?.length! > 0)){
        this.servicesGServ.changeRoute( '/' );
      }

    // El menú lateral lo trae permisosGuard antes de abrir cada pantalla
    // (y con F5); aquí solo se pinta la última versión.
    this.subMenu = this.authService.menu$.subscribe( ( aMenu ) => {
      if( Array.isArray( aMenu ) ){
        // Íconos y colores del menú lateral (analisis/048).
        this._menuList = fn_decorarMenu( aMenu );
      }
    });
  }

  ngOnDestroy() {
    this.subNavegacion?.unsubscribe();
    this.subMenu?.unsubscribe();
  }

  private subMenu?: Subscription;

  // Silencioso: si falla, los accesos se quedan como estaban y la
  // navegación no se entera. El Back decide si la ruta es una pantalla
  // del menú y si el usuario la tiene permitida.
  private fn_registrarVisita( sUrl: string ): void {

    const sRuta = this.fn_rutaDePantalla( sUrl );
    if( sRuta === this.sRutaActual ) return;
    this.sRutaActual = sRuta;

    const iCarga = ++this.iCargaAccesos;

    this.accesosRapidosServ.CRegistrarVisita( sRuta )
    .subscribe({
      next: ( resp ) => {
        if( iCarga !== this.iCargaAccesos ) return;
        if( resp.status == 0 && Array.isArray( resp.data ) ){
          // Ícono de la pantalla sobre el color de su sección (analisis/048).
          this.accesosRapidos = resp.data.map( ( acceso: AccesoRapido ) => ({
            ...acceso
            , sIcono: fn_iconoPantalla( acceso.icon, acceso.iconSeccion )
            , oEstilo: fn_estiloSeccion( acceso.color )
          }));
        }
      }
      , error: () => { }
    });
  }

  fn_abrirAcceso( acceso: AccesoRapido ): void {
    if( acceso.linkList === this.sRutaActual ) return;
    this.servicesGServ.changeRoute( `/${ this._appMain }/${ acceso.linkList }` );
  }

  fn_trackAcceso( index: number, acceso: AccesoRapido ): number {
    return acceso.idMenu;
  }

  // Ruta de la pantalla como está en `menus.linkList`: sin el prefijo
  // de la aplicación, sin parámetros y sin diagonales en los extremos.
  private fn_rutaDePantalla( sUrl: string ): string {

    const sPrefijo = `${ this._appMain }/`;
    let sRuta = ( sUrl || '' ).split( /[?#;]/ )[0].replace( /^\/+/, '' );
    if( sRuta.startsWith( sPrefijo ) ){
      sRuta = sRuta.substring( sPrefijo.length );
    }

    return sRuta.replace( /\/+$/, '' );
  }

  changeRoute( route: string ): void {
    this.sidenav.toggle();
    this.servicesGServ.changeRoute( `/${ this._appMain }/${ route }` );
  }

  logout() {
    this.menuPrefServ.fn_limpiar();
    this.authService.logout(true);
  }

  showChangePwdModal(){

    this.servicesGServ.showModalWithParams( ChangepwdsecretwordComponent, null, '560px')
    .afterClosed().subscribe({
      next: ( resp: any ) =>{

        //this.fn_getCustomersListWithPage();

      }
    });
  }

  fn_abrirTimecard() {
    this.servicesGServ.showModalWithParamsv2( TimecardChecadorComponent, {}, { width: '100vw', height: '100vh', maxWidth: '100vw', panelClass: 'full-screen-modal' } );
  }

  // Flecha del header (analisis/043): en Tradicional regresa al
  // dashboard; en Por secciones, a la sección de la pantalla actual, o a
  // la lista de secciones si la pantalla no está en el menú del usuario.
  async fn_volverDashboard() {

    const sDashboard = `/${ this._appMain }/dashboard`;

    await this.menuPrefServ.fn_cargar( this.authService.getIdUserSession() );

    if( this.menuPrefServ.sModo !== 'secciones' ){
      this.servicesGServ.changeRoute( sDashboard );
      return;
    }

    const idMenuPadre = this.fn_buscarSeccionDeRuta( this.router.url );

    if( idMenuPadre ){
      this.servicesGServ.changeRouteWithFilters( sDashboard, { seccion: idMenuPadre } );
    } else {
      this.servicesGServ.changeRoute( sDashboard );
    }
  }

  // La ruta actual puede traer parámetros o subrutas (ej. taller/123),
  // así que basta con que empiece con el linkList; si empatan varios,
  // gana el más largo.
  private fn_buscarSeccionDeRuta( sUrl: string ): any {

    const sRuta = this.fn_rutaDePantalla( sUrl );

    let idMenuPadre: any = null;
    let iLargo = 0;

    ( this._menuList || [] ).forEach( ( menu: any ) => {
      ( menu.subMenus || [] ).forEach( ( sub: any ) => {
        const sLink = String( sub.linkList || '' ).replace( /^\/+|\/+$/g, '' );
        if( !sLink ) return;
        const bEmpata = sRuta === sLink || sRuta.startsWith( `${ sLink }/` );
        if( bEmpata && sLink.length > iLargo ){
          iLargo = sLink.length;
          idMenuPadre = menu.idMenu;
        }
      });
    });

    return idMenuPadre;
  }

}
