// ══════════════════════════════════════════════════════════════════════════
// PRUEBA DE HUMO — BORRADOR INTERNO DE TALLER (analisis/041)
//
// Uso (desde Back/, con SQL/alter_taller_interno.sql ya corrido):
//
//   node smoke041.js [idUser] [idSucursal]
//
// idUser debe tener tall_CreateEditHeader y tall_CreateOrder (por omisión
// 3, admin; con un usuario sin esos permisos la conversión se rechaza) y estar configurado en la sucursal (por omisión 1).
//
// Llama a los controllers reales con un req/res simulado. Cada paso
// anota los contadores de COTI (6), TALL (5) y TALLR (7) antes y después.
// Al final borra todo lo que creó y regresa los contadores de
// ids_BySucursal a como estaban: deja la BD como estaba.
//
// OJO: la limpieza de borradores de más de 24 h es real — si en la BD hay
// borradores viejos de otra persona, esta prueba también los borra (es
// justo lo que hace el sistema al cerrar el modal).
// ══════════════════════════════════════════════════════════════════════════

require('dotenv').config();

const moment = require('moment');
const { dbConnection } = require('./database/config');
const {
    crearTallerInterno,
    convertirTallerInterno,
    descartarTallerInterno,
    addRefaccionTaller,
    getTallerPaginado
} = require('./controllers/salesController');

const idUser = Number(process.argv[2]) || 3;
const idSucursal = Number(process.argv[3]) || 1;

const aResultados = [];
const aTalleresCreados = new Set();

const fn_check = (sNombre, bOK, sDetalle = '') => {
    aResultados.push({ sNombre, bOK });
    console.log(`${ bOK ? 'OK  ' : 'FAIL' } ${ sNombre }${ sDetalle ? ' — ' + sDetalle : '' }`);
};

// Llama un controller como lo haría Express y regresa lo que mande a res.json.
const fn_call = (fnHandler, body) => new Promise((resolve, reject) => {
    const res = {
        json: (o) => resolve(o),
        status: () => res
    };
    Promise.resolve(fnHandler({ body: { idUserLogON: idUser, idSucursalLogON: idSucursal, ...body } }, res)).catch(reject);
});

const fn_q = (sql, replacements = {}) =>
    dbConnection.query(sql, { replacements, type: dbConnection.QueryTypes.SELECT });

const fn_x = (sql, replacements = {}) =>
    dbConnection.query(sql, { replacements });

let idTipoInt = 0;

const fn_contadores = async () => {
    const rows = await fn_q(
        `SELECT relation, MAX(id) AS id FROM ids_BySucursal WHERE relation IN ('5', '6', '7', :sInt) GROUP BY relation`,
        { sInt: String(idTipoInt) }
    );
    const o = { TALL: 0, COTI: 0, TALLR: 0, INT: 0 };
    for (const r of rows) {
        if (r.relation === '5') o.TALL = Number(r.id);
        if (r.relation === '6') o.COTI = Number(r.id);
        if (r.relation === '7') o.TALLR = Number(r.id);
        if (r.relation === String(idTipoInt)) o.INT = Number(r.id);
    }
    return o;
};

const fn_descContadores = (a, d) =>
    `COTI ${ a.COTI }→${ d.COTI }, TALL ${ a.TALL }→${ d.TALL }, TALLR ${ a.TALLR }→${ d.TALLR }`;

const fn_crear = async (bRapida = 0) => {
    const r = await fn_call(crearTallerInterno, { bRapida });
    if (r.status !== 0) {
        throw new Error(`crearTallerInterno: ${ r.message } ${ r.data || '' }`);
    }
    aTalleresCreados.add(Number(r.data.idTaller));
    return r.data;
};

const fn_capturar = async (oBorrador) => {
    const r = await fn_call(addRefaccionTaller, {
        idTaller: oBorrador.idTaller,
        idSale: oBorrador.idSale,
        refaccion: { idProduct: 0, productDesc: 'SMOKE 041 por definir', cantidad: 1, costo: 10, precio: 20 }
    });
    if (r.status !== 0) {
        throw new Error(`addRefaccionTaller: ${ r.message }`);
    }
    await fn_x(
        `INSERT INTO taller_mano_obra (createDate, idTaller, idSale, idUserTecnico, precio, idCreateUser)
         VALUES (:fecha, :idTaller, :idSale, :idUser, 50, :idUser)`,
        { fecha: moment().format('YYYY-MM-DD HH:mm:ss'), idTaller: oBorrador.idTaller, idSale: oBorrador.idSale, idUser }
    );
};

const fn_cuentaRenglones = async (idTaller, idSale) => {
    const [o] = await fn_q(
        `SELECT
            ( SELECT COUNT(*) FROM taller_refacciones WHERE idTaller = :idTaller AND idSale = :idSale ) AS iRef
            , ( SELECT COUNT(*) FROM taller_mano_obra WHERE idTaller = :idTaller AND idSale = :idSale ) AS iMO
            , ( SELECT COUNT(*) FROM taller_refacciones WHERE idTaller = :idTaller ) AS iRefTotal
            , ( SELECT COUNT(*) FROM taller_mano_obra WHERE idTaller = :idTaller ) AS iMOTotal`,
        { idTaller, idSale }
    );
    return o;
};

const fn_existeTaller = async (idTaller) => {
    const [o] = await fn_q(`SELECT idTaller, idSale, bInterno, idTallerStatus FROM taller WHERE idTaller = :idTaller`, { idTaller });
    return o || null;
};

const fn_encabezado = (idCustomer) => ({
    idSeller_idUser: idUser,
    idCustomer,
    descripcion: 'SMOKE 041',
    fechaIngreso: moment().format('YYYY-MM-DD'),
    fechaPrometidaEntrega: '',
    precioTotal: 70
});

// Borra un folio creado por la prueba (borrador o real) con todo lo suyo.
const fn_borrarFolio = async (idTaller) => {
    const o = await fn_existeTaller(idTaller);
    if (!o) return;
    const aTablas = [
        'taller_refacciones_log', 'taller_servicios_externos_log', 'taller_mano_obra_log',
        'taller_metal_agranel_log', 'taller_metal_cliente_log', 'taller_metal_final_log',
        'taller_refacciones', 'taller_servicios_externos', 'taller_mano_obra',
        'taller_metal_agranel', 'taller_metal_cliente', 'taller_metal_final',
        'taller_firmas_status', 'taller_comisiones', 'taller_responsables_devolucion'
    ];
    const transaction = await dbConnection.transaction();
    try {
        for (const t of aTablas) {
            await dbConnection.query(`DELETE FROM ${ t } WHERE idTaller = :idTaller`, { replacements: { idTaller }, transaction });
        }
        await dbConnection.query(`DELETE FROM taller_metal_cliente_img WHERE idTaller = :idTaller`, { replacements: { idTaller }, transaction });
        await dbConnection.query(`DELETE FROM taller WHERE idTaller = :idTaller`, { replacements: { idTaller }, transaction });
        await dbConnection.query(`DELETE FROM sales WHERE idSale = :idSale`, { replacements: { idSale: o.idSale }, transaction });
        await transaction.commit();
    } catch (error) {
        await transaction.rollback();
        console.error(`No se pudo borrar el folio de prueba #${ idTaller } (${ o.idSale }):`, error.message);
    }
};

const main = async () => {

    const [oTipo] = await fn_q(`SELECT idSaleType FROM sales_type WHERE sig = 'INT' LIMIT 1`);
    const [oCol] = await fn_q(`SELECT COUNT(*) AS n FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'taller' AND COLUMN_NAME = 'bInterno'`);

    if (!oTipo || Number(oCol.n) !== 1) {
        console.log('Falta correr SQL/alter_taller_interno.sql (tipo INT y/o columna taller.bInterno). No se hizo nada.');
        return;
    }

    idTipoInt = Number(oTipo.idSaleType);

    const [oCliente] = await fn_q(`SELECT idCustomer FROM customers WHERE active = 1 ORDER BY idCustomer DESC LIMIT 1`);

    // Contadores tal como están, para regresarlos al final.
    const aSnapshot = await fn_q(
        `SELECT keyx, idSucursal, relation, id, createDate FROM ids_BySucursal WHERE relation IN ('5', '6', '7', :sInt)`,
        { sInt: String(idTipoInt) }
    );

    console.log(`idUser ${ idUser }, sucursal ${ idSucursal }, tipo INT = ${ idTipoInt }, cliente ${ oCliente.idCustomer }`);
    console.log(`Contadores al inicio: ${ JSON.stringify(await fn_contadores()) }\n`);

    try {

        // ── 1. Crear + descartar no mueve COTI / TALL / TALLR ──
        {
            const a = await fn_contadores();
            const oB = await fn_crear(0);
            const rD = await fn_call(descartarTallerInterno, { idTaller: oB.idTaller });
            const d = await fn_contadores();
            fn_check('1. crear + descartar no mueve COTI/TALL/TALLR',
                rD.status === 0 && a.COTI === d.COTI && a.TALL === d.TALL && a.TALLR === d.TALLR,
                fn_descContadores(a, d));
            fn_check('1b. el borrador descartado ya no existe', !(await fn_existeTaller(oB.idTaller)));
        }

        // ── 2. Cotización: gasta solo COTI y conserva lo capturado ──
        let idTallerCoti = 0;
        {
            const oB = await fn_crear(0);
            await fn_capturar(oB);

            // El borrador no sale en la consulta de talleres.
            const rLista = await fn_call(getTallerPaginado, { idSale: oB.idSale, start: 0, limiter: 10 });
            fn_check('2a. el borrador no sale en getTallerPaginado',
                rLista.status === 0 && Number(rLista.data.count) === 0, `count ${ rLista.data && rLista.data.count }`);

            const a = await fn_contadores();
            const r = await fn_call(convertirTallerInterno, { idTaller: oB.idTaller, destino: 'COTIZACION', ...fn_encabezado(oCliente.idCustomer) });
            const d = await fn_contadores();
            idTallerCoti = oB.idTaller;

            fn_check('2b. convertir a cotización gasta solo COTI',
                r.status === 0 && d.COTI === a.COTI + 1 && d.TALL === a.TALL && d.TALLR === a.TALLR,
                `${ r.message } · ${ fn_descContadores(a, d) }`);

            const oT = await fn_existeTaller(oB.idTaller);
            const c = oT ? await fn_cuentaRenglones(oB.idTaller, oT.idSale) : {};
            fn_check('2c. folio COTI, bInterno 0, estatus 1, refacción y mano de obra bajo el folio real',
                !!oT && /^COTI/.test(oT.idSale) && Number(oT.bInterno) === 0 && Number(oT.idTallerStatus) === 1
                    && Number(c.iRef) === 1 && Number(c.iMO) === 1,
                oT ? `${ oT.idSale } ref ${ c.iRef } mo ${ c.iMO }` : 'no existe');

            // Control de 2a: un folio real sí sale con el mismo filtro.
            const rLista2 = await fn_call(getTallerPaginado, { idSale: oT.idSale, start: 0, limiter: 10 });
            fn_check('2d. (control) la cotización real sí sale en getTallerPaginado',
                rLista2.status === 0 && Number(rLista2.data.count) === 1, `count ${ rLista2.data && rLista2.data.count }`);
        }

        // ── 3. Pedido directo: gasta solo TALL, sin COTI ──
        {
            const oB = await fn_crear(0);
            await fn_capturar(oB);
            const a = await fn_contadores();
            const r = await fn_call(convertirTallerInterno, { idTaller: oB.idTaller, destino: 'PEDIDO', ...fn_encabezado(oCliente.idCustomer) });
            const d = await fn_contadores();

            fn_check('3a. convertir a pedido gasta solo TALL',
                r.status === 0 && d.TALL === a.TALL + 1 && d.COTI === a.COTI && d.TALLR === a.TALLR,
                `${ r.message } · ${ fn_descContadores(a, d) }`);

            const oT = await fn_existeTaller(oB.idTaller);
            const c = oT ? await fn_cuentaRenglones(oB.idTaller, oT.idSale) : {};
            const [oS] = oT ? await fn_q(`SELECT idSaleType FROM sales WHERE idSale = :idSale`, { idSale: oT.idSale }) : [];
            fn_check('3b. folio TALL en estatus 2, sales tipo 5, lo capturado bajo el folio real',
                !!oT && /^TALL\d/.test(oT.idSale) && Number(oT.idTallerStatus) === 2 && oS && Number(oS.idSaleType) === 5
                    && Number(c.iRef) === 1 && Number(c.iMO) === 1,
                oT ? `${ oT.idSale } ref ${ c.iRef } mo ${ c.iMO }` : 'no existe');
        }

        // ── 4. Rápida: gasta solo TALLR, sin COTI ──
        {
            const oB = await fn_crear(1);
            await fn_capturar(oB);
            const a = await fn_contadores();
            const r = await fn_call(convertirTallerInterno, { idTaller: oB.idTaller, destino: 'PEDIDO', ...fn_encabezado(oCliente.idCustomer) });
            const d = await fn_contadores();

            fn_check('4a. crear rápida gasta solo TALLR',
                r.status === 0 && d.TALLR === a.TALLR + 1 && d.COTI === a.COTI && d.TALL === a.TALL,
                `${ r.message } · ${ fn_descContadores(a, d) }`);

            const oT = await fn_existeTaller(oB.idTaller);
            const [oFirma] = await fn_q(`SELECT firma FROM taller_firmas_status WHERE idTaller = :idTaller AND idTallerStatus = 2`, { idTaller: oB.idTaller });
            fn_check('4b. folio TALLR en estatus 2 con firma aprobada (no pendiente)',
                !!oT && /^TALLR/.test(oT.idSale) && Number(oT.idTallerStatus) === 2 && oFirma && Number(oFirma.firma) === 1,
                oT ? oT.idSale : 'no existe');

            const rCoti = await fn_call(convertirTallerInterno, { idTaller: (await fn_crear(1)).idTaller, destino: 'COTIZACION', ...fn_encabezado(oCliente.idCustomer) });
            fn_check('4c. una rápida no se convierte en cotización', rCoti.status === 1, rCoti.message);
        }

        // ── 5. Descartar: borra el suyo con renglones y los de más de 24 h ──
        let idDescartado = 0;
        {
            const oX = await fn_crear(0);
            await fn_capturar(oX);
            const oViejo = await fn_crear(0);
            const oReciente = await fn_crear(0);
            idDescartado = oX.idTaller;

            const fn_hace = (iHoras) => moment().subtract(iHoras, 'hours').format('YYYY-MM-DD HH:mm:ss');
            await fn_x(`UPDATE taller SET createDate = :f WHERE idTaller = :idTaller`, { f: fn_hace(25), idTaller: oViejo.idTaller });
            await fn_x(`UPDATE taller SET createDate = :f WHERE idTaller = :idTaller`, { f: fn_hace(1), idTaller: oReciente.idTaller });
            // Un folio real viejo (la cotización del paso 2) no se toca.
            await fn_x(`UPDATE taller SET createDate = :f WHERE idTaller = :idTaller`, { f: fn_hace(48), idTaller: idTallerCoti });

            const r = await fn_call(descartarTallerInterno, { idTaller: oX.idTaller });
            const [oRestos] = await fn_q(
                `SELECT ( SELECT COUNT(*) FROM taller_refacciones WHERE idTaller = :id ) + ( SELECT COUNT(*) FROM taller_mano_obra WHERE idTaller = :id )
                      + ( SELECT COUNT(*) FROM taller_refacciones_log WHERE idTaller = :id ) + ( SELECT COUNT(*) FROM sales WHERE idSale = :idSale ) AS n`,
                { id: oX.idTaller, idSale: oX.idSale }
            );

            fn_check('5a. descartar borra el borrador con sus renglones',
                r.status === 0 && !(await fn_existeTaller(oX.idTaller)) && Number(oRestos.n) === 0, `restos ${ oRestos.n }`);
            fn_check('5b. el borrador de hace 25 h se borra en la misma llamada', !(await fn_existeTaller(oViejo.idTaller)));
            fn_check('5c. el borrador de hace 1 h no se toca', !!(await fn_existeTaller(oReciente.idTaller)));
            fn_check('5d. un folio real de hace 48 h no se toca', !!(await fn_existeTaller(idTallerCoti)));
        }

        // ── 6. Convertir un borrador ya eliminado ──
        {
            const r = await fn_call(convertirTallerInterno, { idTaller: idDescartado, destino: 'COTIZACION', ...fn_encabezado(oCliente.idCustomer) });
            fn_check('6. convertir un borrador eliminado responde "La captura expiró…"',
                r.status === 1 && /captura expir/i.test(r.message || '') && r.data && r.data.bCapturaExpirada === true, r.message);
        }

    } catch (error) {
        fn_check('Error inesperado', false, error.message);
    } finally {

        // ── Dejar la BD como estaba ──
        for (const idTaller of aTalleresCreados) {
            await fn_borrarFolio(idTaller);
        }

        await fn_x(`DELETE FROM ids_BySucursal WHERE relation IN ('5', '6', '7', :sInt)`, { sInt: String(idTipoInt) });
        for (const r of aSnapshot) {
            await fn_x(
                `INSERT INTO ids_BySucursal (keyx, idSucursal, relation, id, createDate) VALUES (:keyx, :idSucursal, :relation, :id, :createDate)`,
                { keyx: r.keyx, idSucursal: r.idSucursal, relation: r.relation, id: r.id, createDate: moment(r.createDate).format('YYYY-MM-DD HH:mm:ss') }
            );
        }

        console.log(`\nContadores al final: ${ JSON.stringify(await fn_contadores()) }`);
        console.log(`Folios de prueba borrados: ${ [ ...aTalleresCreados ].join(', ') }`);
    }

    const iOK = aResultados.filter(r => r.bOK).length;
    console.log(`\n${ iOK }/${ aResultados.length } OK`);
};

main()
    .catch(error => console.error('smoke041:', error))
    .finally(() => dbConnection.close());
