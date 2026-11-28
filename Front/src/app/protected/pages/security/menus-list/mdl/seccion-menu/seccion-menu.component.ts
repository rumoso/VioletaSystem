import { Component, Inject, OnDestroy, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { AbstractControl, FormBuilder, FormGroup, ValidationErrors, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subscription } from 'rxjs';
import { ResponseGet } from 'src/app/interfaces/general.interfaces';
import { fn_iconoEnCatalogo } from 'src/app/components/icon-picker/iconos-menu.const';
import { MenusAdminService, SeccionAdmin } from 'src/app/protected/services/menus-admin.service';
import {
  COLOR_MENU_DEFECTO, PALETA_MENU, fn_colorSeccion, fn_esColorValido, fn_estiloSeccion, fn_iconoSeccion
} from 'src/app/protected/utils/menu-estilo.util';

// Alta y edición de una sección del menú (analisis/048).
//
// Nombre, descripción, ícono (del catálogo del selector), orden y color:
// la paleta que combina con el morado de Violeta o cualquier color libre
// (#RRGGBB). Vista previa de una tarjeta con ese color. Los mensajes del
// servidor se muestran aquí sin cerrar el modal.

export const fn_validarIconoCatalogo = ( c: AbstractControl ): ValidationErrors | null => {
  const s = String( c.value || '' ).trim();
  return !s || fn_iconoEnCatalogo( s ) ? null : { iconoInvalido: true };
};

@Component({
  selector: 'app-seccion-menu',
  templateUrl: './seccion-menu.component.html',
  styleUrls: ['../menu-modal.css']
})
export class SeccionMenuComponent implements OnInit, OnDestroy {

  readonly aPaleta = PALETA_MENU;

  idMenu: number = 0;
  bGuardando: boolean = false;
  sError: string = '';

  form: FormGroup;

  // Vista previa: se recalcula cuando cambian el color, el ícono o el nombre.
  oEstiloPrevia: { [sVariable: string]: string } = fn_estiloSeccion( null );
  sIconoPrevia: string = fn_iconoSeccion( null );
  sColorPicker: string = COLOR_MENU_DEFECTO;

  private subForm?: Subscription;

  constructor(
    private dialogRef: MatDialogRef<SeccionMenuComponent>
    , @Inject(MAT_DIALOG_DATA) public ODataP: { seccion: SeccionAdmin | null; iLugarSugerido: number }
    , private fb: FormBuilder
    , private menusAdminServ: MenusAdminService
  ) {
    this.form = this.fb.group({
      name: [ '', [ Validators.required, Validators.maxLength( 150 ) ] ],
      description: [ '', [ Validators.maxLength( 1000 ) ] ],
      icon: [ '', [ fn_validarIconoCatalogo ] ],
      lugar: [ 0, [ Validators.required, Validators.min( 0 ), Validators.max( 9999 ), Validators.pattern( /^\d+$/ ) ] ],
      color: [ COLOR_MENU_DEFECTO, [ Validators.pattern( /^#[0-9A-Fa-f]{6}$/ ) ] ]
    });
  }

  get bEsNueva(): boolean {
    return this.idMenu === 0;
  }

  ngOnInit(): void {

    const sec = this.ODataP?.seccion;

    if( sec ){
      this.idMenu = sec.idMenu;
      this.form.setValue({
        name: sec.name || '',
        description: sec.description || '',
        icon: sec.icon || '',
        lugar: Number( sec.lugar ) || 0,
        color: sec.color || ''
      });
    } else {
      this.form.patchValue({ lugar: this.ODataP?.iLugarSugerido || 0 });
    }

    this.fn_actualizarPrevia();
    this.subForm = this.form.valueChanges.subscribe( () => this.fn_actualizarPrevia() );

  }

  ngOnDestroy(): void {
    this.subForm?.unsubscribe();
  }

  private fn_actualizarPrevia(): void {
    const sColor = this.form.get( 'color' )?.value;
    const bValido = fn_esColorValido( sColor );
    this.oEstiloPrevia = fn_estiloSeccion( bValido ? sColor : null );
    this.sIconoPrevia = fn_iconoSeccion( this.form.get( 'icon' )?.value );
    this.sColorPicker = bValido ? fn_colorSeccion( sColor ).toLowerCase() : this.sColorPicker;
  }

  fn_escogerColor( sColor: string ): void {
    this.form.get( 'color' )?.setValue( String( sColor || '' ).toUpperCase() );
    this.form.get( 'color' )?.markAsTouched();
  }

  fn_cerrar(): void {
    this.dialogRef.close( null );
  }

  fn_guardar(): void {

    this.sError = '';
    this.form.markAllAsTouched();

    const v = this.form.value;

    if( this.form.get( 'name' )?.invalid ){
      this.sError = 'El nombre es obligatorio (máximo 150 caracteres).';
      return;
    }
    if( this.form.get( 'icon' )?.invalid ){
      this.sError = 'Escoge el ícono de la lista.';
      return;
    }
    if( this.form.get( 'color' )?.invalid ){
      this.sError = 'El color no es válido. Escógelo de la paleta o escríbelo como #RRGGBB.';
      return;
    }
    if( this.form.get( 'lugar' )?.invalid ){
      this.sError = 'El orden debe ser un número entero entre 0 y 9999.';
      return;
    }
    if( this.form.invalid ){
      this.sError = 'Revisa los datos capturados.';
      return;
    }

    this.bGuardando = true;

    this.menusAdminServ.CSaveSeccion({
      idMenu: this.idMenu,
      name: String( v.name || '' ).trim(),
      description: String( v.description || '' ).trim(),
      icon: String( v.icon || '' ).trim(),
      color: String( v.color || '' ).trim().toUpperCase(),
      lugar: Number( v.lugar )
    }).subscribe({
      next: ( resp: ResponseGet ) => {
        this.bGuardando = false;
        if( resp.status === 0 ){
          this.dialogRef.close({ bGuardado: true, sMensaje: resp.message });
        } else {
          this.sError = resp.message;
        }
      },
      error: ( ex: HttpErrorResponse ) => {
        this.bGuardando = false;
        this.sError = ex.status === 401
          ? ( ex.error?.message || 'Tu sesión venció. Vuelve a iniciar sesión.' )
          : 'Problemas con el servicio';
      }
    });

  }

}
