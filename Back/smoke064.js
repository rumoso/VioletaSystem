// ══════════════════════════════════════════════════════════════════════════
// PRUEBA DE HUMO — VENTA CERRADA: NO SE MODIFICA SIN PERMISO ESPECIAL
// (analisis/064-venta-cerrada-no-se-modifica-sin-permiso-especial.md)
//
// Uso (desde Back/):   node smoke064.js [carpetaRespaldo]
//
// Solo contra una base LOCAL cuyo nombre no diga "prod" (el ensayo), con
// SQL/insert_actions_ventas_cerrada_064.sql ya aplicado. Llama a los
// controladores reales con req/res simulados, sin levantar el servidor. No
// imprime credenciales ni códigos de autorización.
//
//   1. Respaldo (mysqldump) de las tablas que toca + CHECKSUM de cada una.
//   2. Crea ventas de prueba (SMK064-…) con sus renglones y pagos.
//   3. Los 9 casos de tareas/064 (T7).
//   4. Restaura el respaldo y compara los CHECKSUM: la base queda como
//      estaba.
// ══════════════════════════════════════════════════════════════════════════

require('dotenv').config();

const path = require('path');
const fs = require('fs');
const moment = require('moment');
const { spawnSync } = require('child_process');

const sServidor = String(process.env.SERVER || '').toLowerCase();
const sBase = String(process.env.DATABASE || '');

if (![ 'localhost', '127.0.0.1', '::1' ].includes(sServidor)) {
    console.error('ABORTA: el servidor de BD no es local.');
    process.exit(1);
}
if (!sBase || /prod/i.test(sBase)) {
    console.error('ABORTA: el nombre de la base está vacío o contiene "prod".');
    process.exit(1);
}

const { dbConnection } = require('./database/config');
const C = require('./controllers/salesController');
const { fn_tieneAccion } = require('./helpers/permisos');
const { ACCION_QUITAR_RENGLON, ACCION_VENTA_CERRADA } = require('./helpers/ventaCerrada');

const TABLAS = [ 'sales', 'salesdetail', 'payments', 'inventarylog', 'autorizaciones', 'sync_up', 'ids_by_user' ];
const PREFIJO = 'SMK064';
const BIN = process.env.MYSQL_BIN || 'C:/Program Files/MySQL/MySQL Server 8.0/bin';
const aConexion = [ '-h', process.env.SERVER, '-P', String(process.env.PORT_SQL || 3306), '-u', process.env.USERDB ];
const oEnv = { ...process.env, MYSQL_PWD: process.env.PASSWORD };

const aResultados = [];
const fn_check = (sNombre, bOK, sDetalle = '') => {
    aResultados.push({ sNombre, bOK: !!bOK });
    console.log(`${ bOK ? 'OK   ' : 'FALLA' } ${ sNombre }${ sDetalle ? ' — ' + sDetalle : '' }`);
};

const fn_sql = (sSQL, oRep = {}) => dbConnection.query(sSQL, { replacements: oRep, type: dbConnection.QueryTypes.SELECT });
const fn_exec = (sSQL, oRep = {}) => dbConnection.query(sSQL, { replacements: oRep });
const fn_r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const fn_llamar = (fnCtrl, body) => new Promise((resolve, reject) => {
    const res = { json: (o) => resolve(o), status: () => res };
    Promise.resolve(fnCtrl({ body }, res)).catch(reject);
});

const fn_checksums = async () => {
    const o = {};
    for (const t of TABLAS) {
        const [ r ] = await fn_sql(`CHECKSUM TABLE \`${ t }\``);
        o[ t ] = String(r.Checksum);
    }
    return o;
};

const fn_respaldo = () => {
    const sDir = process.argv[ 2 ] || path.join(require('os').tmpdir(), 'violeta-respaldos-smoke');
    fs.mkdirSync(sDir, { recursive: true });
    const sArchivo = path.join(sDir, `smoke064-${ sBase }-${ Date.now() }.sql`);
    const r = spawnSync(`${ BIN }/mysqldump.exe`, [
        ...aConexion, '--single-transaction', '--no-tablespaces', `--result-file=${ sArchivo }`, sBase, ...TABLAS
    ], { env: oEnv, encoding: 'utf8' });
    if (r.status !== 0 || !fs.existsSync(sArchivo) || fs.statSync(sArchivo).size === 0) {
        throw new Error('No se pudo hacer el respaldo con mysqldump: ' + String(r.stderr || r.error || '').replace(/password/ig, '***').slice(0, 200));
    }
    return sArchivo;
};

const fn_restaurar = (sArchivo) => {
    const r = spawnSync(`${ BIN }/mysql.exe`, [ ...aConexion, sBase ], { env: oEnv, input: fs.readFileSync(sArchivo), maxBuffer: 1024 * 1024 * 64 });
    if (r.status !== 0) {
        throw new Error('No se pudo restaurar: ' + String(r.stderr || r.error || '').replace(/password/ig, '***').slice(0, 200));
    }
};

( async () => {

    console.log(`Base: ${ sBase } (servidor local)`);

    let sRespaldo;
    try {
        sRespaldo = fn_respaldo();
    } catch (e) {
        console.error('ABORTA: ' + e.message);
        await dbConnection.close();
        process.exit(1);
    }
    console.log(`Respaldo previo: ${ sRespaldo }`);

    const oChecksumAntes = await fn_checksums();

    try {

        // ── Preparación ──────────────────────────────────────────────────
        const aUsuarios = await fn_sql(`SELECT idUser FROM users WHERE active = 1 ORDER BY idUser`);
        let idEspecial = 0, idNormal = 0, idNinguno = 0;
        for (const u of aUsuarios) {
            const bE = await fn_tieneAccion(u.idUser, ACCION_VENTA_CERRADA);
            const bN = await fn_tieneAccion(u.idUser, ACCION_QUITAR_RENGLON);
            if (!idEspecial && bE) { idEspecial = u.idUser; }
            if (!idNormal && bN && !bE) { idNormal = u.idUser; }
            if (!idNinguno && !bN && !bE) { idNinguno = u.idUser; }
        }
        if (!idEspecial || !idNormal || !idNinguno) {
            throw new Error(`Faltan usuarios para la prueba (especial ${ !!idEspecial }, normal ${ !!idNormal }, ninguno ${ !!idNinguno }).`);
        }
        console.log(`Con permiso especial: ${ idEspecial }; solo normal: ${ idNormal }; sin permisos: ${ idNinguno }`);

        const [ oBase ] = await fn_sql(`SELECT S.idCustomer, S.idSeller_idUser FROM sales AS S WHERE S.active = 1 AND S.idSucursal = 1 AND S.idSaleType = 2 ORDER BY S.keyx DESC LIMIT 1`);
        const [ oProd ] = await fn_sql(`SELECT idProduct FROM products WHERE active = 1 AND idSucursal = 1 ORDER BY idProduct DESC LIMIT 1`);
        const sAhora = moment().format('YYYY-MM-DD HH:mm:ss');
        let iVenta = 0;
        let iPago = 0;

        // aImportes: importe de cada renglón; aPagos: [ monto, active ].
        const fn_venta = async (idSaleType, aImportes, aPagos) => {
            const idSale = `${ PREFIJO }-${ ++iVenta }`;
            await fn_exec(
                `INSERT INTO sales ( idSale, createDate, idSucursal, idSeller_idUser, idCustomer, idSaleType, active )
                 VALUES ( :idSale, :f, 1, :idSeller, :idCustomer, :idSaleType, 1 )`,
                { idSale, f: sAhora, idSeller: oBase.idSeller_idUser, idCustomer: oBase.idCustomer, idSaleType });
            const aRenglones = [];
            for (const importe of aImportes) {
                await fn_exec(
                    `INSERT INTO salesdetail ( createDate, idSale, idProduct, cantidad, cost, precioUnitario, descuento, precio, importe, active, idSucursal )
                     VALUES ( :f, :idSale, :idProduct, 1, 0, :importe, 0, :importe, :importe, 1, 1 )`,
                    { f: sAhora, idSale, idProduct: oProd.idProduct, importe });
                const [ r ] = await fn_sql(`SELECT MAX(idSaleDetail) AS id FROM salesdetail WHERE idSale = :idSale`, { idSale });
                aRenglones.push(Number(r.id));
            }
            for (const [ pago, active ] of aPagos) {
                await fn_exec(
                    `INSERT INTO payments ( idPayment, createDate, idCaja, idRelation, relationType, idSeller_idUser, idFormaPago, pago, referencia, description, idFxRate, fxRate, pagoF, active )
                     VALUES ( :idPayment, :f, 1, :idSale, 'V', :idSeller, 1, :pago, '', 'Pago SMOKE064', 0, 0, 0, :active )`,
                    { idPayment: `${ PREFIJO }-P${ ++iPago }`, f: sAhora, idSale, idSeller: oBase.idSeller_idUser, pago, active });
            }
            return { idSale, aRenglones };
        };

        const fn_resumen = async (idSaleDetail) => (await fn_llamar(C.getResumenQuitarRenglon, { idSaleDetail })).data;
        const fn_quitar = (idSaleDetail, auth_idUser) => fn_llamar(C.disableSaleDetail, { idSaleDetail, auth_idUser, idUserLogON: idNinguno, idSucursalLogON: 1 });
        const fn_activo = async (idSaleDetail) => Number((await fn_sql(`SELECT active FROM salesdetail WHERE idSaleDetail = :id`, { id: idSaleDetail }))[ 0 ].active);
        const fn_venta_ahora = async (idSale) => (await dbConnection.query(`call getSaleByID( :idSale )`, { replacements: { idSale } }))[ 0 ];
        const fn_movs = async (idSale) => Number((await fn_sql(`SELECT COUNT(*) AS n FROM inventarylog WHERE description = :d`, { d: `Se regresa por cancelación de venta #${ idSale }` }))[ 0 ].n);
        const fn_auts = async (idSaleDetail) => fn_sql(`SELECT idUser, idRelation2 FROM autorizaciones WHERE relationType = 'salesdetail' AND idRelation = :id`, { id: String(idSaleDetail) });

        let r, o, v;

        // ── 1. Cerrada + solo permiso normal → niega ─────────────────────
        console.log('\n— 1. Cerrada, código con solo el permiso normal');
        const A = await fn_venta(2, [ 1500, 1450 ], [ [ 2950, 1 ] ]);
        o = await fn_resumen(A.aRenglones[ 0 ]);
        fn_check('1 el resumen dice cerrada y pide el permiso especial', o.bCerrada === true && o.actionName === ACCION_VENTA_CERRADA, JSON.stringify(o));
        r = await fn_quitar(A.aRenglones[ 0 ], idNormal);
        fn_check('1 niega con mensaje de venta cerrada', r.status === 1 && /cerrada/i.test(r.message), r.message);
        fn_check('1 la venta no cambia', await fn_activo(A.aRenglones[ 0 ]) === 1 && await fn_movs(A.idSale) === 0);
        r = await fn_quitar(A.aRenglones[ 0 ], 0);
        fn_check('1 sin autorizante también niega', r.status === 1 && await fn_activo(A.aRenglones[ 0 ]) === 1, r.message);

        // ── 2. Cerrada + permiso especial → quita ────────────────────────
        console.log('\n— 2. Cerrada, permiso especial');
        fn_check('2 el resumen avisa saldo a favor = importe quitado', o.saldoAFavor === 1500 && o.totalNuevo === 1450 && o.pagado === 2950);
        r = await fn_quitar(A.aRenglones[ 0 ], idEspecial);
        fn_check('2 quita el producto', r.status === 0 && await fn_activo(A.aRenglones[ 0 ]) === 0, r.message);
        fn_check('2 la respuesta trae el saldo a favor', fn_r2(r.saldoAFavor) === 1500, String(r.saldoAFavor));
        fn_check('2 la pieza regresa al inventario', await fn_movs(A.idSale) === 1);
        const aAut = await fn_auts(A.aRenglones[ 0 ]);
        fn_check('2 queda registrado quién autorizó', aAut.length === 1 && Number(aAut[ 0 ].idUser) === idEspecial && aAut[ 0 ].idRelation2 === A.idSale);

        // ── 9 (con el caso 2). El resumen coincide con la venta después ──
        v = await fn_venta_ahora(A.idSale);
        fn_check('9 total nuevo y saldo coinciden con la venta después', fn_r2(v.saleTotal) === o.totalNuevo && fn_r2(-v.pendingAmount) === o.saldoAFavor, `${ v.saleTotal } / ${ v.pendingAmount }`);

        // ── 3. Con pendiente y pagado ≤ total nuevo ──────────────────────
        console.log('\n— 3. Con pendiente, lo pagado no supera el nuevo total');
        const B = await fn_venta(1, [ 1000, 2000 ], [ [ 500, 1 ] ]);
        o = await fn_resumen(B.aRenglones[ 0 ]);
        fn_check('3 no cerrada, permiso normal, sin saldo', o.bCerrada === false && o.actionName === ACCION_QUITAR_RENGLON && o.saldoAFavor === 0, JSON.stringify(o));
        r = await fn_quitar(B.aRenglones[ 0 ], idNinguno);
        fn_check('3 sin permiso normal niega', r.status === 1 && await fn_activo(B.aRenglones[ 0 ]) === 1, r.message);
        r = await fn_quitar(B.aRenglones[ 0 ], idNormal);
        fn_check('3 con permiso normal quita, sin saldo ni autorización registrada', r.status === 0 && r.saldoAFavor === undefined && (await fn_auts(B.aRenglones[ 0 ])).length === 0, r.message);

        // ── 4. Con pendiente y pagado > total nuevo ──────────────────────
        console.log('\n— 4. Con pendiente, lo pagado supera el nuevo total');
        const D = await fn_venta(3, [ 1000, 2000 ], [ [ 2500, 1 ] ]);
        o = await fn_resumen(D.aRenglones[ 1 ]);
        fn_check('4 no cerrada, permiso normal, saldo 1500', o.bCerrada === false && o.actionName === ACCION_QUITAR_RENGLON && o.saldoAFavor === 1500, JSON.stringify(o));
        r = await fn_quitar(D.aRenglones[ 1 ], idNormal);
        fn_check('4 quita con permiso normal y regresa el saldo', r.status === 0 && fn_r2(r.saldoAFavor) === 1500, r.message);
        v = await fn_venta_ahora(D.idSale);
        fn_check('9 la venta queda con ese saldo', fn_r2(-v.pendingAmount) === 1500, String(v.pendingAmount));

        // ── 5. Pendiente que queda exacto ────────────────────────────────
        console.log('\n— 5. Con pendiente, queda exacta al quitar');
        const E = await fn_venta(1, [ 1000, 2000 ], [ [ 2000, 1 ] ]);
        o = await fn_resumen(E.aRenglones[ 0 ]);
        fn_check('5 permiso normal, sin saldo', o.bCerrada === false && o.saldoAFavor === 0 && o.totalNuevo === 2000, JSON.stringify(o));
        r = await fn_quitar(E.aRenglones[ 0 ], idNormal);
        fn_check('5 quita con permiso normal', r.status === 0, r.message);
        o = await fn_resumen(E.aRenglones[ 1 ]);
        fn_check('5 después ya está cerrada', o.bCerrada === true);

        // ── 6. Un solo renglón pagado ────────────────────────────────────
        console.log('\n— 6. Un solo renglón, pagado');
        const F = await fn_venta(2, [ 800 ], [ [ 800, 1 ] ]);
        o = await fn_resumen(F.aRenglones[ 0 ]);
        fn_check('6 saldo = todo lo pagado', o.bCerrada === true && o.totalNuevo === 0 && o.saldoAFavor === 800, JSON.stringify(o));

        // ── 7. Pago cancelado no cuenta ──────────────────────────────────
        console.log('\n— 7. Pago cancelado');
        const G = await fn_venta(2, [ 600, 400 ], [ [ 1000, 0 ] ]);
        o = await fn_resumen(G.aRenglones[ 0 ]);
        fn_check('7 pagado 0, no cerrada, sin saldo', o.pagado === 0 && o.bCerrada === false && o.saldoAFavor === 0, JSON.stringify(o));

        // ── 8. Consignación y taller: como hoy ───────────────────────────
        console.log('\n— 8. Consignación y taller');
        for (const t of [ 4, 5 ]) {
            const H = await fn_venta(t, [ 700, 300 ], [ [ 1000, 1 ] ]);
            o = await fn_resumen(H.aRenglones[ 0 ]);
            fn_check(`8 tipo ${ t }: no cuenta como cerrada`, o.bCerrada === false && o.actionName === ACCION_QUITAR_RENGLON);
            r = await fn_quitar(H.aRenglones[ 0 ], idNormal);
            fn_check(`8 tipo ${ t }: se quita con el permiso normal`, r.status === 0, r.message);
        }

        // ── Renglón inexistente o ya quitado ─────────────────────────────
        console.log('\n— Renglón ya quitado');
        r = await fn_llamar(C.getResumenQuitarRenglon, { idSaleDetail: A.aRenglones[ 0 ] });
        fn_check('resumen de un renglón ya quitado: status 1', r.status === 1, r.message);
        r = await fn_quitar(A.aRenglones[ 0 ], idEspecial);
        fn_check('quitar un renglón ya quitado: no hace nada', r.status === 1 && await fn_movs(A.idSale) === 1, r.message);

    } catch (e) {
        fn_check('Excepción en la prueba', false, e.message);
    } finally {

        console.log('\n— Limpieza');
        try {
            fn_restaurar(sRespaldo);
            const oDespues = await fn_checksums();
            for (const t of TABLAS) {
                fn_check(`Limpieza: ${ t } queda como estaba`, oDespues[ t ] === oChecksumAntes[ t ]);
            }
        } catch (e) {
            fn_check('Limpieza', false, e.message + ` — restaurar a mano: ${ sRespaldo }`);
        }

        const iOK = aResultados.filter((x) => x.bOK).length;
        console.log(`\nResultado: ${ iOK } de ${ aResultados.length }`);
        await dbConnection.close();
        process.exit(iOK === aResultados.length ? 0 : 1);
    }

} )();
