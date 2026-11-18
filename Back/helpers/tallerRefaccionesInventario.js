// ══════════════════════════════════════════════════════════════
// REFACCIONES DEL TALLER CON INVENTARIO
// (analisis/033-refacciones-con-inventario.md)
//
// Una refacción de producto saca piezas del inventario desde que se
// agrega a un folio que ya es Pedido, y las regresa al quitarla o al
// cancelar el taller. En Cotización solo se valida que alcance: las
// piezas salen cuando la cotización se convierte en Pedido.
//
// `taller_refacciones.bAfectoInventario` dice si las piezas del renglón
// están FUERA del inventario. Es la única fuente para saber qué
// regresar: un renglón en 0 nunca sacó nada (cotización, "Por definir",
// o capturado antes de este cambio) y quitarlo no regresa nada.
//
// La existencia es la misma que muestra el combo de productos
// (`cbxGetProductsCombo`): lo que suma `inventarylog` con las entradas
// ya firmadas. Los movimientos se escriben ahí igual que una venta
// (firmas en 1), con el folio en la descripción, para que el kardex del
// producto diga a dónde se fueron las piezas.
//
// Todo corre dentro de la transacción de quien llama, con los renglones
// de `products` bloqueados (FOR UPDATE): dos capturas al mismo tiempo no
// pueden tomar la misma última pieza.
// ══════════════════════════════════════════════════════════════

const { dbConnection } = require('../database/config');

const _fn_num = (v) => Math.round((parseFloat(v) || 0) * 100) / 100;

// `products.idProduct = 0` es el producto interno de sobres de taller:
// con él se guardan las "Por definir". Nunca mueve inventario.
const _fn_esProducto = (idProduct) => Number(idProduct) > 0;

// Existencia por producto, con los productos bloqueados hasta el COMMIT.
// Devuelve Map idProduct → { nombre, existencia }.
const fn_existenciaProductos = async (aIdProducts, transaction) => {

    const ids = [ ...new Set( aIdProducts.map(Number).filter(_fn_esProducto) ) ];
    const mapa = new Map();

    if (ids.length === 0) {
        return mapa;
    }

    const productos = await dbConnection.query(
        `SELECT P.idProduct, CONCAT( P.barCode, ' - ', P.name ) AS nombre
         FROM products AS P
         WHERE P.idProduct IN (:ids)
         FOR UPDATE`,
        { replacements: { ids }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    const existencias = await dbConnection.query(
        `SELECT IL.idProduct, ROUND( SUM( IL.cantidad ), 2 ) AS existencia
         FROM inventarylog AS IL
         WHERE IL.idProduct IN (:ids)
           AND IL.active = 1
           AND IL.firmaVer = 1
           AND IL.firmaMost = 1
         GROUP BY IL.idProduct`,
        { replacements: { ids }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    for (const p of productos) {
        mapa.set(Number(p.idProduct), { nombre: p.nombre, existencia: 0 });
    }

    for (const e of existencias) {
        const o = mapa.get(Number(e.idProduct));
        if (o) {
            o.existencia = _fn_num(e.existencia);
        }
    }

    return mapa;

};

// Escribe los movimientos en `inventarylog` en un solo INSERT.
// aMovimientos: [{ idProduct, cantidad (negativa = salida), descripcion }]
const _fn_registrarMovimientos = async (aMovimientos, oGetDateNow, idUser, idUserAutorizante, transaction) => {

    const filas = aMovimientos
        .filter(m => _fn_esProducto(m.idProduct) && _fn_num(m.cantidad) !== 0)
        .map(m => [
            oGetDateNow, idUser, Number(m.idProduct), _fn_num(m.cantidad),
            String(m.descripcion).substring(0, 500),
            1, 1, 1, '', 0, 0, Number(idUserAutorizante) || 0
        ]);

    if (filas.length === 0) {
        return;
    }

    await dbConnection.query(
        `INSERT INTO inventarylog
            ( createDate, idUser, idProduct, cantidad, description,
              active, firmaVer, firmaMost, noEntrada, firmaVerNoUser, firmaMostNoUser, idUserAutorizante )
         VALUES :filas`,
        { replacements: { filas }, type: dbConnection.QueryTypes.INSERT, transaction }
    );

};

const _fn_mensajeFaltante = (sNombre, nHay) =>
    `Solo hay ${ _fn_num(nHay) } en existencia de ${ sNombre }.`;

// Ajusta el inventario por el cambio de UN renglón: alta (oAntes null),
// edición o baja (oDespues null). Mueve solo la diferencia por producto:
// de 2 a 3 piezas sale una; cambiar de producto regresa el anterior y
// saca el nuevo.
//
//   oAntes / oDespues: { idProduct, cantidad, bAfectoInventario }
//   bMueveInventario:  false en Cotización (solo se valida)
//
// Devuelve { bOK, message, bAfectoInventario } — bAfectoInventario es
// lo que debe quedar en el renglón. Si no alcanza no escribe nada.
const fn_ajustarInventarioRenglon = async ({
    oAntes = null,
    oDespues = null,
    bMueveInventario,
    idSale,
    sMotivoRegreso,
    oGetDateNow,
    idUser,
    transaction
}) => {

    // Piezas fuera del inventario antes y después, por producto.
    const fuera = new Map();
    const sumar = (idProduct, n) => fuera.set(idProduct, _fn_num((fuera.get(idProduct) || 0) + n));

    const idAntes = oAntes ? Number(oAntes.idProduct) : 0;
    const nFueraAntes = ( oAntes && Number(oAntes.bAfectoInventario) === 1 && _fn_esProducto(idAntes) )
        ? _fn_num(oAntes.cantidad) : 0;

    const idDespues = oDespues ? Number(oDespues.idProduct) : 0;
    const nDespues = oDespues ? _fn_num(oDespues.cantidad) : 0;
    const nFueraDespues = ( bMueveInventario && _fn_esProducto(idDespues) ) ? nDespues : 0;

    if (nFueraAntes > 0) sumar(idAntes, -nFueraAntes);
    if (nFueraDespues > 0) sumar(idDespues, nFueraDespues);

    const mapa = await fn_existenciaProductos([ idAntes, idDespues ], transaction);

    // Validar también en Cotización: el renglón no puede pedir más de lo
    // que hay, contando lo que él mismo ya tenía fuera.
    if (_fn_esProducto(idDespues)) {

        const oProd = mapa.get(idDespues);

        if (!oProd) {
            return { bOK: false, message: 'El producto ya no existe.' };
        }

        const nDisponible = _fn_num( oProd.existencia + ( idAntes === idDespues ? nFueraAntes : 0 ) );

        if (nDespues > nDisponible) {
            return { bOK: false, message: _fn_mensajeFaltante(oProd.nombre, nDisponible) };
        }
    }

    const aMovimientos = [];

    for (const [idProduct, nDelta] of fuera) {
        if (nDelta > 0) {
            aMovimientos.push({ idProduct, cantidad: -nDelta, descripcion: `Salida por taller #${ idSale }` });
        } else if (nDelta < 0) {
            aMovimientos.push({ idProduct, cantidad: -nDelta, descripcion: `Regresa de taller #${ idSale }: ${ sMotivoRegreso }` });
        }
    }

    await _fn_registrarMovimientos(aMovimientos, oGetDateNow, idUser, 0, transaction);

    return { bOK: true, message: '', bAfectoInventario: nFueraDespues > 0 ? 1 : 0 };

};

// Renglones de producto del folio que todavía no sacan sus piezas
// (los que traía la cotización). Con bSoloValidar no escribe nada: sirve
// para revisar ANTES de generar el folio del Pedido y no gastar un
// número de folio en un intento que no va a pasar.
//
// Devuelve { bOK, message }.
const fn_aplicarRefaccionesPendientes = async ({ idTaller, idSale, oGetDateNow, idUser, transaction, bSoloValidar = false }) => {

    const pendientes = await dbConnection.query(
        `SELECT R.idProduct, ROUND( SUM( R.cantidad ), 2 ) AS cantidad
         FROM taller_refacciones AS R
         WHERE R.idTaller = :idTaller
           AND R.idProduct > 0
           AND R.bAfectoInventario = 0
         GROUP BY R.idProduct`,
        { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    if (pendientes.length === 0) {
        return { bOK: true, message: '' };
    }

    const mapa = await fn_existenciaProductos(pendientes.map(p => p.idProduct), transaction);
    const aFaltantes = [];

    for (const p of pendientes) {
        const oProd = mapa.get(Number(p.idProduct));
        const nHay = oProd ? oProd.existencia : 0;
        if (_fn_num(p.cantidad) > nHay) {
            aFaltantes.push(`${ oProd ? oProd.nombre : 'producto ' + p.idProduct } (pide ${ _fn_num(p.cantidad) }, hay ${ _fn_num(nHay) })`);
        }
    }

    if (aFaltantes.length > 0) {
        return {
            bOK: false,
            message: `No alcanza el inventario de las refacciones: ${ aFaltantes.join('; ') }.`
        };
    }

    if (bSoloValidar) {
        return { bOK: true, message: '' };
    }

    await _fn_registrarMovimientos(
        pendientes.map(p => ({ idProduct: p.idProduct, cantidad: -_fn_num(p.cantidad), descripcion: `Salida por taller #${ idSale }` })),
        oGetDateNow, idUser, 0, transaction
    );

    await dbConnection.query(
        `UPDATE taller_refacciones
         SET bAfectoInventario = 1
         WHERE idTaller = :idTaller
           AND idProduct > 0
           AND bAfectoInventario = 0`,
        { replacements: { idTaller }, type: dbConnection.QueryTypes.UPDATE, transaction }
    );

    return { bOK: true, message: '' };

};

// Cancelación del taller: regresa todo lo que el folio tiene fuera y
// apaga la bandera. Devuelve cuántas piezas regresaron.
const fn_regresarRefaccionesTaller = async ({ idTaller, idSale, sMotivo, oGetDateNow, idUser, idUserAutorizante = 0, transaction }) => {

    const fuera = await dbConnection.query(
        `SELECT R.idProduct, ROUND( SUM( R.cantidad ), 2 ) AS cantidad
         FROM taller_refacciones AS R
         WHERE R.idTaller = :idTaller
           AND R.idProduct > 0
           AND R.bAfectoInventario = 1
         GROUP BY R.idProduct`,
        { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    if (fuera.length === 0) {
        return 0;
    }

    await fn_existenciaProductos(fuera.map(f => f.idProduct), transaction);

    await _fn_registrarMovimientos(
        fuera.map(f => ({ idProduct: f.idProduct, cantidad: _fn_num(f.cantidad), descripcion: `Regresa de taller #${ idSale }: ${ sMotivo }` })),
        oGetDateNow, idUser, idUserAutorizante, transaction
    );

    await dbConnection.query(
        `UPDATE taller_refacciones
         SET bAfectoInventario = 0
         WHERE idTaller = :idTaller
           AND bAfectoInventario = 1`,
        { replacements: { idTaller }, type: dbConnection.QueryTypes.UPDATE, transaction }
    );

    return fuera.reduce((n, f) => _fn_num(n + _fn_num(f.cantidad)), 0);

};

module.exports = {
    fn_existenciaProductos
    , fn_ajustarInventarioRenglon
    , fn_aplicarRefaccionesPendientes
    , fn_regresarRefaccionesTaller
};
