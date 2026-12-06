// Smoke del 061 (búsqueda por contenido e inteligente en los listados).
// SOLO LECTURA. Corre contra la base del .env (el ensayo):
//   cd Back && node smoke061.js
//
// 1. Prueba el helper Back/helpers/busquedaListado.js sobre products.
// 2. Por cada listado migrado: SIN texto en los filtros, el resultado
//    nuevo (el controller con un req/res de prueba) debe ser igual al del
//    SP viejo; CON texto, el total cuadra con los renglones.
require('dotenv').config();

const { dbConnection } = require('./database/config');
const {
    fn_busquedaPalabras, fn_busquedaCodigo, fn_combinarBusquedas, fn_ordenListado
} = require('./helpers/busquedaListado');

let iOk = 0, iFallas = 0;
const aFallas = [];
const ok = ( b, sNombre, sDetalle = '' ) => {
    if( b ){ iOk++; console.log( `  OK    ${ sNombre }` ); }
    else{ iFallas++; aFallas.push( sNombre ); console.log( `  FALLA ${ sNombre } ${ sDetalle }` ); }
};
const titulo = ( s ) => console.log( `\n== ${ s }` );

const q = ( sql, replacements = {} ) =>
    dbConnection.query( sql, { replacements, type: dbConnection.QueryTypes.SELECT } );
const sp = ( sql, replacements = {} ) =>
    dbConnection.query( sql, { replacements, type: dbConnection.QueryTypes.RAW } );

// Llama un controller con un req/res de prueba y regresa lo que respondió.
let idUserSesion = 0;   // usuario con todos los permisos (se busca al inicio)
const llamar = ( fn, body ) => new Promise( ( resolve, reject ) => {
    const res = {
        iStatus: 200,
        status( i ){ this.iStatus = i; return this; },
        json( o ){ resolve( { iStatus: this.iStatus, ...o } ); return this; }
    };
    Promise.resolve( fn( { body: { ...body }, query: {}, params: {}, header: () => '', idUserSesion }, res ) ).catch( reject );
});

// Normaliza un renglón para comparar (fechas a texto, números a 2 decimales).
const fn_norm = ( o, aSin = [] ) => {
    const r = {};
    Object.keys( o || {} ).sort().forEach( k => {
        if( aSin.includes( k ) ) return;
        let v = o[ k ];
        if( v instanceof Date ) v = v.toISOString();
        else if( typeof v === 'number' || ( typeof v === 'string' && /^-?\d+\.\d+$/.test( v ) ) ) v = Math.round( Number( v ) * 100 ) / 100;
        r[ k ] = v;
    });
    return JSON.stringify( r );
};

const fn_igualesListas = ( aA, aB, aSin = [], bComoConjunto = false ) => {
    let a = ( aA || [] ).map( o => fn_norm( o, aSin ) );
    let b = ( aB || [] ).map( o => fn_norm( o, aSin ) );
    if( bComoConjunto ){ a = a.sort(); b = b.sort(); }
    if( a.length !== b.length ) return `largo ${ a.length } vs ${ b.length }`;
    for( let i = 0; i < a.length; i++ ){
        if( a[ i ] !== b[ i ] ) return `renglón ${ i }:\n      nuevo ${ a[ i ] }\n      viejo ${ b[ i ] }`;
    }
    return '';
};

// Compara un listado nuevo contra el SP viejo, sin texto.
const comparar = ( sNombre, oNuevo, aViejo, { aSin = [], bComoConjunto = false, iCuentaVieja } = {} ) => {
    const aRows = oNuevo?.data?.rows || oNuevo?.data || [];
    const sDif = fn_igualesListas( aRows, aViejo, aSin, bComoConjunto );
    ok( !sDif, `${ sNombre }: renglones iguales al SP (${ aRows.length })`, sDif );
    if( iCuentaVieja !== undefined ){
        const iNuevo = Number( oNuevo?.data?.count ?? oNuevo?.count ?? 0 );
        ok( iNuevo === Number( iCuentaVieja ), `${ sNombre }: total igual al SP (${ iNuevo })`, `viejo ${ iCuentaVieja }` );
    }
};

// Nivel de un código: 3 idéntico, 2 empieza, 1 contiene (sin acentos ni mayúsculas).
const fn_sinAcentos = ( s ) => String( s ?? '' ).normalize( 'NFD' ).replace( /[̀-ͯ]/g, '' ).toLowerCase();
const fn_nivelCodigo = ( sCodigo, sTexto ) => {
    const c = fn_sinAcentos( sCodigo ), t = fn_sinAcentos( sTexto );
    return c === t ? 3 : c.startsWith( t ) ? 2 : c.includes( t ) ? 1 : 0;
};
const fn_ordenCodigoBien = ( aCodigos, sTexto ) => {
    for( let i = 1; i < aCodigos.length; i++ ){
        const a = fn_nivelCodigo( aCodigos[ i - 1 ], sTexto ), b = fn_nivelCodigo( aCodigos[ i ], sTexto );
        if( b > a ) return false;
        if( a === b && String( aCodigos[ i ] ).length < String( aCodigos[ i - 1 ] ).length ) return false;
    }
    return aCodigos.every( c => fn_nivelCodigo( c, sTexto ) > 0 );
};

// --------------------------------------------------------------------
const fn_helper = async () => {

    titulo( 'Helper busquedaListado sobre products' );

    const sNombre = "CONCAT( G.name, '-', P.name )";
    const sFrom = 'FROM products P INNER JOIN `groups` G ON G.idGroup = P.idGroup';

    const fn_buscar = async ( aBusq, sOrden = 'P.idProduct DESC', iLimite = 500 ) => {
        const o = fn_combinarBusquedas( aBusq );
        return q( `SELECT P.idProduct, P.barCode, ${ sNombre } AS sNombre ${ sFrom }
                   WHERE ${ o.sWhere } ORDER BY ${ fn_ordenListado( aBusq, sOrden ) } LIMIT ${ iLimite }`, o.oReplacements );
    };

    // Sin texto: 1 = 1, score 0, solo el orden propio.
    const oVacio = fn_busquedaPalabras( sNombre, '   ', 'x' );
    ok( oVacio.sWhere === '1 = 1' && oVacio.sScore === '0' && !oVacio.bConBusqueda, 'sin texto: 1 = 1 y score 0' );
    ok( fn_ordenListado( [ oVacio, fn_busquedaCodigo( 'P.barCode', '', 'y' ) ], 'P.idProduct DESC' ) === 'P.idProduct DESC',
        'sin texto: el orden es solo el propio' );

    // Códigos: idéntico → empieza → contiene; a igual nivel el más corto.
    for( const sCod of [ '11252', 'RCAD12', '76905', 'AD12', 'rcad12' ] ){
        const aR = await fn_buscar( [ fn_busquedaCodigo( 'P.barCode', sCod, 'bqCod' ) ] );
        const [ { n } ] = await q( `SELECT COUNT(*) n FROM products WHERE LOCATE( :s, barCode ) > 0`, { s: sCod } );
        ok( aR.length === Number( n ), `código "${ sCod }": trae todos los que lo contienen (${ aR.length })`, `esperados ${ n }` );
        ok( fn_ordenCodigoBien( aR.map( r => r.barCode ), sCod ), `código "${ sCod }": orden idéntico → empieza → contiene, más corto primero`,
            aR.slice( 0, 8 ).map( r => r.barCode ).join( ', ' ) );
    }

    // "Cadena trenzado": trae la de grano de café y la trenzada sale antes.
    {
        const aR = await fn_buscar( [ fn_busquedaPalabras( sNombre, 'Cadena trenzado', 'bqNom' ) ], 'P.idProduct DESC', 100000 );
        const iCafe = aR.findIndex( r => /CADENA ESTILO GRANO DE CAFE/i.test( r.sNombre ) );
        const iTrenz = aR.findIndex( r => /cadena/i.test( r.sNombre ) && /trenza/i.test( r.sNombre ) );
        ok( iCafe >= 0, '"Cadena trenzado" trae "ORO-CADENA ESTILO GRANO DE CAFE…"' );
        ok( iTrenz >= 0 && ( iCafe < 0 || iTrenz < iCafe ), '"Cadena trenzado": CADENA…TRENZADA sale antes', `trenzada ${ iTrenz }, café ${ iCafe }` );
        // Más palabras primero: nadie con una sola palabra antes de uno con dos.
        const fn_cuenta = ( s ) => [ 'cadena', 'trenzado' ].filter( p => fn_sinAcentos( s ).includes( p ) ).length;
        let bBien = true;
        for( let i = 1; i < aR.length; i++ ) if( fn_cuenta( aR[ i ].sNombre ) > fn_cuenta( aR[ i - 1 ].sNombre ) ) bBien = false;
        ok( bBien, '"Cadena trenzado": sale primero el que coincide con más palabras' );
    }

    // Grupo + nombre y orden de palabras indistinto.
    {
        const a = await fn_buscar( [ fn_busquedaPalabras( sNombre, 'oro cadena', 'bqNom' ) ], 'P.idProduct DESC', 100000 );
        const b = await fn_buscar( [ fn_busquedaPalabras( sNombre, 'cadena oro', 'bqNom' ) ], 'P.idProduct DESC', 100000 );
        const sA = a.map( r => r.idProduct ).sort().join(), sB = b.map( r => r.idProduct ).sort().join();
        ok( a.length > 0 && sA === sB, `"oro cadena" = "cadena oro" (${ a.length } productos)` );
        // El guion cuenta como inicio de palabra: CADENA en "ORO-CADENA" suma los 3.
        const oP = fn_busquedaPalabras( sNombre, 'cadena', 'bqNom' );
        const [ oS ] = await q( `SELECT ${ oP.sScore } AS s ${ sFrom } WHERE P.name LIKE 'CADENA ESTILO GRANO DE CAFE%' AND G.name = 'Oro' LIMIT 1`, oP.oReplacements );
        ok( Number( oS?.s ) === 13, `"cadena" en "ORO-CADENA…" vale 13 (inicio de palabra por guion): ${ oS?.s }` );
    }

    // Mayúsculas y acentos.
    {
        const a = await fn_buscar( [ fn_busquedaPalabras( sNombre, 'CADENA', 'bqNom' ) ], 'P.idProduct DESC', 100000 );
        const b = await fn_buscar( [ fn_busquedaPalabras( sNombre, 'cadéna', 'bqNom' ) ], 'P.idProduct DESC', 100000 );
        ok( a.length > 0 && a.map( r => r.idProduct ).join() === b.map( r => r.idProduct ).join(),
            `mayúsculas y acentos: "CADENA" = "cadéna" (${ a.length } / ${ b.length })` );
    }

    // % y _ literales.
    {
        for( const s of [ '%', '_', '\\' ] ){
            const aP = await fn_buscar( [ fn_busquedaPalabras( sNombre, s, 'bqNom' ) ] );
            const aC = await fn_buscar( [ fn_busquedaCodigo( 'P.barCode', s, 'bqCod' ) ] );
            const [ { nP } ] = await q( `SELECT COUNT(*) nP ${ sFrom } WHERE LOCATE( :s, ${ sNombre } ) > 0`, { s } );
            const [ { nC } ] = await q( `SELECT COUNT(*) nC FROM products WHERE LOCATE( :s, barCode ) > 0`, { s } );
            ok( aP.length === Math.min( 500, Number( nP ) ) && aC.length === Math.min( 500, Number( nC ) ),
                `"${ s }" se busca literal (nombre ${ aP.length }/${ nP }, código ${ aC.length }/${ nC })` );
        }
    }

    // Dos filtros a la vez: cumple los dos, parámetros no chocan.
    {
        const oCod = fn_busquedaCodigo( 'P.barCode', '12', 'bqCod' );
        const oNom = fn_busquedaPalabras( sNombre, 'cadena', 'bqNom' );
        const aR = await fn_buscar( [ oCod, oNom ], 'P.idProduct DESC', 100000 );
        const [ { n } ] = await q( `SELECT COUNT(*) n ${ sFrom } WHERE LOCATE('12', P.barCode) > 0 AND LOCATE('cadena', ${ sNombre }) > 0` );
        ok( aR.length > 0 && aR.length === Number( n ) && aR.every( r => /12/.test( r.barCode ) && /cadena/i.test( r.sNombre ) ),
            `Código "12" + Nombre "cadena": solo los que cumplen los dos (${ aR.length }/${ n })` );
    }
};

// --------------------------------------------------------------------
const fn_etapa1 = async ( idUser ) => {

    const ctrl = require('./controllers/productsController');

    titulo( `Etapa 1 — Productos (#1–2), idUser ${ idUser }` );

    const oBase = { idUser, idSucursal: 0, createDateStart: '', createDateEnd: '', barCode: '', name: '',
        idFamily: 0, idGroup: 0, idQuality: 0, idOrigin: 0 };

    for( const [ start, limiter, oExtra ] of [ [ 0, 10, {} ], [ 20, 10, {} ], [ 0, 50, { idGroup: 1 } ],
        [ 0, 25, { createDateStart: '2025-01-01', createDateEnd: '2025-12-31' } ] ] ){
        const oB = { ...oBase, ...oExtra, start, limiter };
        const oNuevo = await llamar( ctrl.getProductsListWithPage, oB );
        const aViejo = await sp( `call getProductsListWithPage( :idUser, :idSucursal, :createDateStart, :createDateEnd, :barCode, :name,
            :idFamily, :idGroup, :idQuality, :idOrigin, '', :start, :limiter )`, oB );
        comparar( `Productos ${ JSON.stringify( oExtra ) } start ${ start }`, oNuevo, aViejo,
            { iCuentaVieja: aViejo[ 0 ]?.iRows ?? 0 } );
    }

    // Con texto: total y paginación cuadran.
    for( const oT of [ { barCode: 'RCAD12' }, { name: 'cadena trenzado' }, { name: 'oro cadena', barCode: '1' } ] ){
        const oB = { ...oBase, ...oT };
        const oTodo = await llamar( ctrl.getProductsListWithPage, { ...oB, start: 0, limiter: 100000 } );
        const oP1 = await llamar( ctrl.getProductsListWithPage, { ...oB, start: 0, limiter: 10 } );
        const oP2 = await llamar( ctrl.getProductsListWithPage, { ...oB, start: 10, limiter: 10 } );
        const aTodo = oTodo.data.rows || [];
        ok( Number( oTodo.data.count ) === aTodo.length && ( Number( oP2.data.count ) === aTodo.length || aTodo.length <= 10 ),
            `Productos ${ JSON.stringify( oT ) }: total ${ oTodo.data.count } = renglones ${ aTodo.length } (también en página 2)` );
        const sPag = [ ...( oP1.data.rows || [] ), ...( oP2.data.rows || [] ) ].map( r => r.idProduct ).join();
        ok( sPag === aTodo.slice( 0, 20 ).map( r => r.idProduct ).join(), `Productos ${ JSON.stringify( oT ) }: páginas 1 y 2 = primeros 20` );
        if( oT.barCode && !oT.name ) ok( fn_ordenCodigoBien( aTodo.map( r => r.barCode ), oT.barCode ), `Productos código "${ oT.barCode }": orden de la regla 1` );
    }

    titulo( 'Etapa 1 — Inventario (#3–4)' );

    const oInv = { idUser, idSucursal: 0, barCode: '', name: '', idFamily: 0, idGroup: 0, idQuality: 0, idOrigin: 0,
        iConInventario: 0, iInventarioNegativo: 0 };

    for( const oExtra of [ {}, { iConInventario: 1 }, { iInventarioNegativo: 1 }, { idGroup: 1, iConInventario: 1 } ] ){
        const oB = { ...oInv, ...oExtra };
        // El SP no tenía ORDER BY: se compara como conjunto, todo de una vez.
        const oNuevo = await llamar( ctrl.getInventaryListWithPage, { ...oB, start: 0, limiter: 100000 } );
        const aViejo = await sp( `call getInventaryListWithPage( :idUser, :idSucursal, :barCode, :name, :idFamily, :idGroup, :idQuality, :idOrigin,
            :iConInventario, :iInventarioNegativo, '', 0, 100000 )`, oB );
        comparar( `Inventario ${ JSON.stringify( oExtra ) }`, oNuevo, aViejo,
            { bComoConjunto: true, iCuentaVieja: aViejo[ 0 ]?.iRows ?? 0 } );

        const oSucN = await llamar( ctrl.getInventaryBySucursal, oB );
        const aSucV = await sp( `call getInventaryBySucursal( :idUser, :idSucursal, :barCode, :name, :idFamily, :idGroup, :idQuality, :idOrigin,
            :iConInventario, :iInventarioNegativo )`, oB );
        // iRows del SP contaba sucursales sin los filtros de existencia; el Front no lo usa.
        comparar( `Inventario por sucursal ${ JSON.stringify( oExtra ) }`, oSucN, aSucV, { aSin: [ 'iRows' ], bComoConjunto: true } );

        // Los totales por sucursal cuadran con el listado.
        const aRows = oNuevo.data.rows || [];
        const nPiezas = Math.round( aRows.reduce( ( s, r ) => s + Number( r.catInventary ) + Number( r.catInventaryApart ) + Number( r.catInventaryCons ), 0 ) * 100 ) / 100;
        const nSuc = Math.round( ( oSucN.data.rows || [] ).reduce( ( s, r ) => s + Number( r.sumPiezas ), 0 ) * 100 ) / 100;
        ok( Math.abs( nPiezas - nSuc ) < 0.011, `Inventario ${ JSON.stringify( oExtra ) }: piezas por sucursal (${ nSuc }) = listado (${ nPiezas })` );
    }

    // Sin texto el orden nuevo es P.idProduct DESC (antes sin orden).
    {
        const o = await llamar( ctrl.getInventaryListWithPage, { ...oInv, start: 0, limiter: 30 } );
        const a = ( o.data.rows || [] ).map( r => Number( r.idProduct ) );
        ok( a.every( ( v, i ) => i === 0 || a[ i - 1 ] > v ), 'Inventario sin texto: desempate P.idProduct DESC' );
    }

    // Con texto: total, paginación y totales por sucursal con la misma búsqueda.
    for( const oT of [ { barCode: 'RCAD' }, { name: 'cadena oro' }, { name: 'anillo', barCode: '1' } ] ){
        const oB = { ...oInv, ...oT };
        const oTodo = await llamar( ctrl.getInventaryListWithPage, { ...oB, start: 0, limiter: 100000 } );
        const oP2 = await llamar( ctrl.getInventaryListWithPage, { ...oB, start: 10, limiter: 10 } );
        const aTodo = oTodo.data.rows || [];
        ok( Number( oTodo.data.count ) === aTodo.length && ( Number( oP2.data.count ) === aTodo.length || aTodo.length <= 10 ),
            `Inventario ${ JSON.stringify( oT ) }: total ${ oTodo.data.count } = renglones ${ aTodo.length }` );
        ok( ( oP2.data.rows || [] ).map( r => r.idProduct ).join() === aTodo.slice( 10, 20 ).map( r => r.idProduct ).join(),
            `Inventario ${ JSON.stringify( oT ) }: página 2 = renglones 11–20` );
        const oSuc = await llamar( ctrl.getInventaryBySucursal, oB );
        const nPiezas = Math.round( aTodo.reduce( ( s, r ) => s + Number( r.catInventary ) + Number( r.catInventaryApart ) + Number( r.catInventaryCons ), 0 ) * 100 ) / 100;
        const nSuc = Math.round( ( oSuc.data.rows || [] ).reduce( ( s, r ) => s + Number( r.sumPiezas ), 0 ) * 100 ) / 100;
        ok( Math.abs( nPiezas - nSuc ) < 0.011, `Inventario ${ JSON.stringify( oT ) }: por sucursal (${ nSuc }) = listado (${ nPiezas })` );
    }

    // Los lectores exactos siguen exactos.
    titulo( 'Lectores de código exacto' );
    {
        const [ oProd ] = await q( `SELECT barCode FROM products WHERE barCode = 'RCAD12' AND active = 1 LIMIT 1` );
        if( oProd ){
            const o = await llamar( ctrl.getProductByBarCode, { idUser, barCode: 'RCAD12' } );
            const aD = Array.isArray( o.data ) ? o.data : ( o.data ? [ o.data ] : [] );
            ok( aD.length <= 1 && aD.every( r => String( r.barCode ).toUpperCase() === 'RCAD12' ),
                `getProductByBarCode("RCAD12") trae solo ese producto (${ aD.length })` );
            const o2 = await llamar( ctrl.getProductByBarCode, { idUser, barCode: 'RCAD1' } );
            const aD2 = Array.isArray( o2.data ) ? o2.data : ( o2.data ? [ o2.data ] : [] );
            ok( aD2.every( r => String( r.barCode ).toUpperCase() === 'RCAD1' ), `getProductByBarCode("RCAD1") no trae parecidos (${ aD2.length })` );
        }
    }
};

// Controller tal como estaba en HEAD (antes del 061): para comparar el
// listado nuevo contra el de antes (que llama al SP viejo o a la consulta
// de siempre). Se compila en memoria, como si viviera en Back/controllers
// (sus require relativos resuelven igual); no se escribe ningún archivo.
const path = require('path');
const Module = require('module');
const { execSync } = require('child_process');
const fn_controllerViejo = ( sArchivo ) => {
    const sCodigo = execSync( `git show HEAD:Back/controllers/${ sArchivo }`, { cwd: __dirname, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 } );
    const sDir = path.join( __dirname, 'controllers' );
    const m = new Module( path.join( sDir, `__viejo061_${ sArchivo }` ), module );
    m.filename = m.id;
    m.paths = Module._nodeModulePaths( sDir );
    m._compile( sCodigo, m.filename );
    return m.exports;
};

// Compara controller nuevo vs. viejo con los mismos bodies.
const fn_compararCtrl = async ( sNombre, fnNuevo, fnViejo, aBodies, oOpc = {} ) => {
    for( const oB of aBodies ){
        const oN = await llamar( fnNuevo, oB );
        const oV = await llamar( fnViejo, oB );
        const fn_rows = ( o ) => o?.data?.rows ?? ( Array.isArray( o?.data ) ? o.data : null );
        const sEtiqueta = `${ sNombre } ${ JSON.stringify( oB ) }`;
        ok( oN.status === oV.status, `${ sEtiqueta }: mismo status (${ oN.status })`, `viejo ${ oV.status }: ${ JSON.stringify( oV.data ) } / nuevo ${ JSON.stringify( oN.data ) }` );
        const sDif = fn_igualesListas( fn_rows( oN ), fn_rows( oV ), oOpc.aSin || [], !!oOpc.bComoConjunto );
        ok( !sDif, `${ sEtiqueta }: renglones iguales a antes (${ ( fn_rows( oN ) || [] ).length })`, sDif );
        if( oV?.data?.count !== undefined ){
            ok( Number( oN.data?.count ) === Number( oV.data.count ), `${ sEtiqueta }: total igual a antes (${ oN.data?.count })`, `viejo ${ oV.data.count }` );
        }
        if( oV?.data?.header !== undefined ){
            ok( fn_norm( oN.data.header ) === fn_norm( oV.data.header ), `${ sEtiqueta }: encabezado igual a antes`, `${ fn_norm( oN.data.header ) } vs ${ fn_norm( oV.data.header ) }` );
        }
    }
};

// Con texto: total = renglones, página 2 = renglones 11–20 y, si se da,
// cada renglón cumple fn_cumple.
const fn_conTexto = async ( sNombre, fn, oB, { sId, sPagina = 'start', fn_cumple } = {} ) => {
    const oPag = ( i, n ) => sPagina === 'pageIndex' ? { pageIndex: i, pageSize: n } : { start: i * n, limiter: n };
    const oTodo = await llamar( fn, { ...oB, ...oPag( 0, 100000 ) } );
    const oP2 = await llamar( fn, { ...oB, ...oPag( 1, 10 ) } );
    const aTodo = oTodo.data?.rows || [];
    const sE = `${ sNombre } ${ JSON.stringify( oB ) }`;
    ok( Number( oTodo.data?.count ) === aTodo.length, `${ sE }: total ${ oTodo.data?.count } = renglones ${ aTodo.length }` );
    ok( ( oP2.data?.rows || [] ).map( r => r[ sId ] ).join() === aTodo.slice( 10, 20 ).map( r => r[ sId ] ).join(),
        `${ sE }: página 2 = renglones 11–20` );
    if( fn_cumple ) ok( aTodo.every( fn_cumple ), `${ sE }: todos cumplen la búsqueda` );
    return aTodo;
};

// Palabras en desorden y con acento traen lo mismo.
const fn_mismoConjunto = async ( sNombre, fn, oB1, oB2, sId, oPag = { start: 0, limiter: 100000 } ) => {
    const a = ( ( await llamar( fn, { ...oB1, ...oPag } ) ).data?.rows || [] ).map( r => r[ sId ] ).sort().join();
    const b = ( ( await llamar( fn, { ...oB2, ...oPag } ) ).data?.rows || [] ).map( r => r[ sId ] ).sort().join();
    ok( a.length > 0 && a === b, `${ sNombre }: ${ JSON.stringify( oB1 ) } = ${ JSON.stringify( oB2 ) } (${ a.split( ',' ).filter( Boolean ).length })` );
};

const fn_etapa2 = async ( idUser ) => {

    titulo( 'Etapa 2 — Clientes (#5)' );
    {
        const n = require('./controllers/customersController'), v = fn_controllerViejo( 'customersController.js' );
        const oB = { createDateStart: '', createDateEnd: '', name: '', lastName: '' };
        await fn_compararCtrl( 'Clientes', n.getCustomersListWithPage, v.getCustomersListWithPage, [
            { ...oB, start: 0, limiter: 10 }, { ...oB, start: 30, limiter: 10 },
            { ...oB, createDateStart: '2025-01-01', createDateEnd: '2025-06-30', start: 0, limiter: 50 }
        ]);
        const [ oC ] = await q( `SELECT lastName, name FROM customers WHERE lastName LIKE '% %' AND name <> '' ORDER BY idCustomer DESC LIMIT 1` );
        const aApe = String( oC.lastName ).split( ' ' );
        const aT = await fn_conTexto( 'Clientes', n.getCustomersListWithPage, { ...oB, lastName: aApe.slice().reverse().join( ' ' ) }, { sId: 'idCustomer' } );
        ok( aT.length > 0 && fn_sinAcentos( aT[ 0 ].lastName ).includes( fn_sinAcentos( aApe[ 0 ] ) ) && fn_sinAcentos( aT[ 0 ].lastName ).includes( fn_sinAcentos( aApe[ 1 ] ) ),
            `Clientes: apellidos en desorden "${ aApe.slice().reverse().join( ' ' ) }" → primero uno con los dos (${ aT[ 0 ]?.lastName })` );
        await fn_conTexto( 'Clientes', n.getCustomersListWithPage, { ...oB, lastName: aApe[ 0 ], name: String( oC.name ).split( ' ' )[ 0 ] }, { sId: 'idCustomer' } );
        await fn_mismoConjunto( 'Clientes', n.getCustomersListWithPage, { ...oB, name: 'maria' }, { ...oB, name: 'MARÍA' }, 'idCustomer' );
        // Encabezado de dinero electrónico = suma de la lista (clientes activos).
        const oTodo = await llamar( n.getCustomersListWithPage, { ...oB, name: 'maria', start: 0, limiter: 100000 } );
        const nLista = Math.round( ( oTodo.data.rows || [] ).filter( r => Number( r.active ) === 1 ).reduce( ( s, r ) => s + Number( r.electronicMoneySum ), 0 ) * 100 ) / 100;
        const nHead = Math.round( Number( oTodo.data.header?.sumDineroElectronico || 0 ) * 100 ) / 100;
        ok( Math.abs( nLista - nHead ) < 0.011, `Clientes "maria": encabezado de dinero electrónico (${ nHead }) = lista (${ nLista })` );
    }

    titulo( 'Etapa 2 — Constantes (#6), Sucursales (#7), Conceptos de nómina (#8)' );
    {
        const n = require('./controllers/constantesController'), v = fn_controllerViejo( 'constantesController.js' );
        await fn_compararCtrl( 'Constantes', n.getConstantesList, v.getConstantesList, [ {}, { search: '' } ] );
        const [ oK ] = await q( `SELECT sKey FROM constantes ORDER BY idConstante LIMIT 1` );
        const a = ( await llamar( n.getConstantesList, { search: oK.sKey.toLowerCase() } ) ).data.rows;
        ok( a.length > 0 && a[ 0 ].sKey === oK.sKey, `Constantes "${ oK.sKey.toLowerCase() }": la clave idéntica primero` );
    }
    {
        const n = require('./controllers/sucursalesController'), v = fn_controllerViejo( 'sucursalesController.js' );
        await fn_compararCtrl( 'Sucursales', n.getSucursalesList, v.getSucursalesList, [ {}, { bIncluirInactivas: true } ] );
        const [ oS ] = await q( `SELECT name, address FROM sucursales WHERE IFNULL(address,'') <> '' LIMIT 1` );
        if( oS ){
            const sPal = String( oS.address ).split( ' ' ).filter( w => w.length > 3 )[ 0 ] || '';
            const a = ( await llamar( n.getSucursalesList, { search: `${ sPal } ${ oS.name }`, bIncluirInactivas: true } ) ).data.rows;
            ok( a.length > 0 && a[ 0 ].name === oS.name, `Sucursales "${ sPal } ${ oS.name }" (dirección + nombre): ${ oS.name } primero` );
        }
    }
    {
        const n = require('./controllers/nominaConceptosController'), v = fn_controllerViejo( 'nominaConceptosController.js' );
        await fn_compararCtrl( 'Conceptos de nómina', n.getNominaConceptosList, v.getNominaConceptosList,
            [ { pageSize: 10, pageIndex: 0 }, { pageSize: 10, pageIndex: 1 }, { tipo: 'PERCEPCION', pageSize: 50, pageIndex: 0 }, { tipo: 'DEDUCCION', pageSize: 50, pageIndex: 0 } ] );
        await fn_conTexto( 'Conceptos de nómina', n.getNominaConceptosList, { search: 'sueldo base' }, { sId: 'id', sPagina: 'pageIndex' } );
        await fn_mismoConjunto( 'Conceptos de nómina', n.getNominaConceptosList, { search: 'base sueldo' }, { search: 'SUELDO BÁSE' }, 'id', { pageSize: 1000, pageIndex: 0 } );
    }

    titulo( 'Etapa 2 — Usuarios (#9) y Puestos (#10)' );
    {
        const n = require('./controllers/usersController'), v = fn_controllerViejo( 'usersController.js' );
        await fn_compararCtrl( 'Usuarios', n.getUsersListWithPage, v.getUsersListWithPage, [
            { start: 0, limiter: 10 }, { start: 10, limiter: 10 }, { filterActive: 'ACTIVOS', start: 0, limiter: 50 },
            { filterPendiente: 'PENDIENTES', start: 0, limiter: 50 }
        ]);
        const [ oU ] = await q( `SELECT userName, name FROM users WHERE name LIKE '% %' ORDER BY idUser DESC LIMIT 1` );
        const aPal = String( oU.name ).split( ' ' );
        const a = await fn_conTexto( 'Usuarios', n.getUsersListWithPage, { search: aPal.slice().reverse().join( ' ' ) }, { sId: 'idUser' } );
        ok( a.length > 0 && a[ 0 ].name === oU.name, `Usuarios "${ aPal.slice().reverse().join( ' ' ) }": ${ oU.name } primero (${ a[ 0 ]?.name })` );
        const b = await fn_conTexto( 'Usuarios', n.getUsersListWithPage, { search: oU.userName }, { sId: 'idUser' } );
        ok( b.length > 0 && b[ 0 ].userName === oU.userName, `Usuarios usuario "${ oU.userName }": el idéntico primero` );
    }
    {
        const n = require('./controllers/rolesController'), v = fn_controllerViejo( 'rolesController.js' );
        await fn_compararCtrl( 'Puestos', n.getRolesListWithPage, v.getRolesListWithPage, [ { start: 0, limiter: 10 }, { start: 10, limiter: 10 }, { start: 0, limiter: 200 } ] );
        const [ oR ] = await q( `SELECT name FROM roles WHERE name LIKE '% %' LIMIT 1` );
        if( oR ){
            const sT = String( oR.name ).split( ' ' ).reverse().join( ' ' );
            const a = await fn_conTexto( 'Puestos', n.getRolesListWithPage, { search: sT }, { sId: 'idRol' } );
            ok( a.length > 0 && a[ 0 ].name === oR.name, `Puestos "${ sT }": ${ oR.name } primero` );
        }
    }
};

const fn_etapa3 = async () => {

    titulo( 'Etapa 3 — Egresos (#11) e Ingresos (#12)' );
    const n = require('./controllers/salesController'), v = fn_controllerViejo( 'salesController.js' );
    for( const [ sNom, sFn, sTabla, sId ] of [ [ 'Egresos', 'getEgresosListWithPage', 'egresos', 'idEgreso' ], [ 'Ingresos', 'getIngresosListWithPage', 'ingresos', 'idIngreso' ] ] ){
        const [ oM ] = await q( `SELECT DATE_FORMAT( createDate, '%Y-%m-%d' ) AS d, amount, description FROM ${ sTabla }
                                 WHERE active = 1 AND amount <> ROUND( amount ) AND description LIKE '% %' ORDER BY keyx DESC LIMIT 1` );
        const [ oM2 ] = await q( `SELECT DATE_FORMAT( createDate, '%Y-%m-%d' ) AS d FROM ${ sTabla } WHERE active = 1 ORDER BY keyx DESC LIMIT 1` );
        const aB = [ { start: 0, limiter: 10 }, { start: 10, limiter: 10 }, { date: ( oM2 || {} ).d || '', start: 0, limiter: 50 } ];
        if( oM ) aB.push( { amount: oM.amount, start: 0, limiter: 50 } );
        await fn_compararCtrl( sNom, n[ sFn ], v[ sFn ], aB );
        if( oM ){
            const aPal = String( oM.description ).split( ' ' ).filter( Boolean );
            const sT = aPal.slice( 0, 3 ).reverse().join( ' ' );
            const a = await fn_conTexto( sNom, n[ sFn ], { description: sT }, { sId } );
            ok( a.length > 0 && aPal.slice( 0, 3 ).every( p => fn_sinAcentos( a[ 0 ].description ).includes( fn_sinAcentos( p ) ) ),
                `${ sNom } "${ sT }": primero uno con todas las palabras (${ a[ 0 ]?.description })` );
            const oCon = await llamar( n[ sFn ], { amount: oM.amount, start: 0, limiter: 50 } );
            ok( ( oCon.data?.rows || [] ).length > 0, `${ sNom }: importe con decimales ${ oM.amount } se sigue encontrando` );
        }
    }

    titulo( 'Etapa 3 — Bitácora facial (#13)' );
    {
        const n = require('./controllers/faceRecognitionController'), v = fn_controllerViejo( 'faceRecognitionController.js' );
        const oB = { modo: '', resultado: '', startDate: '', endDate: '', persona: '' };
        const o0 = await llamar( n.getFaceVerificationLogTrack, { ...oB, start: 0, limiter: 10 } );
        ok( o0.status === 0, `Bitácora facial: el usuario ${ idUserSesion } la puede ver (status ${ o0.status })` );
        await fn_compararCtrl( 'Bitácora facial', n.getFaceVerificationLogTrack, v.getFaceVerificationLogTrack,
            [ { ...oB, start: 0, limiter: 10 }, { ...oB, start: 10, limiter: 10 }, { ...oB, resultado: 'OK', start: 0, limiter: 50 } ] );
        const [ oP ] = await q( `SELECT U.name FROM face_verification_log L JOIN users U ON L.tipoPersonaIdentificada = 'USUARIO' AND U.idUser = L.idPersonaIdentificada
                                 WHERE U.name LIKE '% %' ORDER BY L.idFaceVerificationLog DESC LIMIT 1` );
        if( oP ){
            const sT = String( oP.name ).split( ' ' ).reverse().join( ' ' ).toLowerCase();
            const a = await fn_conTexto( 'Bitácora facial', n.getFaceVerificationLogTrack, { ...oB, persona: sT }, { sId: 'idFaceVerificationLog' } );
            ok( a.length > 0 && [ a[ 0 ].personaEsperadaDesc, a[ 0 ].personaIdentificadaDesc ].includes( oP.name ),
                `Bitácora facial "${ sT }": ${ oP.name } primero` );
        } else ok( false, 'Bitácora facial: no hay registros con persona identificada para probar' );
    }
};

// Orden de la regla 1 sobre una lista de códigos.
const fn_checaOrdenCodigo = ( sNombre, aCodigos, sTexto ) =>
    ok( aCodigos.length > 0 && fn_ordenCodigoBien( aCodigos, sTexto ),
        `${ sNombre } "${ sTexto }": idéntico → empieza → contiene, más corto primero (${ aCodigos.length })`,
        aCodigos.slice( 0, 8 ).join( ', ' ) );

// Un texto que aparece a media y al inicio de varios códigos: el más
// repetido de 3 caracteres entre los primeros N.
const fn_fragmento = ( aCodigos ) => {
    const oCuenta = {};
    aCodigos.forEach( c => { const s = String( c ); for( let i = 0; i + 3 <= s.length; i++ ){ const f = s.substr( i, 3 ); oCuenta[ f ] = ( oCuenta[ f ] || 0 ) + 1; } } );
    return Object.keys( oCuenta ).sort( ( a, b ) => oCuenta[ b ] - oCuenta[ a ] )[ 0 ] || '';
};

const fn_etapa4 = async ( idUser ) => {

    const n = require('./controllers/salesController'), v = fn_controllerViejo( 'salesController.js' );
    const [ oSuc ] = await q( `SELECT idSucursal FROM sucursalesconfig WHERE idUser = :idUser LIMIT 1`, { idUser } );
    const oSes = { idUserLogON: idUser, idSucursalLogON: oSuc?.idSucursal || 0 };

    titulo( 'Etapa 4 — Ventas (#14)' );
    {
        const oB = { ...oSes, createDateStart: '', createDateEnd: '', idCustomer: 0, idSaleType: 0, bCancel: false, bPending: false, bPagada: false };
        await fn_compararCtrl( 'Ventas', n.getVentasListWithPage, v.getVentasListWithPage, [
            { ...oB, search: '', start: 0, limiter: 10 }, { ...oB, search: '', start: 10, limiter: 10 },
            { ...oB, search: '', createDateStart: '2025-06-01', createDateEnd: '2025-06-30', start: 0, limiter: 50 }
        ] );
        const aTodas = ( await llamar( n.getVentasListWithPage, { ...oB, search: '', start: 0, limiter: 200 } ) ).data.rows || [];
        const sFolio = String( aTodas[ 5 ]?.idSale || '' ), sFrag = sFolio.slice( -3 );
        for( const sT of [ sFolio, sFrag ] ){
            const oN = await llamar( n.getVentasListWithPage, { ...oB, search: sT, start: 0, limiter: 200 } );
            const oV = await llamar( v.getVentasListWithPage, { ...oB, search: sT, start: 0, limiter: 200 } );
            const aN = ( oN.data.rows || [] ).map( r => r.idSale ), aV = ( oV.data.rows || [] ).map( r => r.idSale );
            ok( Number( oN.data.count ) === Number( oV.data.count ) && ( Number( oN.data.count ) > 200 || aN.slice().sort().join() === aV.slice().sort().join() ),
                `Ventas folio "${ sT }": mismos folios que antes (ya era por contenido): ${ oN.data.count }` );
            fn_checaOrdenCodigo( 'Ventas folio', aN, sT );
        }
    }

    titulo( 'Etapa 4 — Taller (#15)' );
    {
        const oB = { ...oSes, createDateStart: '', createDateEnd: '', idCustomer: 0, idTallerStatus: 0, idTecnico: 0, iTipoFolio: 0,
            bCancel: false, bPending: false, bPagada: false, bVencidos: false };
        await fn_compararCtrl( 'Taller', n.getTallerPaginado, v.getTallerPaginado, [
            { ...oB, idSale: '', start: 0, limiter: 10 }, { ...oB, idSale: '', start: 10, limiter: 10 }, { ...oB, idSale: '', iTipoFolio: 2, start: 0, limiter: 50 }
        ] );
        const aT = ( await llamar( n.getTallerPaginado, { ...oB, idSale: '', start: 0, limiter: 200 } ) ).data.rows || [];
        // El ensayo tiene pocos talleres: el primero completo, su prefijo y su final.
        const sFolio = String( aT[ 0 ]?.idSale || '' );
        for( const sT of [ sFolio, sFolio.slice( 0, 4 ), sFolio.slice( -3 ) ].filter( Boolean ) ){
            const oN = await llamar( n.getTallerPaginado, { ...oB, idSale: sT, start: 0, limiter: 200 } );
            const oV = await llamar( v.getTallerPaginado, { ...oB, idSale: sT, start: 0, limiter: 200 } );
            ok( Number( oN.data.count ) === Number( oV.data.count ), `Taller folio "${ sT }": mismo total que antes (${ oN.data.count })` );
            fn_checaOrdenCodigo( 'Taller folio', ( oN.data.rows || [] ).map( r => r.idSale ), sT );
        }
    }

    titulo( 'Etapa 4 — Reporte de Pagos (#16)' );
    {
        const oB = { ...oSes, createDateStart: '', createDateEnd: '', idCustomer: 0, idSale: '', idPayment: '', idCorteCaja: '' };
        await fn_compararCtrl( 'Rep. pagos', n.getRepPagosWithPage, v.getRepPagosWithPage, [
            { ...oB, start: 0, limiter: 10 }, { ...oB, start: 10, limiter: 10 }, { ...oB, createDateStart: '2025-06-01', createDateEnd: '2025-06-30', start: 0, limiter: 50 }
        ] );
        // Exactos de antes siguen trayendo lo mismo primero.
        const aP = ( await llamar( n.getRepPagosWithPage, { ...oB, start: 0, limiter: 50 } ) ).data.rows || [];
        const oPago = aP.find( r => r.idCorteCaja ) || aP[ 0 ];
        for( const [ sCampo, sValor ] of [ [ 'idSale', oPago.idSale ], [ 'idPayment', oPago.idPayment ], [ 'idCorteCaja', oPago.idCorteCaja ],
            [ 'idSale', String( oPago.idSale ).slice( -3 ) ], [ 'idPayment', String( oPago.idPayment ).slice( 2, 6 ) ], [ 'idCorteCaja', String( oPago.idCorteCaja ).slice( -2 ) ] ] ){
            if( !sValor ) continue;
            const oF = { ...oB, [ sCampo ]: sValor };
            const oN = await llamar( n.getRepPagosWithPage, { ...oF, start: 0, limiter: 20000, bExportar: true } );
            const aR = oN.data?.rows || [];
            ok( Number( oN.data?.count ) === aR.length, `Rep. pagos ${ sCampo } "${ sValor }": total ${ oN.data?.count } = renglones ${ aR.length }` );
            fn_checaOrdenCodigo( `Rep. pagos ${ sCampo }`, aR.map( r => r[ sCampo ] ), sValor );
            const oV = await llamar( v.getRepPagosWithPage, { ...oF, start: 0, limiter: 20000, bExportar: true } );
            ok( ( oV.data?.rows || [] ).every( r => aR.some( x => x.idPayment === r.idPayment ) ), `Rep. pagos ${ sCampo } "${ sValor }": incluye lo que el exacto traía` );
            // Resumen y suma de la lista cuadran.
            const oRes = await llamar( n.getRepPagosResumen, oF );
            const nLista = Math.round( aR.reduce( ( s, r ) => s + Number( r.totalPago ), 0 ) * 100 ) / 100;
            const nSum = Math.round( Number( oN.data?.OSQL_Sum?.[ 0 ]?.sumPagos || 0 ) * 100 ) / 100;
            ok( Math.abs( nLista - nSum ) < 0.011 && Math.abs( Number( oRes.data?.totales?.ingreso ) - nSum ) < 0.011 && Number( oRes.data?.totales?.pagosIngreso ) === aR.length,
                `Rep. pagos ${ sCampo } "${ sValor }": lista ${ nLista } = suma ${ nSum } = resumen ${ oRes.data?.totales?.ingreso } (${ oRes.data?.totales?.pagosIngreso } pagos)` );
        }
        const oQ = await llamar( n.getRepPagosWithPage, { ...oB, idSale: "1' OR '1'='1", start: 0, limiter: 10 } );
        ok( oQ.status !== 2 && !( oQ.data?.rows || [] ).length, `Rep. pagos con comilla no rompe ni trae de más (status ${ oQ.status })` );
    }

    titulo( 'Etapa 4 — Pagos cancelados (#17)' );
    {
        const oB = { ...oSes, createDateStart: '', createDateEnd: '', idCustomer: 0, idSale: '', idPayment: '' };
        const fn_sp = ( oX ) => sp( `call getRepPagosCanceladosWithPage( :idUserLogON, :desde, :hasta, :idCustomer, :idSale, :idPayment, '', :start, :limiter, :idSucursalLogON )`,
            { ...oX, desde: String( oX.createDateStart ).substring( 0, 10 ), hasta: String( oX.createDateEnd ).substring( 0, 10 ) } );
        for( const oX of [ { ...oB, start: 0, limiter: 10 }, { ...oB, start: 10, limiter: 10 }, { ...oB, start: 0, limiter: 200 },
            { ...oB, idSucursalLogON: 0, start: 0, limiter: 200 } ] ){
            const oN = await llamar( n.getRepPagosCanceladosWithPage, oX );
            const aV = await fn_sp( oX );
            // PC.createDate puede empatar: se compara como conjunto.
            comparar( `Pagos cancelados ${ JSON.stringify( { start: oX.start, limiter: oX.limiter, suc: oX.idSucursalLogON } ) }`, oN, aV,
                { iCuentaVieja: aV[ 0 ]?.iRows ?? 0, bComoConjunto: true } );
        }
        const aC = ( await llamar( n.getRepPagosCanceladosWithPage, { ...oB, idSucursalLogON: 0, start: 0, limiter: 200 } ) ).data.rows || [];
        if( aC.length ){
            const oP = aC[ 0 ];
            for( const [ sCampo, sValor ] of [ [ 'idSale', oP.idSale ], [ 'idPayment', oP.idPayment ], [ 'idSale', String( oP.idSale ).slice( -3 ) ] ] ){
                const oN = await llamar( n.getRepPagosCanceladosWithPage, { ...oB, idSucursalLogON: 0, [ sCampo ]: sValor, start: 0, limiter: 200 } );
                fn_checaOrdenCodigo( `Pagos cancelados ${ sCampo }`, ( oN.data.rows || [] ).map( r => r[ sCampo ] ), sValor );
                ok( Number( oN.data.count ) === ( oN.data.rows || [] ).length || Number( oN.data.count ) > 200, `Pagos cancelados ${ sCampo } "${ sValor }": total = renglones` );
            }
        }
        const oQ = await llamar( n.getRepPagosCanceladosWithPage, { ...oB, idSale: "x'; DROP TABLE x; --", idPayment: "O'Brien", start: 0, limiter: 10 } );
        ok( oQ.status === 1, `Pagos cancelados con comilla: no rompe (status ${ oQ.status }, antes era error de SQL)` );
    }

    titulo( 'Etapa 4 — Verificación de entradas (#18)' );
    {
        const p = require('./controllers/productsController'), pv = fn_controllerViejo( 'productsController.js' );
        const oB = { idProduct: 0, startDate: '', endDate: '', noEntrada: '' };
        await fn_compararCtrl( 'Entradas', p.getInventarylogParaFirmar, pv.getInventarylogParaFirmar, [
            { ...oB, bPending: false, start: 0, limiter: 10 }, { ...oB, bPending: false, start: 10, limiter: 10 },
            { ...oB, bPending: true, start: 0, limiter: 200 }, { ...oB, bPending: false, startDate: '2025-06-01', endDate: '2025-06-30', start: 0, limiter: 100 }
        ] );
        const [ oE ] = await q( `SELECT IL.noEntrada, COUNT(*) n FROM inventarylog IL INNER JOIN products P ON P.active = 1 AND P.idProduct = IL.idProduct
                                 WHERE IL.active = 1 AND IL.cantidad > 0 AND IFNULL( IL.noEntrada, '' ) <> '' GROUP BY IL.noEntrada ORDER BY n DESC LIMIT 1` );
        if( oE ){
            const oN = await llamar( p.getInventarylogParaFirmar, { ...oB, bPending: false, noEntrada: oE.noEntrada, start: 0, limiter: 100000 } );
            fn_checaOrdenCodigo( 'Entradas', ( oN.data.rows || [] ).map( r => r.noEntrada ), oE.noEntrada );
            const oV = await llamar( pv.getInventarylogParaFirmar, { ...oB, bPending: false, noEntrada: oE.noEntrada, start: 0, limiter: 100000 } );
            ok( ( oV.data.rows || [] ).every( r => ( oN.data.rows || [] ).some( x => x.idInventarylog === r.idInventarylog ) ),
                `Entradas "${ oE.noEntrada }": incluye lo que el exacto traía (${ ( oV.data.rows || [] ).length } de ${ oN.data.count })` );
            const iEnt = ( oN.data.rows || [] ).reduce( ( o, r ) => ( o[ r.noEntrada ?? '' ] = 1, o ), {} );
            ok( Number( oN.data.iEntradas ) === Object.keys( iEnt ).length, `Entradas "${ oE.noEntrada }": iEntradas ${ oN.data.iEntradas } = distintos en la lista` );

            // Firma en bloque: con varias entradas se rechaza ANTES de tocar nada.
            const sFrag = String( oE.noEntrada ).slice( 0, 1 );
            const oFrag = await llamar( p.getInventarylogParaFirmar, { ...oB, bPending: false, noEntrada: sFrag, start: 0, limiter: 10 } );
            if( Number( oFrag.data.iEntradas ) > 1 ){
                const oF = await llamar( p.updateFirmaEntradaInventario, { ...oB, bPending: false, noEntrada: sFrag, iOption: 1, auth_idUser: idUser, invSelectList: [], idUserLogON: idUser } );
                ok( oF.status === 1 && /completo/.test( oF.message ), `Firma en bloque con "${ sFrag }" (${ oFrag.data.iEntradas } entradas): rechazada sin firmar (${ oF.message })` );
            }
            const oF0 = await llamar( p.updateFirmaEntradaInventario, { ...oB, bPending: false, noEntrada: 'NO-EXISTE-061', iOption: 1, auth_idUser: idUser, invSelectList: [], idUserLogON: idUser } );
            ok( oF0.status === 1, `Firma en bloque sin renglones: no firma nada (${ oF0.message })` );
        }
        const oQ = await llamar( p.getInventarylogParaFirmar, { ...oB, bPending: false, noEntrada: "1' OR '1'='1", start: 0, limiter: 10 } );
        ok( oQ.status === 0 && !( oQ.data.rows || [] ).length, `Entradas con comilla: no rompe ni trae de más (status ${ oQ.status })` );
    }
};

// --------------------------------------------------------------------
( async () => {
    const t0 = Date.now();
    try {
        const [ oUser ] = await q( `SELECT SC.idUser FROM sucursalesconfig SC GROUP BY SC.idUser ORDER BY COUNT(*) DESC, SC.idUser LIMIT 1` );
        const idUser = oUser.idUser;
        // Para las pantallas que revisan permisos (req.idUserSesion): un
        // usuario que tiene el menú de la Bitácora facial.
        const [ oSes ] = await q( `SELECT RC.idUser FROM menus M
                                   INNER JOIN menupermisos MP ON MP.idMenu = M.idMenu AND MP.typeRelation = 'R' AND MP.active = 1
                                   INNER JOIN rolesconfig RC ON RC.idRol = MP.idRelation
                                   WHERE M.linkList = 'facialLog' AND M.active = 1 ORDER BY RC.idUser LIMIT 1` );
        idUserSesion = oSes?.idUser || idUser;

        // node smoke061.js        → todo
        // node smoke061.js 2 3    → solo esas etapas (0 = helper)
        const aEtapas = process.argv.slice( 2 ).map( Number );
        const fn_corre = ( i ) => aEtapas.length === 0 || aEtapas.includes( i );
        if( fn_corre( 0 ) ) await fn_helper();
        if( fn_corre( 1 ) ) await fn_etapa1( idUser );
        if( fn_corre( 2 ) ) await fn_etapa2( idUser );
        if( fn_corre( 3 ) ) await fn_etapa3( idUser );
        if( fn_corre( 4 ) ) await fn_etapa4( idUser );

    } catch( e ) {
        iFallas++; aFallas.push( 'excepción' );
        console.error( 'EXCEPCIÓN:', e );
    }
    console.log( `\n${ iOk } OK, ${ iFallas } fallas (${ ( ( Date.now() - t0 ) / 1000 ).toFixed( 1 ) } s)` );
    if( iFallas ) console.log( 'Fallas:\n - ' + aFallas.join( '\n - ' ) );
    await dbConnection.close();
    process.exit( iFallas ? 1 : 0 );
})();
