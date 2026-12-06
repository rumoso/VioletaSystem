// Búsqueda estándar de los LISTADOS (pantallas con tabla y filtros).
// analisis/061. Regla en .github/copilot-instructions.md, sección "Listados".
//
// Dos tipos de filtro de texto:
//
//   1. CÓDIGOS (código de barras, folios, pagos, cortes, entradas):
//      fn_busquedaCodigo. Por contenido: "11252" trae 11252, 778911252,
//      LLOOI-11252 y 112520. Orden: idéntico → empieza con → contiene;
//      a igual nivel, el código más corto.
//
//   2. TEXTOS (nombres, descripciones): fn_busquedaPalabras. La regla de
//      los combos (busquedaCombo.js):
//        - lo escrito se separa en palabras (máx. 6) y cada una se busca
//          en cualquier parte y en cualquier orden; basta UNA para aparecer;
//        - 10 puntos por palabra encontrada, +3 si está al inicio del
//          texto o de una palabra (el espacio Y el guion cuentan como
//          inicio: CADENA en "ORO-CADENA" vale como al inicio), +5 la
//          frase completa tal cual.
//
// En ambos: mayúsculas y acentos no importan (colación *_general_ci de las
// tablas) y %, _ y \ escritos por el usuario se buscan literales.
//
// Cada filtro lleva un PREFIJO propio para sus parámetros: así dos filtros
// (Código y Nombre) conviven en la misma consulta.
//
// Uso (consulta directa, sin SP):
//   const oCod = fn_busquedaCodigo( 'P.barCode', barCode, 'bqCod' );
//   const oNom = fn_busquedaPalabras( "CONCAT(UPPER(G.name),'-',P.name)", name, 'bqNom' );
//   const { sWhere, oReplacements } = fn_combinarBusquedas([ oCod, oNom ]);
//   WHERE ...filtros propios... AND ${ sWhere }
//   ORDER BY ${ fn_ordenListado([ oCod, oNom ], 'P.idProduct DESC') }
//   El COUNT(*) usa el MISMO WHERE y se calcula en todas las páginas.
//
// Sin texto en ningún filtro, sWhere es "1 = 1" y el orden es SOLO el
// orden propio: el listado sale exactamente como antes.

const { fn_escaparLike, fn_separarPalabras } = require('./busquedaCombo');

const fn_sinBusqueda = () => ({
    sWhere: '1 = 1',
    sScore: '0',
    oReplacements: {},
    bConBusqueda: false
});

// Prefijo de parámetros: solo letras, números y guion bajo.
const fn_prefijo = ( sPrefijo ) => {
    const s = String( sPrefijo || 'bq' );
    if( !/^[A-Za-z][A-Za-z0-9_]*$/.test( s ) ){
        throw new Error( `Prefijo de búsqueda inválido: ${ s }` );
    }
    return s;
};

/**
 * Filtro de TEXTO por palabras con relevancia.
 * @param {string} sExpr    Expresión SQL con el texto que ve el usuario
 *                          (puede unir varios campos con CONCAT_WS).
 * @param {string} sTexto   Lo que escribió el usuario.
 * @param {string} sPrefijo Prefijo de los parámetros (único por filtro).
 * @returns {{ sWhere: string, sScore: string, oReplacements: object, bConBusqueda: boolean }}
 */
const fn_busquedaPalabras = ( sExpr, sTexto, sPrefijo = 'bqPal' ) => {

    const p = fn_prefijo( sPrefijo );
    const aPalabras = fn_separarPalabras( sTexto );
    if( aPalabras.length === 0 ) return fn_sinBusqueda();

    const oReplacements = {};
    const aCoincide = [];
    const aPuntos = [];

    aPalabras.forEach( ( sPalabra, i ) => {
        const sEsc = fn_escaparLike( sPalabra );
        oReplacements[ `${ p }_en_${ i }` ]  = `%${ sEsc }%`;    // en cualquier parte
        oReplacements[ `${ p }_ini_${ i }` ] = `${ sEsc }%`;     // al inicio del texto
        oReplacements[ `${ p }_esp_${ i }` ] = `% ${ sEsc }%`;   // tras un espacio
        oReplacements[ `${ p }_gui_${ i }` ] = `%-${ sEsc }%`;   // tras un guion

        aCoincide.push( `${ sExpr } LIKE :${ p }_en_${ i }` );

        aPuntos.push(
            `( CASE WHEN ${ sExpr } LIKE :${ p }_en_${ i } THEN 10 ELSE 0 END`
            + ` + CASE WHEN ${ sExpr } LIKE :${ p }_ini_${ i }`
            + ` OR ${ sExpr } LIKE :${ p }_esp_${ i }`
            + ` OR ${ sExpr } LIKE :${ p }_gui_${ i } THEN 3 ELSE 0 END )`
        );
    });

    // Frase completa tal cual (solo con dos o más palabras).
    if( aPalabras.length > 1 ){
        oReplacements[ `${ p }_frase` ] = `%${ fn_escaparLike( aPalabras.join( ' ' ) ) }%`;
        aPuntos.push( `CASE WHEN ${ sExpr } LIKE :${ p }_frase THEN 5 ELSE 0 END` );
    }

    return {
        sWhere: `( ${ aCoincide.join( ' OR ' ) } )`,
        sScore: `( ${ aPuntos.join( ' + ' ) } )`,
        oReplacements,
        bConBusqueda: true
    };
};

/**
 * Filtro de CÓDIGO por contenido.
 * Puntaje: 30 idéntico, 20 empieza con, 10 lo contiene (0 si no); menos
 * CHAR_LENGTH/1000 para que, a igual nivel, salga primero el más corto
 * sin pesar más que un nivel ni que una palabra de otro filtro.
 * Para columnas numéricas (folios int) pasar `CAST(col AS CHAR)`.
 * @param {string} sExpr    Expresión SQL del código.
 * @param {string} sTexto   Lo que escribió el usuario.
 * @param {string} sPrefijo Prefijo de los parámetros (único por filtro).
 */
const fn_busquedaCodigo = ( sExpr, sTexto, sPrefijo = 'bqCod' ) => {

    const p = fn_prefijo( sPrefijo );
    const s = String( sTexto ?? '' ).trim();
    if( !s ) return fn_sinBusqueda();

    const sEsc = fn_escaparLike( s );
    const oReplacements = {
        [ `${ p }_igual` ]: s,
        [ `${ p }_ini` ]: `${ sEsc }%`,
        [ `${ p }_en` ]: `%${ sEsc }%`
    };

    // 0 si no lo contiene: así sirve también cuando el filtro se combina
    // con OR (Usuarios: nombre por palabras O usuario por contenido).
    const sLargo = `LEAST( IFNULL( CHAR_LENGTH( ${ sExpr } ), 0 ), 999 ) / 1000`;
    const sScore = `( CASE WHEN ${ sExpr } = :${ p }_igual THEN 30 - ${ sLargo }`
        + ` WHEN ${ sExpr } LIKE :${ p }_ini THEN 20 - ${ sLargo }`
        + ` WHEN ${ sExpr } LIKE :${ p }_en THEN 10 - ${ sLargo } ELSE 0 END )`;

    return {
        sWhere: `( ${ sExpr } LIKE :${ p }_en )`,
        sScore,
        oReplacements,
        bConBusqueda: true
    };
};

/**
 * WHERE y parámetros de varias búsquedas: el renglón cumple TODAS (la
 * regla de "basta una palabra" aplica dentro de cada filtro).
 */
const fn_combinarBusquedas = ( aBusquedas = [] ) => {
    const aCon = aBusquedas.filter( o => o && o.bConBusqueda );
    return {
        sWhere: aCon.length ? aCon.map( o => o.sWhere ).join( ' AND ' ) : '1 = 1',
        oReplacements: Object.assign( {}, ...aBusquedas.map( o => ( o && o.oReplacements ) || {} ) ),
        bConBusqueda: aCon.length > 0
    };
};

/**
 * ORDER BY de un listado: la suma de las relevancias de los filtros con
 * texto y después el orden propio. Sin texto en ninguno, SOLO el orden
 * propio (el listado sale como antes).
 * @param {Array} aBusquedas   Resultados de fn_busquedaPalabras / fn_busquedaCodigo.
 * @param {string} sOrdenPropio ORDER BY de siempre (sin la palabra ORDER BY).
 */
const fn_ordenListado = ( aBusquedas = [], sOrdenPropio = '' ) => {
    const aCon = aBusquedas.filter( o => o && o.bConBusqueda );
    const aOrden = [];
    if( aCon.length ) aOrden.push( `( ${ aCon.map( o => o.sScore ).join( ' + ' ) } ) DESC` );
    if( sOrdenPropio ) aOrden.push( sOrdenPropio );
    return aOrden.join( ', ' );
};

// start / limiter como enteros (el middleware limite-listados ya los topa;
// aquí solo se asegura que el LIMIT reciba números).
const fn_paginaListado = ( start, limiter, iDefault = 10 ) => ({
    start: Math.max( 0, parseInt( start, 10 ) || 0 ),
    limiter: Math.max( 1, parseInt( limiter, 10 ) || iDefault )
});

module.exports = {
    fn_paginaListado,
    fn_busquedaPalabras,
    fn_busquedaCodigo,
    fn_combinarBusquedas,
    fn_ordenListado
};
