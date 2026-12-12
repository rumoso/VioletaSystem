import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, EventEmitter, Input, OnChanges, OnInit, Output, SimpleChanges, ViewChild } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AuthService } from 'src/app/auth/services/auth.service';
import { ResponseGet } from 'src/app/interfaces/general.interfaces';
import { EmpleadosService } from 'src/app/protected/services/empleados.service';
import { NominaConceptosService } from 'src/app/protected/services/nomina-conceptos.service';
import { SucursalesService } from 'src/app/protected/services/sucursales.service';
import { TimecardService } from 'src/app/protected/services/timecard.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import {
  ComidaEmpleado, MAX_MINUTOS_COMIDA, ResumenHorario,
  fn_comidaNormalizada, fn_resumenHorario
} from 'src/app/protected/utils/jornada-laboral.util';
import { fn_minutosDesc } from 'src/app/protected/utils/numero.util';
import {
  PortapapelesHorario, fn_capturarHora, fn_copiarLunesASemana, fn_enterHora, fn_marcarDia, fn_puedeCopiarLunes
} from 'src/app/protected/utils/horario-copiar.util';
import { NominaHistorialEmpleadoComponent } from '../nomina-historial-empleado/nomina-historial-empleado.component';

const DIAS_SEMANA = [
  { diaSemana: 1, nombre: 'Lunes' },
  { diaSemana: 2, nombre: 'Martes' },
  { diaSemana: 3, nombre: 'Miércoles' },
  { diaSemana: 4, nombre: 'Jueves' },
  { diaSemana: 5, nombre: 'Viernes' },
  { diaSemana: 6, nombre: 'Sábado' },
  { diaSemana: 7, nombre: 'Domingo' }
];

// Datos de empleado de una persona (analisis/018). Se embebe en la
// pestaña "Empleado" del modal de Empleados (antes Usuarios) y solo se
// muestra cuando la persona tiene el puesto de sistema "Empleado".
//
// Tres bloques: datos laborales, conceptos base de nómina y horario.
// Mientras no existe el registro complementario solo se muestra el de
// datos laborales (con fecha de ingreso obligatoria); al guardarlo se
// habilitan los otros dos.
//
// Sin botones de guardar por sección: todo cambio queda pendiente (datos
// laborales, conceptos agregados/editados/quitados y horario) y lo guarda
// el botón "Guardar" del modal, que llama a fn_guardarPendientes().

@Component({
  selector: 'app-empleado-datos',
  templateUrl: './empleado-datos.component.html',
  styleUrls: ['./empleado-datos.component.css']
})
export class EmpleadoDatosComponent implements OnInit, OnChanges {

  @Input() idUser: number = 0;
  @Input() nombre: string = '';
  @Input() bSoloLectura: boolean = false;

  // Sucursales asignadas al usuario (pestaña Sucursales del modal): la
  // sucursal base se propone a partir de ellas.
  @Input() sucursalesAsignadas: any[] = [];

  // Avisa al modal que hubo cambios (para recargar la lista al cerrar).
  @Output() cambios = new EventEmitter<void>();

  // Enter en el último campo: el modal guarda todo.
  @Output() pedirGuardar = new EventEmitter<void>();

  // idEmpleado del registro complementario; 0 = todavía no tiene.
  id: number = 0;

  bCargando: boolean = false;
  fechaBajaDesc: string = '';

  banner: { tipo: 'ok' | 'error'; mensaje: string } | null = null;

  myForm: FormGroup = this.fb.group({
    fechaIngreso: [this.fn_hoy(), [Validators.required]],
    idSucursal: [null],
    telefono: ['', [Validators.maxLength(20)]],
    contactoEmergencia: ['', [Validators.maxLength(200)]],
    rfc: ['', [Validators.maxLength(13)]],
    curp: ['', [Validators.maxLength(18)]],
    nss: ['', [Validators.maxLength(11)]],
    periodicidadComisiones: ['SEMANA', [Validators.required]],
    horasSemana: [48, [Validators.required, Validators.min(1)]],
    // Comida (analisis/065): minutos al día y si es tiempo pagado.
    minutosComida: [0, [Validators.min(0), Validators.max(MAX_MINUTOS_COMIDA)]],
    bComidaEnJornada: [false]
  });

  sucursales: any[] = [];

  // Conceptos base. El mismo formulario combo+monto sirve para agregar
  // y para editar: el lapicito de un renglón lo llena y pasa a modo
  // edición (conceptoEditando). Los cambios quedan en la lista local
  // (bPendiente = agregado o modificado, id 0 = todavía no existe) y los
  // quitados en conceptosQuitados, hasta que el modal guarda.
  conceptosBase: any[] = [];
  conceptosQuitados: any[] = [];
  conceptosActivos: any[] = [];
  nuevoConceptoControl: FormControl = new FormControl(null);
  nuevoMontoControl: FormControl = new FormControl('');
  conceptoEditando: any = null;

  // Horario propio opcional (analisis/011); sin días capturados se usa
  // el de la sucursal.
  // bComida: ese día sale a comer (analisis/065).
  horarioDias: any[] = DIAS_SEMANA.map(d => ({ ...d, bTrabaja: false, horaEntrada: '', horaSalida: '', bComida: true }));
  // Huella del horario guardado, para saber si hay cambios pendientes.
  private horarioGuardado: string = this.fn_huellaHorario();

  // Copiar y pegar el horario de un día (analisis/066).
  portapapeles = new PortapapelesHorario();

  get bPuedeCopiarLunes(): boolean {
    return fn_puedeCopiarLunes(this.horarioDias);
  }

  fn_copiarLunes() {
    if (this.bSoloLectura) {
      return;
    }
    fn_copiarLunesASemana(this.horarioDias);
  }

  fn_pegarHorario(dia: any) {
    if (this.bSoloLectura) {
      return;
    }
    this.portapapeles.fn_pegar(dia);
  }

  // Captura rápida: Enter avanza y un día con entrada y salida pasa a laboral.
  fn_marcarDia(dia: any) {
    if (this.bSoloLectura) {
      return;
    }
    fn_marcarDia(dia, !dia.bTrabaja);
  }

  fn_capturarHora(dia: any, sCampo: 'horaEntrada' | 'horaSalida', sValor: string) {
    if (this.bSoloLectura) {
      return;
    }
    fn_capturarHora(dia, sCampo, sValor);
  }

  fn_enterHora = fn_enterHora;

  // Horario de su sucursal: es el que le aplica mientras no tenga uno
  // propio, y de ahí sale su total heredado (analisis/065).
  horarioSucursal: any[] = [];
  readonly maxMinutosComida = MAX_MINUTOS_COMIDA;

  @ViewChild('montoInput') montoInputRef!: ElementRef<HTMLInputElement>;
  @ViewChild('telefonoInput') telefonoInputRef!: ElementRef<HTMLInputElement>;

  constructor(
    private fb: FormBuilder
    , private authServ: AuthService
    , private servicesGServ: ServicesGService
    , private empleadosServ: EmpleadosService
    , private nominaConceptosServ: NominaConceptosService
    , private sucursalesServ: SucursalesService
    , private timecardServ: TimecardService
    ) { }

  ngOnInit(): void {

    this.sucursalesServ.CCbxGetSucursalesCombo('', this.authServ.getIdUserSession())
      .subscribe({
        next: (resp: ResponseGet) => {
          this.sucursales = resp.status === 0 ? (resp.data || []) : [];
          this.fn_sucursalBaseDefault();
        },
        error: () => { this.sucursales = []; }
      });

  }

  ngOnChanges(changes: SimpleChanges): void {

    if (changes['bSoloLectura']) {
      if (this.bSoloLectura) {
        this.myForm.disable();
      } else {
        this.myForm.enable();
      }
    }

    if (changes['idUser'] && this.idUser > 0) {
      this.fn_cargar();
    }

    if (changes['sucursalesAsignadas']) {
      this.fn_sucursalBaseDefault();
    }

  }

  private fn_hoy(): string {
    const hoy = new Date();
    return `${ hoy.getFullYear() }-${ String(hoy.getMonth() + 1).padStart(2, '0') }-${ String(hoy.getDate()).padStart(2, '0') }`;
  }

  // Si el empleado no tiene sucursal base, se propone: la primera sucursal
  // asignada al usuario; si no tiene ninguna asignada y el catálogo solo
  // tiene una, esa. No pisa una sucursal ya capturada; se guarda hasta
  // que se presione "Guardar" en el modal.
  fn_sucursalBaseDefault() {

    if (this.bCargando || this.bSoloLectura) {
      return;
    }

    const control = this.myForm.get('idSucursal');
    if (!control || control.value) {
      return;
    }

    const asignada = (this.sucursalesAsignadas || [])[0];
    if (asignada && asignada.idSucursal) {
      control.setValue(asignada.idSucursal);
    } else if ((this.sucursales || []).length === 1) {
      control.setValue(this.sucursales[0].idSucursal);
    }

  }

  // Lo llama el modal del empleado al entrar a la pestaña.
  fn_enfocar() {
    setTimeout(() => this.telefonoInputRef?.nativeElement?.focus(), 150);
  }

  // Enter en un campo pasa al siguiente (orden de captura de la pestaña).
  fn_siguiente(evento: Event, siguiente: HTMLElement) {
    evento.preventDefault();
    siguiente.focus();
  }

  private fn_cargar() {

    this.bCargando = true;
    this.empleadosServ.CGetByIdUser(this.idUser)
      .subscribe({
        next: (resp: any) => {
          this.bCargando = false;
          if (resp.status === 0 && resp.data) {
            this.id = resp.data.id;
            this.myForm.patchValue({
              fechaIngreso: resp.data.fechaIngreso,
              idSucursal: resp.data.idSucursal,
              telefono: resp.data.telefono || '',
              contactoEmergencia: resp.data.contactoEmergencia || '',
              rfc: resp.data.rfc || '',
              curp: resp.data.curp || '',
              nss: resp.data.nss || '',
              periodicidadComisiones: resp.data.periodicidadComisiones,
              horasSemana: resp.data.horasSemana,
              minutosComida: Number(resp.data.minutosComida) || 0,
              bComidaEnJornada: Number(resp.data.bComidaEnJornada) === 1
            });
            this.fechaBajaDesc = resp.data.fechaBaja || '';
            // Antes de proponer sucursal: la propuesta cuenta como pendiente.
            this.datosGuardados = this.fn_huellaDatos();
            this.fn_sucursalBaseDefault();
            this.fn_cargarConceptosBase();
            this.fn_cargarHorarioPropio();
          } else {
            this.id = 0;
            this.fn_sucursalBaseDefault();
          }
        },
        error: (ex: HttpErrorResponse) => {
          console.log(ex)
          this.bCargando = false;
          this.banner = { tipo: 'error', mensaje: 'No se pudieron cargar los datos de empleado.' };
        }
      });
  }

  // ---- Cambios pendientes ----

  // Huella de los datos laborales guardados ('' = no hay registro).
  private datosGuardados: string = '';

  private fn_huellaDatos(): string {
    return JSON.stringify(this.myForm.getRawValue());
  }

  private fn_huellaHorario(): string {
    return JSON.stringify(this.horarioDias
      .filter(d => d.bTrabaja)
      .map(d => [d.diaSemana, d.horaEntrada, d.horaSalida, d.bComida !== false]));
  }

  get bDatosPendientes(): boolean {
    return this.id === 0 || this.fn_huellaDatos() !== this.datosGuardados;
  }

  get bConceptosPendientes(): boolean {
    return this.conceptosQuitados.length > 0
      || this.conceptosBase.some(c => c.bPendiente)
      || !!this.nuevoConceptoControl.value;
  }

  get bHorarioPendiente(): boolean {
    return this.fn_huellaHorario() !== this.horarioGuardado;
  }

  // Lo consulta el modal: al cerrar avisa si hay algo sin guardar.
  get bHayPendientes(): boolean {
    if (this.bSoloLectura || this.bCargando) {
      return false;
    }
    if (this.id === 0) {
      return this.myForm.dirty;
    }
    return this.bDatosPendientes || this.bConceptosPendientes || this.bHorarioPendiente;
  }

  // Guarda todo lo pendiente, en orden: datos laborales (crean el
  // registro si no existe), conceptos quitados, conceptos agregados o
  // modificados y horario. Se detiene en el primer error; lo ya guardado
  // deja de estar pendiente y lo demás se conserva para reintentar.
  async fn_guardarPendientes(): Promise<{ ok: boolean; mensaje: string; bGuardo: boolean }> {

    this.banner = null;

    if (this.bSoloLectura) {
      return { ok: true, mensaje: '', bGuardo: false };
    }

    // Un concepto capturado en el formulario sin presionar "Agregar"
    // también cuenta como pendiente.
    if (this.nuevoConceptoControl.value && !this.fn_aplicarConcepto()) {
      const banner = this.banner as { mensaje: string } | null;
      return { ok: false, mensaje: banner?.mensaje || 'Revisa el concepto capturado.', bGuardo: false };
    }

    if (this.myForm.invalid) {
      this.myForm.markAllAsTouched();
      const mensaje = this.myForm.get('minutosComida')?.invalid
        ? `El tiempo de comida debe estar entre 0 y ${ MAX_MINUTOS_COMIDA } minutos.`
        : 'Revisa los datos laborales del empleado.';
      this.banner = { tipo: 'error', mensaje };
      return { ok: false, mensaje, bGuardo: false };
    }

    // Un día con la salida antes o igual que la entrada no es un horario
    // válido: es lo único del horario que impide guardar.
    if (this.id > 0 && this.resumenHorario.bInvalido) {
      const mensaje = this.resumenHorario.avisos.find(a => a.tipo === 'error')?.texto || 'Revisa el horario.';
      this.banner = { tipo: 'error', mensaje };
      return { ok: false, mensaje, bGuardo: false };
    }

    let bGuardo = false;
    const fallo = (mensaje: string) => {
      this.banner = { tipo: 'error', mensaje };
      if (bGuardo) {
        this.cambios.emit();
      }
      return { ok: false, mensaje, bGuardo };
    };

    try {

      // 1. Datos laborales
      if (this.bDatosPendientes) {
        const resp: any = await firstValueFrom(
          this.empleadosServ.CInsertUpdate({
            idUser: this.idUser,
            ...this.myForm.getRawValue(),
            minutosComida: this.oComida.minutos,
            bComidaEnJornada: this.oComida.bEnJornada ? 1 : 0
          }));
        if (resp.status !== 0) {
          return fallo(resp.message);
        }
        bGuardo = true;
        this.datosGuardados = this.fn_huellaDatos();
        this.myForm.markAsPristine();

        if (this.id === 0 && resp.data?.id) {
          // Ya existe el registro: se habilitan conceptos y horario.
          this.id = resp.data.id;
          this.fn_cargarConceptosBase();
          this.fn_cargarHorarioPropio();
          this.cambios.emit();
          return { ok: true, mensaje: '', bGuardo };
        }
      }

      // 2. Conceptos quitados
      for (const item of [...this.conceptosQuitados]) {
        const resp: any = await firstValueFrom(this.empleadosServ.CDeleteConceptoBase(item.id));
        if (resp.status !== 0) {
          return fallo(resp.message);
        }
        bGuardo = true;
        this.conceptosQuitados = this.conceptosQuitados.filter(c => c !== item);
      }

      // 3. Conceptos agregados o modificados
      for (const item of this.conceptosBase.filter(c => c.bPendiente)) {
        const resp: any = await firstValueFrom(this.empleadosServ.CInsertUpdateConceptoBase({
          id: item.id,
          idEmpleado: this.id,
          idNominaConcepto: item.idNominaConcepto,
          monto: item.monto
        }));
        if (resp.status !== 0) {
          return fallo(`${ item.conceptoDesc }: ${ resp.message }`);
        }
        bGuardo = true;
        item.id = resp.data?.id || item.id;
        item.bPendiente = false;
      }

      // 4. Horario propio
      if (this.bHorarioPendiente) {
        const diasAGuardar = this.horarioDias
          .filter(d => d.bTrabaja)
          .map(d => ({ diaSemana: d.diaSemana, horaEntrada: d.horaEntrada, horaSalida: d.horaSalida, bComida: d.bComida !== false ? 1 : 0 }));
        const resp: any = await firstValueFrom(this.timecardServ.CGuardarHorarioEmpleado(this.id, diasAGuardar));
        if (resp.status !== 0) {
          return fallo(`Horario: ${ resp.message }`);
        }
        bGuardo = true;
        this.horarioGuardado = this.fn_huellaHorario();
      }

    } catch (ex) {
      console.log(ex);
      return fallo('Problemas con el servicio al guardar los datos de empleado.');
    }

    if (bGuardo) {
      this.cambios.emit();
    }
    return { ok: true, mensaje: '', bGuardo };
  }

  // ---- Conceptos base ----

  fn_cargarConceptosBase() {

    this.empleadosServ.CGetConceptosBase(this.id)
      .subscribe({
        next: (resp: ResponseGet) => {
          this.conceptosBase = resp.status === 0 ? (resp.data || []) : [];
          this.conceptosQuitados = [];
        },
        error: () => { this.conceptosBase = []; }
      });

    // Todos los activos; el combo descarta los que ya están en la lista
    // local (así un concepto quitado sin guardar vuelve a aparecer).
    this.nominaConceptosServ.CCbxGetConceptosActivos(0)
      .subscribe({
        next: (resp: ResponseGet) => {
          this.conceptosActivos = resp.status === 0 ? (resp.data || []) : [];
        },
        error: () => { this.conceptosActivos = []; }
      });
  }

  // El combo excluye los conceptos que el empleado ya tiene; al editar
  // se agrega el del renglón editado para poder mostrarlo/cambiarlo.
  get conceptosParaCombo(): any[] {
    const usados = this.conceptosBase
      .filter(c => c !== this.conceptoEditando)
      .map(c => c.idNominaConcepto);
    const disponibles = this.conceptosActivos.filter(c => !usados.includes(c.id));
    if (!this.conceptoEditando || disponibles.some(c => c.id === this.conceptoEditando.idNominaConcepto)) {
      return disponibles;
    }
    const actual = {
      id: this.conceptoEditando.idNominaConcepto,
      name: this.conceptoEditando.conceptoDesc,
      tipo: this.conceptoEditando.tipo
    };
    return [actual, ...disponibles];
  }

  // Enfoca el monto con el texto seleccionado: se sobreescribe
  // tecleando directo, sin mouse ni borrar.
  fn_focusMonto() {
    setTimeout(() => {
      const input = this.montoInputRef?.nativeElement;
      if (input) {
        input.focus();
        input.select();
      }
    }, 0);
  }

  fn_editarConcepto( item: any ) {

    this.banner = null;
    this.conceptoEditando = item;
    this.nuevoConceptoControl.setValue(this.conceptosParaCombo.find(c => c.id === item.idNominaConcepto) || null);
    this.nuevoMontoControl.setValue(item.monto);
    this.fn_focusMonto();
  }

  fn_cancelarEdicion() {
    this.conceptoEditando = null;
    this.nuevoConceptoControl.setValue(null);
    this.nuevoMontoControl.setValue('');
  }

  // Pasa el concepto del formulario a la lista (nuevo o editado). No va
  // al servidor: se guarda con el botón Guardar del modal.
  fn_aplicarConcepto(): boolean {

    this.banner = null;

    const concepto = this.nuevoConceptoControl.value;
    const monto = Math.round( ( Number(this.nuevoMontoControl.value) || 0 ) * 100 ) / 100;

    if (!concepto) {
      this.banner = { tipo: 'error', mensaje: 'Selecciona el concepto.' };
      return false;
    }
    if (!(monto > 0)) {
      this.banner = { tipo: 'error', mensaje: `Captura un monto mayor a cero para "${ concepto.name }".` };
      this.fn_focusMonto();
      return false;
    }

    if (this.conceptoEditando) {
      Object.assign(this.conceptoEditando, {
        idNominaConcepto: concepto.id,
        conceptoDesc: concepto.name,
        tipo: concepto.tipo,
        monto,
        bPendiente: true
      });
    } else {
      this.conceptosBase = [...this.conceptosBase, {
        id: 0,
        idNominaConcepto: concepto.id,
        conceptoDesc: concepto.name,
        tipo: concepto.tipo,
        monto,
        conceptoActive: 1,
        bPendiente: true
      }];
    }

    this.fn_cancelarEdicion();
    return true;
  }

  // Lo quita de la lista; si ya existía en el servidor se borra al guardar.
  fn_quitarConcepto( item: any ) {

    if (this.conceptoEditando === item) {
      this.fn_cancelarEdicion();
    }
    this.conceptosBase = this.conceptosBase.filter(c => c !== item);
    if (item.id > 0) {
      this.conceptosQuitados = [...this.conceptosQuitados, item];
    }
  }

  // ---- Comida y suma del horario (analisis/065) ----

  get oComida(): ComidaEmpleado {
    const v = this.myForm.getRawValue();
    return fn_comidaNormalizada(v.minutosComida, v.bComidaEnJornada);
  }

  fn_cambiarComidaEnJornada(bEnJornada: boolean) {
    if (this.bSoloLectura) {
      return;
    }
    const control = this.myForm.get('bComidaEnJornada');
    control?.setValue(bEnJornada);
    control?.markAsDirty();
  }

  // Sin ningún día propio marcado le aplica el horario de su sucursal.
  get bHorarioHeredado(): boolean {
    return !this.horarioDias.some(d => d.bTrabaja);
  }

  // Se recalcula solo cuando cambia el horario o la comida, no en cada
  // ciclo de detección de cambios.
  private resumenLlave: string = '';
  private resumenCache: ResumenHorario = fn_resumenHorario([], null);

  get resumenHorario(): ResumenHorario {
    const oComida = this.oComida;
    const dias = this.bHorarioHeredado ? this.horarioSucursal : this.horarioDias;
    const llave = JSON.stringify([ oComida, dias.map(d => [d.diaSemana, d.bTrabaja, d.horaEntrada, d.horaSalida, d.bComida !== false]) ]);
    if (llave !== this.resumenLlave) {
      this.resumenLlave = llave;
      this.resumenCache = fn_resumenHorario(dias, oComida);
    }
    return this.resumenCache;
  }

  fn_horasDia(dia: any): string {
    return fn_minutosDesc(this.resumenHorario.minutosPorDia[dia.diaSemana] || 0);
  }

  get sComidaDesc(): string {
    const oComida = this.oComida;
    if (oComida.minutos === 0) {
      return oComida.bEnJornada
        ? 'Sin tiempo de comida: si marca comida, se le descuenta completa.'
        : 'Sin tiempo de comida asignado: si marca comida, se le descuenta lo que marcó.';
    }
    const tiempo = fn_minutosDesc(oComida.minutos);
    return oComida.bEnJornada
      ? `Sus ${ tiempo } de comida son tiempo pagado: no reducen su jornada y solo se le descuenta lo que se pase.`
      : `Sus ${ tiempo } de comida no son tiempo pagado: se restan de cada día que sale a comer, la marque o no.`;
  }

  // ---- Horario propio ----

  fn_cargarHorarioPropio() {

    this.timecardServ.CGetHorarioEmpleado(this.id)
      .subscribe({
        next: (resp: ResponseGet) => {

          const filas = resp.status === 0 ? (resp.data || []) : [];
          const porDia: { [key: number]: any } = {};
          filas.forEach((f: any) => { porDia[f.diaSemana] = f; });

          this.horarioDias = DIAS_SEMANA.map(d => {
            const fila = porDia[d.diaSemana];
            return {
              ...d,
              bTrabaja: !!fila,
              horaEntrada: fila ? fila.horaEntrada.substring(0, 5) : '',
              horaSalida: fila ? fila.horaSalida.substring(0, 5) : '',
              bComida: fila ? Number(fila.bComida) !== 0 : true
            };
          });
          this.horarioGuardado = this.fn_huellaHorario();

          const porDiaSuc: { [key: number]: any } = {};
          ( resp.status === 0 ? ( (resp as any).sucursal || [] ) : [] )
            .forEach((f: any) => { porDiaSuc[f.diaSemana] = f; });
          this.horarioSucursal = DIAS_SEMANA
            .filter(d => !!porDiaSuc[d.diaSemana])
            .map(d => ({
              ...d,
              bTrabaja: true,
              horaEntrada: porDiaSuc[d.diaSemana].horaEntrada.substring(0, 5),
              horaSalida: porDiaSuc[d.diaSemana].horaSalida.substring(0, 5),
              bComida: Number(porDiaSuc[d.diaSemana].bComida) !== 0
            }));

        }
      });

  }

  fn_verHistorialNomina() {
    this.servicesGServ.showModalWithParams(NominaHistorialEmpleadoComponent, {
      idEmpleado: this.id,
      nombreEmpleado: this.nombre
    }, '700px');
  }

}
