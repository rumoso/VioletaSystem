import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, Inject, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { AbstractControl, FormBuilder, FormGroup, ValidationErrors, Validators } from '@angular/forms';
import { Subject, Subscription, debounceTime, distinctUntilChanged, switchMap, of } from 'rxjs';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { MatTabChangeEvent } from '@angular/material/tabs';
import { EmpleadoDatosComponent } from 'src/app/protected/pages/personal/mdl/empleado-datos/empleado-datos.component';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { AuthService } from 'src/app/auth/services/auth.service';
import { Pagination, ResponseDB_CRUD, ResponseGet } from 'src/app/protected/interfaces/global.interfaces';
import { RolesService } from 'src/app/protected/services/roles.service';
import { SucursalesService } from 'src/app/protected/services/sucursales.service';
import { UsersService } from 'src/app/protected/services/users.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { EmpleadosService } from 'src/app/protected/services/empleados.service';
import { ID_ROL_EMPLEADO, TIPO_ROL } from 'src/app/protected/utils/puestos.const';
import { ReglaPwd, fn_evaluarPwd, fn_pwdSegura } from 'src/app/protected/utils/pwd-segura.util';

// Validador reactivo con las mismas reglas que valida el Back.
const pwdSeguraValidator = ( control: AbstractControl ): ValidationErrors | null =>
  fn_pwdSegura( control.value ) ? null : { pwdInsegura: true };
import { ActionsComponent } from '../mdl/actions/actions.component';
import { ActionAuthorizationComponent } from '../mdl/action-authorization/action-authorization.component';
import { FotoPerfilComponent } from '../mdl/foto-perfil/foto-perfil.component';
import { FaceReferenceService } from 'src/app/protected/services/face-reference.service';
import { ComboPaginado } from 'src/app/protected/utils/combo-paginado';
import { fn_textoCombo } from '../../../../utils/combo-texto.util';

// Modal de la pantalla Empleados (antes Usuarios) — analisis/018.
// La persona es el usuario. Sus pestañas dependen del TIPO de sus
// puestos: "Vendedor" (% comisión) con un puesto tipo 1, "Técnico"
// (% destajo) con uno tipo 2 y "Empleado" (datos laborales, conceptos
// base y horario) con el puesto de sistema "Empleado". El acceso al
// sistema es opcional.

@Component({
  selector: 'app-user',
  templateUrl: './user.component.html',
  styleUrls: ['./user.component.css']
})
export class UserComponent implements OnInit, OnDestroy {

  @ViewChild(EmpleadoDatosComponent) empleadoDatos?: EmpleadoDatosComponent;
  @ViewChild('pwdCambioInput') pwdCambioInputRef?: ElementRef<HTMLInputElement>;
  @ViewChild('pwd2CambioInput') pwd2CambioInputRef?: ElementRef<HTMLInputElement>;

  @ViewChild('claveCambioInput') claveCambioInputRef?: ElementRef<HTMLInputElement>;
  @ViewChild('clave2CambioInput') clave2CambioInputRef?: ElementRef<HTMLInputElement>;

  hidePwd: boolean = true;
  hidePwd2: boolean = true;
  hideClave: boolean = true;

  // Pestaña Usuario: cambiar contraseña o clave de autorización pide la
  // acción especial users_changePwd (código o rostro). Se autoriza UNA vez
  // y vale mientras el modal siga abierto (mismo patrón que el recibo de
  // nómina); el servidor vuelve a revisar a quien autorizó.
  bCredAutorizado: boolean = false;
  private authIdUserCred: number = 0;
  bTieneClave: boolean = false;
  claveForm: any = { clave: '', clave2: '' };

  bShowSpinner: boolean = false;
  idUser: number = 0;
  huboCambios: boolean = false;

  rolesByUserList: any[] = [];
  sucursalesByUserList: any[] = [];

  // Pestañas condicionales, calculadas con los puestos activos.
  bTipoVendedor: boolean = false;
  bTipoTecnico: boolean = false;
  bEsEmpleado: boolean = false;

  // ¿Ya tiene contraseña guardada? Para darle acceso a alguien que nació
  // sin acceso hay que capturarle una.
  bTienePwd: boolean = false;

  // Disponibilidad del nombre de usuario, validada mientras se escribe.
  //   '' (sin revisar) | 'VERIFICANDO' | 'DISPONIBLE' | 'OCUPADO' | 'ESPACIOS' | 'ERROR'
  estadoUserName: string = '';
  private userNameCambio$ = new Subject<string>();
  private userNameSub: Subscription | null = null;

  public showPwd2: boolean = false;

  constructor(
    private dialogRef: MatDialogRef<UserComponent>
    , @Inject(MAT_DIALOG_DATA) public ODataP: any

    , private fb: FormBuilder

    , private servicesGServ: ServicesGService
    , private usersServ: UsersService
    , private rolesServ: RolesService
    , private sucursalesServ: SucursalesService
    , private empleadosServ: EmpleadosService
    , private faceReferenceServ: FaceReferenceService

    , private authServ: AuthService
  ) { }

  userForm: any = {
    idUser: 0,
    nombre: '',
    apellidoPaterno: '',
    apellidoMaterno: '',
    userName: '',
    pwd: '',
    authorizationCode: '',
    comision: null,
    destajo: null,
    active: true,
    bAcceso: true,

    // Solo en el alta: nace con el puesto "Empleado" salvo que se apague.
    bEsEmpleado: true,
    fechaIngreso: this.fn_hoy()
  };

  addRoleForm: FormGroup = this.fb.group({
    idUser: [0, [ Validators.required, Validators.pattern(/^[1-9]\d*$/) ]],
    idRol: [0, [ Validators.required, Validators.pattern(/^[1-9]\d*$/) ]],
    roleDesc: ['']
  });

  addSucursalForm: FormGroup = this.fb.group({
    idUser: [0, [ Validators.required, Validators.pattern(/^[1-9]\d*$/) ]],
    idSucursal: [0, [ Validators.required, Validators.pattern(/^[1-9]\d*$/) ]],
    sucursalDesc: ['']
  });

  changePwdForm: FormGroup = this.fb.group({
    idUser: [0, [ Validators.required, Validators.pattern(/^[1-9]\d*$/) ]],
    pwd: ['', [ Validators.required, pwdSeguraValidator ]],
    pwd2: ['', [ Validators.required ]]
  });

  // ── Reglas de contraseña (se palomean mientras se escribe) ──

  get reglasPwdDatos(): ReglaPwd[] {
    return fn_evaluarPwd( this.userForm.pwd );
  }

  get reglasPwdCambio(): ReglaPwd[] {
    const pwd = this.changePwdForm.value.pwd || '';
    const pwd2 = this.changePwdForm.value.pwd2 || '';
    return [
      ...fn_evaluarPwd( pwd ),
      { texto: 'Las dos contraseñas coinciden', ok: pwd.length > 0 && pwd === pwd2 }
    ];
  }

  get bPwdCambioValida(): boolean {
    return this.reglasPwdCambio.every( r => r.ok );
  }

  // Mismas reglas que valida el Back (updateAuthorizationCodeEmpleado).
  get reglasClaveCambio(): ReglaPwd[] {
    const clave = ( this.claveForm.clave || '' ).trim();
    const clave2 = ( this.claveForm.clave2 || '' ).trim();
    return [
      { texto: 'Al menos 4 caracteres, sin espacios', ok: clave.length >= 4 && !/\s/.test( clave ) },
      { texto: 'Las dos claves coinciden', ok: clave.length > 0 && clave === clave2 }
    ];
  }

  get bClaveCambioValida(): boolean {
    return this.reglasClaveCambio.every( r => r.ok );
  }

  ActionsByUserList: any[] = [];

  //-------------------------------
  // VARIABLES PARA LA PAGINACIÓN
  iRows: number = 0;
  pagination: Pagination = {
    search:'',
    length: 10,
    pageSize: 10,
    pageIndex: 0,
    pageSizeOptions: [5, 10, 25, 100]
  }
  //-------------------------------

  // Nombre completo previo de un usuario que aún no tiene el nombre
  // separado (usuarios anteriores al cambio): se muestra como referencia.
  sNombreAnterior: string = '';

  // Foto de perfil (analisis/042). Distinta de la miniatura del Face ID.
  imgFoto: string | null = null;
  bCargandoFoto: boolean = false;

  // Cómo se va a ver en combos, tickets y reportes. Mismo armado que
  // insertUser/updateUser: apellidos primero.
  get sNombreCompleto(): string {
    const nombre = ( this.userForm.nombre || '' ).trim();
    const apellidos = [ this.userForm.apellidoPaterno, this.userForm.apellidoMaterno ]
      .map( ( a: string ) => ( a || '' ).trim() )
      .filter( ( a: string ) => a.length > 0 )
      .join(' ');
    if( !nombre ){
      return '';
    }
    return apellidos ? `${ apellidos }, ${ nombre }` : nombre;
  }

  get titulo(): string {
    return this.idUser ? 'Editar empleado' : 'Nuevo empleado';
  }

  get bSoloLectura(): boolean {
    return !this.hasPermissionAction('users_CrearModificar');
  }

  private fn_hoy(): string {
    const hoy = new Date();
    return `${ hoy.getFullYear() }-${ String(hoy.getMonth() + 1).padStart(2, '0') }-${ String(hoy.getDate()).padStart(2, '0') }`;
  }

  // % de comisión / destajo: 0-100, redondeado a 2 decimales. Vacío
  // queda null = "sin configurar" (analisis/050); el 0 sí es un valor.
  private fn_porcentaje( v: any ): number | null {
    if( v === null || v === undefined || String( v ).trim() === '' ){
      return null;
    }
    return Math.round( ( Number(v) || 0 ) * 100 ) / 100;
  }

  ngOnInit(): void {
    this.authServ.checkSession();

    this.idUser = this.ODataP?.idUser || 0;

    // Revisa la disponibilidad 400 ms después de la última tecla; si llega
    // otra tecla antes, la petición anterior se descarta (switchMap).
    this.userNameSub = this.userNameCambio$
      .pipe(
        debounceTime(400),
        distinctUntilChanged(),
        switchMap( ( userName: string ) => {
          const sUserName = ( userName || '' ).trim();
          if( sUserName.length === 0 ){
            return of( null );
          }
          this.estadoUserName = 'VERIFICANDO';
          return this.usersServ.CCheckUserNameDisponible( sUserName, this.idUser );
        })
      )
      .subscribe({
        next: ( resp: any ) => {
          if( resp === null ){
            this.estadoUserName = '';
          }else if( resp.status !== 0 ){
            this.estadoUserName = 'ERROR';
          }else if( resp.data.bDisponible ){
            this.estadoUserName = 'DISPONIBLE';
          }else{
            this.estadoUserName = resp.data.sMotivo === 'ESPACIOS' ? 'ESPACIOS' : 'OCUPADO';
          }
        },
        error: () => { this.estadoUserName = 'ERROR'; }
      });

    if( this.idUser === 0 ){
      return;
    }

    this.bShowSpinner = true;

    this.usersServ.CGetUserByID( this.idUser )
      .subscribe( ( resp: any ) => {

         if(resp.status == 0){

            this.idUser = resp.data.idUser;

            this.userForm.idUser = resp.data.idUser;
            this.addRoleForm.get('idUser')?.setValue( resp.data.idUser );
            this.addSucursalForm.get('idUser')?.setValue( resp.data.idUser );
            this.changePwdForm.get('idUser')?.setValue( resp.data.idUser );

           this.userForm = {
             idUser: resp.data.idUser,
             nombre: resp.data.nombre || '',
             apellidoPaterno: resp.data.apellidoPaterno || '',
             apellidoMaterno: resp.data.apellidoMaterno || '',
             userName: resp.data.userName || '',
             pwd: '',
             authorizationCode: resp.data.authorizationCode,
             comision: this.fn_porcentaje(resp.data.comision),
             destajo: this.fn_porcentaje(resp.data.destajo),
             active: resp.data.active,
             bAcceso: Number(resp.data.bAcceso) === 1,
             bEsEmpleado: false,
             fechaIngreso: ''
           };

           this.bTienePwd = !!resp.data.pwd;
           this.bTieneClave = ( resp.data.authorizationCode || '' ).length > 0;
           this.sNombreAnterior = Number( resp.data.bNombrePendiente ) === 1 ? ( resp.data.name || '' ) : '';


           this.fn_getRolesByIdUser();
           this.fn_getSucursalesByIdUser();
           this.fn_getFoto();
         }else{
          this.servicesGServ.showSnakbar(resp.message);
         }
         this.bShowSpinner = false;
      } )

  }

  ngOnDestroy(): void {
    this.userNameSub?.unsubscribe();
  }

  // ── Foto de perfil (analisis/042) ──

  private fn_getFoto(){

    this.bCargandoFoto = true;

    this.faceReferenceServ.CGetUserFoto( this.idUser )
      .subscribe({
        next: ( resp: ResponseGet ) => {
          this.imgFoto = resp.status === 0 ? ( resp.data?.imgFoto || null ) : null;
          this.bCargandoFoto = false;
        },
        error: () => {
          this.imgFoto = null;
          this.bCargandoFoto = false;
        }
      });

  }

  fn_cambiarFoto(){

    this.servicesGServ.showModalWithParams( FotoPerfilComponent, {
      idUser: this.idUser,
      nombre: this.sNombreCompleto
    }, '480px')
    .afterClosed().subscribe({
      next: ( bGuardo: any ) => {
        if( bGuardo ){
          this.fn_getFoto();
        }
      }
    });

  }

  fn_quitarFoto(){

    this.servicesGServ.showDialog('¿Estás seguro?'
      , 'Se quitará la foto de perfil. En el checador y al identificarse con Face ID se mostrará la miniatura del Face ID.'
      , '¿Desea continuar?'
      , 'Si', 'No')
    .afterClosed().subscribe({
      next: ( resp: any ) => {
        if( resp ){

          this.bCargandoFoto = true;

          this.faceReferenceServ.CDeleteUserFoto( this.idUser )
            .subscribe({
              next: ( resp2: ResponseDB_CRUD ) => {
                this.servicesGServ.showSnakbar( resp2.message );
                this.bCargandoFoto = false;
                if( resp2.status === 0 ){
                  this.imgFoto = null;
                }
              },
              error: () => {
                this.servicesGServ.showSnakbar( "Problemas con el servicio" );
                this.bCargandoFoto = false;
              }
            });

        }
      }
    });

  }

  fn_userNameCambio( valor: string ){
    this.estadoUserName = ( valor || '' ).trim().length > 0 ? 'VERIFICANDO' : '';
    this.userNameCambio$.next( valor );
  }

  // ¿Hay que capturar contraseña en la pestaña Usuario? En el alta con
  // acceso, o al darle acceso a alguien que no tiene contraseña.
  get bPidePwd(): boolean {
    return this.userForm.bAcceso && ( this.idUser === 0 || !this.bTienePwd );
  }

  fn_validFormPrincipal(){

    if( !this.userForm.nombre || this.userForm.nombre.trim().length === 0 ){
      return false;
    }

    if( this.userForm.bAcceso ){
      if( !this.userForm.userName || this.userForm.userName.trim().length === 0 ){
        return false;
      }
      if( this.estadoUserName === 'OCUPADO' || this.estadoUserName === 'ESPACIOS' || this.estadoUserName === 'VERIFICANDO' ){
        return false;
      }
      if( this.bPidePwd && !fn_pwdSegura( this.userForm.pwd ) ){
        return false;
      }
    }

    if( this.idUser === 0 && this.userForm.bEsEmpleado && !this.userForm.fechaIngreso ){
      return false;
    }

    return true;
  }

  // Los cambios de la pestaña Empleado (datos laborales, conceptos base y
  // horario) quedan pendientes hasta el botón Guardar: al cerrar se avisa.
  fn_close() {

    if( !this.empleadoDatos?.bHayPendientes ){
      this.dialogRef.close( this.huboCambios );
      return;
    }

    this.servicesGServ.showDialog('Cambios sin guardar'
      , 'Hay cambios en la pestaña Empleado que no se han guardado'
      , '¿Cerrar sin guardarlos?'
      , 'Cerrar sin guardar', 'Volver')
    .afterClosed().subscribe({
      next: ( resp ) => {
        if( resp ){
          this.dialogRef.close( this.huboCambios );
        }
      }
    });
  }

  // Después de guardar los datos de la persona, guarda lo pendiente de la
  // pestaña Empleado. Regresa el mensaje de error, o '' si todo quedó.
  private async fn_guardarEmpleado(): Promise<string> {

    if( !this.empleadoDatos ){
      return '';
    }

    const res = await this.empleadoDatos.fn_guardarPendientes();
    if( res.bGuardo ){
      this.huboCambios = true;
    }
    return res.ok ? '' : res.mensaje;
  }

  hasPermissionAction( action: string ): boolean{
    return this.authServ.hasPermissionAction(action);
  }

  fn_saveUser() {

    this.userForm.comision = this.fn_porcentaje( this.userForm.comision );
    this.userForm.destajo = this.fn_porcentaje( this.userForm.destajo );

    if( this.userForm.comision < 0 || this.userForm.comision > 100
      || this.userForm.destajo < 0 || this.userForm.destajo > 100 ){
      this.servicesGServ.showSnakbar( "La comisión y el destajo deben estar entre 0 y 100%" );
      return;
    }

    this.bShowSpinner = true;

    const data: any = {
      ...this.userForm,
      userName: this.userForm.bAcceso ? this.userForm.userName : ( this.userForm.userName || '' ),
      pwd: this.bPidePwd ? this.userForm.pwd : ''
    };

    if(this.idUser > 0){
      this.usersServ.CUpdateUser( data )
        .subscribe({
          next: (resp: ResponseDB_CRUD) => {

            if( resp.status !== 0 ){
              this.servicesGServ.showAlertIA( resp );
              this.bShowSpinner = false;
              return;
            }

            this.huboCambios = true;
            if( data.pwd ){
              this.bTienePwd = true;
              this.userForm.pwd = '';
            }

            this.fn_guardarEmpleado().then( ( mensajeError ) => {
              this.servicesGServ.showAlertIA( mensajeError
                ? { status: 1, message: `Se guardaron los datos de la persona, pero no los de la pestaña Empleado: ${ mensajeError }` }
                : resp );
              this.bShowSpinner = false;
            });

          },
          error: (ex) => {

            this.servicesGServ.showSnakbar( "Problemas con el servicio" );
            this.bShowSpinner = false;

          }
        })
    }else{
    this.usersServ.CInsertUser( data )
      .subscribe({
        next: (resp: ResponseDB_CRUD) => {

          if( resp.status === 0 ){

            this.idUser = resp.insertID;
            this.huboCambios = true;

            this.userForm.idUser = resp.insertID;
            this.userForm.pwd = '';
            this.bTienePwd = !!data.pwd;
            this.addRoleForm.get('idUser')?.setValue( resp.insertID )
            this.addSucursalForm.get('idUser')?.setValue( resp.insertID )
            this.changePwdForm.get('idUser')?.setValue( resp.insertID )

            // El SP ya le asignó el puesto "Empleado". Con el switch
            // encendido se crean sus datos de empleado; apagado, se le
            // quita el puesto.
            this.fn_completarAlta( data );

          }

          this.servicesGServ.showAlertIA( resp );

          this.bShowSpinner = false;

        },
        error: (ex) => {

          this.servicesGServ.showSnakbar( "Problemas con el servicio" );
          this.bShowSpinner = false;

        }
      })
    }
  }

  private fn_completarAlta( data: any ){

    const idUser = this.idUser;

    const peticion = data.bEsEmpleado
      ? this.empleadosServ.CInsertUpdate({
          idUser,
          fechaIngreso: data.fechaIngreso,
          periodicidadComisiones: 'SEMANA',
          horasSemana: 48
        })
      : this.rolesServ.CDeleteRolByIdUser( idUser, ID_ROL_EMPLEADO );

    peticion.subscribe({
      next: ( resp: any ) => {
        if( data.bEsEmpleado && resp.status !== 0 ){
          this.servicesGServ.showSnakbar( resp.message );
        }
        this.fn_getRolesByIdUser();
        this.fn_getSucursalesByIdUser();
      },
      error: () => {
        this.servicesGServ.showSnakbar( "Problemas con el servicio" );
        this.fn_getRolesByIdUser();
      }
    });

  }

  // Recalcula qué pestañas condicionales se ven. Solo cuentan los puestos
  // activos (el SP ya no regresa los inactivos).
  private fn_calcularPestanas(){
    const tipos = this.rolesByUserList.map( ( r: any ) => Number(r.idTipoRol) );
    this.bTipoVendedor = tipos.includes( TIPO_ROL.VENDEDOR );
    this.bTipoTecnico = tipos.includes( TIPO_ROL.TECNICO );
    this.bEsEmpleado = this.rolesByUserList.some( ( r: any ) => Number(r.idRol) === ID_ROL_EMPLEADO );
  }

  fn_getRolesByIdUser(){

    this.rolesServ.CGetRolesByIdUser( this.idUser )
    .subscribe({
      next: ( resp: ResponseGet ) => {

        if(resp.status === 0){
          this.rolesByUserList = resp.data || [];
        }else{
          this.rolesByUserList = [];
        }

        this.fn_calcularPestanas();

      },
      error: ( ex ) => {
        this.servicesGServ.showSnakbar( "Problemas con el servicio" );
      }

    })

  }



  fn_insertRolByIdUser() {

    this.servicesGServ.showDialog('¿Estás seguro?'
                                            , 'Está a punto de asignar este puesto'
                                            , '¿Desea continuar?'
                                            , 'Si', 'No')
          .afterClosed().subscribe({
            next: ( resp: any ) =>{
              if(resp){

                this.bShowSpinner = true;

                this.rolesServ.CInsertRolByIdUser( this.addRoleForm.value )
                  .subscribe({
                    next: (resp: ResponseDB_CRUD) => {

                      this.servicesGServ.showAlertIA( resp );
                      this.bShowSpinner = false;
                      this.huboCambios = true;

                      this.addRoleForm.get('idRol')?.setValue( 0 );
                      this.addRoleForm.get('roleDesc')?.setValue( '' );

                      this.fn_getRolesByIdUser();

                    },
                    error: (ex) => {
                      this.servicesGServ.showSnakbar( "Problemas con el servicio" );
                      this.bShowSpinner = false;
                    }
                  })

              }
            }
          });

    }

    fn_deleteRolByIdUser( idRol: number ){

      // Quitar "Empleado" lo saca de asistencia y nómina, pero conserva sus
      // datos de empleado y su historial.
      const sMensaje = idRol === ID_ROL_EMPLEADO
        ? 'Está a punto de quitar el puesto "Empleado": sale de asistencia, del checador y de las nóminas nuevas. Sus datos de empleado y su historial se conservan'
        : 'Está a punto de quitar este puesto';

      this.servicesGServ.showDialog('¿Estás seguro?'
                                        , sMensaje
                                        , '¿Desea continuar?'
                                        , 'Si', 'No')
      .afterClosed().subscribe({
        next: ( resp: any ) =>{
          if(resp){

            this.bShowSpinner = true;
            this.rolesServ.CDeleteRolByIdUser( this.idUser, idRol)
            .subscribe({
              next: (resp: ResponseDB_CRUD) => {

                this.huboCambios = true;
                this.fn_getRolesByIdUser();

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

    fn_insertSucursalByIdUser() {

      this.servicesGServ.showDialog('¿Estás seguro?'
                                              , 'Está a punto de asignar esta sucursal'
                                              , '¿Desea continuar?'
                                              , 'Si', 'No')
            .afterClosed().subscribe({
              next: ( resp: any ) =>{
                if(resp){

                  this.bShowSpinner = true;

                  this.sucursalesServ.CInsertSucursalByIdUser( this.addSucursalForm.value )
                    .subscribe({
                      next: (resp: ResponseDB_CRUD) => {

                        this.bShowSpinner = false;

                        this.addSucursalForm.get('idSucursal')?.setValue( 0 );
                        this.addSucursalForm.get('sucursalDesc')?.setValue( '' );

                        this.fn_getSucursalesByIdUser();

                        this.servicesGServ.showAlertIA( resp );

                      },
                      error: (ex) => {
                        this.servicesGServ.showSnakbar( "Problemas con el servicio" );
                        this.bShowSpinner = false;
                      }
                    })

                }
              }
            });

      }

      fn_deleteSucursalByIdUser( idSucursal: number ){

        this.servicesGServ.showDialog('¿Estás seguro?'
                                          , 'Está a punto de borrar la asignación de la sucursal'
                                          , '¿Desea continuar?'
                                          , 'Si', 'No')
        .afterClosed().subscribe({
          next: ( resp: any ) =>{
            if(resp){

              this.bShowSpinner = true;
              this.sucursalesServ.CDeleteSucursalByIdUser( this.idUser, idSucursal)
              .subscribe({
                next: (resp: ResponseDB_CRUD) => {

                  if( resp.status === 0 ){
                    this.fn_getSucursalesByIdUser();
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

      fn_getSucursalesByIdUser(){

        this.sucursalesServ.CGetSucursalesByIdUser( this.idUser )
        .subscribe({
          next: ( resp: ResponseGet ) => {

            if(resp.status === 0){
              this.sucursalesByUserList = resp.data || [];
            }else{
              this.sucursalesByUserList = [];
            }

          },
          error: ( ex ) => {
            this.servicesGServ.showSnakbar( "Problemas con el servicio" );
          }

        })

      }

    // Al entrar a una pestaña, el foco va a su primer campo de captura.
    fn_tabCambio( evento: MatTabChangeEvent ){
      if( evento.tab.textLabel === 'Empleado' ){
        this.empleadoDatos?.fn_enfocar();
      }
    }

    // Pide el código o el rostro de alguien con users_changePwd. Si lo
    // obtiene, abre los dos formularios por el resto de la vida del modal.
    fn_autorizarCredenciales(){

      this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, {
        actionName: 'users_changePwd'
        , bShowAlert: false
      }, '400px')
      .afterClosed().subscribe({
        next: ( auth_idUser: any ) => {
          if( auth_idUser ){
            this.bCredAutorizado = true;
            this.authIdUserCred = Number( auth_idUser );
            setTimeout( () => ( this.pwdCambioInputRef || this.claveCambioInputRef )?.nativeElement?.focus(), 150 );
          }
        }
      });

    }

    // Enter en "Clave nueva" pasa a "Verificar clave".
    fn_claveCambioEnter( evento: Event ){
      evento.preventDefault();
      this.clave2CambioInputRef?.nativeElement?.focus();
    }

    // Enter en "Verificar clave" guarda, solo si cumple las reglas.
    fn_clave2CambioEnter( evento: Event ){
      evento.preventDefault();
      if( this.bClaveCambioValida ){
        this.fn_cambiarClave();
      }
    }

    fn_cambiarClave(){

      this.servicesGServ.showDialog('¿Estás seguro?'
                                        , 'Está a punto de cambiar la clave de autorización de este empleado'
                                        , '¿Desea continuar?'
                                        , 'Si', 'No')
      .afterClosed().subscribe({
        next: ( resp ) =>{
          if(resp){

            const sClave = ( this.claveForm.clave || '' ).trim();

            this.bShowSpinner = true;
            this.usersServ.CUpdateAuthorizationCodeEmpleado({
              idUser: this.idUser
              , authorizationCode: sClave
              , authorizationCode2: ( this.claveForm.clave2 || '' ).trim()
              , auth_idUser: this.authIdUserCred
            })
            .subscribe({
              next: (resp: ResponseDB_CRUD) => {

                if( resp.status === 0 ){
                  // El botón Guardar manda la clave junto con los demás
                  // datos: si no se actualiza aquí, regresaría la anterior.
                  this.userForm.authorizationCode = sClave;
                  this.bTieneClave = true;
                  this.claveForm = { clave: '', clave2: '' };
                }

                this.servicesGServ.showSnakbar(resp.message);
                this.bShowSpinner = false;

              },
              error: (ex: HttpErrorResponse) => {
                this.servicesGServ.showSnakbar( ex.error?.message || "Problemas con el servicio" );
                this.bShowSpinner = false;
              }

            })

          }
        }
      });

    }

    // Enter en "Contraseña" pasa a "Verificar contraseña".
    fn_pwdCambioEnter( evento: Event ){
      evento.preventDefault();
      this.pwd2CambioInputRef?.nativeElement?.focus();
    }

    // Enter en "Verificar contraseña" guarda, solo si cumple todas las reglas.
    fn_pwd2CambioEnter( evento: Event ){
      evento.preventDefault();
      if( this.bPwdCambioValida ){
        this.fn_changePassword();
      }
    }

    fn_changePassword(){

      this.servicesGServ.showDialog('¿Estás seguro?'
                                        , 'Está a punto de cambiar la contraseña de este empleado'
                                        , '¿Desea continuar?'
                                        , 'Si', 'No')
      .afterClosed().subscribe({
        next: ( resp ) =>{
          if(resp){

            this.bShowSpinner = true;
            this.usersServ.CChangePasswordEmpleado({ ...this.changePwdForm.value, auth_idUser: this.authIdUserCred })
            .subscribe({
              next: (resp: ResponseDB_CRUD) => {

                if( resp.status === 0 ){
                  this.changePwdForm.get('pwd')?.setValue( '' );
                  this.changePwdForm.get('pwd2')?.setValue( '' );
                }

                this.servicesGServ.showSnakbar(resp.message);
                this.bShowSpinner = false;

              },
              error: (ex: HttpErrorResponse) => {
                this.servicesGServ.showSnakbar( ex.error?.message || "Problemas con el servicio" );
                this.bShowSpinner = false;
              }

            })

          }
        }
      });

    }

    showActionsCat( id: number ){

      this.servicesGServ.showModalWithParams( ActionsComponent, null, '1500px')
      .afterClosed().subscribe({
        next: ( resp: any ) =>{

          //this.fn_getCustomersListWithPage();

        }
      });
    }




  //--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE ÁREAS

  // Combo de puestos que el usuario todavía no tiene con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxRoles = new ComboPaginado(
    ( start, limit ) => this.rolesServ.CGetRolesForAddUser( this.addRoleForm.value.roleDesc, this.idUser, start, limit )
    , () => {}
    , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
  );

  // Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
  get cbxRoles(): any[] {
    return this.oCbxRoles.aItems;
  }
  set cbxRoles( aValor: any[] ) {
    if( !aValor || aValor.length === 0 ){
      this.oCbxRoles.fn_limpiar();
    }else{
      this.oCbxRoles.aItems = aValor;
    }
  }

  cbxSearchRol() {
    this.oCbxRoles.fn_buscar( this.addRoleForm.value.roleDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla.
  cbxSearchRol_Escribiendo() {
    this.oCbxRoles.fn_buscarDespues( this.addRoleForm.value.roleDesc );
  }

  readonly fn_txtRol = fn_textoCombo( 'name' );

  cbxSelectedOptionRol( event: MatAutocompleteSelectedEvent ) {

    if(!event.option.value){
      return;
    }

    const ODataCbx: any = event.option.value;

    this.addRoleForm.get('idRol')?.setValue( ODataCbx.idRol )
    this.addRoleForm.get('roleDesc')?.setValue( ODataCbx.name )

  }

  cbxRolClear(){
    this.addRoleForm.get('idRol')?.setValue( 0 );
    this.addRoleForm.get('roleDesc')?.setValue( '' );
  }
  //--------------------------------------------------------------------------

  //--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE ÁREAS

  // Combo de sucursales que el usuario todavía no tiene con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxSucursales = new ComboPaginado(
    ( start, limit ) => this.sucursalesServ.CGetSucursalesForAddUser( this.addSucursalForm.value.sucursalDesc, this.idUser, start, limit )
    , () => {}
    , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
  );

  // Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
  get cbxSucursales(): any[] {
    return this.oCbxSucursales.aItems;
  }
  set cbxSucursales( aValor: any[] ) {
    if( !aValor || aValor.length === 0 ){
      this.oCbxSucursales.fn_limpiar();
    }else{
      this.oCbxSucursales.aItems = aValor;
    }
  }

  cbxSucursales_Search() {
    this.oCbxSucursales.fn_buscar( this.addSucursalForm.value.sucursalDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla.
  cbxSucursales_Search_Escribiendo() {
    this.oCbxSucursales.fn_buscarDespues( this.addSucursalForm.value.sucursalDesc );
  }

  readonly fn_txtSucursal = fn_textoCombo( 'name' );

  cbxSucursales_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    if(!event.option.value){
      return;
    }

    const ODataCbx: any = event.option.value;

    this.addSucursalForm.get('idSucursal')?.setValue( ODataCbx.idSucursal )
    this.addSucursalForm.get('sucursalDesc')?.setValue( ODataCbx.name )

  }

  cbxSucursales_Clear(){
    this.addSucursalForm.get('idSucursal')?.setValue( 0 );
    this.addSucursalForm.get('sucursalDesc')?.setValue( '' );
  }
  //--------------------------------------------------------------------------



}
