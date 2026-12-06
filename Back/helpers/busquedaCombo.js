// Búsqueda estándar de los COMBOS (autocompletes) del sistema.
//
// Reglas (ver .github/copilot-instructions.md, sección "Combos"):
//   1. Lo escrito se separa en palabras; cada una se busca en cualquier
//      parte del texto del renglón y en cualquier orden.
//   2. Basta con que coincida UNA palabra para aparecer, pero sale
//      primero el que coincide con MÁS palabras.
//   3. A igual número de palabras, pesa más:
//        - la frase completa tal cual se escribió (palabras juntas y en orden),
//        - la palabra al inicio de una palabra del texto ("more" en MORENO)
//          sobre la palabra a media palabra ("ren" en MORENO).
//   4. El empate lo decide el orden propio del combo (sOrdenEmpate).
//   5. Mayúsculas y acentos no importan (colación *_general_ci de la BD).
//
// Uso (consulta directa, sin SP):
//   const oBusq = fn_busquedaCombo( "CONCAT(C.lastName,' ',C.name)", search );
//   SELECT ... , ${ oBusq.sScore } AS score
//   WHERE ... AND ${ oBusq.sWhere }
//   ORDER BY ${ oBusq.sOrderBy }, C.idCustomer DESC
//   LIMIT :start, :limit
//   replacements: { ...oBusq.oReplacements, ... }

const MAX_PALABRAS = 6;

// % y _ son comodines de LIKE: lo que escribe el usuario se busca literal.
const fn_escaparLike = ( s ) => String( s ).replace( /[\\%_]/g, ( c ) => '\\' + c );

/**
 * @param {string} sExpr   Expresión SQL con el texto del renglón (el mismo que ve el usuario).
 * @param {string} search  Lo que escribió el usuario.
 * @returns {{ sWhere: string, sScore: string, sOrderBy: string, oReplacements: object, bConBusqueda: boolean }}
 */
// Lo escrito separado en palabras: sin repetir, en minúsculas, máximo
// MAX_PALABRAS. La usa también Back/helpers/busquedaListado.js.
const fn_separarPalabras = ( search ) => {
    const sTexto = String( search || '' ).trim().replace( /\s+/g, ' ' );
    return [ ...new Set( sTexto.toLowerCase().split( ' ' ).filter( Boolean ) ) ]
        .slice( 0, MAX_PALABRAS );
};

const fn_busquedaCombo = ( sExpr, search ) => {

    const aPalabras = fn_separarPalabras( search );

    if( aPalabras.length === 0 ){
        return {
            sWhere: '1 = 1',
            sScore: '0',
            // NULL y no 0: "ORDER BY 0" se lee como número de columna.
            sOrderBy: 'NULL',
            oReplacements: {},
            bConBusqueda: false
        };
    }

    const oReplacements = {};
    const aCoincide = [];
    const aPuntos = [];

    aPalabras.forEach( ( sPalabra, i ) => {
        const sEsc = fn_escaparLike( sPalabra );
        oReplacements[ `bq_en_${ i }` ]  = `%${ sEsc }%`;     // en cualquier parte
        oReplacements[ `bq_ini_${ i }` ] = `${ sEsc }%`;      // al inicio del texto
        oReplacements[ `bq_pal_${ i }` ] = `% ${ sEsc }%`;    // al inicio de otra palabra

        aCoincide.push( `${ sExpr } LIKE :bq_en_${ i }` );

        // 10 por palabra encontrada (lo que más pesa) + 3 si está al inicio
        // de una palabra del texto.
        aPuntos.push(
            `( CASE WHEN ${ sExpr } LIKE :bq_en_${ i } THEN 10 ELSE 0 END`
            + ` + CASE WHEN ${ sExpr } LIKE :bq_ini_${ i } OR ${ sExpr } LIKE :bq_pal_${ i } THEN 3 ELSE 0 END )`
        );
    });

    // Frase completa tal cual (solo aplica con dos o más palabras).
    if( aPalabras.length > 1 ){
        oReplacements.bq_frase = `%${ fn_escaparLike( aPalabras.join( ' ' ) ) }%`;
        aPuntos.push( `CASE WHEN ${ sExpr } LIKE :bq_frase THEN 5 ELSE 0 END` );
    }

    const sScore = `( ${ aPuntos.join( ' + ' ) } )`;

    return {
        sWhere: `( ${ aCoincide.join( ' OR ' ) } )`,
        sScore,
        sOrderBy: `${ sScore } DESC`,
        oReplacements,
        bConBusqueda: true
    };
};

// Búsqueda SIMPLE para catálogos de una sola palabra o frase corta
// (grupos, familias, calidad, tipos de venta…): el texto tal cual, en
// cualquier parte; el orden es el propio del combo. Ahí "palabra por
// palabra" no aporta nada.
const fn_busquedaSimple = ( sExpr, search ) => {
    const sTexto = String( search || '' ).trim();
    if( !sTexto ){
        return { sWhere: '1 = 1', sScore: '0', sOrderBy: 'NULL', oReplacements: {}, bConBusqueda: false };
    }
    return {
        sWhere: `${ sExpr } LIKE :bq_simple`,
        sScore: '0',
        sOrderBy: 'NULL',
        oReplacements: { bq_simple: `%${ fn_escaparLike( sTexto ) }%` },
        bConBusqueda: true
    };
};

// start/limit de un combo paginado: start >= 0, limit entre 1 y 50 (el
// Front pide de 10 en 10 y topa en 100 resultados).
const fn_paginaCombo = ( start, limit, iDefault = 5 ) => ({
    start: Math.max( 0, parseInt( start, 10 ) || 0 ),
    limit: Math.min( 50, Math.max( 1, parseInt( limit, 10 ) || iDefault ) )
});

/**
 * Ejecuta la consulta de un combo: la página pedida y, en la primera
 * página de un combo paginado, el TOTAL de registros que cumplen la
 * búsqueda (el desplegable muestra "Pág. 2 de 124 · 20 de 1,234").
 *
 * @param {object} o
 * @param {string} o.sSelect      Columnas, sin la palabra SELECT.
 * @param {string} o.sFrom        FROM y JOINs, sin la palabra FROM.
 * @param {string} [o.sWhere]     Filtro propio del combo (sin la búsqueda).
 * @param {string} o.sTexto       Expresión con el texto que ve el usuario.
 * @param {string} o.sDesempate   ORDER BY de desempate (ej. 'C.idCustomer DESC').
 * @param {boolean} [o.bPorPalabras] true: búsqueda por palabras con relevancia;
 *                                   false: búsqueda simple (catálogos de una frase).
 * @param {object} o.body         req.body (search, start, limit).
 * @param {number} [o.iDefault]   Tope cuando no se pide página (compatibilidad).
 * @param {object} [o.replacements] Parámetros del filtro propio.
 * @returns {Promise<{ aRows: any[], iTotal: number|null }>}
 */
const fn_ejecutarCombo = async ({
    sSelect, sFrom, sWhere = '1 = 1', sTexto, sDesempate,
    bPorPalabras = true, body = {}, iDefault = 5, replacements = {}
}) => {

    // Se requiere aquí para no cargar la conexión al solo importar las
    // funciones de arriba.
    const { dbConnection } = require('../database/config');

    const { search = '', start, limit } = body || {};
    const bPaginado = limit !== undefined && limit !== null && limit !== '';
    const oPagina = fn_paginaCombo( start, limit, iDefault );
    const oBusq = bPorPalabras ? fn_busquedaCombo( sTexto, search ) : fn_busquedaSimple( sTexto, search );

    const sWhereTodo = `( ${ sWhere } ) AND ${ oBusq.sWhere }`;
    const oRepl = { ...replacements, ...oBusq.oReplacements };

    const aRows = await dbConnection.query(
        `SELECT ${ sSelect }
         FROM ${ sFrom }
         WHERE ${ sWhereTodo }
         ORDER BY ${ oBusq.sOrderBy }, ${ sDesempate }
         LIMIT :start, :limit`,
        { replacements: { ...oRepl, ...oPagina }, type: dbConnection.QueryTypes.SELECT }
    );

    let iTotal = null;
    if( bPaginado && oPagina.start === 0 ){
        // Si la primera página no se llenó, ese es el total: no hace
        // falta contar.
        if( aRows.length < oPagina.limit ){
            iTotal = aRows.length;
        }else{
            const [ oCuenta ] = await dbConnection.query(
                `SELECT COUNT(*) AS iTotal FROM ${ sFrom } WHERE ${ sWhereTodo }`,
                { replacements: oRepl, type: dbConnection.QueryTypes.SELECT }
            );
            iTotal = Number( oCuenta?.iTotal ) || 0;
        }
    }

    return { aRows, iTotal };
};

/**
 * Endpoint completo de un combo: ejecuta fn_ejecutarCombo con req.body y
 * responde con el formato de siempre más el total:
 *   con datos  → { status: 0, message, data, total }
 *   sin datos  → { status: iStatusVacio, message, data: null, total }
 *   error      → { status: iStatusError, message, data: error.message }
 * iStatusVacio / iStatusError / bHttp500 conservan lo que respondía cada
 * endpoint antes (las pantallas revisan esos códigos).
 *
 * @param {object} req
 * @param {object} res
 * @param {object} oConsulta  Lo mismo que fn_ejecutarCombo, sin body.
 * @param {{ iStatusVacio?: number, iStatusError?: number, bHttp500?: boolean }} [oRespuesta]
 */
const fn_responderCombo = async ( req, res, oConsulta, { iStatusVacio = 3, iStatusError = 2, bHttp500 = false } = {} ) => {
    try {
        const { aRows, iTotal } = await fn_ejecutarCombo({ ...oConsulta, body: req.body });
        if( aRows.length === 0 ){
            return res.json({ status: iStatusVacio, message: 'No se encontró información.', data: null, total: iTotal });
        }
        return res.json({ status: 0, message: 'Ejecutado correctamente.', data: aRows, total: iTotal });
    } catch( error ) {
        return ( bHttp500 ? res.status( 500 ) : res ).json({
            status: iStatusError,
            message: 'Sucedió un error inesperado',
            data: error.message
        });
    }
};

module.exports = {
    MAX_PALABRAS,
    fn_escaparLike,
    fn_separarPalabras,
    fn_busquedaCombo,
    fn_busquedaSimple,
    fn_paginaCombo,
    fn_ejecutarCombo,
    fn_responderCombo
};
