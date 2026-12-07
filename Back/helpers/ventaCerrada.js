// Venta cerrada: no se modifica sin permiso especial (analisis/064).
//
// Un solo cálculo, en el servidor, de lo que pasa al quitar un renglón de
// una venta: lo usan la consulta previa (para advertir en pantalla) y
// `disableSaleDetail` (para decidir qué permiso exige). El Front no hace
// restas.
//
// Venta cerrada = contado, crédito o apartado, activa, con pagos y con el
// pendiente en cero. Pagos cancelados no cuentan. Todo redondeado a 2.

const { dbConnection } = require('../database/config');

const ACCION_QUITAR_RENGLON = 'ventas_CancelarSaleDetail';
const ACCION_VENTA_CERRADA = 'ventas_ModificarVentaCerrada';

// Tipos de venta a los que aplica la regla: 1 Crédito, 2 Contado, 3 Apartado.
const TIPOS_CON_CIERRE = [ 1, 2, 3 ];

const fn_r2 = ( n ) => Math.round( ( Number( n ) || 0 ) * 100 ) / 100;

// Regresa null si el renglón no existe o ya no está activo.
const fn_resumenQuitarRenglon = async ( idSaleDetail, transaction = null ) => {

    const [ oRenglon ] = await dbConnection.query(
        `SELECT SD.idSaleDetail, SD.idSale, SD.idProduct, SD.cantidad, SD.importe
              , S.idSaleType, S.active AS saleActive
         FROM salesdetail AS SD
         INNER JOIN sales AS S ON S.idSale = SD.idSale
         WHERE SD.idSaleDetail = :idSaleDetail AND SD.active = 1`,
        { replacements: { idSaleDetail }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    if( !oRenglon ){
        return null;
    }

    const [ oTotal ] = await dbConnection.query(
        `SELECT ROUND( IFNULL( SUM( importe ), 0 ), 2 ) AS total
         FROM salesdetail
         WHERE idSale = :idSale AND active = 1`,
        { replacements: { idSale: oRenglon.idSale }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    // Mismo criterio que getSaleByID: pagos activos de la venta.
    const [ oPagado ] = await dbConnection.query(
        `SELECT ROUND( IFNULL( SUM( pago ), 0 ), 2 ) AS pagado
         FROM payments
         WHERE relationType IN ( 'V', 'A' ) AND idRelation = :idSale AND active = 1`,
        { replacements: { idSale: oRenglon.idSale }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    const total = fn_r2( oTotal.total );
    const pagado = fn_r2( oPagado.pagado );
    const importeRenglon = fn_r2( oRenglon.importe );
    const pendiente = fn_r2( total - pagado );
    const totalNuevo = fn_r2( total - importeRenglon );
    const saldoAFavor = Math.max( 0, fn_r2( pagado - totalNuevo ) );

    const bCerrada = TIPOS_CON_CIERRE.includes( Number( oRenglon.idSaleType ) )
        && Number( oRenglon.saleActive ) === 1
        && pagado > 0
        && pendiente <= 0;

    return {
        idSaleDetail: oRenglon.idSaleDetail,
        idSale: oRenglon.idSale,
        idSaleType: oRenglon.idSaleType,
        total,
        pagado,
        pendiente,
        importeRenglon,
        totalNuevo,
        saldoAFavor,
        bCerrada,
        actionName: bCerrada ? ACCION_VENTA_CERRADA : ACCION_QUITAR_RENGLON
    };

};

module.exports = {
    ACCION_QUITAR_RENGLON,
    ACCION_VENTA_CERRADA,
    fn_resumenQuitarRenglon
};
