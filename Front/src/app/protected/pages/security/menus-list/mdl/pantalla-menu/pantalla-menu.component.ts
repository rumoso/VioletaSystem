import { Component, Inject, OnDestroy, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subscription } from 'rxjs';
import { ResponseGet } from 'src/app/interfaces/general.interfaces';
import { MenusAdminService, PantallaAdmin, SeccionAdmin } from 'src/app/protected/services/menus-admin.service';
import { fn_estiloSeccion, fn_iconoPantalla } from 'src/app/protected/utils/menu-estilo.util';
import { fn_validarIconoCatalogo } from '../seccion-menu/seccion-menu.component';

// Alta y edición de una pantalla del menú (analisis/048).
//
// Sección, nombre, descripción, ícono, ruta y orden. La vista previa usa
// el color de la sección escogida. La ruta debe ser de una pantalla ya
// programada: aquí se registra, no se programa. Dar de alta una pantalla
// no se la asigna a nadie. La pantalla Menús no cambia de sección ni de
// ruta. Los mensajes del servidor se muestran aquí sin cerrar el modal.

interface OpcionSeccion {
  idMenu: number;
  sNombre: string;
  icon: string | null;
  color: string | null;
}

@Component({
  selector: 'app-pantalla-menu',
  templateUrl: './pantalla-menu.component.html',
  styleUrls: ['../menu-modal.css']
})
export class PantallaMenuComponent implements OnInit, OnDestroy {

  idMenu: number = 0;
  bEsMenus: boolean = false;
  bGuardando: boolean = false;
  sError: string = '';

  aSecciones: OpcionSeccion[] = [];

  form: FormGroup;

  // Vista previa sobre el color de la sección escogida.
  oEstiloPrevia: { [sVariable: string]: string } = fn_estiloSeccion( null );
  sIconoPrevia: string = fn_iconoPantalla( null, null );
  sColorSeccion: string | null = null;

  private subForm?: Subscription;

  constructor(
    private dialogRef: MatDialogRef<PantallaMenuComponent>
    , @Inject(MAT_DIALOG_DATA) public ODataP: {
        pantalla: PantallaAdmin | null;
        idMenuPadre: number;
        secciones: SeccionAdmin[];
        sLinkMenus: string;
      }
    , private fb: FormBuilder
    , private menusAdminServ: MenusAdminService
  ) {
    this.form = this.fb.group({
      idMenuPadre: [ null, [ Validators.required ] ],
      name: [ '', [ Validators.required, Validators.maxLength( 150 ) ] ],
      description: [ '', [ Validators.maxLength( 1000 ) ] ],
      icon: [ '', [ fn_validarIconoCatalogo ] ],
      linkList: [ '', [ Validators.required, Validators.maxLength( 1000 ), Validators.pattern( /^\/*[A-Za-z0-9_\-\/]+\/*$/ ) ] ],
      lugar: [ 1, [ Validators.required, Validators.min( 0 ), Validators.max( 9999 ), Validators.pattern( /^\d+$/ ) ] ]
    });
  }

  get bEsNueva(): boolean {
    return this.idMenu === 0;
  }

  ngOnInit(): void {

    const p = this.ODataP?.pantalla;
    const aTodas = this.ODataP?.secciones || [];
    const idPadreActual = p ? Number( p.idMenuPadre ) : Number( this.ODataP?.idMenuPadre ) || 0;

    // Solo secciones activas; la actual se deja aunque esté inactiva para
    // que se vea dónde está (el servidor pide escoger una activa).
    this.aSecciones = aTodas
      .filter( s => Number( s.active ) === 1 || Number( s.idMenu ) === idPadreActual )
      .map( s => ({
        idMenu: Number( s.idMenu )
        , sNombre: Number( s.active ) === 1 ? s.name : `${ s.name } (inactiva)`
        , icon: s.icon
        , color: s.color
      }));

    if( p ){
      this.idMenu = p.idMenu;
      this.bEsMenus = p.linkList === this.ODataP.sLinkMenus;
      this.form.setValue({
        idMenuPadre: Number( p.idMenuPadre ),
        name: p.name || '',
        description: p.description || '',
        icon: p.icon || '',
        linkList: p.linkList || '',
        lugar: Number( p.lugar ) || 0
      });
      if( this.bEsMenus ){
        this.form.get( 'idMenuPadre' )?.disable();
        this.form.get( 'linkList' )?.disable();
      }
    } else {
      const oSec = aTodas.find( s => Number( s.idMenu ) === idPadreActual );
      const iSiguiente = ( oSec?.pantallas || [] ).reduce( ( m, x ) => Math.max( m, Number( x.lugar ) || 0 ), 0 ) + 1;
      this.form.patchValue({
        idMenuPadre: idPadreActual > 0 && this.aSecciones.some( s => s.idMenu === idPadreActual ) ? idPadreActual : null,
        lugar: iSiguiente
      });
    }

    this.fn_actualizarPrevia();
    this.subForm = this.form.valueChanges.subscribe( () => this.fn_actualizarPrevia() );

  }

  ngOnDestroy(): void {
    this.subForm?.unsubscribe();
  }

  private fn_actualizarPrevia(): void {
    const v = this.form.getRawValue();
    const oSec = this.aSecciones.find( s => s.idMenu === Number( v.idMenuPadre ) );
    this.sColorSeccion = oSec ? oSec.color : null;
    this.oEstiloPrevia = fn_estiloSeccion( this.sColorSeccion );
    this.sIconoPrevia = fn_iconoPantalla( v.icon, oSec ? oSec.icon : null );
  }

  fn_cerrar(): void {
    this.dialogRef.close( null );
  }

  fn_guardar(): void {

    this.sError = '';
    this.form.markAllAsTouched();

    const v = this.form.getRawValue();

    if( !v.idMenuPadre ){
      this.sError = 'Escoge la sección.';
      return;
    }
    if( this.form.get( 'name' )?.invalid ){
      this.sError = 'El nombre es obligatorio (máximo 150 caracteres).';
      return;
    }
    if( this.form.get( 'icon' )?.invalid ){
      this.sError = 'Escoge el ícono de la lista.';
      return;
    }
    if( !this.bEsMenus && this.form.get( 'linkList' )?.invalid ){
      this.sError = 'La ruta es obligatoria y solo puede tener letras sin acento, números, guion, guion bajo y diagonal.';
      return;
    }
    if( this.form.get( 'lugar' )?.invalid ){
      this.sError = 'El orden debe ser un número entero entre 0 y 9999.';
      return;
    }

    this.bGuardando = true;

    this.menusAdminServ.CSavePantalla({
      idMenu: this.idMenu,
      idMenuPadre: Number( v.idMenuPadre ),
      name: String( v.name || '' ).trim(),
      description: String( v.description || '' ).trim(),
      icon: String( v.icon || '' ).trim(),
      linkList: String( v.linkList || '' ).trim(),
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
