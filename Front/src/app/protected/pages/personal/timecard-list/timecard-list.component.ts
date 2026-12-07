import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormControl } from '@angular/forms';
import { debounceTime } from 'rxjs';
import { AuthService } from 'src/app/auth/services/auth.service';
import { ResponseGet } from 'src/app/interfaces/general.interfaces';
import { EmpleadosService } from 'src/app/protected/services/empleados.service';
import { TimecardService } from 'src/app/protected/services/timecard.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { PageTitleService } from 'src/app/protected/services/page-title.service';
import { HorarioSucursalComponent } from '../mdl/horario-sucursal/horario-sucursal.component';
import { TimecardSemanaDetalleComponent } from '../mdl/timecard-semana-detalle/timecard-semana-detalle.component';
import {
  RangoSemana,
  ResumenSemanalItem,
  fn_semanaDeFecha,
  fn_rangoConsulta,
  fn_rangoCorto,
  fn_horasColumna,
  fn_horasColor,
  fn_barraCumplimiento,
  BarraCumplimiento,
  fn_chipsEstatus,
  fn_ligadaDesc
} from './semana.util';
import { VistaLista } from 'src/app/protected/utils/vista-lista';
import { ComboPaginado } from 'src/app/protected/utils/combo-paginado';
import { fn_textoCombo } from '../../../utils/combo-texto.util';

// Reporte de asistencia agrupado por semana (analisis/012): reemplaza
// el flujo anterior de "primero elige un empleado" — abre en la semana
// actual con todos los empleados, y el filtro de empleado queda como
// opcional. El detalle día por día vive en TimecardSemanaDetalleComponent.

@Component({
  selector: 'app-timecard-list',
  templateUrl: './timecard-list.component.html',
  styleUrls: ['../../estilos/vio-lista.css', '../estilos/personal-lista.css', './timecard-list.component.css']
})
export class TimecardListComponent implements OnInit, OnDestroy {

  oVista = new VistaLista( 'timecardList' );

  bShowSpinner: boolean = false;

  empleadoSearchControl: FormControl = new FormControl('');
  // Combo de empleados con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046). Todos los empleados (vigentes primero).
  private _sBusquedaEmpleado: string = '';
  readonly oCbxEmpleados = new ComboPaginado(
    ( start, limit ) => this.empleadosServ.CCbxGetEmpleadosCombo( this._sBusquedaEmpleado, start, limit )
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
  get bBuscandoEmpleados(): boolean {
    return this.oCbxEmpleados.bCargando;
  }
  empleadoFiltro: any = null;

  bSoloNovedades: boolean = false;

  semanaSeleccionada: RangoSemana = fn_semanaDeFecha(new Date());
  bSemanaRecienIniciada: boolean = false;

  resumen: ResumenSemanalItem[] = [];

  constructor(
    private authServ: AuthService
    , private servicesGServ: ServicesGService
    , private timecardServ: TimecardService
    , private empleadosServ: EmpleadosService
    , private pageTitleServ: PageTitleService
    ) {

      this.empleadoSearchControl.valueChanges
        .pipe(debounceTime(500))
        .subscribe((valor: any) => {
          if (typeof valor === 'string' && valor.trim().length > 0) {
            this.fn_buscarEmpleados(valor);
          } else {
            this.empleadosEncontrados = [];
          }
        });

    }

  ngOnInit(): void {
    this.authServ.checkSession();
    this.pageTitleServ.set('schedule', 'Asistencia (TimeCard)', 'Horas trabajadas, retardos y faltas por empleado');
    this.fn_cargar();
  }

  ngOnDestroy(): void {
    this.pageTitleServ.clear();
  }

  // Los marcajes no se capturan ni se corrigen a mano (analisis/062):
  // quien tiene timecard_Comentar abre el detalle y deja comentarios.
  get bPuedeComentar(): boolean {
    return this.authServ.hasPermissionAction('timecard_Comentar');
  }

  get bPuedeAdministrarHorarios(): boolean {
    return this.authServ.hasPermissionAction('timecard_AdministrarHorarios');
  }

  get resumenFiltrado(): ResumenSemanalItem[] {
    if (!this.bSoloNovedades) {
      return this.resumen;
    }
    return this.resumen.filter(item => item.iFaltas > 0 || item.iRetardos > 0 || item.iIncompletas > 0 || ( item.iComidasNoMarcadas || 0 ) > 0 || item.bSinHorario);
  }

  get rangoSemanaDesc(): string {
    return fn_rangoCorto(this.semanaSeleccionada);
  }

  fn_abrirHorarioSucursal() {
    this.servicesGServ.showModalWithParams(HorarioSucursalComponent, {}, '480px');
  }

  fn_seleccionarSemana( semana: RangoSemana ) {
    this.semanaSeleccionada = semana;
    this.fn_cargar();
  }

  private fn_buscarEmpleados( search: string ) {
    this._sBusquedaEmpleado = search;
    this.oCbxEmpleados.fn_buscar( search );
  }

  readonly fn_txtEmpleado = fn_textoCombo('nombre');

  fn_elegirEmpleado( empleado: any ) {
    this.empleadoFiltro = empleado;
    this.empleadoSearchControl.setValue(empleado.nombre, { emitEvent: false });
    this.empleadosEncontrados = [];
    this.fn_cargar();
  }

  fn_limpiarEmpleado() {
    this.empleadoFiltro = null;
    this.empleadoSearchControl.setValue('', { emitEvent: false });
    this.fn_cargar();
  }

  fn_cargar() {

    const rango = fn_rangoConsulta(this.semanaSeleccionada);

    if (!rango) {
      // Semana futura (no seleccionable desde el timeline) o recién
      // iniciada (hoy es sábado, todavía no hay ningún día cerrado).
      this.bSemanaRecienIniciada = true;
      this.resumen = [];
      return;
    }

    this.bSemanaRecienIniciada = false;
    this.bShowSpinner = true;

    this.timecardServ.CGetAsistenciaSemanal(rango.startDate, rango.endDate, this.empleadoFiltro?.id || null)
      .subscribe({
        next: (resp: ResponseGet) => {
          this.resumen = resp.status === 0 ? (resp.data || []) : [];
          this.bShowSpinner = false;
        },
        error: (ex: HttpErrorResponse) => {
          console.log(ex);
          this.servicesGServ.showSnakbar('Problemas con el servicio');
          this.bShowSpinner = false;
        }
      });

  }

  fn_horasColumna( item: ResumenSemanalItem ): string {
    return fn_horasColumna(item);
  }

  fn_horasColor( item: ResumenSemanalItem ): string {
    return fn_horasColor(item);
  }

  // Barra de cumplimiento: se calcula una vez por renglón y se guarda en
  // el propio item (el template la pide varias veces).
  fn_barra( item: any ): BarraCumplimiento {
    if (!item._barra || item._barraEsp !== item.horasEsperadas || item._barraTrab !== item.horasTrabajadas) {
      item._barra = fn_barraCumplimiento(item);
      item._barraEsp = item.horasEsperadas;
      item._barraTrab = item.horasTrabajadas;
    }
    return item._barra;
  }

  fn_chips( item: ResumenSemanalItem ) {
    return fn_chipsEstatus(item);
  }

  fn_pagoDesc( item: ResumenSemanalItem ): string {
    if (item.bPagada) {
      return `${ fn_ligadaDesc(item) } (nómina #${ item.idNomina })`;
    }
    if (item.bEnNominaBorrador) {
      return `En nómina #${ item.idNominaBorrador } (borrador)`;
    }
    return 'Pendiente';
  }

  // Color del estado de pago: pagada verde, en nómina borrador morado,
  // pendiente ámbar.
  fn_pagoClase( item: ResumenSemanalItem ): string {
    if (item.bPagada) { return 'pagada'; }
    if (item.bEnNominaBorrador) { return 'borrador'; }
    return 'pendiente';
  }

  fn_pagoIcono( item: ResumenSemanalItem ): string {
    if (item.bPagada) { return 'check_circle'; }
    if (item.bEnNominaBorrador) { return 'edit_note'; }
    return 'schedule';
  }

  // Iniciales para el avatar: "CASTRO VAZQUEZ, GABRIEL MARTIN" → "GC";
  // sin coma ("CINDY PEREZ ZAMORA") → primeras letras de las dos
  // primeras palabras ("CP").
  fn_iniciales( nombre: string ): string {
    const sNombre = String(nombre || '').trim();
    if (sNombre.includes(',')) {
      const [ apellidos, nombres ] = sNombre.split(',').map(t => t.trim());
      return ((nombres || '').charAt(0) + (apellidos || '').charAt(0)).toUpperCase() || '?';
    }
    const palabras = sNombre.split(/[\s-]+/).filter(p => /^[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(p));
    return ((palabras[0] || '?').charAt(0) + (palabras[1] || '').charAt(0)).toUpperCase();
  }

  fn_verDetalle( item: ResumenSemanalItem ) {
    this.fn_abrirDetalle(item, this.bPuedeComentar);
  }

  fn_comentariosDesc( item: ResumenSemanalItem ): string {
    const n = item.iComentarios || 0;
    return n === 1 ? '1 comentario de RH en la semana' : `${ n } comentarios de RH en la semana`;
  }

  private fn_abrirDetalle( item: ResumenSemanalItem, bPuedeComentar: boolean ) {

    // Ancho moderado y casi todo el alto de la pantalla: los días se
    // acomodan en rejilla y van bajando de renglón conforme se angosta.
    this.servicesGServ.showModalWithParamsv2(TimecardSemanaDetalleComponent, {
      resumenItem: item,
      semana: this.semanaSeleccionada,
      bPuedeComentar
    }, { width: '100vw', height: '100vh', maxWidth: '100vw', panelClass: 'full-screen-modal', autoFocus: false })
    .afterClosed().subscribe({
      next: (huboCambios: any) => {
        if (huboCambios) {
          this.fn_cargar();
        }
      }
    });

  }

}
