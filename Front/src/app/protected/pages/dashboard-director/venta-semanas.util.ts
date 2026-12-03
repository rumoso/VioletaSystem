// Venta diaria partida en semanas (analisis/054).
//
// El Back regresa solo los días CON venta, del día 1 del mes a la fecha
// del panel. Aquí se recorren TODOS esos días (el que no vino entra en
// cero) y se cortan en semanas de domingo a sábado. La primera y la
// última semana solo llevan días del mes y nunca pasan de la fecha del
// panel.
//
// Función pura, sin Angular: se puede probar sola.

export interface DiaVenta {
  fecha: string;      // 'AAAA-MM-DD'
  vendido: number;
}

export interface SemanaVenta {
  iNumero: number;
  sRango: string;     // '3 al 9 nov'
  total: number;
  // Siempre 7 lugares (domingo a sábado). Un día fuera del mes o
  // posterior a la fecha del panel va en null, para que cada día de la
  // semana ocupe el mismo lugar en todas las gráficas.
  dias: ( DiaVenta | null )[];
}

const _MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// Fechas a mediodía: así la zona horaria nunca mueve el día.
const fn_fecha = ( s: string ): Date => new Date( `${ String( s ).substring( 0, 10 ) }T12:00:00` );

const fn_aaaammdd = ( d: Date ): string =>
  `${ d.getFullYear() }-${ String( d.getMonth() + 1 ).padStart( 2, '0' ) }-${ String( d.getDate() ).padStart( 2, '0' ) }`;

const fn_r = ( n: number ): number => Math.round( ( Number( n ) || 0 ) * 100 ) / 100;

// sCampo: qué se suma de cada día ('vendido' o 'ingreso', analisis/058).
// El valor queda siempre en `vendido` de cada día para que la gráfica no
// cambie de forma.
export function fn_semanasDelMes( sDesde: string, sHasta: string, aDiaria: any[], sCampo: string = 'vendido' ): SemanaVenta[] {

  if( !sDesde || !sHasta ){
    return [];
  }

  // Lo vendido por fecha, tal como vino del Back.
  const oVendido: { [fecha: string]: number } = {};
  ( aDiaria || [] ).forEach( ( d: any ) => {
    oVendido[ String( d.fecha ).substring( 0, 10 ) ] = Number( d[ sCampo ] ) || 0;
  });

  const aSemanas: SemanaVenta[] = [];
  let oSemana: SemanaVenta | null = null;
  let dPrimero: Date | null = null;
  let dUltimo: Date | null = null;

  const fn_cerrar = (): void => {
    if( !oSemana || !dPrimero || !dUltimo ){
      return;
    }
    oSemana.sRango = dPrimero.getDate() === dUltimo.getDate()
      ? `${ dPrimero.getDate() } ${ _MESES[ dPrimero.getMonth() ] }`
      : `${ dPrimero.getDate() } al ${ dUltimo.getDate() } ${ _MESES[ dUltimo.getMonth() ] }`;
    oSemana.total = fn_r( oSemana.total );
    aSemanas.push( oSemana );
  };

  const dHasta = fn_fecha( sHasta );

  for( let d = fn_fecha( sDesde ); d <= dHasta; d.setDate( d.getDate() + 1 ) ){

    // Domingo (o el primer día) abre semana.
    if( !oSemana || d.getDay() === 0 ){
      fn_cerrar();
      oSemana = { iNumero: aSemanas.length + 1, sRango: '', total: 0, dias: [ null, null, null, null, null, null, null ] };
      dPrimero = new Date( d );
    }

    const sFecha = fn_aaaammdd( d );
    const nVendido = oVendido[ sFecha ] || 0;

    oSemana.dias[ d.getDay() ] = { fecha: sFecha, vendido: nVendido };
    oSemana.total += nVendido;
    dUltimo = new Date( d );

  }

  fn_cerrar();

  return aSemanas;

}
