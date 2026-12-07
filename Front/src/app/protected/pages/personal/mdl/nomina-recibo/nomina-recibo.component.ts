import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, Inject, OnInit, ViewChild } from '@angular/core';
import { FormControl } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { AuthService } from 'src/app/auth/services/auth.service';
import { ResponseGet } from 'src/app/interfaces/general.interfaces';
import { NominaConceptosService } from 'src/app/protected/services/nomina-conceptos.service';
import { NominaService } from 'src/app/protected/services/nomina.service';
import { PrinterPDFService } from 'src/app/protected/services/printer-pdf.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { ActionAuthorizationComponent } from '../../../security/users/mdl/action-authorization/action-authorization.component';
import { MotivoCancelacionComponent } from '../../../sales/mdl/motivo-cancelacion/motivo-cancelacion.component';
import { fn_redondear, fn_tiempoDesc, fn_difTiempoDesc, fn_minutosDeHoras } from 'src/app/protected/utils/numero.util';
import { FORMAS_PAGO_NOMINA, FORMA_PAGO_TRANSFERENCIA, fn_estatusNomina, fn_formaPagoDesc, fn_lineasPagoRecibo } from 'src/app/protected/utils/nomina-estatus.util';
import { NominaPagoTransferenciaComponent } from '../nomina-pago-transferencia/nomina-pago-transferencia.component';

// Recibo de un empleado dentro de una nómina (analisis/007), en
// formato de estado de cuenta contable: columna de percepciones y
// columna de deducciones, con sus totales abajo. Misma mecánica de
// captura rápida que el listado base de conceptos: combo → foco al
// monto con texto seleccionado → Enter agrega/guarda. Editable solo
// si la nómina sigue en BORRADOR y, además, con autorización especial
// por código/rostro (permiso nomina_EditarConceptos) — se pide una vez
// al empezar a editar, válida mientras el modal siga abierto.
//
// Trae también Pagar/Cancelar/Eliminar de la nómina completa (mismas
// acciones que nomina-detalle) porque, cuando una corrida tiene un
// solo empleado, nomina-list abre este recibo directo sin pasar por
// el detalle — así no se pierde acceso a esas acciones.

@Component({
  selector: 'app-nomina-recibo',
  templateUrl: './nomina-recibo.component.html',
  styleUrls: ['../empleado-datos/empleado-datos.component.css', '../../estilos/personal-lista.css', './nomina-recibo.component.css']
})
export class NominaReciboComponent implements OnInit {

  idNominaRecibo: number = 0;

  bShowSpinner: boolean = false;
  recibo: any = null;
  detalle: any[] = [];
  conceptosDisponibles: any[] = [];

  banner: { tipo: 'ok' | 'error'; mensaje: string } | null = null;

  nuevoConceptoControl: FormControl = new FormControl(null);
  nuevoMontoControl: FormControl = new FormControl('');
  conceptoEditando: any = null;

  // Autorización especial para editar (código/rostro), pedida una sola
  // vez y válida mientras este modal siga abierto.
  bAutorizado: boolean = false;
  authIdUser: number = 0;

  // Fecha en que se está viendo/generando este recibo (para el
  // encabezado y para el Excel exportado).
  fechaGeneracion: Date = new Date();

  @ViewChild('montoInput') montoInputRef!: ElementRef<HTMLInputElement>;

  constructor(
    private dialogRef: MatDialogRef<NominaReciboComponent>
    , @Inject(MAT_DIALOG_DATA) public ODataP: any

    , private authServ: AuthService
    , private servicesGServ: ServicesGService
    , private nominaServ: NominaService
    , private nominaConceptosServ: NominaConceptosService
    , private printerServ: PrinterPDFService
    ) {
      this.dialogRef.disableClose = true;
    }

  ngOnInit(): void {
    this.idNominaRecibo = this.ODataP.idNominaRecibo;
    this.fn_cargar();
  }

  fn_hasPermission( name: string ): boolean {
    return this.authServ.hasPermissionAction(name);
  }

  // Desde analisis/013 manda el estatus del RECIBO, no el de la corrida:
  // un recibo pagado es inmutable aunque su corrida siga en BORRADOR
  // porque otros compañeros todavía no cobran.
  get bSoloLectura(): boolean {
    return !this.recibo || this.recibo.estatus !== 'BORRADOR';
  }

  // ---- Aprobación y pago (analisis/054) ----

  readonly aFormasPago = FORMAS_PAGO_NOMINA;

  get oEstatus() {
    return fn_estatusNomina(this.recibo?.estatus);
  }

  get formaPagoDesc(): string {
    return fn_formaPagoDesc(this.recibo?.idFormaPago);
  }

  get aLineasPago(): string[] {
    return fn_lineasPagoRecibo(this.recibo);
  }

  get bPuedeAprobar(): boolean {
    return this.recibo?.estatus === 'BORRADOR'
      && (this.fn_hasPermission('nomina_Generar') || this.fn_hasPermission('nomina_Aprobar'));
  }

  get bFormaPagoEditable(): boolean {
    return (this.recibo?.estatus === 'BORRADOR' || this.recibo?.estatus === 'APROBADA') && this.fn_hasPermission('nomina_Generar');
  }

  get bPuedeRegistrarTransferencia(): boolean {
    return this.recibo?.estatus === 'APROBADA'
      && Number(this.recibo?.idFormaPago) === FORMA_PAGO_TRANSFERENCIA
      && this.fn_hasPermission('nomina_Pagar');
  }

  // Eliminar la corrida solo si nada está aprobado ni pagado (el Back
  // lo vuelve a revisar).
  get bPuedeEliminarNomina(): boolean {
    return (this.recibo?.estatusNomina === 'BORRADOR' || this.recibo?.estatusNomina === 'CANCELADA')
      && this.fn_hasPermission('nomina_Eliminar');
  }

  // La diferencia de horas se calcula AQUI y redondeada, nunca cruda en
  // el template: 180.02 - 180 da 0.020000000000010232 en JavaScript y
  // eso llegaba tal cual a pantalla.
  // Se muestra en tiempo ("-1 h 44 min"), nunca en horas decimales.
  get diferenciaHoras(): number {
    return fn_minutosDeHoras(this.recibo?.horasTrabajadas) - fn_minutosDeHoras(this.recibo?.horasEsperadas);
  }

  get diferenciaHorasDesc(): string {
    return fn_difTiempoDesc(this.recibo?.horasTrabajadas, this.recibo?.horasEsperadas);
  }

  get horasTrabajadasDesc(): string {
    return fn_tiempoDesc(this.recibo?.horasTrabajadas);
  }

  get horasEsperadasDesc(): string {
    return fn_tiempoDesc(this.recibo?.horasEsperadas);
  }

  // ---- Ajuste por horas (analisis/019) ----
  // Todo llega calculado del Back; aquí solo se arma el texto, con
  // cantidades redondeadas (nada de aritmética en el template).

  private fn_moneda( valor: any ): string {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(fn_redondear(valor));
  }

  get bAjusteCalculado(): boolean {
    return !!this.recibo && !this.recibo.sAjusteHorasMotivo && Number(this.recibo.horasSemanaHorario) > 0;
  }

  get bAjusteManual(): boolean {
    return !!this.recibo?.bAjusteHorasManual;
  }

  // "40 h trabajadas − 42 h 30 min esperadas = -2 h 30 min × $1.00/h = −$2.50"
  get ajusteHorasDesc(): string {
    if (!this.bAjusteCalculado) {
      return '';
    }
    const r = this.recibo;
    const monto = fn_redondear(r.montoAjusteCalculado);
    return `${ fn_tiempoDesc(r.horasTrabajadas) } trabajadas − ${ fn_tiempoDesc(r.horasEsperadas) } esperadas`
      + ` = ${ this.diferenciaHorasDesc } × ${ this.fn_moneda(r.valorHora) }/h`
      + ` = ${ monto < 0 ? '−' : '' }${ this.fn_moneda(Math.abs(monto)) }`;
  }

  get valorHoraDesc(): string {
    const r = this.recibo;
    return `${ this.fn_moneda(r?.valorHora) } por hora (sueldo base ÷ ${ fn_tiempoDesc(r?.horasSemanaHorario) } de su horario semanal)`;
  }

  get montoCalculadoDesc(): string {
    const monto = fn_redondear(this.recibo?.montoAjusteCalculado);
    if (monto === 0) {
      return 'sin ajuste';
    }
    return `${ monto > 0 ? 'Horas extra' : 'Horas no trabajadas' } ${ this.fn_moneda(Math.abs(monto)) }`;
  }

  get motivoSinAjusteDesc(): string {
    switch (this.recibo?.sAjusteHorasMotivo) {
      case 'SIN_FECHAS': return 'La nómina no tiene rango de fechas: no se calculó el ajuste por horas.';
      case 'SIN_HORARIO': return 'El empleado no tiene horario (ni propio ni de su sucursal): no se calculó el ajuste por horas.';
      case 'SIN_SUELDO': return 'El recibo no tiene sueldo base: no se calculó el ajuste por horas.';
      case 'SIN_DIAS_CERRADOS': return 'Todavía no hay días cerrados en el periodo: el ajuste por horas se calcula a partir de mañana.';
      default: return '';
    }
  }

  get iIncompletas(): number {
    return Number(this.recibo?.iIncompletas) || 0;
  }

  get comentariosAsistencia(): any[] {
    return this.recibo?.comentariosAsistencia || [];
  }

  // 'YYYY-MM-DD' → 'DD-MM-YYYY' sin pasar por Date (evita el corrimiento de zona).
  fn_fechaDiaDesc( fecha: string ): string {
    const [ y, m, d ] = String(fecha || '').split('-');
    return d ? `${ d }-${ m }-${ y }` : String(fecha || '');
  }

  // "Descuento por falta/retardo" ya no es para el tiempo no trabajado
  // (eso lo descuenta el ajuste); queda solo como sanción adicional.
  get bMostrarNotaSancion(): boolean {
    const sNombre = 'Descuento por falta/retardo';
    return this.detalle.some(d => d.conceptoDesc === sNombre) || this.nuevoConceptoControl.value?.name === sNombre;
  }

  fn_restablecerAjuste() {

    this.servicesGServ.showDialog('¿Volver al cálculo?'
      , `Se descarta lo ajustado a mano y el sistema vuelve a calcular las horas (${ this.montoCalculadoDesc }).`
      , '¿Desea continuar?'
      , 'Si', 'No')
    .afterClosed().subscribe({
      next: (resp) => {
        if (resp) {
          this.nominaServ.CRestablecerAjusteHoras(this.idNominaRecibo, this.authIdUser)
            .subscribe({
              next: (resp2: any) => {
                this.servicesGServ.showSnakbar(resp2.message);
                if (resp2.status === 0) {
                  this.fn_cancelarEdicion();
                  this.fn_cargar();
                }
              },
              error: () => { this.servicesGServ.showSnakbar('Problemas con el servicio'); }
            });
        }
      }
    });
  }

  // Mismo criterio de bucketing que el Back (_fn_calcularTotales en
  // nominaController.js): las líneas de comisión (bEsComisiones, una por
  // tipo de la bitácora, analisis/051) son las únicas que pueden caer en
  // deducciones aunque estén tipadas PERCEPCION, según su signo.
  get percepciones(): any[] {
    return this.detalle.filter(d => d.bEsComisiones ? Number(d.monto) >= 0 : d.tipo === 'PERCEPCION');
  }

  get deducciones(): any[] {
    return this.detalle.filter(d => d.bEsComisiones ? Number(d.monto) < 0 : d.tipo === 'DEDUCCION');
  }

  get conceptosParaCombo(): any[] {
    const yaEnRecibo = new Set(this.detalle.filter(d => !this.conceptoEditando || d.id !== this.conceptoEditando.id).map(d => d.conceptoDesc));
    let lista = this.conceptosDisponibles.filter(c => !yaEnRecibo.has(c.name));
    // El concepto en edición solo se agrega si no viene ya en el catálogo
    // (ej. los automáticos como "Horas no trabajadas").
    if (this.conceptoEditando && !lista.some(c => c.name === this.conceptoEditando.conceptoDesc)) {
      lista = [{ id: this.conceptoEditando.idNominaConcepto, name: this.conceptoEditando.conceptoDesc, tipo: this.conceptoEditando.tipo }, ...lista];
    }
    return lista;
  }

  // El combo arma su lista en cada pintado (objetos nuevos): se compara
  // por nombre para que el concepto en edición quede seleccionado.
  fn_mismoConcepto( a: any, b: any ): boolean {
    return a === b || (!!a && !!b && a.name === b.name);
  }

  private fn_cargar() {

    this.bShowSpinner = true;
    this.nominaServ.CGetRecibo(this.idNominaRecibo)
      .subscribe({
        next: (resp: ResponseGet) => {
          this.bShowSpinner = false;
          if (resp.status === 0) {
            this.recibo = resp.data.recibo;
            this.detalle = resp.data.detalle;
          }
        },
        error: () => { this.bShowSpinner = false; }
      });

    this.nominaConceptosServ.CCbxGetConceptosActivos(0)
      .subscribe({
        next: (resp: ResponseGet) => {
          this.conceptosDisponibles = resp.status === 0 ? (resp.data || []) : [];
        },
        error: () => { this.conceptosDisponibles = []; }
      });
  }

  // Pide el código/rostro de alguien con nomina_EditarConceptos; si lo
  // obtiene, desbloquea agregar/editar/quitar para el resto de esta
  // sesión del modal.
  fn_solicitarAutorizacion() {

    this.servicesGServ.showModalWithParams(ActionAuthorizationComponent, {
      actionName: 'nomina_EditarConceptos'
      , bShowAlert: false
    }, '400px')
    .afterClosed().subscribe({
      next: (auth_idUser: any) => {
        if (auth_idUser) {
          this.bAutorizado = true;
          this.authIdUser = auth_idUser;
        }
      }
    });
  }

  fn_focusMonto() {
    setTimeout(() => {
      const input = this.montoInputRef?.nativeElement;
      if (input) { input.focus(); input.select(); }
    }, 0);
  }

  fn_editarConcepto( item: any ) {
    this.banner = null;
    this.conceptoEditando = item;
    this.nuevoConceptoControl.setValue({ id: item.idNominaConcepto, name: item.conceptoDesc, tipo: item.tipo });
    this.nuevoMontoControl.setValue(item.monto);
    this.fn_focusMonto();
  }

  fn_cancelarEdicion() {
    this.conceptoEditando = null;
    this.nuevoConceptoControl.setValue(null);
    this.nuevoMontoControl.setValue('');
  }

  fn_guardarConcepto() {

    this.banner = null;

    const concepto = this.nuevoConceptoControl.value;
    const monto = Number(this.nuevoMontoControl.value);

    if (!concepto) {
      this.banner = { tipo: 'error', mensaje: 'Selecciona el concepto.' };
      return;
    }
    if (this.conceptoEditando?.bEsComisiones ? monto === 0 : !(monto > 0)) {
      this.banner = { tipo: 'error', mensaje: 'Captura un monto válido.' };
      return;
    }

    this.nominaServ.CInsertUpdateReciboDetalle({
      id: this.conceptoEditando ? this.conceptoEditando.id : 0,
      idNominaRecibo: this.idNominaRecibo,
      idNominaConcepto: concepto.id,
      conceptoDesc: concepto.name,
      tipo: concepto.tipo,
      monto,
      auth_idUser: this.authIdUser
    }).subscribe({
      next: (resp: any) => {
        if (resp.status === 0) {
          this.fn_cancelarEdicion();
          this.fn_cargar();
        } else {
          this.banner = { tipo: 'error', mensaje: resp.message };
        }
      },
      error: () => { this.banner = { tipo: 'error', mensaje: 'Problemas con el servicio.' }; }
    });
  }

  fn_quitarConcepto( item: any ) {

    this.servicesGServ.showDialog('¿Estás seguro?'
      , `Está a punto de quitar "${ item.conceptoDesc }" del recibo`
      , '¿Desea continuar?'
      , 'Si', 'No')
    .afterClosed().subscribe({
      next: (resp) => {
        if (resp) {
          this.nominaServ.CDeleteReciboDetalle(item.id, this.authIdUser)
            .subscribe({
              next: (resp2: any) => {
                this.servicesGServ.showSnakbar(resp2.message);
                if (resp2.status === 0) {
                  this.fn_cargar();
                }
              },
              error: () => { this.servicesGServ.showSnakbar('Problemas con el servicio'); }
            });
        }
      }
    });
  }

  fn_exportarPDF() {
    this.printerServ.generarPDFReciboNomina(this.recibo, this.detalle);
  }

  // ---- Aprobar / pagar / cancelar ESTE recibo (analisis/013 y 054) ----
  // Aprobar pide primero el aviso (con días incompletos). Si el conectado
  // tiene nomina_Aprobar aprueba directo, sin código; si no, se pide la
  // autorización de alguien que sí lo tenga: una por recibo, sin
  // guardarla. Eliminar sigue siendo de la corrida.

  fn_aprobar() {

    const sNeto = this.fn_moneda(this.recibo.neto);
    const bApruebaDirecto = this.fn_hasPermission('nomina_Aprobar');

    this.servicesGServ.showDialog('¿Aprobar recibo?'
      , `Se aprobará el recibo de "${ this.recibo.nombreEmpleado }" (neto ${ sNeto }).`
        + (this.iIncompletas > 0 ? ` Tiene ${ this.iIncompletas } día(s) incompleto(s) en el periodo: no suman horas.` : '')
        + ' Ya aprobado no se puede editar.'
        + (bApruebaDirecto ? '' : ' Se pedirá la autorización de quien aprueba.')
      , '¿Desea continuar?'
      , 'Si', 'No')
    .afterClosed().subscribe({
      next: (resp) => {
        if (resp && bApruebaDirecto) {
          // 0 = sin autorizante: el Back toma al conectado y valida su permiso.
          this.fn_aprobarConAutorizacion(0);
        } else if (resp) {
          this.servicesGServ.showModalWithParams(ActionAuthorizationComponent, {
            actionName: 'nomina_Aprobar'
            , bShowAlert: false
            , sTitulo: `Aprobar el recibo de ${ this.recibo.nombreEmpleado }`
          }, '400px')
          .afterClosed().subscribe({
            next: (auth_idUser: any) => {
              if (Number(auth_idUser) > 0) {
                this.fn_aprobarConAutorizacion(Number(auth_idUser));
              }
            }
          });
        }
      }
    });
  }

  private fn_aprobarConAutorizacion( auth_idUser: number ) {

    this.bShowSpinner = true;
    this.nominaServ.CAprobarRecibo(this.recibo.idNominaRecibo, auth_idUser)
      .subscribe({
        next: (resp2: any) => {
          this.servicesGServ.showSnakbar(resp2.message);
          this.bShowSpinner = false;
          if (resp2.status === 0) {
            this.bAutorizado = false;
            this.authIdUser = 0;
            this.fn_cargar();
          }
        },
        error: (ex: HttpErrorResponse) => {
          console.log(ex)
          this.servicesGServ.showSnakbar('Problemas con el servicio');
          this.bShowSpinner = false;
        }
      });
  }

  fn_cambiarFormaPago( idFormaPago: any ) {

    const iForma = Number(idFormaPago);
    if (iForma === Number(this.recibo.idFormaPago)) { return; }

    this.bShowSpinner = true;
    this.nominaServ.CCambiarFormaPago(this.recibo.idNominaRecibo, iForma)
      .subscribe({
        next: (resp2: any) => {
          this.servicesGServ.showSnakbar(resp2.message);
          this.bShowSpinner = false;
          this.fn_cargar();
        },
        error: (ex: HttpErrorResponse) => {
          console.log(ex)
          this.servicesGServ.showSnakbar('Problemas con el servicio');
          this.bShowSpinner = false;
          this.fn_cargar();
        }
      });
  }

  fn_registrarTransferencia() {

    this.servicesGServ.showModalWithParams(NominaPagoTransferenciaComponent, {
      idNominaRecibo: this.recibo.idNominaRecibo,
      nombreEmpleado: this.recibo.nombreEmpleado
    }, '460px')
    .afterClosed().subscribe({
      next: (bPagado: any) => {
        if (bPagado) {
          this.fn_cargar();
        }
      }
    });
  }

  fn_cancelar() {

    // Motivo en modal Angular, nunca window.prompt (regla del sistema).
    const bPagado = this.recibo.estatus === 'PAGADA';
    this.servicesGServ.showModalWithParams(MotivoCancelacionComponent, {
      titulo: bPagado ? 'Cancelar pago' : 'Cancelar recibo aprobado',
      mensaje: bPagado
        ? `Se cancelará el pago de "${ this.recibo.nombreEmpleado }"${ this.recibo.idEgreso ? ' y su egreso de caja ' + this.recibo.idEgreso : '' }.`
        : `Se cancelará el recibo aprobado de "${ this.recibo.nombreEmpleado }"; sus horas y comisiones quedan libres.`,
      sLabelMotivo: 'Motivo de la cancelación',
      sBotonConfirmar: 'Cancelar recibo'
    }, '520px')
    .afterClosed().subscribe({
      next: (motivo: any) => {
        if (motivo) {
          this.fn_cancelarConMotivo(motivo);
        }
      }
    });
  }

  private fn_cancelarConMotivo( motivo: string ) {

    this.bShowSpinner = true;
    this.nominaServ.CCancelarRecibo(this.recibo.idNominaRecibo, motivo)
      .subscribe({
        next: (resp2: any) => {
          this.servicesGServ.showSnakbar(resp2.message);
          this.bShowSpinner = false;
          if (resp2.status === 0) {
            this.fn_cargar();
          }
        },
        error: (ex: HttpErrorResponse) => {
          console.log(ex)
          this.servicesGServ.showSnakbar('Problemas con el servicio');
          this.bShowSpinner = false;
        }
      });
  }

  fn_eliminar() {

    this.servicesGServ.showDialog('¿Estás seguro?'
      , `Está a punto de ELIMINAR POR COMPLETO esta nómina. Esta acción no se puede deshacer.`
      , '¿Desea continuar?'
      , 'Si', 'No')
    .afterClosed().subscribe({
      next: (resp) => {
        if (resp) {
          this.bShowSpinner = true;
          this.nominaServ.CDelete(this.recibo.idNomina)
            .subscribe({
              next: (resp2: any) => {
                this.servicesGServ.showSnakbar(resp2.message);
                this.bShowSpinner = false;
                if (resp2.status === 0) {
                  this.dialogRef.close(true);
                }
              },
              error: (ex: HttpErrorResponse) => {
                console.log(ex)
                this.servicesGServ.showSnakbar('Problemas con el servicio');
                this.bShowSpinner = false;
              }
            });
        }
      }
    });
  }

  fn_close() {
    this.dialogRef.close(true);
  }

}
