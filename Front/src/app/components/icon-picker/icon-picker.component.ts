import { Component, Input, OnChanges, forwardRef } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { ICONOS_MENU, IconoMenu, fn_textoBusqueda } from './iconos-menu.const';
import { fn_colorIcono, fn_fondoIcono } from 'src/app/protected/utils/menu-estilo.util';

// Selector de íconos del menú (analisis/048). Adaptado del de AgroEnvases
// (shared/components/icon-picker) a componente de módulo con
// ControlValueAccessor, para usarlo con `formControlName`.
//
// Solo ofrece los íconos del catálogo (iconos-menu.const.ts); la búsqueda
// es por nombre y palabras clave en español e inglés, sin importar
// acentos ni mayúsculas. `color` pinta la vista previa con el color de la
// sección. El panel se abre dentro del flujo (no flotante) para que no lo
// recorte el modal.

@Component({
  selector: 'app-icon-picker',
  templateUrl: './icon-picker.component.html',
  styleUrls: ['./icon-picker.component.css'],
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef( () => IconPickerComponent ), multi: true }
  ]
})
export class IconPickerComponent implements ControlValueAccessor, OnChanges {

  @Input() color: string | null = null;

  sValor: string = '';
  sEtiqueta: string = '';
  bAbierto: boolean = false;
  bDeshabilitado: boolean = false;
  sBusqueda: string = '';

  aFiltrados: IconoMenu[] = ICONOS_MENU;

  // Vista previa: se recalcula solo cuando cambia el color.
  sFondo: string = fn_fondoIcono( null );
  sColorIcono: string = fn_colorIcono( null );

  private fn_onChange: ( v: string ) => void = () => { };
  private fn_onTouched: () => void = () => { };

  ngOnChanges(): void {
    this.sFondo = fn_fondoIcono( this.color );
    this.sColorIcono = fn_colorIcono( this.color );
  }

  writeValue( v: any ): void {
    this.sValor = String( v || '' ).trim();
    this.fn_actualizarEtiqueta();
  }

  registerOnChange( fn: ( v: string ) => void ): void {
    this.fn_onChange = fn;
  }

  registerOnTouched( fn: () => void ): void {
    this.fn_onTouched = fn;
  }

  setDisabledState( bDisabled: boolean ): void {
    this.bDeshabilitado = bDisabled;
    if( bDisabled ) this.bAbierto = false;
  }

  fn_alternar(): void {
    if( this.bDeshabilitado ) return;
    this.bAbierto = !this.bAbierto;
    if( this.bAbierto ){
      this.sBusqueda = '';
      this.aFiltrados = ICONOS_MENU;
    } else {
      this.fn_onTouched();
    }
  }

  fn_buscar(): void {
    const aPalabras = fn_textoBusqueda( this.sBusqueda ).split( /\s+/ ).filter( p => !!p );
    if( aPalabras.length === 0 ){
      this.aFiltrados = ICONOS_MENU;
      return;
    }
    this.aFiltrados = ICONOS_MENU.filter( i => {
      const sTexto = fn_textoBusqueda( `${ i.name.replace( /_/g, ' ' ) } ${ i.label } ${ i.tags }` );
      return aPalabras.every( p => sTexto.includes( p ) );
    });
  }

  fn_escoger( sIcono: string ): void {
    this.sValor = sIcono;
    this.fn_actualizarEtiqueta();
    this.bAbierto = false;
    this.fn_onChange( sIcono );
    this.fn_onTouched();
  }

  fn_quitar(): void {
    if( this.bDeshabilitado ) return;
    this.fn_escoger( '' );
  }

  fn_trackIcono( index: number, icono: IconoMenu ): string {
    return icono.name;
  }

  private fn_actualizarEtiqueta(): void {
    const oIcono = ICONOS_MENU.find( i => i.name === this.sValor );
    this.sEtiqueta = oIcono ? oIcono.label : '';
  }

}
