// Búsqueda por palabras para los filtros EN PANTALLA (analisis/061): la
// misma regla que el Back (Back/helpers/busquedaListado.js →
// fn_busquedaPalabras) sobre una lista que ya se tiene.
//
//   - Lo escrito se separa en palabras (máximo 6); cada una se busca en
//     cualquier parte y en cualquier orden. Basta UNA para aparecer.
//   - 10 puntos por palabra encontrada, +3 si está al inicio del texto o
//     de una palabra (el espacio y el guion cuentan como inicio), +5 si
//     está la frase completa tal cual.
//   - Mayúsculas y acentos no importan.
//   - Orden estable: a igual puntaje se respeta el orden original.

const MAX_PALABRAS = 6;

/** Sin acentos y en minúsculas. */
export function fn_normalizarBusqueda( s: any ): string {
  return String( s ?? '' ).normalize( 'NFD' ).replace( /[̀-ͯ]/g, '' ).toLowerCase();
}

export interface BusquedaPalabras {
  aPalabras: string[];
  sFrase: string;
  bConBusqueda: boolean;
}

/** Prepara lo que escribió el usuario (una vez por búsqueda). */
export function fn_prepararBusqueda( sTexto: any ): BusquedaPalabras {
  const aPalabras = [ ...new Set( fn_normalizarBusqueda( sTexto ).trim().split( /\s+/ ).filter( Boolean ) ) ]
    .slice( 0, MAX_PALABRAS );
  return { aPalabras, sFrase: aPalabras.join( ' ' ), bConBusqueda: aPalabras.length > 0 };
}

/** Puntaje de un texto (0 = no coincide ninguna palabra). */
export function fn_puntajePalabras( oBusq: BusquedaPalabras, sTexto: any ): number {
  if( !oBusq.bConBusqueda ) return 0;
  const t = fn_normalizarBusqueda( sTexto );
  let iPuntos = 0;
  for( const p of oBusq.aPalabras ){
    if( !t.includes( p ) ) continue;
    iPuntos += 10;
    if( t.startsWith( p ) || t.includes( ' ' + p ) || t.includes( '-' + p ) ) iPuntos += 3;
  }
  if( iPuntos > 0 && oBusq.aPalabras.length > 1 && t.includes( oBusq.sFrase ) ) iPuntos += 5;
  return iPuntos;
}

/** Ordena por puntaje (mayor primero) respetando el orden original en los empates. */
export function fn_ordenarPorPuntaje<T>( aLista: T[], fn_puntaje: ( item: T ) => number ): T[] {
  return aLista
    .map( ( item, i ) => ( { item, i, n: fn_puntaje( item ) } ) )
    .sort( ( a, b ) => ( b.n - a.n ) || ( a.i - b.i ) )
    .map( o => o.item );
}

/**
 * Filtra y ordena una lista por palabras. Sin texto regresa la lista tal
 * cual (misma referencia).
 * @param aLista   Lista ya cargada.
 * @param sTexto   Lo que escribió el usuario.
 * @param fn_texto Texto del renglón que ve el usuario (puede unir varios campos).
 */
export function fn_filtrarPorPalabras<T>( aLista: T[], sTexto: any, fn_texto: ( item: T ) => any ): T[] {
  const oBusq = fn_prepararBusqueda( sTexto );
  if( !oBusq.bConBusqueda ) return aLista;
  return ( aLista || [] )
    .map( ( item, i ) => ( { item, i, n: fn_puntajePalabras( oBusq, fn_texto( item ) ) } ) )
    .filter( o => o.n > 0 )
    .sort( ( a, b ) => ( b.n - a.n ) || ( a.i - b.i ) )
    .map( o => o.item );
}
