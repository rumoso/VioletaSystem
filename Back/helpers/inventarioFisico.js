// ══════════════════════════════════════════════════════════════
// INVENTARIO FÍSICO CON MOVIMIENTOS DURANTE EL CONTEO
// (analisis/063-inventario-fisico-con-movimientos-durante-el-conteo.md)
//
// La FOTO (`physical_inventory_detail.cCantidad`) se conserva: no hay
// recálculo automático. Al consultar un inventario abierto se compara
// con la existencia de ese instante y el usuario decide, renglón por
// renglón: Emparejar foto, Contar de nuevo o Conservar foto.
//
// - Existencia = SUM(inventarylog.cantidad) de los renglones activos con
//   las dos firmas (el criterio de siempre). Se calcula al consultar.
// - Renglón inconsistente = inventario abierto, existencia ≠ foto y
//   existencia ≠ `cExistenciaRevisada` (lo que había cuando se decidió
//   conservar la foto; NULL si nunca se decidió).
// - Sugerencia: sin contar, o contado con la existencia actual →
//   EMPAREJAR; contado y la existencia cambió después (o se contó antes
//   de este cambio, sin `cExistenciaAlContar`) → CONTAR_DE_NUEVO.
//   "Conservar foto" nunca se sugiere.
//
// Toda comparación va redondeada a 2 decimales.
// ══════════════════════════════════════════════════════════════

const { dbConnection } = require('../database/config');

const fn_r2 = (v) => Math.round((parseFloat(v) || 0) * 100) / 100;

const SUGERENCIA_EMPAREJAR = 'EMPAREJAR';
const SUGERENCIA_CONTAR_DE_NUEVO = 'CONTAR_DE_NUEVO';

// Condición de existencia que cuenta (activa y con las dos firmas).
const SQL_IL_CUENTA = 'IL.active = 1 AND IL.firmaVer = 1 AND IL.firmaMost = 1';

// Condición de "pendiente de autorizar": activo y le falta alguna firma.
const SQL_IL_PENDIENTE = 'IL.active = 1 AND ( IFNULL(IL.firmaVer, 0) = 0 OR IFNULL(IL.firmaMost, 0) = 0 )';

// Derivada con la existencia de los productos de un inventario, en una
// sola consulta. Se une como `LEFT JOIN ( … ) AS EX ON EX.idProduct =
// PID.idProduct`. Usa el parámetro `:idPhysicalInventory`.
const SQL_EXISTENCIA_INVENTARIO = `(
    SELECT IL.idProduct, ROUND( SUM( IL.cantidad ), 2 ) AS cExistencia
    FROM inventarylog AS IL
    WHERE ${ SQL_IL_CUENTA }
      AND IL.idProduct IN ( SELECT PIDX.idProduct FROM physical_inventory_detail AS PIDX
                            WHERE PIDX.idPhysicalInventory = :idPhysicalInventory )
    GROUP BY IL.idProduct
)`;

// Existencia actual redondeada, con el alias EX de la derivada.
const SQL_EXISTENCIA_ACTUAL = 'ROUND( IFNULL( EX.cExistencia, 0 ), 2 )';

// Condición de "renglón inconsistente sin decidir" (alias PID, P y EX).
// Quien la usa garantiza que el inventario está abierto (idStatus <> 4).
// Única fuente para el detalle, el filtro, los contadores y el bloqueo al
// terminar.
const fn_sqlInconsistente = (sPID = 'PID', sP = 'P') => `(
    ${ sPID }.active = 1 AND ${ sP }.active = 1
    AND ${ SQL_EXISTENCIA_ACTUAL } <> ROUND( IFNULL( ${ sPID }.cCantidad, 0 ), 2 )
    AND ( ${ sPID }.cExistenciaRevisada IS NULL
          OR ROUND( ${ sPID }.cExistenciaRevisada, 2 ) <> ${ SQL_EXISTENCIA_ACTUAL } )
)`;

// Productos con movimientos posteriores a la foto (decididos o no).
const SQL_CON_MOVIMIENTOS = `( ${ SQL_EXISTENCIA_ACTUAL } <> ROUND( IFNULL( PID.cCantidad, 0 ), 2 ) )`;

// Existencia actual de un producto.
const fn_existencia = async (idProduct, transaction) => {

    const [ r ] = await dbConnection.query(
        `SELECT ROUND( IFNULL( SUM( IL.cantidad ), 0 ), 2 ) AS cExistencia
         FROM inventarylog AS IL
         WHERE IL.idProduct = :idProduct AND ${ SQL_IL_CUENTA }`,
        { replacements: { idProduct }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    return fn_r2(r ? r.cExistencia : 0);

};

// Existencia actual de muchos productos. Devuelve Map idProduct → existencia.
const fn_existenciaProductos = async (aIdProducts, transaction) => {

    const ids = [ ...new Set( (aIdProducts || []).map(Number).filter((n) => n > 0) ) ];
    const mapa = new Map();
    ids.forEach((id) => mapa.set(id, 0));

    if (ids.length === 0) {
        return mapa;
    }

    const filas = await dbConnection.query(
        `SELECT IL.idProduct, ROUND( SUM( IL.cantidad ), 2 ) AS cExistencia
         FROM inventarylog AS IL
         WHERE IL.idProduct IN (:ids) AND ${ SQL_IL_CUENTA }
         GROUP BY IL.idProduct`,
        { replacements: { ids }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    for (const f of filas) {
        mapa.set(Number(f.idProduct), fn_r2(f.cExistencia));
    }

    return mapa;

};

// Piezas de movimientos activos a los que les falta alguna firma
// (entradas y devoluciones de inventario sin autorizar). No cambian la
// existencia hasta que se firman. Devuelve { cPendiente, iMovimientos }.
const fn_pendienteAutorizar = async (idProduct, transaction) => {

    const [ r ] = await dbConnection.query(
        `SELECT COUNT(*) AS iMovimientos, ROUND( IFNULL( SUM( ABS( IL.cantidad ) ), 0 ), 2 ) AS cPendiente
         FROM inventarylog AS IL
         WHERE IL.idProduct = :idProduct AND ${ SQL_IL_PENDIENTE }`,
        { replacements: { idProduct }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    return {
        cPendiente: fn_r2(r ? r.cPendiente : 0),
        iMovimientos: Number(r ? r.iMovimientos : 0)
    };

};

// ¿Se contó el renglón? Contado = tiene fecha de conteo o algo en mostrador.
const fn_contado = (oRenglon) =>
    oRenglon.conteoDate != null || fn_r2(oRenglon.cMostrador) !== 0;

// Sugerencia para un renglón inconsistente (para uno consistente, null).
const fn_sugerencia = (oRenglon, cExistenciaActual) => {

    const cActual = fn_r2(cExistenciaActual);

    if (!fn_contado(oRenglon)) {
        return SUGERENCIA_EMPAREJAR;
    }

    if (oRenglon.cExistenciaAlContar == null) {
        // Contado antes de este cambio: no se sabe con qué existencia.
        return SUGERENCIA_CONTAR_DE_NUEVO;
    }

    return fn_r2(oRenglon.cExistenciaAlContar) === cActual
        ? SUGERENCIA_EMPAREJAR
        : SUGERENCIA_CONTAR_DE_NUEVO;

};

// Recalcula `physical_inventory.bOK` (1 = ningún renglón con diferencia),
// con el mismo criterio que los SP viejos.
const fn_recalcularBOKInventario = async (idPhysicalInventory, transaction) => {

    await dbConnection.query(
        `UPDATE physical_inventory AS PII
         SET PII.bOK = CASE WHEN ( SELECT COUNT(*) FROM physical_inventory_detail AS PID
                                   WHERE PID.idPhysicalInventory = :idPhysicalInventory AND PID.bOK = 0 ) = 0
                            THEN 1 ELSE 0 END
         WHERE PII.idPhysicalInventory = :idPhysicalInventory`,
        { replacements: { idPhysicalInventory }, transaction }
    );

};

// Tipo del movimiento deducido de la descripción (inventarylog no guarda
// tipo) y de si está en `inventarylog_devolution`.
const fn_tipoMovimiento = (sDescripcion, bDevolucion) => {

    const s = String(sDescripcion || '').trim();

    if (bDevolucion || /^Devoluci[oó]n/i.test(s)) { return 'Devolución de inventario'; }
    if (/^Salida por Venta/i.test(s)) { return 'Venta'; }
    if (/cancelaci[oó]n/i.test(s)) { return 'Cancelación de venta'; }
    if (/cuadre de inventario f[ií]sico/i.test(s)) { return 'Cuadre de inventario físico'; }
    if (/consignaci[oó]n/i.test(s)) { return 'Consignación'; }
    if (/taller|refacci/i.test(s)) { return 'Taller'; }
    if (/^(Entrada|COMPRA|Carga inicial)/i.test(s)) { return 'Entrada de inventario'; }

    return 'Otro';

};

module.exports = {
    fn_r2,
    SUGERENCIA_EMPAREJAR,
    SUGERENCIA_CONTAR_DE_NUEVO,
    SQL_IL_CUENTA,
    SQL_IL_PENDIENTE,
    SQL_EXISTENCIA_INVENTARIO,
    SQL_EXISTENCIA_ACTUAL,
    SQL_CON_MOVIMIENTOS,
    fn_sqlInconsistente,
    fn_existencia,
    fn_existenciaProductos,
    fn_pendienteAutorizar,
    fn_contado,
    fn_sugerencia,
    fn_recalcularBOKInventario,
    fn_tipoMovimiento
};
