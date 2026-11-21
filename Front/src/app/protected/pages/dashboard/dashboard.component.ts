import { Component, OnDestroy } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthService } from 'src/app/auth/services/auth.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { environment } from 'src/environments/environment';
import { MenuPreferenciaService } from '../../services/menu-preferencia.service';
import { AvisoMenuSeccionesComponent } from './mdl/aviso-menu-secciones/aviso-menu-secciones.component';

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.css']
})
export class DashboardComponent implements OnDestroy {

  private _appMain: string = environment.appMain;

  _menuList: any = [];
  idUserLogON: number = 0;

  // Vista por secciones (analisis/043): un mosaico por menú padre.
  aSecciones: any[] = [];
  oSeccionAbierta: any = null;
  bPrefCargada: boolean = false;

  private _sSeccionParam: string = '';
  private _subQuery?: Subscription;
  private _subModo?: Subscription;

  constructor(
    private servicesGServ: ServicesGService
    , private authServ: AuthService
    , private menuPrefServ: MenuPreferenciaService
    , private route: ActivatedRoute
  ) { }

  get sModo(): string {
    return this.menuPrefServ.sModo;
  }

  async ngOnInit() {
    this.authServ.checkSession();
    this.idUserLogON = await this.authServ.getIdUserSession();

    this._subQuery = this.route.queryParamMap.subscribe( params => {
      this._sSeccionParam = params.get('seccion') || '';
      this.fn_resolverSeccion();
    });

    // El modo se cambia en el modal "Mi cuenta" (nombre de usuario).
    this._subModo = this.menuPrefServ.modo$.subscribe( () => this.fn_aplicarModo() );

    this.getMenuByPermissions( this.idUserLogON );

    await this.menuPrefServ.fn_cargar( this.idUserLogON );
    this.bPrefCargada = true;
    this.fn_resolverSeccion();

    if( !this.menuPrefServ.bAvisoVisto ){
      this.fn_mostrarAviso();
    }

  }

  ngOnDestroy(): void {
    this._subQuery?.unsubscribe();
    this._subModo?.unsubscribe();
  }

  changeRoute( route: string ): void {
    this.servicesGServ.changeRoute( `/${ this._appMain }/${ route }` );
  }

  getMenuByPermissions(idUser: any){

    this.authServ.getMenuByPermissions( idUser )
    .subscribe( data =>{
      //console.log(data);
      if(data.status == 0){
        this._menuList = data.data;
        this.aSecciones = this.fn_armarSecciones( this._menuList );
        this.fn_resolverSeccion();
      }
    })

  }

  fn_abrirSeccion( idMenu: number ): void {
    this.servicesGServ.changeRouteWithFilters( `/${ this._appMain }/dashboard`, { seccion: idMenu } );
  }

  fn_volverASecciones(): void {
    this.servicesGServ.changeRoute( `/${ this._appMain }/dashboard` );
  }

  private fn_aplicarModo(): void {
    if( this.sModo === 'tradicional' && this._sSeccionParam ){
      this.fn_volverASecciones();
      return;
    }
    this.fn_resolverSeccion();
  }

  private fn_mostrarAviso(): void {
    this.servicesGServ.showModalWithParams( AvisoMenuSeccionesComponent, null, '520px' )
    .afterClosed().subscribe({
      next: ( sModo: any ) => {
        this.menuPrefServ.fn_marcarAvisoVisto( this.idUserLogON );
        if( sModo === 'tradicional' || sModo === 'secciones' ){
          this.menuPrefServ.fn_guardarModo( this.idUserLogON, sModo );
        }
      }
    });
  }

  // Conteo e imagen se calculan aquí, no en el template: la imagen de
  // la sección es la de su primera pantalla que tenga una.
  private fn_armarSecciones( aMenus: any[] ): any[] {
    return ( aMenus || [] ).map( ( menu: any ) => {
      const aSub: any[] = menu.subMenus || [];
      const oConImg = aSub.find( s => !!s.imgDash );
      return {
        idMenu: menu.idMenu
        , name: menu.name
        , sPantallas: aSub.length === 1 ? '1 pantalla' : `${ aSub.length } pantallas`
        , imgDash: oConImg ? oConImg.imgDash : ''
        , imgDashSize: oConImg ? oConImg.imgDashSize : null
      };
    });
  }

  // Un idMenu que no está en el menú del usuario, o el modo
  // Tradicional, ignoran el parámetro `seccion`.
  private fn_resolverSeccion(): void {
    if( this.sModo !== 'secciones' || !this._sSeccionParam ){
      this.oSeccionAbierta = null;
      return;
    }
    this.oSeccionAbierta = ( this._menuList || [] ).find( ( m: any ) => String( m.idMenu ) === this._sSeccionParam ) || null;
  }

}
