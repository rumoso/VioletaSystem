import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormControl } from '@angular/forms';
import { debounceTime } from 'rxjs';
import { AuthService } from 'src/app/auth/services/auth.service';
import { ResponseGet } from 'src/app/interfaces/general.interfaces';
import { EmpleadosService } from 'src/app/protected/services/empleados.service';
import { PageTitleService } from 'src/app/protected/services/page-title.service';
import { TimecardService } from 'src/app/protected/services/timecard.service';
import { ComboPaginado } from 'src/app/protected/utils/combo-paginado';
import { fn_textoCombo } from 'src/app/protected/utils/combo-texto.util';
import { fn_tiempoDesc, fn_difTiempoDesc } from 'src/app/protected/utils/numero.util';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { fn_semanaDeFecha } from '../../personal/timecard-list/semana.util';

// Reporte de Asistencia (analisis/062): día por día, con los marcajes,
// horas, retardos/faltas/incompletos y los comentarios de RH. Los
// totales salen del mismo cálculo que la pantalla de Asistencia y la
// nómina. Solo días ya cerrados (hasta ayer). Excel con lo que se ve.

const DIAS_CORTOS = [ 'dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb' ];
const MAX_DIAS = 93;

@Component({
  selector: 'app-rep-asistencia',
  templateUrl: './rep-asistencia.component.html',
  styleUrls: ['../../estilos/vio-lista.css', './rep-asistencia.component.css']
})
export class RepAsistenciaComponent implements OnInit, OnDestroy {

  bShowSpinner: boolean = false;
  bConsultado: boolean = false;

  // Por omisión la semana en curso (sábado a viernes).
  sDesde: string = fn_semanaDeFecha(new Date()).startDate;
  sHasta: string = fn_semanaDeFecha(new Date()).endDate;

  bSoloNovedades: boolean = false;

  dias: any[] = [];
  totales: any[] = [];

  // ── Combo de empleado (regla de combos, analisis/046) ──
  empleadoSearchControl: FormControl = new FormControl('');
  private _sBusquedaEmpleado: string = '';
  readonly oCbxEmpleados = new ComboPaginado(
    ( start, limit ) => this.empleadosServ.CCbxGetEmpleadosCombo( this._sBusquedaEmpleado, start, limit )
  );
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
  readonly fn_txtEmpleado = fn_textoCombo('nombre');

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
          this._sBusquedaEmpleado = valor;
          this.oCbxEmpleados.fn_buscar(valor);
        } else {
          this.empleadosEncontrados = [];
        }
      });

  }

  ngOnInit(): void {
    this.authServ.checkSession();
    this.pageTitleServ.set('event_note', 'Reporte de Asistencia', 'Día por día, con horas, retardos, faltas y comentarios de RH');
    this.fn_buscar();
  }

  ngOnDestroy(): void {
    this.pageTitleServ.clear();
  }

  fn_elegirEmpleado( empleado: any ) {
    this.empleadoFiltro = empleado;
    this.empleadoSearchControl.setValue(empleado.nombre, { emitEvent: false });
    this.empleadosEncontrados = [];
  }

  fn_limpiarEmpleado() {
    this.empleadoFiltro = null;
    this.empleadoSearchControl.setValue('', { emitEvent: false });
  }

  get diasFiltrados(): any[] {
    if (!this.bSoloNovedades) {
      return this.dias;
    }
    return this.dias.filter(d => d.bRetardo || d.bFalta || d.bIncompleta || d.bComidaNoMarcada || (d.comentarios && d.comentarios.length > 0));
  }

  fn_buscar() {

    if (!this.sDesde || !this.sHasta) {
      this.servicesGServ.showSnakbar('Indica las fechas Desde y Hasta.');
      return;
    }
    if (this.sHasta < this.sDesde) {
      this.servicesGServ.showSnakbar('La fecha Hasta no puede ser antes de Desde.');
      return;
    }
    const iDias = Math.round((new Date(this.sHasta + 'T00:00:00').getTime() - new Date(this.sDesde + 'T00:00:00').getTime()) / 86400000) + 1;
    if (iDias > MAX_DIAS) {
      this.servicesGServ.showSnakbar(`El rango no puede pasar de ${ MAX_DIAS } días.`);
      return;
    }

    this.bShowSpinner = true;

    this.timecardServ.CGetReporteAsistencia(this.sDesde, this.sHasta, this.empleadoFiltro?.id || null)
      .subscribe({
        next: (resp: ResponseGet) => {
          this.bShowSpinner = false;
          this.bConsultado = true;
          if (resp.status !== 0) {
            this.dias = [];
            this.totales = [];
            this.servicesGServ.showSnakbar(resp.message);
            return;
          }
          this.dias = resp.data?.dias || [];
          this.totales = resp.data?.totales || [];
        },
        error: (ex: HttpErrorResponse) => {
          console.log(ex);
          this.bShowSpinner = false;
          this.servicesGServ.showSnakbar('Problemas con el servicio');
        }
      });

  }

  // ── Formato ──

  fn_fechaDesc( fecha: string ): string {
    const [ y, m, d ] = String(fecha || '').split('-').map(Number);
    if (!d) {
      return String(fecha || '');
    }
    const dia = DIAS_CORTOS[ new Date(y, m - 1, d).getDay() ];
    return `${ dia } ${ String(d).padStart(2, '0') }-${ String(m).padStart(2, '0') }-${ y }`;
  }

  // Tiempo en horas y minutos ("8 h 13 min"), nunca horas decimales.
  fn_horas( n: any ): string {
    return fn_tiempoDesc(n);
  }

  fn_diferencia( item: any ): string {
    return fn_difTiempoDesc(item.horasTrabajadas, item.horasEsperadas);
  }

  fn_claseCondicion( d: any ): string {
    if (d.bFalta) return 'ras-cond--falta';
    if (d.bIncompleta) return 'ras-cond--incompleto';
    if (d.bRetardo) return 'ras-cond--retardo';
    if (d.bComidaNoMarcada) return 'ras-cond--comida';
    if (d.bDescanso) return 'ras-cond--descanso';
    return 'ras-cond--ok';
  }

  fn_condicion( d: any ): string {
    return d.condicion || 'Completo';
  }

  fn_comentariosTexto( d: any ): string {
    return (d.comentarios || []).map((c: any) => `${ c.comentario } (${ c.autor || '—' }, ${ c.createDateDesc })`).join(' | ');
  }

  // ── Excel: exactamente lo que se ve ──

  fn_exportarDias(): void {
    const sFecha = new Date().toISOString().replace(/[:.]/g, '-');
    this.servicesGServ.exportToExcel(this.diasFiltrados.map(d => ({
      'Empleado': d.nombre,
      'Día': this.fn_fechaDesc(d.fecha),
      'Entrada': d.entrada,
      'Sale a comer': d.salidaComida,
      'Regresa de comer': d.regresoComida,
      'Sale de permiso': d.salidaPermiso,
      'Regresa de permiso': d.regresoPermiso,
      'Salida': d.salida,
      'Horas trabajadas': this.fn_horas(d.horasTrabajadas),
      'Horas esperadas': this.fn_horas(d.horasEsperadas),
      'Diferencia': this.fn_diferencia(d),
      'Condición': this.fn_condicion(d),
      'Marcaje manual (histórico)': d.bManual ? 'Sí' : '',
      'Pagado': d.bPagado ? 'Sí' : '',
      'Comentarios de RH': this.fn_comentariosTexto(d)
    })), `ReporteAsistencia_${ this.sDesde }_${ this.sHasta }_${ sFecha }.xlsx`);
  }

  fn_exportarTotales(): void {
    const sFecha = new Date().toISOString().replace(/[:.]/g, '-');
    this.servicesGServ.exportToExcel(this.totales.map(t => ({
      'Empleado': t.nombre,
      'Horas trabajadas': this.fn_horas(t.horasTrabajadas),
      'Horas esperadas': this.fn_horas(t.horasEsperadas),
      'Diferencia': this.fn_diferencia(t),
      'Retardos': t.iRetardos,
      'Faltas': t.iFaltas,
      'Incompletos': t.iIncompletas,
      'Comidas sin marcar': t.iComidasNoMarcadas || 0,
      'Comentarios de RH': t.iComentarios
    })), `ReporteAsistenciaTotales_${ this.sDesde }_${ this.sHasta }_${ sFecha }.xlsx`);
  }

}
