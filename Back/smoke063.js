// ══════════════════════════════════════════════════════════════════════════
// PRUEBA DE HUMO — INVENTARIO FÍSICO CON MOVIMIENTOS DURANTE EL CONTEO
// (analisis/063-inventario-fisico-con-movimientos-durante-el-conteo.md)
//
// Uso (desde Back/):   node smoke063.js [carpetaRespaldo]
//
// Solo contra una base LOCAL cuyo nombre no diga "prod" (el ensayo), con
// SQL/alter_inventario_fisico_063.sql ya aplicado. Llama a los
// controladores reales con req/res simulados, sin levantar el servidor. No
// imprime credenciales ni códigos de autorización.
//
//   1. Respaldo (mysqldump) de las tablas que toca + CHECKSUM de cada una.
//   2. Crea una sucursal inactiva y productos de prueba (SMK063-…), con su
//      existencia inicial, e inventarios físicos de prueba (SMK063-…).
//   3. Los 12 criterios de tareas/063 (T13).
//   4. Borra lo creado y compara los CHECKSUM: la base queda como estaba
//      (salvo los AUTO_INCREMENT).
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
const C = require('./controllers/productsController');
const { fn_tieneAccion } = require('./helpers/permisos');

const TABLAS = [ 'inventarylog', 'physical_inventory', 'physical_inventory_detail', 'products', 'sucursales', 'sync_up' ];
const PREFIJO = 'SMK063';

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
    const sArchivo = path.join(sDir, `smoke063-${ sBase }-${ Date.now() }.sql`);
    const sDump = process.env.MYSQLDUMP || 'C:/Program Files/MySQL/MySQL Server 8.0/bin/mysqldump.exe';
    const r = spawnSync(sDump, [
        '-h', process.env.SERVER, '-P', String(process.env.PORT_SQL || 3306), '-u', process.env.USERDB,
        '--single-transaction', '--no-tablespaces', `--result-file=${ sArchivo }`, sBase, ...TABLAS
    ], { env: { ...process.env, MYSQL_PWD: process.env.PASSWORD }, encoding: 'utf8' });
    if (r.status !== 0 || !fs.existsSync(sArchivo) || fs.statSync(sArchivo).size === 0) {
        throw new Error('No se pudo hacer el respaldo con mysqldump: ' + String(r.stderr || r.error || '').replace(/password/ig, '***').slice(0, 200));
    }
    return sArchivo;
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

    const sSufijo = String(Date.now()).slice(-6);
    const aProductos = [];       // ids creados
    const aInventarios = [];     // ids creados
    let idSucursalOtra = 0;

    try {

        // ── Preparación ──────────────────────────────────────────────────
        const aCandidatos = await fn_sql(`SELECT idUser FROM users WHERE active = 1 ORDER BY idUser`);
        let idAuth = 0;
        let idSinPermiso = 0;
        for (const u of aCandidatos) {
            const bM = await fn_tieneAccion(u.idUser, 'inv_ModifMostradorInventarioFisico');
            if (!idAuth && bM && await fn_tieneAccion(u.idUser, 'inv_TerminarinventarioFisico')
                && await fn_tieneAccion(u.idUser, 'inv_VerificarInventarioFisico')) {
                idAuth = u.idUser;
            }
            if (!idSinPermiso && !bM) {
                idSinPermiso = u.idUser;
            }
            if (idAuth && idSinPermiso) { break; }
        }
        if (!idAuth || !idSinPermiso) {
            throw new Error('No hay usuario con las acciones de inventario físico o uno sin ellas.');
        }
        console.log(`Usuario que autoriza: ${ idAuth }; usuario sin permiso: ${ idSinPermiso }`);

        const [ oBaseProd ] = await fn_sql(`SELECT idFamily, idGroup, idQuality, idOrigin FROM products WHERE active = 1 AND idSucursal = 1 LIMIT 1`);

        await fn_exec(`INSERT INTO sucursales ( createDate, name, description, address, active ) VALUES ( NOW(), :n, '', '', 0 )`, { n: `${ PREFIJO } sucursal de prueba` });
        const [ oSuc ] = await fn_sql(`SELECT MAX(idSucursal) AS id FROM sucursales WHERE name = :n`, { n: `${ PREFIJO } sucursal de prueba` });
        idSucursalOtra = Number(oSuc.id);

        const sHace2Dias = moment().subtract(2, 'days').format('YYYY-MM-DD HH:mm:ss');
        const sHace1Min = moment().subtract(1, 'minutes').format('YYYY-MM-DD HH:mm:ss');

        const fn_producto = async (sClave, iExistencia, idSucursal = 1) => {
            const sBar = `${ PREFIJO }-${ sSufijo }-${ sClave }`;
            await fn_exec(
                `INSERT INTO products ( createDate, idSucursal, idFamily, idGroup, idQuality, idOrigin, idSupplier, barCode, name, gramos, cost, price, active, bSalable )
                 VALUES ( NOW(), :idSucursal, :idFamily, :idGroup, :idQuality, :idOrigin, NULL, :barCode, :name, 0, 10, 25, 1, 1 )`,
                { ...oBaseProd, idSucursal, barCode: sBar, name: `PRODUCTO ${ PREFIJO } ${ sClave }` });
            const [ o ] = await fn_sql(`SELECT idProduct FROM products WHERE barCode = :barCode`, { barCode: sBar });
            aProductos.push(o.idProduct);
            if (iExistencia) {
                await fn_mov(o.idProduct, iExistencia, 1, 1, 'Carga inicial SMOKE063', sHace2Dias);
            }
            return { idProduct: o.idProduct, barCode: sBar };
        };

        const fn_mov = async (idProduct, cantidad, firmaVer = 1, firmaMost = 1, description = 'Salida por Venta SMOKE063', sFecha = null) => {
            await fn_exec(
                `INSERT INTO inventarylog ( createDate, idUser, idProduct, cantidad, description, active, firmaVer, firmaMost, noEntrada, firmaVerNoUser, firmaMostNoUser, idUserAutorizante )
                 VALUES ( :f, :idUser, :idProduct, :cantidad, :description, 1, :firmaVer, :firmaMost, '', 0, 0, 0 )`,
                { f: sFecha || moment().format('YYYY-MM-DD HH:mm:ss'), idUser: idAuth, idProduct, cantidad, description, firmaVer, firmaMost });
            const [ o ] = await fn_sql(`SELECT MAX(idInventarylog) AS id FROM inventarylog WHERE idProduct = :idProduct`, { idProduct });
            return o.id;
        };

        const fn_existencia = async (idProduct) => {
            const [ o ] = await fn_sql(`SELECT ROUND( IFNULL( SUM(cantidad), 0 ), 2 ) AS e FROM inventarylog WHERE idProduct = :idProduct AND active = 1 AND firmaVer = 1 AND firmaMost = 1`, { idProduct });
            return fn_r2(o.e);
        };

        // Inventario como lo genera generatePhysicInventory: foto = existencia.
        let iInv = 0;
        const fn_inventario = async (bBlock, aProds, idSucursal = 1) => {
            iInv++;
            const id = `${ PREFIJO }-${ sSufijo }-${ iInv }`;
            await fn_exec(
                `INSERT INTO physical_inventory ( idPhysicalInventory, createDate, idSucursal, idStatus, idUser, bOK, active, bBlock )
                 VALUES ( :id, :f, :idSucursal, 1, :idUser, 0, 1, :bBlock )`,
                { id, f: sHace1Min, idSucursal, idUser: idAuth, bBlock });
            aInventarios.push(id);
            for (const p of aProds) {
                const e = await fn_existencia(p.idProduct);
                await fn_exec(
                    `INSERT INTO physical_inventory_detail ( idPhysicalInventory, idSucursal, idProduct, cost, price, cCantidad, cMostrador, cDiff, comments, bOK, active )
                     VALUES ( :id, :idSucursal, :idProduct, 10, 25, :e, 0, :e, '', 0, 1 )`,
                    { id, idSucursal, idProduct: p.idProduct, e });
            }
            return id;
        };

        const fn_detalle = async (id, extra = {}) => {
            const r = await fn_llamar(C.getPhysicalInventoryDetailListWithPage, { idPhysicalInventory: id, iOption: 1, start: 0, limiter: 1000, ...extra });
            return r.data.rows || [];
        };
        const fn_renglon = async (id, p) => (await fn_detalle(id)).find((r) => Number(r.idProduct) === Number(p.idProduct));
        const fn_header = async (id) => (await fn_llamar(C.getPhysicalInventoryHeader, { idPhysicalInventory: id })).data;
        const fn_scan = (id, p, cantidad = 1) => fn_llamar(C.verifyPhysicalInventoryDetail, { idPhysicalInventory: id, barCode: p.barCode, cantidad, idUserLogON: idAuth });
        const fn_decidir = (fn, id, aIds, bTodos = false, auth = idAuth) =>
            fn_llamar(fn, { idPhysicalInventory: id, idPhysicalInventoryDetail: aIds, bTodos, auth_idUser: auth, idUserLogON: idAuth });
        const fn_estatus = (id, idStatus, auth = idAuth) =>
            fn_llamar(C.changeStatusPhysicalInventory, { idPhysicalInventory: id, idStatus, auth_idUser: auth, idUserLogON: idAuth });
        const fn_ajustes = (id) => fn_sql(`SELECT idProduct, ROUND(cantidad, 2) AS cantidad FROM inventarylog WHERE description = CONCAT('Se afecta por cuadre de inventario físico #', :id) ORDER BY idProduct`, { id });
        const fn_status = async (id) => Number((await fn_sql(`SELECT idStatus FROM physical_inventory WHERE idPhysicalInventory = :id`, { id }))[ 0 ].idStatus);

        // ── 1. Sin movimientos posteriores: todo igual que hoy ───────────
        console.log('\n— 1. Sin movimientos posteriores');
        const Q1 = await fn_producto('Q1', 3);
        const Q2 = await fn_producto('Q2', 2);
        const invA = await fn_inventario(1, [ Q1, Q2 ]);
        const invB = await fn_inventario(1, [ Q1, Q2 ]);
        for (const [ p, n ] of [ [ Q1, 3 ], [ Q2, 1 ] ]) {
            const r = await fn_scan(invA, p, n);
            fn_check(`1 escaneo nuevo ${ p.barCode.slice(-2) } responde 1`, r.status === 1, r.message);
            const [ rv ] = await dbConnection.query(`call verifyPhysicalInventoryDetail(:id, :bar, :n, :u)`, { replacements: { id: invB, bar: p.barCode, n, u: idAuth } });
            fn_check(`1 escaneo SP viejo ${ p.barCode.slice(-2) } responde 1`, Number(rv.out_id) === 1);
        }
        const dA = await fn_detalle(invA);
        const dB = await fn_detalle(invB);
        const fn_firma = (a) => a.map((r) => `${ r.idProduct }:${ r.cCantidad }/${ r.cMostrador }/${ r.cDiff }/${ r.bOK }`).sort().join('|');
        fn_check('1 detalle igual que con el SP viejo', fn_firma(dA) === fn_firma(dB), fn_firma(dA));
        fn_check('1 sin columna Inventario actual ni inconsistencias', dA.every((r) => r.cInventarioActual === null && r.bInconsistente === 0 && r.sSugerencia === null));
        const [ hSPB ] = await dbConnection.query(`call getPhysicalInventoryHeader(:id)`, { replacements: { id: invB } });
        const hB = await fn_header(invB);
        const aCampos = [ 'idStatus', 'bOK', 'bOKNow', 'faltantePz', 'faltanteCostMXN', 'faltantePriceMXN', 'sobrantePz', 'sobranteCostMXN', 'sobrantePriceMXN', 'bBlock', 'createDateDate', 'userName' ];
        fn_check('1 encabezado nuevo = SP viejo', aCampos.every((k) => String(hSPB[ k ]) === String(hB[ k ])), JSON.stringify(aCampos.map((k) => [ k, hSPB[ k ], hB[ k ] ]).filter((x) => String(x[ 1 ]) !== String(x[ 2 ]))));
        const hA = await fn_header(invA);
        fn_check('1 encabezado: 0 inconsistencias, faltante 1', hA.iInconsistentes === 0 && fn_r2(hA.faltantePz) === 1, `inc=${ hA.iInconsistentes } falt=${ hA.faltantePz }`);
        let r = await fn_estatus(invA, 4, idSinPermiso);
        fn_check('1 terminar sin permiso: rechazado', r.status === 1 && await fn_status(invA) === 1, r.message);
        r = await fn_estatus(invA, 4);
        fn_check('1 terminar (nuevo) aceptado', r.status === 0 && await fn_status(invA) === 4, r.message);
        await dbConnection.query(`call changeStatusPhysicalInventory(:f, :id, 4, :u, :u)`, { replacements: { f: moment().format('YYYY-MM-DD HH:mm:ss'), id: invB, u: idAuth } });
        const aAjA = await fn_ajustes(invA);
        const aAjB = await fn_ajustes(invB);
        fn_check('1 mismo ajuste que el SP viejo (Q2 −1)', JSON.stringify(aAjA) === JSON.stringify(aAjB) && aAjA.length === 1 && fn_r2(aAjA[ 0 ].cantidad) === -1, JSON.stringify(aAjA));
        const dA4 = await fn_detalle(invA);
        fn_check('1 terminado: sin inventario actual ni marcas', dA4.every((r2) => r2.cInventarioActual === null && r2.bInconsistente === 0));

        // ── 2. Foto 10, −2 y +5 autorizadas → 13 ─────────────────────────
        console.log('\n— 2. Foto 10, −2 y +5 autorizadas');
        const R1 = await fn_producto('R1', 10);
        const R2 = await fn_producto('R2', 4);
        const R3 = await fn_producto('R3', 6);
        const R4 = await fn_producto('R4', 5);
        const R5 = await fn_producto('R5', 7); // sin movimientos
        const invC = await fn_inventario(1, [ R1, R2, R3, R4, R5 ]);
        await fn_mov(R1.idProduct, -2);
        const idEnt = await fn_mov(R1.idProduct, 5, 0, 0, 'Entrada de inventario SMOKE063');
        let rC1 = await fn_renglon(invC, R1);
        fn_check('2 entrada sin firmas: inventario actual = 8', rC1.cInventarioActual === 8, String(rC1.cInventarioActual));
        await fn_exec(`UPDATE inventarylog SET firmaVer = 1 WHERE idInventarylog = :id`, { id: idEnt });
        rC1 = await fn_renglon(invC, R1);
        fn_check('2 con una firma sigue en 8', rC1.cInventarioActual === 8, String(rC1.cInventarioActual));
        await fn_exec(`UPDATE inventarylog SET firmaMost = 1 WHERE idInventarylog = :id`, { id: idEnt });
        rC1 = await fn_renglon(invC, R1);
        fn_check('2 autorizada: inventario actual 13, foto 10', rC1.cInventarioActual === 13 && rC1.cCantidad === 10, `${ rC1.cInventarioActual } / ${ rC1.cCantidad }`);
        fn_check('2 inconsistente, sugerencia emparejar', rC1.bInconsistente === 1 && rC1.sSugerencia === 'EMPAREJAR', rC1.sSugerencia);
        const rC5 = await fn_renglon(invC, R5);
        fn_check('2 producto sin cambio: inventario actual vacío', rC5.cInventarioActual === null && rC5.bInconsistente === 0);
        const aFiltro = await fn_detalle(invC, { bSoloConMovimientos: true });
        fn_check('2 sale con el filtro de movimientos (y R5 no)', aFiltro.some((x) => x.idProduct === R1.idProduct) && !aFiltro.some((x) => x.idProduct === R5.idProduct), `${ aFiltro.length } renglones`);
        const oMov = await fn_llamar(C.getMovimientosPhysicalInventoryDetail, { idPhysicalInventory: invC, idProduct: R1.idProduct });
        const aTipos = oMov.data.rows.map((m) => `${ m.tipo }:${ m.cantidad }:${ m.bCuenta }`);
        fn_check('2 movimientos desde la creación (venta −2, entrada +5; sin la carga inicial)', JSON.stringify(aTipos) === JSON.stringify([ 'Venta:-2:1', 'Entrada de inventario:5:1' ]), JSON.stringify(aTipos));

        // ── 3. Emparejar varios y bTodos ─────────────────────────────────
        console.log('\n— 3. Emparejar varios y todos');
        await fn_mov(R2.idProduct, -1);
        await fn_mov(R3.idProduct, 1);
        await fn_mov(R4.idProduct, -1);
        let hC = await fn_header(invC);
        fn_check('3 encabezado: 4 inconsistencias', hC.iInconsistentes === 4, String(hC.iInconsistentes));
        const rC2 = await fn_renglon(invC, R2);
        r = await fn_decidir(C.emparejarPhysicalInventoryDetail, invC, [ rC1.idPhysicalInventoryDetail, rC2.idPhysicalInventoryDetail ], false, idSinPermiso);
        fn_check('3 emparejar sin permiso: rechazado', r.status === 1 && /autorizaci/i.test(r.message), r.message);
        r = await fn_decidir(C.emparejarPhysicalInventoryDetail, invC, [ rC1.idPhysicalInventoryDetail, rC2.idPhysicalInventoryDetail ]);
        fn_check('3 emparejar 2 seleccionados', r.status === 0 && r.data.iAfectados === 2, r.message);
        rC1 = await fn_renglon(invC, R1);
        const rC2b = await fn_renglon(invC, R2);
        fn_check('3 R1: foto 13, original 10, diferencia 13, ya no inconsistente', rC1.cCantidad === 13 && rC1.cCantidadOriginal === 10 && rC1.cDiff === 13 && rC1.bInconsistente === 0 && rC1.cInventarioActual === null);
        fn_check('3 R2: foto 3, original 4', rC2b.cCantidad === 3 && rC2b.cCantidadOriginal === 4);
        r = await fn_decidir(C.emparejarPhysicalInventoryDetail, invC, [ rC1.idPhysicalInventoryDetail ]);
        fn_check('3 emparejar uno que ya no es inconsistente: lo ignora', r.status === 1 && r.data.iAfectados === 0, r.message);

        // ── 4. Conservar la foto ─────────────────────────────────────────
        console.log('\n— 4. Conservar la foto');
        const rC4 = await fn_renglon(invC, R4);
        r = await fn_decidir(C.conservarFotoPhysicalInventoryDetail, invC, [ rC4.idPhysicalInventoryDetail ]);
        fn_check('4 conservar foto', r.status === 0 && r.data.iAfectados === 1, r.message);
        let rC4b = await fn_renglon(invC, R4);
        fn_check('4 foto sin cambio (5), ya no inconsistente, sigue en el filtro', rC4b.cCantidad === 5 && rC4b.bInconsistente === 0 && rC4b.cInventarioActual === 4 && rC4b.bConservada === 1
            && (await fn_detalle(invC, { bSoloConMovimientos: true })).some((x) => x.idProduct === R4.idProduct));
        r = await fn_decidir(C.emparejarPhysicalInventoryDetail, invC, [], true);
        fn_check('3 bTodos empareja el único sin decidir (R3), no el conservado', r.status === 0 && r.data.iAfectados === 1, r.message);
        const rC3 = await fn_renglon(invC, R3);
        fn_check('3 R3: foto 7, original 6', rC3.cCantidad === 7 && rC3.cCantidadOriginal === 6);
        rC4b = await fn_renglon(invC, R4);
        fn_check('4 el conservado no se emparejó con bTodos', rC4b.cCantidad === 5 && rC4b.cCantidadOriginal === null);
        hC = await fn_header(invC);
        fn_check('4 encabezado: 0 inconsistencias', hC.iInconsistentes === 0, String(hC.iInconsistentes));
        await fn_mov(R4.idProduct, -1);
        rC4b = await fn_renglon(invC, R4);
        fn_check('4 nuevo movimiento: vuelve a ser inconsistente', rC4b.bInconsistente === 1 && rC4b.cInventarioActual === 3, String(rC4b.cInventarioActual));

        // ── 5. Terminar con inconsistencias sin decidir ──────────────────
        console.log('\n— 5. Terminar con inconsistencias');
        const iLogAntes = (await fn_sql(`SELECT COUNT(*) AS n FROM inventarylog WHERE idProduct IN (:ids)`, { ids: aProductos }))[ 0 ].n;
        r = await fn_estatus(invC, 4);
        fn_check('5 rechazado y dice cuántas', r.status === 1 && r.data.iInconsistentes === 1 && /Hay 1 producto/.test(r.message) && await fn_status(invC) === 1, r.message);
        const iLogDespues = (await fn_sql(`SELECT COUNT(*) AS n FROM inventarylog WHERE idProduct IN (:ids)`, { ids: aProductos }))[ 0 ].n;
        fn_check('5 sin ajuste de inventario', Number(iLogAntes) === Number(iLogDespues));
        const invCnr = await fn_inventario(0, [ R5 ]);
        await fn_mov(R5.idProduct, -1);
        r = await fn_estatus(invCnr, 4);
        fn_check('5 no real con inconsistencia: también rechazado', r.status === 1 && r.data.iInconsistentes === 1, r.message);

        // ── 6. 5 → venta 1 → cuentan 4 → emparejar ───────────────────────
        console.log('\n— 6. Vendido antes de contar');
        const S6 = await fn_producto('S6', 5);
        const invD = await fn_inventario(1, [ S6 ]);
        await fn_mov(S6.idProduct, -1);
        r = await fn_scan(invD, S6, 4);
        let rD = await fn_renglon(invD, S6);
        fn_check('6 contado 4 con inventario 4: sugerencia emparejar', rD.sSugerencia === 'EMPAREJAR' && rD.cExistenciaAlContar === 4 && rD.cMostrador === 4, rD.sSugerencia);
        r = await fn_decidir(C.emparejarPhysicalInventoryDetail, invD, [ rD.idPhysicalInventoryDetail ]);
        rD = await fn_renglon(invD, S6);
        fn_check('6 emparejado: diferencia 0', rD.cDiff === 0 && rD.bOK === 1);
        r = await fn_estatus(invD, 4);
        fn_check('6 terminado sin ajuste, existencia 4', r.status === 0 && (await fn_ajustes(invD)).length === 0 && await fn_existencia(S6.idProduct) === 4, r.message);

        // ── 7. 5 → cuentan 5 → venta 1 → contar de nuevo ─────────────────
        console.log('\n— 7. Vendido después de contar');
        const S7 = await fn_producto('S7', 5);
        const invE = await fn_inventario(1, [ S7 ]);
        await fn_scan(invE, S7, 5);
        await fn_mov(S7.idProduct, -1);
        let rE = await fn_renglon(invE, S7);
        fn_check('7 sugerencia contar de nuevo', rE.sSugerencia === 'CONTAR_DE_NUEVO', rE.sSugerencia);
        r = await fn_decidir(C.recontarPhysicalInventoryDetail, invE, [ rE.idPhysicalInventoryDetail ], false, idSinPermiso);
        fn_check('7 contar de nuevo sin permiso: rechazado', r.status === 1, r.message);
        r = await fn_decidir(C.recontarPhysicalInventoryDetail, invE, [ rE.idPhysicalInventoryDetail ]);
        rE = await fn_renglon(invE, S7);
        fn_check('7 conteo en 0, como no contado, sugerencia emparejar', r.status === 0 && rE.cMostrador === 0 && rE.cDiff === 5 && rE.conteoDate === null && rE.sSugerencia === 'EMPAREJAR', `${ rE.cMostrador } ${ rE.sSugerencia }`);
        await fn_scan(invE, S7, 4);
        rE = await fn_renglon(invE, S7);
        fn_check('7 recontado 4: sugerencia emparejar', rE.sSugerencia === 'EMPAREJAR', rE.sSugerencia);
        await fn_decidir(C.emparejarPhysicalInventoryDetail, invE, [ rE.idPhysicalInventoryDetail ]);
        rE = await fn_renglon(invE, S7);
        r = await fn_estatus(invE, 4);
        fn_check('7 diferencia 0, terminado sin ajuste, existencia 4', rE.cDiff === 0 && r.status === 0 && (await fn_ajustes(invE)).length === 0 && await fn_existencia(S7.idProduct) === 4);

        // ── 8. 5 → venta 1 → cuentan 3 → emparejar: faltante 1 ───────────
        console.log('\n— 8. Faltante real');
        const S8 = await fn_producto('S8', 5);
        const invF = await fn_inventario(1, [ S8 ]);
        await fn_mov(S8.idProduct, -1);
        await fn_scan(invF, S8, 2);
        let rF = await fn_renglon(invF, S8);
        r = await fn_llamar(C.updateMostradorPhysicalInventoryDetail, { idPhysicalInventory: invF, idPhysicalInventoryDetail: rF.idPhysicalInventoryDetail, cantidad: 1, auth_idUser: idSinPermiso, idUserLogON: idAuth });
        fn_check('8 corrección manual sin permiso: rechazada', r.status === 1, r.message);
        r = await fn_llamar(C.updateMostradorPhysicalInventoryDetail, { idPhysicalInventory: invF, idPhysicalInventoryDetail: rF.idPhysicalInventoryDetail, cantidad: 1, auth_idUser: idAuth, idUserLogON: idAuth });
        rF = await fn_renglon(invF, S8);
        fn_check('8 corrección manual +1: contado 3, guarda existencia al contar', r.status === 0 && rF.cMostrador === 3 && rF.cExistenciaAlContar === 4, r.message);
        await fn_decidir(C.emparejarPhysicalInventoryDetail, invF, [ rF.idPhysicalInventoryDetail ]);
        rF = await fn_renglon(invF, S8);
        const hF = await fn_header(invF);
        fn_check('8 faltante 1', rF.cDiff === 1 && fn_r2(hF.faltantePz) === 1);
        r = await fn_estatus(invF, 2);
        fn_check('8 completar', r.status === 0 && await fn_status(invF) === 2, r.message);
        r = await fn_decidir(C.recontarPhysicalInventoryDetail, invF, [ rF.idPhysicalInventoryDetail ]);
        fn_check('8 contar de nuevo fuera de En proceso: rechazado', r.status === 1, r.message);
        r = await fn_scan(invF, S8, 1);
        fn_check('8 escanear fuera de En proceso: rechazado', r.status === -1 && /En proceso/.test(r.message), r.message);
        r = await fn_estatus(invF, 4);
        fn_check('8 real terminado: ajuste −1, existencia 3', r.status === 0 && JSON.stringify((await fn_ajustes(invF)).map((a) => a.cantidad)) === '[-1]' && await fn_existencia(S8.idProduct) === 3, r.message);

        // ── 9. Entrada sin autorizar ─────────────────────────────────────
        console.log('\n— 9. Entrada pendiente de autorizar');
        const S9 = await fn_producto('S9', 2);
        const invG = await fn_inventario(1, [ S9 ]);
        const idPend = await fn_mov(S9.idProduct, 3, 0, 0, 'Entrada de inventario SMOKE063');
        let rG = await fn_renglon(invG, S9);
        fn_check('9 no cambia el inventario actual', rG.cInventarioActual === null && rG.bInconsistente === 0);
        r = await fn_scan(invG, S9, 2);
        fn_check('9 aviso al escanear', r.status === 1 && r.data.bPendienteAutorizar === 1 && /pendientes de autorizar/.test(r.message), r.message);
        rG = await fn_renglon(invG, S9);
        fn_check('9 renglón marcado (3 pz)', rG.bPendienteAutorizar === 1 && rG.cPendiente === 3);
        let hG = await fn_header(invG);
        fn_check('9 encabezado: 1 pendiente de autorizar', hG.iPendientesAutorizar === 1, String(hG.iPendientesAutorizar));
        r = await fn_estatus(invG, 4);
        fn_check('9 real no termina con el pendiente', r.status === 1 && r.data.aPendientes.length === 1 && await fn_status(invG) === 1, r.message);
        await fn_exec(`UPDATE inventarylog SET firmaVer = 1, firmaMost = 1 WHERE idInventarylog = :id`, { id: idPend });
        hG = await fn_header(invG);
        r = await fn_estatus(invG, 4);
        fn_check('9 autorizada: ya no cuenta como pendiente, pero ahora es inconsistencia', hG.iPendientesAutorizar === 0 && r.status === 1 && r.data.iInconsistentes === 1, r.message);
        rG = await fn_renglon(invG, S9);
        await fn_decidir(C.emparejarPhysicalInventoryDetail, invG, [ rG.idPhysicalInventoryDetail ]);
        await fn_scan(invG, S9, 3);
        r = await fn_estatus(invG, 4);
        fn_check('9 emparejado y contado: termina sin ajuste, existencia 5', r.status === 0 && (await fn_ajustes(invG)).length === 0 && await fn_existencia(S9.idProduct) === 5, r.message);
        // No real: solo avisa.
        const S9b = await fn_producto('S9b', 1);
        const invG2 = await fn_inventario(0, [ S9b ]);
        await fn_mov(S9b.idProduct, 2, 0, 0, 'Entrada de inventario SMOKE063');
        r = await fn_scan(invG2, S9b, 1);
        fn_check('9 no real: avisa al escanear', r.data.bPendienteAutorizar === 1);
        r = await fn_estatus(invG2, 4);
        fn_check('9 no real: termina aunque siga pendiente, sin ajuste', r.status === 0 && (await fn_ajustes(invG2)).length === 0, r.message);

        // ── 10. Agregar fuera de la foto ─────────────────────────────────
        console.log('\n— 10. Agregar fuera de la foto');
        const T0 = await fn_producto('T0', 1);
        const T10 = await fn_producto('T10', 3);
        const T11 = await fn_producto('T11', 2, idSucursalOtra);
        const T12 = await fn_producto('T12', 2);
        const invH = await fn_inventario(1, [ T0 ]);
        const invH2 = await fn_inventario(1, [ T12 ]);
        const invI = await fn_inventario(0, [ T0 ]);
        const iRenglonesH = (await fn_detalle(invH)).length;
        r = await fn_scan(invH, T10, 1);
        fn_check('10 escanear producto fuera: estatus propio con producto', r.status === -2 && Number(r.data.idProduct) === Number(T10.idProduct), r.message);
        fn_check('10 al rechazar no cambia nada', (await fn_detalle(invH)).length === iRenglonesH);
        r = await fn_scan(invH, { barCode: T10.barCode.slice(0, -1) }, 1);
        fn_check('10 código parcial: no lo encuentra (comparación exacta)', r.status === -1 && /no encontrado/.test(r.message), r.message);
        r = await fn_llamar(C.addProductPhysicalInventory, { idPhysicalInventory: invH, idProduct: T10.idProduct, cantidad: 1, idUserLogON: idAuth });
        const rH = await fn_renglon(invH, T10);
        fn_check('10 agregado: foto 3, contado 1, diferencia 2, marca Agregado', r.status === 0 && rH && rH.cCantidad === 3 && rH.cMostrador === 1 && rH.cDiff === 2 && rH.bAgregado === 1, r.message);
        r = await fn_llamar(C.addProductPhysicalInventory, { idPhysicalInventory: invH, idProduct: T10.idProduct, cantidad: 1, idUserLogON: idAuth });
        fn_check('10 no se agrega dos veces', r.status === 1, r.message);
        r = await fn_scan(invH, T11, 1);
        fn_check('10 escanear de otra sucursal: lo explica', r.status === -1 && /otra sucursal/.test(r.message), r.message);
        r = await fn_llamar(C.addProductPhysicalInventory, { idPhysicalInventory: invH, idProduct: T11.idProduct, cantidad: 1, idUserLogON: idAuth });
        fn_check('10 agregar de otra sucursal: rechazado', r.status === 1 && /otra sucursal/.test(r.message), r.message);
        r = await fn_llamar(C.addProductPhysicalInventory, { idPhysicalInventory: invH, idProduct: T12.idProduct, cantidad: 1, idUserLogON: idAuth });
        fn_check('10 real: rechaza si está en otro real abierto y lo nombra', r.status === 1 && r.message.includes(invH2), r.message);
        r = await fn_llamar(C.addProductPhysicalInventory, { idPhysicalInventory: invI, idProduct: T12.idProduct, cantidad: 1, idUserLogON: idAuth });
        fn_check('10 no real: sí lo agrega', r.status === 0, r.message);

        // ── 11. Encabezado = suma del detalle ────────────────────────────
        console.log('\n— 11. Encabezado = detalle');
        for (const id of [ invC, invD, invF, invH, invI ]) {
            const h = await fn_header(id);
            const d = await fn_detalle(id);
            const f = fn_r2(d.filter((x) => x.cDiff > 0).reduce((a, x) => a + x.cDiff, 0));
            const s = fn_r2(d.filter((x) => x.cDiff < 0).reduce((a, x) => a + x.cDiff, 0));
            fn_check(`11 ${ id }: faltante ${ f } y sobrante ${ s }`, fn_r2(h.faltantePz) === f && fn_r2(h.sobrantePz) === s, `${ h.faltantePz } / ${ h.sobrantePz }`);
        }

        // ── 12. Terminados antes del cambio: mismas cifras ───────────────
        console.log('\n— 12. Inventarios terminados antes del cambio');
        const aTerm = await fn_sql(`SELECT idPhysicalInventory FROM physical_inventory WHERE idStatus = 4 AND active = 1 AND idPhysicalInventory NOT LIKE :p ORDER BY keyx DESC LIMIT 25`, { p: `${ PREFIJO }%` });
        let iHeadOK = 0;
        let iDetOK = 0;
        for (const [ i, t ] of aTerm.entries()) {
            const [ hSP ] = await dbConnection.query(`call getPhysicalInventoryHeader(:id)`, { replacements: { id: t.idPhysicalInventory } });
            const hN = await fn_header(t.idPhysicalInventory);
            if (aCampos.every((k) => String(hSP[ k ]) === String(hN[ k ])) && hN.iInconsistentes === 0) { iHeadOK++; }
            if (i < 8) {
                const aSP = await dbConnection.query(`call getPhysicalInventoryDetail(1, :id, '', 0, 1000000)`, { replacements: { id: t.idPhysicalInventory } });
                const aN = await fn_detalle(t.idPhysicalInventory, { limiter: 1000000 });
                const fnF = (a) => a.map((x) => `${ x.idPhysicalInventoryDetail }:${ fn_r2(x.cCantidad) }/${ fn_r2(x.cMostrador) }/${ fn_r2(x.cDiff) }/${ x.bOK }`).sort().join('|');
                const aSP2 = await dbConnection.query(`call getPhysicalInventoryDetail(2, :id, '', 0, 1000000)`, { replacements: { id: t.idPhysicalInventory } });
                const aN2 = await fn_detalle(t.idPhysicalInventory, { iOption: 2, limiter: 1000000 });
                if (fnF(aSP) === fnF(aN) && fnF(aSP2) === fnF(aN2) && aN.every((x) => x.cInventarioActual === null)) { iDetOK++; }
            }
        }
        fn_check(`12 encabezados iguales al SP viejo (${ iHeadOK }/${ aTerm.length })`, iHeadOK === aTerm.length);
        fn_check(`12 detalles (todo y solo diferencias) iguales al SP viejo (${ iDetOK }/${ Math.min(8, aTerm.length) })`, iDetOK === Math.min(8, aTerm.length));

    } catch (e) {
        fn_check('Excepción en la prueba', false, e.message);
    } finally {

        // ── Limpieza ─────────────────────────────────────────────────────
        console.log('\n— Limpieza');
        try {
            if (aInventarios.length) {
                await fn_exec(`DELETE FROM sync_up WHERE tabla = 'PhysicalInventory' AND idRelation IN (:ids)`, { ids: aInventarios });
                await fn_exec(`DELETE FROM physical_inventory_detail WHERE idPhysicalInventory IN (:ids)`, { ids: aInventarios });
                await fn_exec(`DELETE FROM physical_inventory WHERE idPhysicalInventory IN (:ids)`, { ids: aInventarios });
            }
            if (aProductos.length) {
                await fn_exec(`DELETE FROM inventarylog WHERE idProduct IN (:ids)`, { ids: aProductos });
                await fn_exec(`DELETE FROM products WHERE idProduct IN (:ids)`, { ids: aProductos });
            }
            if (idSucursalOtra) {
                await fn_exec(`DELETE FROM sucursales WHERE idSucursal = :id`, { id: idSucursalOtra });
            }
            const oChecksumDespues = await fn_checksums();
            const aDif = TABLAS.filter((t) => oChecksumAntes[ t ] !== oChecksumDespues[ t ]);
            fn_check('La base quedó como estaba (CHECKSUM)', aDif.length === 0, aDif.join(', '));
        } catch (e) {
            fn_check('Limpieza', false, e.message);
        }

        const iFallas = aResultados.filter((x) => !x.bOK).length;
        console.log(`\nResultado: ${ aResultados.length - iFallas } OK, ${ iFallas } fallas.`);
        await dbConnection.close();
        process.exit(iFallas ? 1 : 0);
    }

})();
