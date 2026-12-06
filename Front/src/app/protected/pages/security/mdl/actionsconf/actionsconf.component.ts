import { HttpErrorResponse } from '@angular/common/http';
import { Component, Inject, OnInit } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSlideToggleChange } from '@angular/material/slide-toggle';
import { ResponseGet } from 'src/app/protected/interfaces/global.interfaces';
import { PermisosService } from 'src/app/protected/services/permisos.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { fn_filtrarPorPalabras, fn_prepararBusqueda, fn_puntajePalabras, fn_ordenarPorPuntaje } from 'src/app/protected/utils/busqueda-palabras';

// Permisos de acciones de un puesto ('R') o de un usuario ('U')
// (analisis/056, adaptado de AgroEnvases). Cada switch guarda al
// instante; no hay "Guardar". Las acciones especiales llevan candado y
// solo se mueven con `seg_AsignarPermisosEspeciales`: lo dice el
// servidor (`puedeEspeciales`) y lo vuelve a revisar al guardar. Ningún
// puesto se reconoce por su id.
//
// Entrada: { relationType, idRelation, description }.

interface AccionPermiso {
  idAction: number;
  name: string;
  nameHtml: string;
  description: string;
  nSpecial: boolean;
  sectionName: string;
  asignada: boolean;
}

interface SeccionAcciones {
  sectionName: string;
  acciones: AccionPermiso[];
}

@Component({
  selector: 'app-actionsconf',
  templateUrl: './actionsconf.component.html',
  styleUrls: ['../../../estilos/vio-lista.css', '../permisos-modal.css']
})
export class ActionsconfComponent implements OnInit {

  bCargando: boolean = true;
  bPuedeEspeciales: boolean = false;

  aSecciones: SeccionAcciones[] = [];
  aSeccionesFiltradas: SeccionAcciones[] = [];
  iTotalFiltrado: number = 0;

  sFiltro: string = '';

  // Los que están guardando: su switch queda bloqueado hasta la respuesta
  // (así un doble clic no manda dos cambios).
  private oGuardando = new Set<number>();

  readonly trackSeccion = ( i: number, s: SeccionAcciones ) => s.sectionName;
  readonly trackAccion = ( i: number, a: AccionPermiso ) => a.idAction;

  constructor(
    private dialogRef: MatDialogRef<ActionsconfComponent>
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

    this.permisosServ.CGetAccionesAsignadas( this.ODataP.relationType, this.ODataP.idRelation )
    .subscribe({
      next: ( resp: ResponseGet ) => {
        this.bCargando = false;
        if( resp.status === 0 ){
          this.bPuedeEspeciales = !!resp.data.puedeEspeciales;
          this.aSecciones = this.fn_agrupar( resp.data.acciones || [] );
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

  // El orden de las secciones es el que manda el servidor.
  private fn_agrupar( aAcciones: AccionPermiso[] ): SeccionAcciones[] {
    const aSecciones: SeccionAcciones[] = [];
    const oPorNombre: { [s: string]: SeccionAcciones } = {};
    aAcciones.forEach( ( a ) => {
      if( !oPorNombre[ a.sectionName ] ){
        oPorNombre[ a.sectionName ] = { sectionName: a.sectionName, acciones: [] };
        aSecciones.push( oPorNombre[ a.sectionName ] );
      }
      oPorNombre[ a.sectionName ].acciones.push( a );
    });
    return aSecciones;
  }

  // Buscador LOCAL: todo ya está cargado. Busca en el nombre, la
  // descripción y la sección (quien busca "ventas" espera el bloque entero).
  // analisis/061: por palabras con orden por relevancia (estable). Si la
  // sección coincide entra completa, como antes.
  fn_filtrar(): void {

    const oBusq = fn_prepararBusqueda( this.sFiltro );
    const fn_ptsAccion = ( a: any ) => fn_puntajePalabras( oBusq, [ a.nameHtml, a.name, a.description ].filter( Boolean ).join( ' ' ) );

    this.aSeccionesFiltradas = !oBusq.bConBusqueda ? this.aSecciones : fn_ordenarPorPuntaje(
      this.aSecciones
        .map( ( sec ) => {
          const iSec = fn_puntajePalabras( oBusq, sec.sectionName );
          const acciones = iSec > 0
            ? fn_ordenarPorPuntaje( sec.acciones, fn_ptsAccion )
            : fn_filtrarPorPalabras( sec.acciones, this.sFiltro, ( a: any ) => [ a.nameHtml, a.name, a.description ].filter( Boolean ).join( ' ' ) );
          return { sec: { ...sec, acciones }, iPts: Math.max( iSec, ...acciones.map( fn_ptsAccion ), 0 ) };
        })
        .filter( ( o ) => o.sec.acciones.length > 0 ),
      ( o ) => o.iPts
    ).map( ( o ) => o.sec );

    this.iTotalFiltrado = this.aSeccionesFiltradas.reduce( ( n, s ) => n + s.acciones.length, 0 );

  }

  fn_limpiarFiltro(): void {
    this.sFiltro = '';
    this.fn_filtrar();
  }

  fn_deshabilitado( a: AccionPermiso ): boolean {
    return ( a.nSpecial && !this.bPuedeEspeciales ) || this.oGuardando.has( a.idAction );
  }

  fn_tooltip( a: AccionPermiso ): string {
    return a.nSpecial && !this.bPuedeEspeciales ? 'Requiere el permiso de acciones especiales' : '';
  }

  fn_toggle( a: AccionPermiso, ev: MatSlideToggleChange ): void {

    if( this.fn_deshabilitado( a ) ){
      ev.source.checked = a.asignada;
      return;
    }

    this.oGuardando.add( a.idAction );

    this.permisosServ.CToggleAccionAsignada( this.ODataP.relationType, this.ODataP.idRelation, a.idAction )
    .subscribe({
      next: ( resp: ResponseGet ) => {
        this.oGuardando.delete( a.idAction );
        if( resp.status === 0 ){
          a.asignada = !!resp.data.asignada;
        }else{
          this.servicesGServ.showSnakbar( resp.message );
        }
        // El switch queda como diga el servidor, no como lo dejó el clic.
        ev.source.checked = a.asignada;
      },
      error: ( ex: HttpErrorResponse ) => {
        this.oGuardando.delete( a.idAction );
        ev.source.checked = a.asignada;
        this.servicesGServ.showSnakbar( ex.error?.message || 'No fue posible comunicarse con el servidor' );
      }
    });

  }

  fn_CerrarMDL(): void {
    this.dialogRef.close( false );
  }

}
