import { Component, OnInit, ViewChild } from '@angular/core';
import { MatSidenav } from '@angular/material/sidenav';
import { AuthService } from 'src/app/auth/services/auth.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { environment } from 'src/environments/environment';
import { SoundService } from '../../services/sound.service';
import { ChangepwdsecretwordComponent } from '../security/mdl/changepwdsecretword/changepwdsecretword.component';
import { TimecardChecadorComponent } from '../personal/timecard-checador/timecard-checador.component';
import { PageTitleService } from '../../services/page-title.service';
import { Router } from '@angular/router';
import { MenuPreferenciaService } from '../../services/menu-preferencia.service';

@Component({
  selector: 'app-main',
  templateUrl: './main.component.html',
  styleUrls: ['./main.component.css']
})
export class MainComponent implements OnInit {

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
  ) { }

  get userLogin() {
    return this.authService.userLogin;
  }

  _userLogin: any;
  _menuList: any = []

  MenusList: any[] = [];

  async ngOnInit() {

    this.authService.checkSession();

    var idUserLogOn = await localStorage.getItem('idUser');

      if(!(idUserLogOn?.length! > 0)){
        this.servicesGServ.changeRoute( '/' );
      }

    await this.getMenuByPermissions( idUserLogOn );
  }

  changeRoute( route: string ): void {
    this.sidenav.toggle();
    this.servicesGServ.changeRoute( `/${ this._appMain }/${ route }` );
  }

  logout() {
    this.menuPrefServ.fn_limpiar();
    this.authService.logout(true);
  }

  getMenuByPermissions(idUser: any){

    this.authService.getMenuByPermissions( idUser )
    .subscribe( data =>{
      //console.log(data);
      if(data.status == 0){
        this._menuList = data.data;
      }
    })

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

    const sPrefijo = `${ this._appMain }/`;
    let sRuta = ( sUrl || '' ).split( /[?#;]/ )[0].replace( /^\/+/, '' );
    if( sRuta.startsWith( sPrefijo ) ){
      sRuta = sRuta.substring( sPrefijo.length );
    }
    sRuta = sRuta.replace( /\/+$/, '' );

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
