import { HttpErrorResponse } from '@angular/common/http';
import { Component, Inject, OnInit } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { TimecardService } from 'src/app/protected/services/timecard.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { TimecardComentarComponent } from '../timecard-comentar/timecard-comentar.component';
import { fn_minutosDesc, fn_tiempoDesc } from 'src/app/protected/utils/numero.util';
import {
  RangoSemana,
  ResumenSemanalItem,
  fn_toISODate,
  fn_diaLargoDesc,
  fn_rangoConsulta,
  fn_rangoCorto,
  fn_horasColumna,
  fn_horasColor,
  fn_chipsEstatus,
  fn_ligadaDesc
} from '../../timecard-list/semana.util';

// Detalle de una semana para un empleado (analisis/012): agrupado por
// día, con los marcajes ya emparejados en operaciones (Jornada laboral
// / Comida / Permiso especial) que devuelve getAsistenciaList (T5). El
// resumen del encabezado NO se recalcula aquí — viene tal cual del
// listado (resumenItem), para que listado y detalle nunca puedan
// mostrar números distintos de la misma semana.

// Los marcajes son intocables (analisis/062): aquí no se capturan ni se
// corrigen. Quien tiene timecard_Comentar deja comentarios de RH sobre
// el día; no cambian horas ni retardos y no se editan ni se borran.

// Vista del detalle: un renglón por día (hoja de asistencia) con una
// barra de tiempo. La barra es solo lectura de los marcajes: verde lo
// trabajado, huecos la comida y el permiso, rojo un marcaje sin pareja.
interface SegmentoBarra { izquierda: number; ancho: number; clase: string; titulo: string; }
interface MarcaEje { izquierda: number; texto: string; }

const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// Eje por default de la barra: 8:00 a 20:00. Se ensancha solo (a horas
// cerradas) si algún marcaje de la semana cae fuera.
const EJE_INICIO_DEFAULT = 8 * 60;
const EJE_FIN_DEFAULT = 20 * 60;

const GRUPO_LABEL: { [key: string]: string } = {
  'JORNADA': 'Jornada laboral',
  'COMIDA': 'Comida',
  'PERMISO': 'Permiso especial'
};

@Component({
  selector: 'app-timecard-semana-detalle',
  templateUrl: './timecard-semana-detalle.component.html',
  styleUrls: ['../../estilos/personal-modal.css', './timecard-semana-detalle.component.css']
})
export class TimecardSemanaDetalleComponent implements OnInit {

  resumenItem!: ResumenSemanalItem;
  semana!: RangoSemana;
  bPuedeComentar: boolean = false;

  bShowSpinner: boolean = false;
  huboCambios: boolean = false;

  dias: any[] = [];
  marcasEje: MarcaEje[] = [];
  private iEjeInicio: number = EJE_INICIO_DEFAULT;
  private iEjeFin: number = EJE_FIN_DEFAULT;
  hoyISO: string = fn_toISODate(new Date());

  constructor(
    private dialogRef: MatDialogRef<TimecardSemanaDetalleComponent>
    , @Inject(MAT_DIALOG_DATA) public ODataP: any

    , private servicesGServ: ServicesGService
    , private timecardServ: TimecardService
    ) { }

  ngOnInit(): void {

    this.resumenItem = this.ODataP.resumenItem;
    this.semana = this.ODataP.semana;
    // Comentar también aplica a semanas pagadas: no cambia el recibo.
    this.bPuedeComentar = !!this.ODataP.bPuedeComentar;

    this.fn_cargar();

  }

  fn_close() {
    this.dialogRef.close(this.huboCambios);
  }

  get rangoSemanaDesc(): string {
    return fn_rangoCorto(this.semana);
  }

  get horasDesc(): string {
    return fn_horasColumna(this.resumenItem);
  }

  get horasColor(): string {
    return fn_horasColor(this.resumenItem);
  }

  get chips() {
    return fn_chipsEstatus(this.resumenItem);
  }

  get pagoDesc(): string {
    if (this.resumenItem.bPagada) {
      return `${ fn_ligadaDesc(this.resumenItem) } — nómina #${ this.resumenItem.idNomina }`;
    }
    if (this.resumenItem.bEnNominaBorrador) {
      return `Incluida en la nómina #${ this.resumenItem.idNominaBorrador } (borrador)`;
    }
    return 'Pendiente de pago';
  }

  fn_cargar() {

    this.bShowSpinner = true;

    this.timecardServ.CGetAsistenciaList(this.resumenItem.idEmpleado, this.semana.startDate, this.semana.endDate)
      .subscribe({
        next: (resp: any) => {
          this.dias = resp.status === 0 ? (resp.data.dias || []) : [];
          this.fn_prepararBarras();
          this.bShowSpinner = false;
        },
        error: (ex: HttpErrorResponse) => {
          console.log(ex);
          this.servicesGServ.showSnakbar('Problemas con el servicio');
          this.bShowSpinner = false;
        }
      });

  }

  fn_diaTitulo( dia: any ): string {
    return fn_diaLargoDesc(dia.fecha);
  }

  // 'YYYY-MM-DD' → "Sáb 28 nov" (sin pasar por zona horaria).
  fn_diaCorto( dia: any ): string {
    const [ y, m, d ] = String(dia.fecha || '').split('-').map(Number);
    if (!d) {
      return String(dia.fecha || '');
    }
    return `${ DIAS_CORTOS[ new Date(y, m - 1, d).getDay() ] } ${ d } ${ MESES_CORTOS[m - 1] }`;
  }

  // ── Barra de tiempo ──

  // Minuto del día de un marcaje (misma lectura que fn_horaDesc).
  private fn_minutoDelDia( fechaHora: string | null ): number | null {
    if (!fechaHora) {
      return null;
    }
    const d = new Date(fechaHora);
    return d.getUTCHours() * 60 + d.getUTCMinutes();
  }

  private fn_pct( minuto: number ): number {
    const total = this.iEjeFin - this.iEjeInicio;
    const pct = ((minuto - this.iEjeInicio) / total) * 100;
    return Math.round(Math.min(100, Math.max(0, pct)) * 100) / 100;
  }

  // Calcula el eje de la semana y deja en cada día sus segmentos y sus
  // textos ya armados (nada de cálculos en el template).
  private fn_prepararBarras() {

    let iMin = EJE_INICIO_DEFAULT;
    let iMax = EJE_FIN_DEFAULT;

    for (const dia of this.dias) {
      for (const op of (dia.operaciones || [])) {
        for (const m of [ this.fn_minutoDelDia(op.inicio), this.fn_minutoDelDia(op.fin) ]) {
          if (m !== null) {
            iMin = Math.min(iMin, Math.floor(m / 60) * 60);
            iMax = Math.max(iMax, Math.ceil(m / 60) * 60);
          }
        }
      }
    }

    this.iEjeInicio = iMin;
    this.iEjeFin = iMax;

    // Marcas cada 2 h (cada 3 h si el eje es muy largo).
    const iPaso = (iMax - iMin) > 14 * 60 ? 180 : 120;
    this.marcasEje = [];
    for (let m = iMin; m <= iMax; m += iPaso) {
      this.marcasEje.push({ izquierda: this.fn_pct(m), texto: `${ m / 60 }:00` });
    }

    for (const dia of this.dias) {
      dia.segmentos = this.fn_segmentos(dia);
      dia.sJornada = this.fn_textoGrupo(dia, 'JORNADA');
      dia.sComida = this.fn_textoGrupo(dia, 'COMIDA');
      dia.sPermiso = this.fn_textoGrupo(dia, 'PERMISO');
      dia.bJornadaIncompleta = (dia.operaciones || []).some((op: any) => op.grupo === 'JORNADA' && (!op.inicio || !op.fin));
      dia.bManual = (dia.operaciones || []).some((op: any) => op.bManual);
    }
  }

  private fn_segmentos( dia: any ): SegmentoBarra[] {

    // La jornada va primero para que comida y permiso se pinten encima.
    const ops = [ ...(dia.operaciones || []) ].sort((a: any, b: any) =>
      (a.grupo === 'JORNADA' ? 0 : 1) - (b.grupo === 'JORNADA' ? 0 : 1));

    const segmentos: SegmentoBarra[] = [];

    for (const op of ops) {

      const ini = this.fn_minutoDelDia(op.inicio);
      const fin = this.fn_minutoDelDia(op.fin);
      const label = this.fn_operacionLabel(op.grupo);

      if (ini !== null && fin !== null) {
        const izquierda = this.fn_pct(ini);
        segmentos.push({
          izquierda,
          ancho: Math.max(0.6, Math.round((this.fn_pct(fin) - izquierda) * 100) / 100),
          clase: String(op.grupo || '').toLowerCase(),
          titulo: `${ label }: ${ this.fn_horaDesc(op.inicio) } – ${ this.fn_horaDesc(op.fin) } (${ this.fn_duracionDesc(op.duracionMinutos) })`
        });
      } else if (ini !== null || fin !== null) {
        // Marcaje sin pareja: una marca roja donde sí hubo registro.
        const m = (ini !== null ? ini : fin) as number;
        segmentos.push({
          izquierda: Math.min(98.8, this.fn_pct(m)),
          ancho: 1.2,
          clase: 'incompleta',
          titulo: `${ label }: ${ ini !== null ? this.fn_horaDesc(op.inicio) + ' – falta la salida' : 'falta la entrada – ' + this.fn_horaDesc(op.fin) }`
        });
      }
    }

    return segmentos;
  }

  // "08:59 – 18:02"; si hay varias del mismo tipo, separadas por " · ".
  private fn_textoGrupo( dia: any, grupo: string ): string {
    return (dia.operaciones || [])
      .filter((op: any) => op.grupo === grupo)
      .map((op: any) => {
        if (!op.inicio) { return `falta entrada – ${ this.fn_horaDesc(op.fin) }`; }
        if (!op.fin) { return `${ this.fn_horaDesc(op.inicio) } – falta salida`; }
        return `${ this.fn_horaDesc(op.inicio) } – ${ this.fn_horaDesc(op.fin) }`;
      })
      .join(' · ');
  }

  fn_diaEsFuturo( dia: any ): boolean {
    return dia.fecha > this.hoyISO;
  }

  fn_diaClase( dia: any ): string {
    return this.fn_diaChip(dia)?.clase || '';
  }

  fn_diaChip( dia: any ): { texto: string, clase: string } | null {
    if (this.fn_diaEsFuturo(dia)) {
      return null;
    }
    if (dia.bDescanso) {
      return { texto: 'Descanso', clase: 'descanso' };
    }
    if (dia.bIncompleta) {
      return { texto: 'Incompleto', clase: 'incompleto' };
    }
    if (dia.bFalta) {
      return { texto: 'Falta', clase: 'falta' };
    }
    if (dia.bRetardo) {
      return { texto: `Retardo ${ dia.minutosRetardo } min`, clase: 'retardo' };
    }
    return { texto: 'Completo', clase: 'completo' };
  }

  fn_operacionLabel( grupo: string ): string {
    return GRUPO_LABEL[grupo] || grupo;
  }

  fn_horaDesc( fechaHora: string | null ): string {
    if (!fechaHora) {
      return '—';
    }
    return new Date(fechaHora).toISOString().substring(11, 16);
  }

  fn_duracionDesc( minutos: number | null ): string {
    if (minutos === null || minutos === undefined) {
      return '—';
    }
    return fn_minutosDesc(minutos);
  }

  // Horas del día en tiempo, nunca decimales: "8 h 13 min / 9 h esperadas".
  fn_tiempoDesc( horas: any ): string {
    return fn_tiempoDesc(horas);
  }

  // ── Comentarios de RH (analisis/062) ──

  // createDate llega como 'YYYY-MM-DD HH:MM:SS' (hora de la tienda).
  fn_comentarioFechaDesc( createDate: string ): string {
    if (!createDate) {
      return '';
    }
    const [ f, h ] = String(createDate).split(' ');
    const [ y, m, d ] = f.split('-');
    return `${ d }-${ m }-${ y } ${ (h || '').substring(0, 5) }`;
  }

  fn_comentar( dia: any ) {

    if (!this.bPuedeComentar) {
      return;
    }

    this.servicesGServ.showModalWithParams(TimecardComentarComponent, {
      idEmpleado: this.resumenItem.idEmpleado,
      nombreEmpleado: this.resumenItem.nombre,
      fecha: dia.fecha,
      fechaDesc: fn_diaLargoDesc(dia.fecha)
    }, '520px')
    .afterClosed().subscribe({
      next: (bGuardado: any) => {
        if (bGuardado) {
          this.huboCambios = true;
          this.fn_cargar();
          this.fn_refrescarResumen();
        }
      }
    });

  }

  // Tras comentar, el encabezado de ESTE modal se vuelve a pedir (el
  // conteo de comentarios del listado cambia; horas y chips no). Antes
  // de analisis/062 esto servía para la corrección manual: debía reflejarlo — si no, se queda mostrando el
  // resumen viejo con el que se abrió hasta que se cierre y se
  // reabra. El listado detrás se refresca aparte, al cerrar (huboCambios).
  private fn_refrescarResumen() {

    // Mismo rango que el listado (solo días ya cerrados): con la semana
    // completa, los días que faltan contarían como faltas.
    const rango = fn_rangoConsulta(this.semana);
    if (!rango) {
      return;
    }

    this.timecardServ.CGetAsistenciaSemanal(rango.startDate, rango.endDate, this.resumenItem.idEmpleado)
      .subscribe({
        next: (resp: any) => {
          if (resp.status === 0 && resp.data && resp.data.length > 0) {
            this.resumenItem = resp.data[0];
          }
        },
        error: () => { /* el encabezado se queda con el valor previo, no es bloqueante */ }
      });

  }

}
