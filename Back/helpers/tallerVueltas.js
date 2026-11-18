// ══════════════════════════════════════════════════════════════
// VUELTAS DE UNA GARANTÍA (analisis/034-reabrir-garantia-entregada.md)
//
// Una garantía entregada se puede reabrir: la pieza vuelve a entrar con
// el mismo folio en una vuelta nueva, que arranca en blanco. Lo de las
// vueltas anteriores queda en consulta.
//
// Una vuelta es una VENTANA DE TIEMPO: va de la reapertura anterior a la
// siguiente (`taller_vueltas.fechaReapertura`). Lo que se capturó en ella
// se reconoce por su `createDate` — renglones de detalle, pagos, firmas
// y movimientos de metal ya lo traen, y lo de una vuelta cerrada no se
// puede modificar, así que la fecha no se mueve. Un folio sin
// reaperturas tiene una sola ventana, desde 1000-01-01: todo lo de
// siempre sigue funcionando igual.
//
// `taller.precioTotal` sigue siendo lo que vale la venta del folio (la
// suma de todas sus vueltas): los pagos, los cortes y los reportes lo
// leen así. El precio de la vuelta actual es ese total menos lo guardado
// en `taller_vueltas.precioTotal`.
// ══════════════════════════════════════════════════════════════

const { dbConnection } = require('../database/config');

const D_SIEMPRE_INICIO = '1000-01-01 00:00:00';
const D_SIEMPRE_FIN = '9999-12-31 23:59:59';

const MSG_VUELTA_ANTERIOR = 'Eso es de una vuelta anterior de la garantía: ya no se puede modificar.';

// SQL: inicio de la vuelta actual del folio cuyo idTaller es `sIdTaller`
// (una columna o un parámetro).
const sqlInicioVuelta = (sIdTaller) =>
    `IFNULL( ( SELECT MAX( TVI.fechaReapertura ) FROM taller_vueltas AS TVI WHERE TVI.idTaller = ${ sIdTaller } ), '${ D_SIEMPRE_INICIO }' )`;

// SQL: el renglón `sAlias` (con idTaller y createDate) es de la vuelta
// actual de su folio.
const sqlDeVueltaActual = (sAlias) => `${ sAlias }.createDate >= ${ sqlInicioVuelta(`${ sAlias }.idTaller`) }`;

// Tablas de detalle que se pueden revisar con `fn_esDeVueltaAnterior`.
// Lista cerrada: el nombre va dentro del SQL.
const _TABLAS_DETALLE = {
    taller_refacciones: 'idRefaccion',
    taller_servicios_externos: 'idServicioExternoDetalle',
    taller_metal_agranel: 'idMetalAgranel',
    taller_metal_cliente: 'idMetalCliente',
    taller_metal_final: 'idMetalFinal',
    taller_mano_obra: 'idManoObra'
};

// ¿El renglón es de una vuelta ya cerrada? Lo de una vuelta anterior ya
// está en la pieza del cliente: modificarlo o quitarlo regresaría al
// inventario material que el cliente se llevó.
const fn_esDeVueltaAnterior = async (sTabla, id, transaction = null) => {

    const sColumna = _TABLAS_DETALLE[ sTabla ];

    if (!sColumna || !(Number(id) > 0)) {
        return false;
    }

    const [oFila] = await dbConnection.query(
        `SELECT CASE WHEN X.createDate < ${ sqlInicioVuelta('X.idTaller') } THEN 1 ELSE 0 END AS bAnterior
         FROM ${ sTabla } AS X
         WHERE X.${ sColumna } = :id
         LIMIT 1`,
        { replacements: { id }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    return !!oFila && Number(oFila.bAnterior) === 1;
};

// Lo que valen las vueltas cerradas del folio.
const fn_precioVueltasAnteriores = async (idTaller, transaction = null) => {

    const [oSuma] = await dbConnection.query(
        `SELECT ROUND( IFNULL( SUM( precioTotal ), 0), 2) AS total FROM taller_vueltas WHERE idTaller = :idTaller`,
        { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    return Number(oSuma?.total) || 0;
};

// Ventana de una vuelta del folio: [dInicio, dFin). Si `iVueltaPedida`
// no viene o no existe, la actual. Las fechas salen ya formateadas desde
// MySQL para volver a usarse como parámetro sin pasar por zonas horarias.
const fn_getVentanaVuelta = async (idTaller, iVueltaPedida = 0, transaction = null) => {

    const [oTaller] = await dbConnection.query(
        `SELECT IFNULL( iVuelta, 1) AS iVuelta FROM taller WHERE idTaller = :idTaller LIMIT 1`,
        { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    const iVueltaActual = Number(oTaller?.iVuelta) || 1;

    const aCerradas = await dbConnection.query(
        `SELECT iVuelta, DATE_FORMAT( fechaReapertura, '%Y-%m-%d %H:%i:%s') AS dReapertura
         FROM taller_vueltas WHERE idTaller = :idTaller ORDER BY iVuelta`,
        { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    const iPedida = Number(iVueltaPedida) || 0;
    const iVuelta = iPedida >= 1 && iPedida <= iVueltaActual ? iPedida : iVueltaActual;

    const oAnterior = aCerradas.find(v => Number(v.iVuelta) === iVuelta - 1);
    const oEsta = aCerradas.find(v => Number(v.iVuelta) === iVuelta);

    return {
        iVuelta,
        iVueltaActual,
        bActual: iVuelta === iVueltaActual,
        dInicio: oAnterior ? oAnterior.dReapertura : D_SIEMPRE_INICIO,
        dFin: iVuelta === iVueltaActual || !oEsta ? D_SIEMPRE_FIN : oEsta.dReapertura
    };
};

module.exports = {
    MSG_VUELTA_ANTERIOR
    , sqlInicioVuelta
    , sqlDeVueltaActual
    , fn_esDeVueltaAnterior
    , fn_precioVueltasAnteriores
    , fn_getVentanaVuelta
};
