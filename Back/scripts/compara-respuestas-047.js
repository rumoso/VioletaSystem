// Línea base de rendimiento (analisis/047 de VioletaPlan).
//
//   node scripts/compara-respuestas-047.js guardar  <carpeta>
//   node scripts/compara-respuestas-047.js comparar <carpeta>
//
// Llama a los controladores EN ESTE PROCESO (no pasa por HTTP ni necesita
// un back levantado): así siempre se mide el código que está en disco y no
// un servidor viejo que se quedó corriendo. "guardar" escribe la respuesta
// y el tiempo de cada caso; "comparar" vuelve a correrlos y reporta
// diferencias y tiempos antes -> después.
//
// Regla: una optimización que cambia una respuesta es un bug. Se corre
// "guardar" ANTES de tocar una consulta y "comparar" después: 0 diferencias.
// Las fechas son fijas, salvo el "hoy" del taller (vencidos): guardar y
// comparar el mismo día.

require('dotenv').config();
const fs = require('fs');
const path = require('path');

const { dbConnection } = require('../database/config');
dbConnection.options.logging = false;

const sales = require('../controllers/salesController');
const dash = require('../controllers/dashboardController');
const products = require('../controllers/productsController');
const repUtil = require('../controllers/rep_utilidadesController');
const finanzas = require('../controllers/finanzasController');
const comisiones = require('../controllers/comisionesController');
const auth = require('../controllers/authController');
const timecard = require('../controllers/timecardController');
const metal = require('../controllers/metalInventarioController');

const ID_USER = 3;          // RUBEN MORENO SOTO - ADMIN (local)
const ID_CLIENTE = 11456331; // cliente con 121 notas
const FECHA_PANEL = '2026-11-13';

const V = ( extra ) => ({ search: '', start: 0, limiter: 10, idUserLogON: ID_USER, idSucursalLogON: 0, createDateStart: '', createDateEnd: '', ...extra });
const T = ( extra ) => ({ start: 0, limiter: 10, idUserLogON: ID_USER, idSucursalLogON: 0, createDateStart: '', createDateEnd: '', ...extra });
const P = ( extra ) => ({ fecha: FECHA_PANEL, idUserLogON: ID_USER, ...extra });
const C = ( extra ) => ({ idUserLogON: ID_USER, search: '', ...extra });

const CASOS = [
    // ── Listado de Ventas ──
    [ 'ventas-sin-filtro',        sales.getVentasListWithPage, V() ],
    [ 'ventas-pagina-2',          sales.getVentasListWithPage, V({ start: 10 }) ],
    [ 'ventas-pagina-3-de-25',    sales.getVentasListWithPage, V({ start: 50, limiter: 25 }) ],
    [ 'ventas-sucursal-1',        sales.getVentasListWithPage, V({ idSucursalLogON: 1 }) ],
    [ 'ventas-un-anio',           sales.getVentasListWithPage, V({ createDateStart: '2025-11-21', createDateEnd: '2026-11-21' }) ],
    [ 'ventas-un-mes',            sales.getVentasListWithPage, V({ createDateStart: '2026-08-01', createDateEnd: '2026-08-31' }) ],
    [ 'ventas-un-dia',            sales.getVentasListWithPage, V({ createDateStart: '2026-08-14', createDateEnd: '2026-08-14' }) ],
    [ 'ventas-rango-vacio',       sales.getVentasListWithPage, V({ createDateStart: '2030-01-01', createDateEnd: '2030-01-31' }) ],
    [ 'ventas-pendientes',        sales.getVentasListWithPage, V({ bPending: true }) ],
    [ 'ventas-pendientes-pag-4',  sales.getVentasListWithPage, V({ bPending: true, start: 30 }) ],
    [ 'ventas-pagadas',           sales.getVentasListWithPage, V({ bPagada: true }) ],
    [ 'ventas-pagadas-un-anio',   sales.getVentasListWithPage, V({ bPagada: true, createDateStart: '2025-11-21', createDateEnd: '2026-11-21' }) ],
    [ 'ventas-pend-y-pagadas',    sales.getVentasListWithPage, V({ bPending: true, bPagada: true }) ],
    [ 'ventas-canceladas',        sales.getVentasListWithPage, V({ bCancel: true }) ],
    [ 'ventas-canceladas-pend',   sales.getVentasListWithPage, V({ bCancel: true, bPending: true }) ],
    [ 'ventas-por-cliente',       sales.getVentasListWithPage, V({ idCustomer: ID_CLIENTE }) ],
    [ 'ventas-cliente-pendientes',sales.getVentasListWithPage, V({ idCustomer: ID_CLIENTE, bPending: true }) ],
    [ 'ventas-tipo-credito',      sales.getVentasListWithPage, V({ idSaleType: 1 }) ],
    [ 'ventas-tipo-apartado',     sales.getVentasListWithPage, V({ idSaleType: 3 }) ],
    [ 'ventas-tipo-taller-viejo', sales.getVentasListWithPage, V({ idSaleType: 5 }) ],
    [ 'ventas-tipo-consigna',     sales.getVentasListWithPage, V({ idSaleType: 6, bPending: true }) ],
    [ 'ventas-folio',             sales.getVentasListWithPage, V({ search: '-2896' }) ],
    [ 'ventas-folio-inexistente', sales.getVentasListWithPage, V({ search: 'ZZZ999' }) ],

    // ── Listado de Taller ──
    [ 'taller-sin-filtro',        sales.getTallerPaginado, T() ],
    [ 'taller-pendientes',        sales.getTallerPaginado, T({ bPending: true }) ],
    [ 'taller-pagadas',           sales.getTallerPaginado, T({ bPagada: true }) ],
    [ 'taller-canceladas',        sales.getTallerPaginado, T({ bCancel: true }) ],
    [ 'taller-estatus-cancelado', sales.getTallerPaginado, T({ idTallerStatus: 7 }) ],
    [ 'taller-estatus-asignado',  sales.getTallerPaginado, T({ idTallerStatus: 3 }) ],
    [ 'taller-vencidas',          sales.getTallerPaginado, T({ bVencidos: true }) ],
    [ 'taller-por-tecnico',       sales.getTallerPaginado, T({ idTecnico: 8105 }) ],
    [ 'taller-por-folio',         sales.getTallerPaginado, T({ idSale: '2896' }) ],
    [ 'taller-rango',             sales.getTallerPaginado, T({ createDateStart: '2026-11-01', createDateEnd: '2026-11-30' }) ],
    [ 'taller-rango-vacio',       sales.getTallerPaginado, T({ createDateStart: '2030-01-01', createDateEnd: '2030-01-31' }) ],

    // ── Panel del director ──
    [ 'panel-cartera',            dash.getCartera, P() ],
    [ 'panel-cartera-top',        dash.getCarteraTop, P() ],
    [ 'panel-inventario',         dash.getInventario, P() ],
    [ 'panel-resumen-dia',        dash.getResumenDia, P() ],
    [ 'panel-por-vendedor',       dash.getResumenPorVendedor, P() ],
    [ 'panel-resumen-mes',        dash.getResumenMes, P() ],
    [ 'panel-operacion',          dash.getOperacion, P() ],

    // ── Combo de productos ──
    [ 'productos-todos',          products.cbxGetProductsCombo, C({ iOption: 2 }) ],
    [ 'productos-todos-pag',      products.cbxGetProductsCombo, C({ iOption: 2, start: 0, limit: 10 }) ],
    [ 'productos-todos-pag-2',    products.cbxGetProductsCombo, C({ iOption: 2, start: 10, limit: 10 }) ],
    [ 'productos-anillo',         products.cbxGetProductsCombo, C({ iOption: 2, search: 'anillo', start: 0, limit: 10 }) ],
    [ 'productos-cruz-10k',       products.cbxGetProductsCombo, C({ iOption: 2, search: 'cruz 10k', start: 0, limit: 10 }) ],
    [ 'productos-cruz-10k-pag-5', products.cbxGetProductsCombo, C({ iOption: 2, search: 'cruz 10k', start: 40, limit: 10 }) ],
    [ 'productos-pila',           products.cbxGetProductsCombo, C({ iOption: 2, search: 'pila', start: 0, limit: 10 }) ],
    [ 'productos-codigo',         products.cbxGetProductsCombo, C({ iOption: 2, search: '00009855', start: 0, limit: 10 }) ],
    [ 'productos-nada',           products.cbxGetProductsCombo, C({ iOption: 2, search: 'zzqqxx', start: 0, limit: 10 }) ],
    [ 'productos-con-existencia', products.cbxGetProductsCombo, C({ iOption: 1 }) ],
    [ 'productos-exist-pag',      products.cbxGetProductsCombo, C({ iOption: 1, start: 0, limit: 10 }) ],
    [ 'productos-exist-oro',      products.cbxGetProductsCombo, C({ iOption: 1, search: 'oro', start: 0, limit: 10 }) ],

    // ── Reportes (Etapa 2) ──
    [ 'rep-utilidad-mes',         repUtil.get_rep_getUtilidades, { startDate: '2026-08-01', endDate: '2026-08-31', idSucursal: 0, idUserLogON: ID_USER } ],
    [ 'rep-utilidad-anio',        repUtil.get_rep_getUtilidades, { startDate: '2025-11-21', endDate: '2026-11-21', idSucursal: 0, idUserLogON: ID_USER } ],
    [ 'rep-utilidad-vendedor',    repUtil.get_rep_getUtilidades, { startDate: '2026-01-01', endDate: '2026-11-21', idSucursal: 1, idSeller_idUser: 3924, idUserLogON: ID_USER } ],
    [ 'inf-financiera-mes',       finanzas.getInfFinanciera, { startDate: '2026-08-01', endDate: '2026-08-31', idSucursal: 0, idUserLogON: ID_USER } ],
    [ 'inf-financiera-anio',      finanzas.getInfFinanciera, { startDate: '2025-11-21', endDate: '2026-11-21', idSucursal: 0, idUserLogON: ID_USER } ],
    [ 'rep-pagos-mes',            sales.getRepPagosWithPage, { createDateStart: '2026-08-01', createDateEnd: '2026-08-31', start: 0, limiter: 10, idUserLogON: ID_USER, idSucursalLogON: 0 } ],
    [ 'rep-pagos-sin-fechas',     sales.getRepPagosWithPage, { start: 0, limiter: 10, idUserLogON: ID_USER, idSucursalLogON: 0 } ],
    [ 'rep-pagos-cliente',        sales.getRepPagosWithPage, { idCustomer: ID_CLIENTE, start: 0, limiter: 10, idUserLogON: ID_USER, idSucursalLogON: 0 } ],
    [ 'inv-fisico-lista',         products.getPhysicalInventoryListWithPage, { startDate: '2024-01-01', endDate: '2026-11-21', idSucursal: 1, start: 0, limiter: 10, idUserLogON: ID_USER } ],
    [ 'inv-fisico-audit',         products.getAuditPhysicalInventory, { sOption: 'G', idSucursal: 1, startDate: '2024-01-01', endDate: '2026-11-21', idUserLogON: ID_USER } ],
    [ 'metal-track-sucursal',     metal.getMetalInventarioTrack, { tipoPropietario: 'SUCURSAL', idPropietario: 1, tipoMetal: 'oro', start: 0, limiter: 10, idUserLogON: ID_USER } ],
    [ 'metal-track-rango',        metal.getMetalInventarioTrack, { tipoPropietario: 'SUCURSAL', idPropietario: 1, tipoMetal: 'oro', startDate: '2026-11-01', endDate: '2026-11-30', start: 0, limiter: 10, idUserLogON: ID_USER } ],

    // ── Comisiones, menú y TimeCard (Etapa 3) ──
    [ 'comisiones-lista',         comisiones.getComisionesListWithPage, { startDate: '2024-01-01', endDate: '2026-11-21', start: 0, limiter: 10, idUserLogON: ID_USER } ],
    [ 'menu-por-permisos',        auth.getMenuByPermissions, { idUser: ID_USER } ],
    [ 'timecard-semana',          timecard.getAsistenciaSemanal, { startDate: '2026-11-16', endDate: '2026-11-22' } ],
];

// Llama a un controlador como lo haría Express y regresa su respuesta.
const fn_llamar = ( fn, body ) => new Promise( ( resolve ) => {
    const res = { json: ( x ) => resolve( x ), status: () => res };
    Promise.resolve( fn( { body: JSON.parse( JSON.stringify( body ) ), idUserSesion: ID_USER }, res ) )
        .catch( ( e ) => resolve( { status: -1, message: 'EXCEPCION', data: String( e && e.message ) } ) );
});

// JSON con las llaves ordenadas: el orden de las columnas no es parte de
// la respuesta; los valores y sus tipos sí.
const fn_normal = ( x ) => {
    if( Array.isArray( x ) ) return x.map( fn_normal );
    if( x instanceof Date ) return x.toISOString();
    if( x && typeof x === 'object' ){
        return Object.keys( x ).sort().reduce( ( o, k ) => { o[ k ] = fn_normal( x[ k ] ); return o; }, {} );
    }
    return x;
};

// Lo que no es parte del resultado: la hora en que se calculó (caché).
const fn_sinVolatiles = ( x ) => JSON.stringify( x, ( k, v ) => ( k === 'calculadoEn' ? undefined : v ) );

// Primera diferencia entre dos respuestas, como ruta legible.
const fn_primeraDiferencia = ( a, b, ruta = '' ) => {
    if( typeof a !== typeof b || Array.isArray( a ) !== Array.isArray( b ) || ( a === null ) !== ( b === null ) ){
        return `${ ruta || '(raíz)' }: ${ JSON.stringify( a ) } -> ${ JSON.stringify( b ) }`;
    }
    if( a && typeof a === 'object' ){
        const aLlaves = [ ...new Set( [ ...Object.keys( a ), ...Object.keys( b ) ] ) ];
        for( const k of aLlaves ){
            if( k === 'calculadoEn' ) continue;
            const d = fn_primeraDiferencia( a[ k ], b[ k ], `${ ruta }${ Array.isArray( a ) ? `[${ k }]` : `.${ k }` }` );
            if( d ) return d;
        }
        return '';
    }
    return a === b ? '' : `${ ruta }: ${ JSON.stringify( a ) } -> ${ JSON.stringify( b ) }`;
};

const fn_medir = async ( fn, body ) => {
    let oResp = null;
    let iMejor = Infinity;
    // Dos corridas: se queda el mejor tiempo (la primera calienta cachés).
    for( let i = 0; i < 2; i++ ){
        const t0 = process.hrtime.bigint();
        oResp = await fn_llamar( fn, body );
        iMejor = Math.min( iMejor, Number( process.hrtime.bigint() - t0 ) / 1e6 );
    }
    return { oResp: fn_normal( oResp ), ms: Math.round( iMejor ) };
};

( async () => {

    const [ , , sModo, sCarpeta ] = process.argv;
    if( ![ 'guardar', 'comparar' ].includes( sModo ) || !sCarpeta ){
        console.log( 'Uso: node scripts/compara-respuestas-047.js guardar|comparar <carpeta>' );
        process.exit( 1 );
    }

    const sDir = path.resolve( sCarpeta );
    if( sModo === 'guardar' ) fs.mkdirSync( sDir, { recursive: true } );

    let iDiferencias = 0, iAntes = 0, iDespues = 0;
    const aTiempos = {};

    for( const [ sNombre, fn, body ] of CASOS ){

        if( typeof fn !== 'function' ){
            console.log( `SIN FUNCION  ${ sNombre }` );
            iDiferencias++;
            continue;
        }

        const { oResp, ms } = await fn_medir( fn, body );
        const sArchivo = path.join( sDir, sNombre + '.json' );
        const iFilas = Array.isArray( oResp?.data ) ? oResp.data.length
                     : Array.isArray( oResp?.data?.rows ) ? oResp.data.rows.length : '-';

        if( sModo === 'guardar' ){
            fs.writeFileSync( sArchivo, JSON.stringify( { ms, respuesta: oResp }, null, 1 ) );
            aTiempos[ sNombre ] = ms;
            iAntes += ms;
            console.log( `${ String( ms ).padStart( 6 ) } ms  status ${ oResp?.status }  filas ${ String( iFilas ).padStart( 3 ) }  ${ sNombre }` );
            continue;
        }

        if( !fs.existsSync( sArchivo ) ){
            console.log( `SIN BASE     ${ sNombre }` );
            iDiferencias++;
            continue;
        }

        const oBase = JSON.parse( fs.readFileSync( sArchivo, 'utf8' ) );
        const bIgual = fn_sinVolatiles( oBase.respuesta ) === fn_sinVolatiles( oResp );
        if( !bIgual ) iDiferencias++;
        iAntes += oBase.ms;
        iDespues += ms;
        console.log( `${ bIgual ? 'IGUAL   ' : 'DISTINTO' } ${ String( oBase.ms ).padStart( 6 ) } -> ${ String( ms ).padStart( 5 ) } ms  ${ sNombre }` );
        if( !bIgual ){
            console.log( `           ${ fn_primeraDiferencia( oBase.respuesta, JSON.parse( JSON.stringify( oResp ) ) ) }` );
        }
    }

    if( sModo === 'guardar' ){
        console.log( `\nLínea base guardada en ${ sDir }: ${ CASOS.length } casos, ${ ( iAntes / 1000 ).toFixed( 1 ) } s` );
    }else{
        console.log( `\n${ CASOS.length } casos · DIFERENCIAS: ${ iDiferencias } · ${ ( iAntes / 1000 ).toFixed( 1 ) } s -> ${ ( iDespues / 1000 ).toFixed( 1 ) } s` );
    }

    await dbConnection.close();
    process.exit( iDiferencias > 0 && sModo === 'comparar' ? 2 : 0 );

})().catch( ( e ) => { console.error( e ); process.exit( 1 ); } );
