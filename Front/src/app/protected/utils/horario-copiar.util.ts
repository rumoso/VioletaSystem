// Copiar y pegar el horario de un día y captura rápida con Enter
// (analisis/066). Lo usan las tres
// pantallas que editan un horario semanal: Personal › Horario de sucursal,
// Datos del empleado y Configuración › Sucursal. Cada modal crea su propia
// instancia: lo copiado vive mientras el modal está abierto.
//
// Un día es { diaSemana, nombre, bTrabaja, horaEntrada, horaSalida, bComida? }.
// bComida solo se copia si la pantalla lo maneja (viene definido en el día).

export interface DiaHorarioCopiado {
  diaSemana: number;
  nombre: string;
  horaEntrada: string;
  horaSalida: string;
  bComida?: boolean;
}

export class PortapapelesHorario {

  copiado: DiaHorarioCopiado | null = null;

  // Solo se copia un día trabajado con entrada y salida capturadas.
  fn_puedeCopiar( dia: any ): boolean {
    return !!dia?.bTrabaja && !!dia.horaEntrada && !!dia.horaSalida;
  }

  fn_copiar( dia: any ): void {
    if( !this.fn_puedeCopiar( dia ) ) return;
    this.copiado = {
      diaSemana: dia.diaSemana,
      nombre: dia.nombre,
      horaEntrada: dia.horaEntrada,
      horaSalida: dia.horaSalida,
      bComida: dia.bComida === undefined ? undefined : dia.bComida !== false
    };
  }

  fn_esOrigen( dia: any ): boolean {
    return !!this.copiado && this.copiado.diaSemana === dia?.diaSemana;
  }

  // Pegar deja el día como trabajado con las horas copiadas.
  fn_pegar( dia: any ): void {
    if( !this.copiado || !dia ) return;
    fn_aplicarHorario( dia, this.copiado );
  }

  get sTooltipPegar(): string {
    return this.copiado
      ? `Pegar horario de ${ this.copiado.nombre } (${ this.copiado.horaEntrada }–${ this.copiado.horaSalida })`
      : 'Copia primero el horario de un día';
  }

}

// El lunes es el primer día de la lista (diaSemana 1).
export const fn_puedeCopiarLunes = ( dias: any[] ): boolean => {
  const lunes = dias.find( d => d.diaSemana === 1 );
  return !!lunes?.bTrabaja && !!lunes.horaEntrada && !!lunes.horaSalida;
};

// Pasa el horario del lunes a los demás días marcados como trabajados;
// los de descanso no se tocan.
export const fn_copiarLunesASemana = ( dias: any[] ): void => {
  if( !fn_puedeCopiarLunes( dias ) ) return;
  const lunes = dias.find( d => d.diaSemana === 1 );
  dias
    .filter( d => d.bTrabaja && d.diaSemana !== 1 )
    .forEach( d => fn_aplicarHorario( d, lunes ) );
};

const fn_aplicarHorario = ( dia: any, origen: { horaEntrada: string; horaSalida: string; bComida?: boolean } ): void => {
  dia.bTrabaja = true;
  dia.horaEntrada = origen.horaEntrada;
  dia.horaSalida = origen.horaSalida;
  if( origen.bComida !== undefined && dia.bComida !== undefined ) {
    dia.bComida = origen.bComida !== false;
  }
};

// ---- Captura rápida (analisis/066) ----
// Las horas se ven también en los días de descanso (vacías): al capturar
// entrada y salida, el día queda como laboral. Enter pasa de la entrada a
// la salida y de la salida a la entrada del día siguiente. Los inputs de
// hora llevan el atributo data-hora y su contenedor data-horario.

export const HORA_ENTRADA_DEFAULT = '09:00';
export const HORA_SALIDA_DEFAULT = '18:00';

// Marcar el día a mano: si no tiene horas se proponen 09:00–18:00.
export const fn_marcarDia = ( dia: any, bTrabaja: boolean ): void => {
  dia.bTrabaja = bTrabaja;
  if( bTrabaja ) {
    dia.horaEntrada = dia.horaEntrada || HORA_ENTRADA_DEFAULT;
    dia.horaSalida = dia.horaSalida || HORA_SALIDA_DEFAULT;
  }
};

// Al capturar una hora: con entrada y salida, un día de descanso pasa a
// laboral. El input de hora solo entrega valor cuando está completo.
export const fn_capturarHora = ( dia: any, sCampo: 'horaEntrada' | 'horaSalida', sValor: string ): void => {
  dia[ sCampo ] = sValor || '';
  if( !dia.bTrabaja && dia.horaEntrada && dia.horaSalida ) {
    dia.bTrabaja = true;
  }
};

// Enter en una hora: enfoca la siguiente hora habilitada de la lista.
export const fn_enterHora = ( event: Event ): void => {
  event.preventDefault();
  const input = event.target as HTMLInputElement;
  const contenedor = input?.closest( '[data-horario]' );
  if( !contenedor ) return;
  const inputs = Array.from( contenedor.querySelectorAll<HTMLInputElement>( 'input[data-hora]:not([disabled])' ) );
  const siguiente = inputs[ inputs.indexOf( input ) + 1 ];
  if( siguiente ) {
    siguiente.focus();
  } else {
    input.blur();
  }
};
