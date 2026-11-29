// Textos sin espacios sobrantes (analisis/049).
//
// Misma regla y mismas exclusiones que Back/helpers/limpiarTexto.js:
//   - fuera espacios al inicio y al final;
//   - espacios repetidos entre palabras -> uno solo (tabuladores y espacios
//     no separables cuentan como espacio);
//   - con saltos de línea: se limpia cada renglón, se respetan los saltos y
//     se quitan los renglones vacíos del inicio y del final.
// No se tocan contraseñas, tokens, descriptores faciales, imágenes ni HTML.

export const LLAVES_SIN_LIMPIAR = new Set<string>([
  'pwd', 'pwd2', 'password', 'authorizationCode',
  'token', 'id_token', 'ticket',
  'descriptor', 'descriptores', 'refDescriptor',
  'imgFoto', 'imgEvidencia', 'foto', 'fotos', 'frames', 'firmas',
  'nameHtml'
]);

const RE_ESPACIOS = /[^\S\r\n]+/g;

export function fnLimpiarTexto( sTexto: string ): string {

  if( typeof sTexto !== 'string' || sTexto.startsWith( 'data:' ) ) return sTexto;

  if( !/[\r\n]/.test( sTexto ) ){
    return sTexto.replace( RE_ESPACIOS, ' ' ).trim();
  }

  const aRenglones = sTexto
    .split( /\r\n|\r|\n/ )
    .map( ( s ) => s.replace( RE_ESPACIOS, ' ' ).trim() );

  while( aRenglones.length && aRenglones[ 0 ] === '' ) aRenglones.shift();
  while( aRenglones.length && aRenglones[ aRenglones.length - 1 ] === '' ) aRenglones.pop();

  return aRenglones.join( '\n' );
}

// Regresa una copia limpia: no modifica el objeto del formulario.
export function fnLimpiarObjeto<T>( oDato: T ): T {

  if( typeof oDato === 'string' ) return fnLimpiarTexto( oDato ) as any;

  if( Array.isArray( oDato ) ) return oDato.map( fnLimpiarObjeto ) as any;

  if( oDato && typeof oDato === 'object' && Object.getPrototypeOf( oDato ) === Object.prototype ){
    const oCopia: any = {};
    for( const [ sLlave, oValor ] of Object.entries( oDato as any ) ){
      oCopia[ sLlave ] = LLAVES_SIN_LIMPIAR.has( sLlave ) ? oValor : fnLimpiarObjeto( oValor );
    }
    return oCopia;
  }

  // Date, File, Blob, números, booleanos, null: pasan igual.
  return oDato;
}
