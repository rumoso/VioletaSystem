import { Component, OnDestroy, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from 'src/app/auth/services/auth.service';
import { ResponseGet } from 'src/app/interfaces/general.interfaces';
import { MenusAdminService, PantallaAdmin, SeccionAdmin } from 'src/app/protected/services/menus-admin.service';
import { PageTitleService } from 'src/app/protected/services/page-title.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { fn_estiloSeccion, fn_iconoPantalla, fn_iconoSeccion } from 'src/app/protected/utils/menu-estilo.util';
import { SeccionMenuComponent } from './mdl/seccion-menu/seccion-menu.component';
import { PantallaMenuComponent } from './mdl/pantalla-menu/pantalla-menu.component';

// Administración de menús (analisis/048-colores-e-iconos-de-menus.md).
//
// El menú completo como se ve en el dashboard: cada sección con su color e
// ícono y dentro sus pantallas, activas e inactivas (atenuadas). Alta,
// edición y activar/desactivar de secciones y pantallas. Nunca se borra.
//
// La pantalla Menús (`menusList`) y su sección salen sin botón de
// desactivar; el servidor lo vuelve a revisar, igual que el permiso.

@Component({
  selector: 'app-menus-list',
  templateUrl: './menus-list.component.html',
  styleUrls: ['./menus-list.component.css']
})
export class MenusListComponent implements OnInit, OnDestroy {

  bShowSpinner: boolean = false;
  bCargado: boolean = false;
  sAviso: string = '';

  aSecciones: SeccionAdmin[] = [];
  sLinkMenus: string = 'menusList';

  constructor(
    private authServ: AuthService
    , private menusAdminServ: MenusAdminService
    , private servicesGServ: ServicesGService
    , private pageTitleServ: PageTitleService
  ) { }

  ngOnInit(): void {
    this.authServ.checkSession();
    this.pageTitleServ.set( 'account_tree', 'Menús', 'Secciones, pantallas, íconos y colores del menú' );
    this.fn_cargar();
  }

  ngOnDestroy(): void {
    this.pageTitleServ.clear();
  }

  fn_cargar(): void {

    this.bShowSpinner = true;

    this.menusAdminServ.CGetMenusAdmin()
      .subscribe({
        next: ( resp: ResponseGet ) => {
          this.bShowSpinner = false;
          this.bCargado = true;
          if( resp.status === 0 ){
            this.sAviso = '';
            this.sLinkMenus = resp.data.linkMenus || 'menusList';
            this.aSecciones = this.fn_prepararSecciones( resp.data.secciones || [] );
          } else {
            this.aSecciones = [];
            this.sAviso = resp.message;
          }
        },
        error: ( ex: HttpErrorResponse ) => this.fn_errorServicio( ex )
      });

  }

  // Estilos, íconos y banderas se calculan aquí, una vez por carga.
  private fn_prepararSecciones( aSecciones: SeccionAdmin[] ): SeccionAdmin[] {
    return aSecciones.map( ( sec: SeccionAdmin ) => {
      const iActivas = sec.pantallas.filter( p => Number( p.active ) === 1 ).length;
      const iTotal = sec.pantallas.length;
      return {
        ...sec
        , sIcono: fn_iconoSeccion( sec.icon )
        , oEstilo: fn_estiloSeccion( sec.color )
        , bTieneMenus: sec.pantallas.some( p => p.linkList === this.sLinkMenus )
        , sPantallas: iTotal === iActivas
            ? `${ iTotal } ${ iTotal === 1 ? 'pantalla' : 'pantallas' }`
            : `${ iActivas } de ${ iTotal } pantallas activas`
        , pantallas: sec.pantallas.map( ( p: PantallaAdmin ) => ({ ...p, sIcono: fn_iconoPantalla( p.icon, sec.icon ) }) )
      };
    });
  }

  fn_trackMenu( index: number, item: { idMenu: number } ): number {
    return item.idMenu;
  }

  // ── Secciones ──

  fn_abrirSeccion( sec: SeccionAdmin | null ): void {

    const iSiguiente = this.aSecciones.reduce( ( m, s ) => Math.max( m, Number( s.lugar ) || 0 ), 0 ) + 10;

    this.servicesGServ.showModalWithParams( SeccionMenuComponent, { seccion: sec, iLugarSugerido: iSiguiente }, '620px' )
      .afterClosed().subscribe({
        next: ( resp: any ) => {
          if( resp?.bGuardado ){
            this.servicesGServ.showSnakbar( resp.sMensaje || 'Sección guardada.' );
            this.fn_cargar();
          }
        }
      });

  }

  // ── Pantallas ──

  fn_abrirPantalla( pantalla: PantallaAdmin | null, sec: SeccionAdmin | null ): void {

    this.servicesGServ.showModalWithParams( PantallaMenuComponent, {
      pantalla,
      idMenuPadre: sec ? sec.idMenu : ( pantalla ? pantalla.idMenuPadre : 0 ),
      secciones: this.aSecciones,
      sLinkMenus: this.sLinkMenus
    }, '620px' )
      .afterClosed().subscribe({
        next: ( resp: any ) => {
          if( resp?.bGuardado ){
            this.servicesGServ.showSnakbar( resp.sMensaje || 'Pantalla guardada.' );
            this.fn_cargar();
          }
        }
      });

  }

  // ── Activar / desactivar (secciones y pantallas) ──

  fn_cambiarActivo( item: { idMenu: number; name: string; active: number }, bEsSeccion: boolean ): void {

    const iActivo = Number( item.active ) === 1 ? 0 : 1;

    if( iActivo === 1 ){
      this.fn_setActivo( item.idMenu, 1 );
      return;
    }

    const sMensaje = bEsSeccion
      ? `La sección ${ item.name } dejará de verse en el menú. No se borra: puedes activarla después.`
      : `La pantalla ${ item.name } dejará de verse en el dashboard, el menú lateral y los accesos rápidos de todos. Sus permisos se conservan: al activarla la verán de nuevo los mismos usuarios.`;

    this.servicesGServ.showDialog(
      bEsSeccion ? 'Desactivar sección' : 'Desactivar pantalla',
      sMensaje,
      '¿Desea continuar?',
      'Sí, desactivar',
      'No',
      '420px'
    ).afterClosed().subscribe({
      next: ( bSi: any ) => {
        if( bSi ){
          this.fn_setActivo( item.idMenu, 0 );
        }
      }
    });

  }

  private fn_setActivo( idMenu: number, iActivo: number ): void {

    this.bShowSpinner = true;

    this.menusAdminServ.CSetMenuActivo( idMenu, iActivo )
      .subscribe({
        next: ( resp: ResponseGet ) => {
          this.bShowSpinner = false;
          if( resp.status === 0 ){
            this.servicesGServ.showSnakbar( resp.message );
            this.fn_cargar();
          } else {
            this.servicesGServ.showAlert( 'W', 'Menús', resp.message, false );
          }
        },
        error: ( ex: HttpErrorResponse ) => this.fn_errorServicio( ex )
      });

  }

  private fn_errorServicio( ex: HttpErrorResponse ): void {
    this.bShowSpinner = false;
    this.servicesGServ.showSnakbar( ex.status === 401
      ? ( ex.error?.message || 'Tu sesión venció. Vuelve a iniciar sesión.' )
      : 'Problemas con el servicio' );
  }

}
