// Reglas de la jornada y de la comida para las pantallas de horario
// (analisis/065). Espejo de Back/helpers/jornadaLaboral.js: los topes de
// la Ley Federal del Trabajo (jornada diurna) viven aquí y allá, en
// ningún otro lugar. Todo en minutos enteros.

import { fn_minutosDesc } from './numero.util';

export const MAX_HORAS_DIA = 8;
export const MAX_HORAS_SEMANA = 48;
export const MAX_MINUTOS_COMIDA = 240;

// Comida del empleado: minutos al día (0 = no tiene) y si es tiempo
// pagado (dentro de la jornada).
export interface ComidaEmpleado {
  minutos: number;
  bEnJornada: boolean;
}

export interface DiaHorario {
  diaSemana: number;
  nombre: string;
  bTrabaja: boolean;
  horaEntrada: string;
  horaSalida: string;
  // ¿Ese día sale a comer? Sin el dato cuenta como sí.
  bComida?: boolean;
}

export interface AvisoHorario {
  tipo: 'aviso' | 'error';
  texto: string;
}

export interface ResumenHorario {
  // Por diaSemana: minutos del día ya con la comida aplicada.
  minutosPorDia: { [diaSemana: number]: number };
  minutosSemana: number;
  iDias: number;
  sTotal: string;
  avisos: AvisoHorario[];
  // Algún día tiene la salida antes o igual que la entrada: no se guarda.
  bInvalido: boolean;
}

function _fn_aMinutos( hora: string ): number {
  const [ h, m ] = String( hora || '' ).split(':');
  return ( Number(h) || 0 ) * 60 + ( Number(m) || 0 );
}

export function fn_comidaNormalizada( minutos: any, bEnJornada: any ): ComidaEmpleado {
  const n = Math.round( Number(minutos) || 0 );
  return {
    minutos: Math.min( MAX_MINUTOS_COMIDA, Math.max( 0, n ) ),
    bEnJornada: bEnJornada === true || Number(bEnJornada) === 1
  };
}

// Minutos que se esperan de un día de horario. La comida fuera de la
// jornada no es tiempo pagado: se resta. Nunca baja de 0.
export function fn_minutosEsperadosDia( horaEntrada: string, horaSalida: string, oComida: ComidaEmpleado | null ): number {
  const minutos = Math.max( 0, _fn_aMinutos(horaSalida) - _fn_aMinutos(horaEntrada) );
  if( oComida && !oComida.bEnJornada && oComida.minutos > 0 ){
    return Math.max( 0, minutos - oComida.minutos );
  }
  return minutos;
}

function _fn_lista( nombres: string[] ): string {
  if( nombres.length <= 1 ){
    return nombres.join('');
  }
  return `${ nombres.slice(0, -1).join(', ') } y ${ nombres[ nombres.length - 1 ] }`;
}

// Horas por día, total semanal y avisos de un horario. Los avisos de
// ley solo informan; el único que impide guardar es el de un día con la
// salida antes o igual que la entrada (bInvalido).
export function fn_resumenHorario( dias: DiaHorario[], oComida: ComidaEmpleado | null ): ResumenHorario {

  const minutosPorDia: { [diaSemana: number]: number } = {};
  const aInvalidos: string[] = [];
  const aLargos: string[] = [];
  let minutosSemana = 0;
  let iDias = 0;

  for( const dia of ( dias || [] ).filter( d => d.bTrabaja ) ){

    iDias++;

    if( !dia.horaEntrada || !dia.horaSalida || _fn_aMinutos(dia.horaSalida) <= _fn_aMinutos(dia.horaEntrada) ){
      minutosPorDia[ dia.diaSemana ] = 0;
      aInvalidos.push( dia.nombre );
      continue;
    }

    // La comida del empleado aplica solo los días que sale a comer.
    const minutos = fn_minutosEsperadosDia( dia.horaEntrada, dia.horaSalida, dia.bComida === false ? null : oComida );
    minutosPorDia[ dia.diaSemana ] = minutos;
    minutosSemana += minutos;

    if( minutos > MAX_HORAS_DIA * 60 ){
      aLargos.push( dia.nombre );
    }
  }

  const avisos: AvisoHorario[] = [];

  if( aInvalidos.length > 0 ){
    avisos.push({
      tipo: 'error',
      texto: `${ _fn_lista(aInvalidos) }: la salida debe ser posterior a la entrada. Así no se puede guardar el horario.`
    });
  }

  const excedente = minutosSemana - MAX_HORAS_SEMANA * 60;
  if( excedente > 0 ){
    avisos.push({
      tipo: 'aviso',
      texto: `Suma ${ fn_minutosDesc(minutosSemana) } a la semana: ${ fn_minutosDesc(excedente) } arriba del máximo de ${ MAX_HORAS_SEMANA } h de la Ley Federal del Trabajo.`
    });
  }

  if( aLargos.length > 0 ){
    avisos.push({
      tipo: 'aviso',
      texto: `${ aLargos.length === 1 ? 'Día' : 'Días' } de más de ${ MAX_HORAS_DIA } h (máximo diario de ley): ${ _fn_lista(aLargos) }.`
    });
  }

  if( iDias === 7 ){
    avisos.push({
      tipo: 'aviso',
      texto: 'Trabaja los 7 días: la ley pide al menos un día de descanso por cada seis de trabajo.'
    });
  }

  return {
    minutosPorDia,
    minutosSemana,
    iDias,
    sTotal: `${ fn_minutosDesc(minutosSemana) } en ${ iDias } día${ iDias === 1 ? '' : 's' }`,
    avisos,
    bInvalido: aInvalidos.length > 0
  };
}

export { fn_minutosDesc };
