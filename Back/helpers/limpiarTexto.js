// Textos sin espacios sobrantes (analisis/049).
//
// Regla única para todo texto que llega al Back:
//   - fuera espacios al inicio y al final;
//   - espacios repetidos entre palabras -> uno solo (tabuladores y espacios
//     no separables cuentan como espacio);
//   - con saltos de línea: se limpia cada renglón, se respetan los saltos y
//     se quitan los renglones vacíos del inicio y del final.
// No cambia mayúsculas, minúsculas ni acentos.
//
// No se tocan contraseñas, tokens, descriptores faciales, imágenes ni HTML:
// sus llaves van en LLAVES_SIN_LIMPIAR (en cualquier nivel del objeto), y
// todo texto que empiece con `data:` (imagen en base64) pasa igual.
// La misma regla vive en Front/src/app/protected/helpers/limpiar-texto.ts.

const LLAVES_SIN_LIMPIAR = new Set([
    'pwd', 'pwd2', 'password', 'authorizationCode',
    'token', 'id_token', 'ticket',
    'descriptor', 'descriptores', 'refDescriptor',
    'imgFoto', 'imgEvidencia', 'foto', 'fotos', 'frames', 'firmas',
    'nameHtml'
]);

// Espacio "horizontal": espacio, tabulador, no separable y demás espacios
// Unicode, sin incluir los saltos de línea.
const RE_ESPACIOS = /[^\S\r\n]+/g;

const fn_limpiarTexto = ( sTexto ) => {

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
};

const fn_limpiarObjeto = ( oDato ) => {

    if( typeof oDato === 'string' ) return fn_limpiarTexto( oDato );

    if( Array.isArray( oDato ) ) return oDato.map( fn_limpiarObjeto );

    if( oDato && typeof oDato === 'object' && !( oDato instanceof Date ) && !Buffer.isBuffer( oDato ) ){
        for( const sLlave of Object.keys( oDato ) ){
            if( LLAVES_SIN_LIMPIAR.has( sLlave ) ) continue;
            oDato[ sLlave ] = fn_limpiarObjeto( oDato[ sLlave ] );
        }
    }

    return oDato;
};

module.exports = { fn_limpiarTexto, fn_limpiarObjeto, LLAVES_SIN_LIMPIAR };
