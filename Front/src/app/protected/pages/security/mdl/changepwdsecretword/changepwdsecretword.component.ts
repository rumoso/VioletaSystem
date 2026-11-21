import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, Inject, ViewChild } from '@angular/core';
import { AbstractControl, FormBuilder, FormGroup, ValidationErrors, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { AuthService } from 'src/app/auth/services/auth.service';
import { ResponseDB_CRUD } from 'src/app/protected/interfaces/global.interfaces';
import { MenuPreferenciaService } from 'src/app/protected/services/menu-preferencia.service';
import { UsersService } from 'src/app/protected/services/users.service';
import { ReglaPwd, fn_evaluarPwd, fn_pwdSegura } from 'src/app/protected/utils/pwd-segura.util';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { CajaImpresoraService } from 'src/app/protected/services/caja-impresora.service';
import { SelectCajaComponent } from '../../../sales/mdl/select-caja/select-caja.component';
import { SelectPrintComponent } from '../../../sales/mdl/select-print/select-print.component';
import { environment } from 'src/environments/environment';

// Mismas reglas que valida el Back (Back/helpers/pwdSegura.js).
const pwdSeguraValidator = ( control: AbstractControl ): ValidationErrors | null =>
  fn_pwdSegura( control.value ) ? null : { pwdInsegura: true };

// Modal "Mi cuenta" del usuario logueado (se abre desde su nombre en el
// menú principal): nombre de usuario y tarjetas que arrancan contraídas —
// contraseña, código de autorización, caja e impresora, y forma de ver
// el menú (analisis/043). Solo una abierta a la vez. Quien lo abre puede
// pedir una tarjeta ya abierta con ODataP.sAbrir (ej. 'caja').
@Component({
  selector: 'app-changepwdsecretword',
  templateUrl: './changepwdsecretword.component.html',
  styleUrls: ['./changepwdsecretword.component.css']
})
export class ChangepwdsecretwordComponent {

  // #region VARIABLES

  @ViewChild('pwdInput') pwdInputRef?: ElementRef<HTMLInputElement>;
  @ViewChild('pwd2Input') pwd2InputRef?: ElementRef<HTMLInputElement>;
  @ViewChild('codigoInput') codigoInputRef?: ElementRef<HTMLInputElement>;

  // Tarjeta abierta: '' (todas contraídas), 'pwd', 'codigo', 'caja' o 'menu'.
  sAbierta: string = '';
  bPrefCargada: boolean = false;

  idUserLogON: number = 0;
  bShowSpinner: boolean = false;

  hidePwd: boolean = true;
  hidePwd2: boolean = true;

  userForm: any = {
    authorizationCode: ''
  }

  changePwdForm: FormGroup = this.fb.group({
    pwd: ['', [ Validators.required, pwdSeguraValidator ]],
    pwd2: ['', [ Validators.required ]]
  });

  // #endregion

  constructor(
    private dialogRef: MatDialogRef<ChangepwdsecretwordComponent>
    , @Inject(MAT_DIALOG_DATA) public ODataP: any
    , private fb: FormBuilder
    , private servicesGServ: ServicesGService
    , private usersServ: UsersService
    , private authServ: AuthService
    , private menuPrefServ: MenuPreferenciaService
    , public cajaImpServ: CajaImpresoraService
    ) { }

  async ngOnInit() {

    if( this.ODataP?.sAbrir ){
      this.sAbierta = this.ODataP.sAbrir;
    }

    this.authServ.checkSession();
    this.idUserLogON = await this.authServ.getIdUserSession();

    this.cajaImpServ.fn_cargar( this.idUserLogON, true );

    await this.menuPrefServ.fn_cargar( this.idUserLogON );
    this.bPrefCargada = true;

  }

  // #region MÉTODOS PARA EL FRONT

  get sNombreUsuario(): string {
    return this.authServ.userLogin?.name || '';
  }

  get sInicial(): string {
    return this.sNombreUsuario.charAt(0).toUpperCase();
  }

  get sModo(): string {
    return this.menuPrefServ.sModo;
  }

  get sModoDesc(): string {
    return this.sModo === 'secciones' ? 'Por secciones' : 'Tradicional';
  }

  // Abre la tarjeta (cerrando la que estuviera abierta) o la contrae si
  // ya era la abierta. Al abrir, el foco va a su primer campo.
  fn_alternar( sTarjeta: string ): void {
    this.sAbierta = this.sAbierta === sTarjeta ? '' : sTarjeta;
    setTimeout( () => {
      if( this.sAbierta === 'pwd' ) this.pwdInputRef?.nativeElement?.focus();
      if( this.sAbierta === 'codigo' ) this.codigoInputRef?.nativeElement?.focus();
    }, 50 );
  }

  // ── Caja e impresora ──
  // Mismas reglas que tenían Ventas y Taller: abrir caja pide el permiso
  // ventas_abrirCaja y una instalación con sucursal; con la caja abierta
  // la impresora es la de la caja.

  get bPuedeAbrirCaja(): boolean {
    return Number( environment.idSucursal ) > 0
        && this.authServ.hasPermissionAction( 'ventas_abrirCaja' );
  }

  get sCajaImpresoraDesc(): string {
    const s = this.cajaImpServ;
    if( s.bCajaAbierta ) return s.selectCajas.cajaDesc;
    return s.bConImpresora ? s.selectPrinter.printerName : 'Sin seleccionar';
  }

  fn_abrirCaja(): void {
    this.servicesGServ.showModalWithParams( SelectCajaComponent, { idUser: this.idUserLogON }, '2000px' )
    .afterClosed().subscribe({
      next: () => this.cajaImpServ.fn_cargar( this.idUserLogON, true )
    });
  }

  fn_elegirImpresora(): void {
    this.servicesGServ.showModalWithParams( SelectPrintComponent, { idUser: this.idUserLogON }, '2000px' )
    .afterClosed().subscribe({
      next: () => this.cajaImpServ.fn_cargar( this.idUserLogON, true )
    });
  }

  fn_salirCaja(): void {
    this.servicesGServ.showDialog('¿Estás seguro?'
      , 'Está a punto de salir de la caja'
      , '¿Desea continuar?'
      , 'Si', 'No')
    .afterClosed().subscribe({
      next: ( resp ) => {
        if( resp ){
          this.bShowSpinner = true;
          this.cajaImpServ.fn_salirCaja( this.idUserLogON )
          .then( () => this.bShowSpinner = false );
        }
      }
    });
  }

  fn_quitarImpresora(): void {
    if( this.cajaImpServ.bCajaAbierta ) return;
    this.servicesGServ.showDialog('¿Estás seguro?'
      , 'Está a punto de deseleccionar la impresora'
      , '¿Desea continuar?'
      , 'Si', 'No')
    .afterClosed().subscribe({
      next: ( resp ) => {
        if( resp ){
          this.bShowSpinner = true;
          this.cajaImpServ.fn_quitarImpresora( this.idUserLogON )
          .then( () => this.bShowSpinner = false );
        }
      }
    });
  }

  // Se guarda al elegirla; el dashboard se entera por el servicio.
  fn_cambiarModo( sModo: string ): void {
    if( !this.bPrefCargada || sModo === this.sModo ) return;
    this.menuPrefServ.fn_guardarModo( this.idUserLogON, sModo );
  }

  // Reglas que se palomean mientras se escribe.
  get reglasPwd(): ReglaPwd[] {
    const pwd = this.changePwdForm.value.pwd || '';
    const pwd2 = this.changePwdForm.value.pwd2 || '';
    return [
      ...fn_evaluarPwd( pwd ),
      { texto: 'Las dos contraseñas coinciden', ok: pwd.length > 0 && pwd === pwd2 }
    ];
  }

  fn_CerrarMDL(){
    this.dialogRef.close( false );
  }

  fn_ValidPWD(): boolean {
    return this.reglasPwd.every( r => r.ok );
  }

  fn_ValidCodigo(): boolean {
    return ( this.userForm.authorizationCode || '' ).trim().length > 0;
  }

  // Enter en "Contraseña nueva" pasa a "Verificar contraseña".
  fn_pwdEnter( evento: Event ){
    evento.preventDefault();
    this.pwd2InputRef?.nativeElement?.focus();
  }

  // Enter en "Verificar contraseña" guarda, solo si cumple todas las reglas.
  fn_pwd2Enter( evento: Event ){
    evento.preventDefault();
    if( this.fn_ValidPWD() ){
      this.fn_changePassword();
    }
  }

  fn_codigoEnter( evento: Event ){
    evento.preventDefault();
    if( this.fn_ValidCodigo() ){
      this.fn_updateAuthorizationCode();
    }
  }

  // #endregion

  // #region CONEXIONES AL BACK

  fn_updateAuthorizationCode(){

    this.servicesGServ.showDialog('¿Estás seguro?'
                                      , 'Está a punto de actualizar el código de autorización'
                                      , '¿Desea continuar?'
                                      , 'Si', 'No')
    .afterClosed().subscribe({
      next: ( resp ) =>{
        if(resp){

          var oParams: any = {
              idUser: this.idUserLogON,
              authorizationCode: this.userForm.authorizationCode.trim()
          };

          this.bShowSpinner = true;
          this.usersServ.CUpdateAuthorizationCode( oParams )
          .subscribe({
            next: (resp: ResponseDB_CRUD) => {

              if( resp.status === 0 ){
                this.userForm.authorizationCode = '';
              }

              this.servicesGServ.showAlertIA( resp );
              this.bShowSpinner = false;

            },
            error: (ex: HttpErrorResponse) => {
              console.log( ex )
              this.servicesGServ.showSnakbar( ex.error.data );
              this.bShowSpinner = false;
            }

          })

        }
      }
    });

  }

  fn_changePassword(){

    this.servicesGServ.showDialog('¿Estás seguro?'
                                      , 'Está a punto de cambiar la contraseña'
                                      , '¿Desea continuar?'
                                      , 'Si', 'No')
    .afterClosed().subscribe({
      next: ( resp ) =>{
        if(resp){

          var oParams: any = {
              idUser: this.idUserLogON,
              pwd: this.changePwdForm.value.pwd,
              pwd2: this.changePwdForm.value.pwd2
          };

          this.bShowSpinner = true;
          this.usersServ.CChangePassword( oParams )
          .subscribe({
            next: (resp: ResponseDB_CRUD) => {

              if( resp.status === 0 ){
                this.changePwdForm.reset({ pwd: '', pwd2: '' });
              }

              this.servicesGServ.showAlertIA( resp );
              this.bShowSpinner = false;

            },
            error: (ex: HttpErrorResponse) => {
              console.log( ex )
              this.servicesGServ.showSnakbar( ex.error.data );
              this.bShowSpinner = false;
            }

          })

        }
      }
    });

  }

  // #endregion

}
