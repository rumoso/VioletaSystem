import { HttpErrorResponse } from '@angular/common/http';
import { TIPO_ROL } from 'src/app/protected/utils/puestos.const';
import { Component, ElementRef, Inject, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subscription, debounceTime } from 'rxjs';
import { ResponseGet } from 'src/app/interfaces/general.interfaces';
import { ComisionesTrackService } from 'src/app/protected/services/comisiones-track.service';
import { UsersService } from 'src/app/protected/services/users.service';
import { ComboPaginado } from 'src/app/protected/utils/combo-paginado';

// Captura manual de un renglón en la bitácora de comisiones
// (analisis/008): empleado, concepto, monto (puede ser negativo
// — un ajuste), fecha. El tipo es siempre MANUAL: las de DESTAJO y
// VENTA solo las genera el sistema (taller / comisión por venta), y el
// Back rechaza cualquier otro tipo. Mecánica de foco automático + Enter, igual que
// el resto de la captura rápida del sistema. Requiere `auth_idUser`
// (autorización especial ya obtenida por quien lo abre) — el Back lo
// exige, sin él no registra.

@Component({
  selector: 'app-comision-manual',
  templateUrl: './comision-manual.component.html',
  styleUrls: ['../../estilos/personal-modal.css']
})
export class ComisionManualComponent implements OnInit, OnDestroy {

  bGuardando: boolean = false;
  huboCambios: boolean = false;
  banner: { tipo: 'ok' | 'error'; mensaje: string } | null = null;

  myForm: FormGroup = this.fb.group({
    concepto: ['', [Validators.required, Validators.maxLength(200)]],
    monto: [null, [Validators.required]],
    fecha: [this.fn_hoy(), [Validators.required]]
  });

  empleadoSearchControl: FormControl = new FormControl('');
  // Combo de empleados con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046). Usuarios con puesto de vendedor o técnico (id = idUser): solo quien cobra comisión o destajo.
  private _sBusquedaEmpleado: string = '';
  readonly oCbxEmpleados = new ComboPaginado(
    ( start, limit ) => this.usersServ.CCbxGetAllUsersCombo( this._sBusquedaEmpleado, [ TIPO_ROL.VENDEDOR, TIPO_ROL.TECNICO ], start, limit )
  );

  // Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
  get empleadosEncontrados(): any[] {
    return this.oCbxEmpleados.aItems;
  }
  set empleadosEncontrados( aValor: any[] ) {
    if( !aValor || aValor.length === 0 ){
      this.oCbxEmpleados.fn_limpiar();
    }else{
      this.oCbxEmpleados.aItems = aValor;
    }
  }
  empleadoSeleccionado: any = null;
  get bBuscandoEmpleados(): boolean {
    return this.oCbxEmpleados.bCargando;
  }
  private empleadoSearchSub: Subscription | null = null;

  @ViewChild('conceptoInput') conceptoInputRef!: ElementRef<HTMLInputElement>;
  @ViewChild('montoInput') montoInputRef!: ElementRef<HTMLInputElement>;

  auth_idUser: number = 0;

  constructor(
    private dialogRef: MatDialogRef<ComisionManualComponent>
    , @Inject(MAT_DIALOG_DATA) public ODataP: any

    , private fb: FormBuilder
    , private comisionesServ: ComisionesTrackService
    , private usersServ: UsersService
    ) {
      this.dialogRef.disableClose = true;
    }

  ngOnInit(): void {

    this.auth_idUser = this.ODataP?.auth_idUser || 0;

    // Si se abre desde el tracking de un empleado específico, viene
    // preseleccionado.
    if (this.ODataP?.idUser > 0) {
      this.empleadoSeleccionado = {
        id: this.ODataP.idUser,
        nombre: this.ODataP.nombreEmpleado,
        userName: ''
      };
      this.empleadoSearchControl.setValue(this.empleadoSeleccionado, { emitEvent: false });
    }

    this.empleadoSearchSub = this.empleadoSearchControl.valueChanges
      .pipe(debounceTime(600))
      .subscribe((valor: any) => {
        if (typeof valor === 'string') {
          this.empleadoSeleccionado = null;
          this.fn_buscarEmpleados(valor);
        }
      });

  }

  ngOnDestroy(): void {
    this.empleadoSearchSub?.unsubscribe();
  }

  private fn_hoy(): string {
    const hoy = new Date();
    return `${ hoy.getFullYear() }-${ String(hoy.getMonth() + 1).padStart(2, '0') }-${ String(hoy.getDate()).padStart(2, '0') }`;
  }

  private fn_buscarEmpleados( search: string ) {
    this._sBusquedaEmpleado = search;
    this.oCbxEmpleados.fn_buscar( search );
  }

  fn_displayEmpleado( empleado: any ): string {
    if (!empleado) {
      return '';
    }
    return empleado.userName ? `${ empleado.userName } — ${ empleado.nombre }` : empleado.nombre;
  }

  fn_empleadoSeleccionado( empleado: any ) {
    this.empleadoSeleccionado = empleado;
    this.fn_focusConcepto();
  }

  fn_focusConcepto() {
    setTimeout(() => {
      const input = this.conceptoInputRef?.nativeElement;
      if (input) { input.focus(); input.select(); }
    }, 0);
  }

  fn_focusMonto() {
    setTimeout(() => {
      const input = this.montoInputRef?.nativeElement;
      if (input) { input.focus(); input.select(); }
    }, 0);
  }

  fn_guardar() {

    this.banner = null;

    if (!this.empleadoSeleccionado) {
      this.banner = { tipo: 'error', mensaje: 'Selecciona el empleado.' };
      return;
    }
    if (this.myForm.invalid) {
      this.myForm.markAllAsTouched();
      return;
    }
    if (Number(this.myForm.value.monto) === 0) {
      this.banner = { tipo: 'error', mensaje: 'El monto no puede ser cero.' };
      return;
    }

    this.bGuardando = true;

    const data: any = {
      idUser: this.empleadoSeleccionado.id,
      auth_idUser: this.auth_idUser,
      tipo: 'MANUAL',
      ...this.myForm.value
    };

    this.comisionesServ.CInsertManual(data)
      .subscribe({
        next: (resp: any) => {
          this.bGuardando = false;
          if (resp.status === 0) {
            this.huboCambios = true;
            this.dialogRef.close(true);
          } else {
            this.banner = { tipo: 'error', mensaje: resp.message };
          }
        },
        error: (ex: HttpErrorResponse) => {
          console.log(ex)
          this.bGuardando = false;
          this.banner = { tipo: 'error', mensaje: 'Problemas con el servicio.' };
        }
      });
  }

  fn_close() {
    this.dialogRef.close(this.huboCambios);
  }

}
