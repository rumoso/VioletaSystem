import { HttpErrorResponse } from '@angular/common/http';
import { Component, Inject, OnInit } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSlideToggleChange } from '@angular/material/slide-toggle';
import { ResponseGet } from 'src/app/protected/interfaces/global.interfaces';
import { PermisosService } from 'src/app/protected/services/permisos.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { fn_decorarMenu } from 'src/app/protected/utils/menu-estilo.util';
import { fn_filtrarPorPalabras, fn_prepararBusqueda, fn_puntajePalabras, fn_ordenarPorPuntaje } from 'src/app/protected/utils/busqueda-palabras';

// Permisos de menús de un puesto ('R') o de un usuario ('U')
// (analisis/056, adaptado de AgroEnvases). Las pantallas van por su
// sección (menú padre), con su color e ícono (analisis/048). Cada switch
// guarda al instante; no hay "Guardar". El permiso que hace falta
// (`seg_AsignarPermisosMenus`) lo revisa el servidor.
//
// Entrada: { relationType, idRelation, description }.

@Component({
  selector: 'app-menupermisos',
  templateUrl: './menupermisos.component.html',
  styleUrls: ['../../../estilos/vio-lista.css', '../permisos-modal.css']
})
export class MenupermisosComponent implements OnInit {

  bCargando: boolean = true;

  // [{ idMenu, name, sIcono, oEstilo, subMenus: [{ idMenu, name, description, sIcono, asignada }] }]
  aSecciones: any[] = [];
  aSeccionesFiltradas: any[] = [];
  iTotalFiltrado: number = 0;

  sFiltro: string = '';

  private oGuardando = new Set<number>();

  readonly trackMenu = ( i: number, m: any ) => m.idMenu;

  constructor(
    private dialogRef: MatDialogRef<MenupermisosComponent>
    , @Inject(MAT_DIALOG_DATA) public ODataP: any
    , private permisosServ: PermisosService
    , private servicesGServ: ServicesGService
  ) { }

  ngOnInit(): void {
    this.fn_cargar();
  }

  get sSubtitulo(): string {
    return String( this.ODataP?.description || '' );
  }

  private fn_cargar(): void {

    this.bCargando = true;

    this.permisosServ.CGetMenusAsignados( this.ODataP.relationType, this.ODataP.idRelation )
    .subscribe({
      next: ( resp: ResponseGet ) => {
        this.bCargando = false;
        if( resp.status === 0 ){
          // Color e ícono de cada sección y pantalla, calculados una vez.
          this.aSecciones = fn_decorarMenu( resp.data || [] );
          this.fn_filtrar();
        }else{
          this.servicesGServ.showSnakbar( resp.message );
        }
      },
      error: ( ex: HttpErrorResponse ) => {
        this.bCargando = false;
        this.servicesGServ.showSnakbar( ex.error?.message || 'No fue posible comunicarse con el servidor' );
      }
    });

  }

  // Buscador LOCAL: por pantalla, sección o descripción.
  // analisis/061: por palabras con orden por relevancia (estable). Si la
  // sección coincide entra completa, como antes.
  fn_filtrar(): void {

    const oBusq = fn_prepararBusqueda( this.sFiltro );
    const fn_texto = ( m: any ) => [ m.name, m.description ].filter( Boolean ).join( ' ' );
    const fn_ptsMenu = ( m: any ) => fn_puntajePalabras( oBusq, fn_texto( m ) );

    this.aSeccionesFiltradas = !oBusq.bConBusqueda ? this.aSecciones : fn_ordenarPorPuntaje(
      this.aSecciones
        .map( ( sec: any ) => {
          const iSec = fn_puntajePalabras( oBusq, sec.name );
          const subMenus = iSec > 0
            ? fn_ordenarPorPuntaje( sec.subMenus || [], fn_ptsMenu )
            : fn_filtrarPorPalabras( sec.subMenus || [], this.sFiltro, fn_texto );
          return { sec: { ...sec, subMenus }, iPts: Math.max( iSec, ...subMenus.map( fn_ptsMenu ), 0 ) };
        })
        .filter( ( o: any ) => o.sec.subMenus.length > 0 ),
      ( o: any ) => o.iPts
    ).map( ( o: any ) => o.sec );

    this.iTotalFiltrado = this.aSeccionesFiltradas.reduce( ( n: number, s: any ) => n + s.subMenus.length, 0 );

  }

  fn_limpiarFiltro(): void {
    this.sFiltro = '';
    this.fn_filtrar();
  }

  fn_guardando( m: any ): boolean {
    return this.oGuardando.has( m.idMenu );
  }

  fn_toggle( m: any, ev: MatSlideToggleChange ): void {

    if( this.fn_guardando( m ) ){
      ev.source.checked = m.asignada;
      return;
    }

    this.oGuardando.add( m.idMenu );

    this.permisosServ.CToggleMenuAsignado( this.ODataP.relationType, this.ODataP.idRelation, m.idMenu )
    .subscribe({
      next: ( resp: ResponseGet ) => {
        this.oGuardando.delete( m.idMenu );
        if( resp.status === 0 ){
          m.asignada = !!resp.data.asignada;
        }else{
          this.servicesGServ.showSnakbar( resp.message );
        }
        ev.source.checked = m.asignada;
      },
      error: ( ex: HttpErrorResponse ) => {
        this.oGuardando.delete( m.idMenu );
        ev.source.checked = m.asignada;
        this.servicesGServ.showSnakbar( ex.error?.message || 'No fue posible comunicarse con el servidor' );
      }
    });

  }

  fn_CerrarMDL(): void {
    this.dialogRef.close( false );
  }

}
