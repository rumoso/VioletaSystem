// Tope de los listados (analisis/047).
//
// Muchos endpoints pegaban `start` y `limiter` directo en el SQL
// (`call …( ${ start }, ${ limiter } )`) y ninguno los topaba: un cliente
// podía pedir cien mil renglones, o mandar texto en lugar de un número.
// Aquí, antes de llegar a cualquier controlador:
//   - `start` queda como entero >= 0;
//   - `limiter` queda como entero entre 1 y 200.
// Así lo que se pegue en el SQL siempre es un número.
//
// Excepción: las exportaciones a Excel piden TODO a propósito
// (pageSize 10,000,000) y no se topan; solo se vuelven entero.
const iTOPE = 200;

const RUTAS_EXPORTACION = [
    '/getInventaryListWithPage',              // Inventario y Compras por proveedor
    '/getInventarylog_devolution',            // Devolución de inventario
    '/getInventarylogParaFirmar',             // Verificación de entradas
    '/getPhysicalInventoryDetailListWithPage', // Inventario físico
    '/getRepPagosWithPage'                     // Reporte de Pagos / Ingresos: con bExportar tiene su propio tope (20,000)
];

const limiteListados = ( req, res, next ) => {

    const oBody = req.body;

    if( oBody && typeof oBody === 'object' && !Array.isArray( oBody ) ){

        if( Object.prototype.hasOwnProperty.call( oBody, 'start' ) ){
            oBody.start = Math.max( 0, parseInt( oBody.start, 10 ) || 0 );
        }

        if( Object.prototype.hasOwnProperty.call( oBody, 'limiter' ) ){
            const iPedido = parseInt( oBody.limiter, 10 );
            const bExportacion = RUTAS_EXPORTACION.some( ( r ) => req.path.endsWith( r ) );
            oBody.limiter = bExportacion
                ? ( iPedido > 0 ? iPedido : 10 )
                : Math.min( iTOPE, Math.max( 1, iPedido || 10 ) );
        }
    }

    next();
};

module.exports = { limiteListados, RUTAS_EXPORTACION, iTOPE };
