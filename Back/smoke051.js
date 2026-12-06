// ══════════════════════════════════════════════════════════════════════════
// PRUEBA DE HUMO — COMISIONES DESGLOSADAS EN EL RECIBO (analisis/051)
//
// Uso (desde Back/):   node smoke051.js [carpetaRespaldo]
//
// Solo contra una base LOCAL cuyo nombre no diga "prod" (el ensayo).
// Llama a los controladores reales (generarNomina, editar/quitar línea,
// pagarRecibo, cancelarRecibo) con req/res simulados, sin levantar server.
//
//   1. Respaldo (mysqldump) de comisiones_track, nomina, nomina_recibos,
//      nomina_recibo_detalle y timecard_jornadas + CHECKSUM de cada una.
//   2. Captura renglones PENDIENTES en un rango propio (enero 2099) para
//      dos empleados vigentes sin borrador:
//        A: DESTAJO 500 + 250.50, VENTA 300 y su reversa -420 (neto -120),
//           MANUAL 75.25, DESTAJO_INTERNO 100 y -100 (suma 0).
//        B: solo DESTAJO 400.
//        C (si hay un tercer vigente): tipo nuevo BONO_ESPECIAL 10.
//   3. Genera la nómina de esos empleados para el rango y revisa líneas,
//      totales, edición/quitar en borrador, pagar y cancelar.
//   4. Borra todo lo de la prueba y compara los CHECKSUM: la base queda
//      como estaba (salvo los AUTO_INCREMENT).
// ══════════════════════════════════════════════════════════════════════════

require('dotenv').config();

const path = require('path');
const fs = require('fs');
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
const {
    generarNomina, insertUpdateReciboDetalle, deleteReciboDetalle, pagarRecibo, cancelarRecibo
} = require('./controllers/nominaController');

const TABLAS = [ 'comisiones_track', 'nomina', 'nomina_recibos', 'nomina_recibo_detalle', 'timecard_jornadas' ];
const FECHA_INI = '2099-01-01';
const FECHA_FIN = '2099-01-31';
const FECHA_MOV = '2099-01-15';

const aResultados = [];
const fn_check = (sNombre, bOK, sDetalle = '') => {
    aResultados.push({ sNombre, bOK });
    console.log(`${ bOK ? 'OK   ' : 'FALLA' } ${ sNombre }${ sDetalle ? ' — ' + sDetalle : '' }`);
};

const fn_sql = (sSQL, oRep = {}) => dbConnection.query(sSQL, { replacements: oRep, type: dbConnection.QueryTypes.SELECT });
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
    const sArchivo = path.join(sDir, `smoke051-${ sBase }-${ Date.now() }.sql`);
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

    const aIdsComisiones = [];
    let idNomina = 0;

    try {

        const [ oUserLog ] = await fn_sql(`SELECT idUser FROM users WHERE active = 1 ORDER BY idUser LIMIT 1`);
        const idUserLogON = oUserLog.idUser;

        const { SQL_EMPLEADO_VIGENTE } = require('./helpers/empleadoVigente');
        const aEmp = await fn_sql(`
            SELECT E.idEmpleado, E.idUser, U.name AS nombre
            FROM empleados AS E INNER JOIN users AS U ON U.idUser = E.idUser
            WHERE ${ SQL_EMPLEADO_VIGENTE }
            AND NOT EXISTS (SELECT 1 FROM nomina_recibos R WHERE R.idEmpleado = E.idEmpleado AND R.estatus = 'BORRADOR')
            AND NOT EXISTS (SELECT 1 FROM comisiones_track CT WHERE CT.idUser = E.idUser AND CT.fecha BETWEEN :i AND :f)
            ORDER BY E.idEmpleado LIMIT 3`, { i: FECHA_INI, f: FECHA_FIN });

        if (aEmp.length < 2) throw new Error('Se necesitan al menos 2 empleados vigentes sin nómina en borrador.');

        const [ A, B, C ] = aEmp;
        console.log(`Empleados de prueba: A=${ A.idEmpleado }, B=${ B.idEmpleado }${ C ? ', C=' + C.idEmpleado : '' }`);

        const fn_mov = async (idUser, tipo, monto) => {
            await dbConnection.query(
                `INSERT INTO comisiones_track (idUser, tipo, concepto, monto, fecha, referencia, estatus, createDate, idCreateUser)
                 VALUES (:idUser, :tipo, 'SMOKE051', :monto, :fecha, 'smoke051', 'PENDIENTE', NOW(), :u)`,
                { replacements: { idUser, tipo, monto, fecha: FECHA_MOV, u: idUserLogON }, type: dbConnection.QueryTypes.INSERT }
            );
            const [ r ] = await fn_sql(`SELECT LAST_INSERT_ID() AS id`);
            aIdsComisiones.push(r.id);
        };

        await fn_mov(A.idUser, 'DESTAJO', 500);
        await fn_mov(A.idUser, 'DESTAJO', 250.50);
        await fn_mov(A.idUser, 'VENTA', 300);
        await fn_mov(A.idUser, 'VENTA', -420);
        await fn_mov(A.idUser, 'MANUAL', 75.25);
        await fn_mov(A.idUser, 'DESTAJO_INTERNO', 100);
        await fn_mov(A.idUser, 'DESTAJO_INTERNO', -100);
        await fn_mov(B.idUser, 'DESTAJO', 400);
        if (C) await fn_mov(C.idUser, 'BONO_ESPECIAL', 10);

        // Lo que antes salía en la línea única "Comisiones" (misma consulta de antes).
        const [ oAntes ] = await fn_sql(
            `SELECT IFNULL(SUM(monto), 0) AS total FROM comisiones_track
             WHERE idUser = :idUser AND estatus = 'PENDIENTE' AND fecha >= :i AND fecha <= :f`,
            { idUser: A.idUser, i: FECHA_INI, f: FECHA_FIN });

        const rGen = await fn_llamar(generarNomina, {
            fechaInicio: FECHA_INI, fechaFin: FECHA_FIN, idsEmpleados: aEmp.map(e => e.idEmpleado), idUserLogON
        });
        idNomina = rGen?.data?.id || 0;
        fn_check('Genera la nómina', rGen.status === 0 && idNomina > 0, rGen.message || rGen.data);
        if (!idNomina) throw new Error('No se generó la nómina.');

        const fn_recibo = async (e) => {
            const [ r ] = await fn_sql(`SELECT * FROM nomina_recibos WHERE idNomina = :n AND idEmpleado = :e`, { n: idNomina, e: e.idEmpleado });
            const det = await fn_sql(`SELECT * FROM nomina_recibo_detalle WHERE idNominaRecibo = :id ORDER BY idNominaReciboDetalle`, { id: r.idNominaRecibo });
            return { r, det, com: det.filter(d => d.bEsComisiones) };
        };

        // ── Empleado A ──
        let a = await fn_recibo(A);
        const sLineasA = a.com.map(d => `${ d.conceptoDesc } ${ fn_r2(d.monto) }`).join(' | ');
        const oA = Object.fromEntries(a.com.map(d => [ d.conceptoDesc, fn_r2(d.monto) ]));

        fn_check('A: tres líneas de comisión (Destajo, Comisiones por venta, Comisiones manuales)',
            a.com.length === 3 && oA[ 'Destajo' ] === 750.5 && oA[ 'Comisiones por venta' ] === -120 && oA[ 'Comisiones manuales' ] === 75.25,
            sLineasA);
        fn_check('A: en orden Destajo, venta, manuales',
            a.com.map(d => d.conceptoDesc).join(',') === 'Destajo,Comisiones por venta,Comisiones manuales');
        fn_check('A: todas PERCEPCION con bEsComisiones y sin concepto de catálogo',
            a.com.every(d => d.tipo === 'PERCEPCION' && d.idNominaConcepto === null));
        fn_check('A: tipo con suma exactamente 0 (DESTAJO_INTERNO) no genera línea',
            !a.com.some(d => d.conceptoDesc === 'Destajo taller interno'));
        fn_check('A: suma de las líneas = la suma única de antes',
            fn_r2(a.com.reduce((s, d) => s + Number(d.monto), 0)) === fn_r2(oAntes.total),
            `${ fn_r2(a.com.reduce((s, d) => s + Number(d.monto), 0)) } vs ${ fn_r2(oAntes.total) }`);
        fn_check('A: sin línea "Comisiones" única', !a.com.some(d => d.conceptoDesc === 'Comisiones'));

        const fn_esperado = (det) => {
            let p = 0, d = 0;
            for (const x of det) {
                const m = Number(x.monto);
                if (x.bEsComisiones) { if (m >= 0) p += m; else d += Math.abs(m); }
                else if (x.tipo === 'PERCEPCION') p += m; else d += m;
            }
            return { p: fn_r2(p), d: fn_r2(d), n: fn_r2(fn_r2(p) - fn_r2(d)) };
        };
        const fn_dedNoCom = (det) => fn_r2(det.filter(x => !x.bEsComisiones && x.tipo === 'DEDUCCION').reduce((s, x) => s + Number(x.monto), 0));

        let e = fn_esperado(a.det);
        fn_check('A: la venta negativa va a deducciones y el neto la refleja',
            fn_r2(a.r.totalDeducciones) === fn_r2(fn_dedNoCom(a.det) + 120)
            && fn_r2(a.r.totalPercepciones) === e.p && fn_r2(a.r.neto) === e.n,
            `perc ${ a.r.totalPercepciones }, ded ${ a.r.totalDeducciones }, neto ${ a.r.neto }`);

        // ── Empleado B ──
        const b = await fn_recibo(B);
        fn_check('B: solo destajo → solo la línea "Destajo"',
            b.com.length === 1 && b.com[ 0 ].conceptoDesc === 'Destajo' && fn_r2(b.com[ 0 ].monto) === 400,
            b.com.map(d => `${ d.conceptoDesc } ${ d.monto }`).join(' | '));

        // ── Empleado C: tipo nuevo ──
        if (C) {
            const c = await fn_recibo(C);
            fn_check('C: tipo nuevo BONO_ESPECIAL sale como "Bono especial"',
                c.com.length === 1 && c.com[ 0 ].conceptoDesc === 'Bono especial' && fn_r2(c.com[ 0 ].monto) === 10,
                c.com.map(d => `${ d.conceptoDesc } ${ d.monto }`).join(' | '));
        }

        // ── Editar / quitar en borrador (A) ──
        const lVenta = a.com.find(d => d.conceptoDesc === 'Comisiones por venta');
        const lManual = a.com.find(d => d.conceptoDesc === 'Comisiones manuales');
        const lDestajo = a.com.find(d => d.conceptoDesc === 'Destajo');

        const rCero = await fn_llamar(insertUpdateReciboDetalle, {
            id: lVenta.idNominaReciboDetalle, idNominaRecibo: a.r.idNominaRecibo, conceptoDesc: lVenta.conceptoDesc, tipo: 'PERCEPCION', monto: 0, idUserLogON });
        fn_check('Editar una línea desglosada a cero se rechaza', rCero.status === 1, rCero.message);

        const rNeg = await fn_llamar(insertUpdateReciboDetalle, {
            id: lVenta.idNominaReciboDetalle, idNominaRecibo: a.r.idNominaRecibo, conceptoDesc: lVenta.conceptoDesc, tipo: 'PERCEPCION', monto: -80, idUserLogON });
        const rDel = await fn_llamar(deleteReciboDetalle, { id: lManual.idNominaReciboDetalle, idUserLogON });
        a = await fn_recibo(A);
        e = fn_esperado(a.det);
        fn_check('Editar a negativo (-80) y quitar "Comisiones manuales" en borrador',
            rNeg.status === 0 && rDel.status === 0
            && fn_r2(a.com.find(d => d.idNominaReciboDetalle === lVenta.idNominaReciboDetalle)?.monto) === -80
            && !a.com.some(d => d.idNominaReciboDetalle === lManual.idNominaReciboDetalle)
            && fn_r2(a.r.neto) === e.n && fn_r2(a.r.totalDeducciones) === fn_r2(fn_dedNoCom(a.det) + 80),
            `${ rNeg.message } / ${ rDel.message } / neto ${ a.r.neto }`);
        fn_check('Destajo intacto tras editar las otras', fn_r2(a.com.find(d => d.idNominaReciboDetalle === lDestajo.idNominaReciboDetalle)?.monto) === 750.5);

        // ── Pagar y cancelar (A) ──
        const aIdsA = aIdsComisiones.slice(0, 7);
        const rPag = await fn_llamar(pagarRecibo, { idNominaRecibo: a.r.idNominaRecibo, idUserLogON });
        const aTrasPagar = await fn_sql(`SELECT estatus, idNomina FROM comisiones_track WHERE idComisionTrack IN (:ids)`, { ids: aIdsA });
        fn_check('Pagar liga TODOS los renglones del rango (7, incluidos los de suma 0 y la línea quitada)',
            rPag.status === 0 && aTrasPagar.length === 7 && aTrasPagar.every(x => x.estatus === 'INCLUIDA_EN_NOMINA' && x.idNomina === idNomina),
            `${ rPag.message } — ${ aTrasPagar.filter(x => x.estatus === 'INCLUIDA_EN_NOMINA').length }/7 ligados`);

        const [ oB ] = await fn_sql(`SELECT estatus FROM comisiones_track WHERE idComisionTrack = :id`, { id: aIdsComisiones[ 7 ] });
        fn_check('Pagar A no toca los renglones de B', oB.estatus === 'PENDIENTE');

        const rCan = await fn_llamar(cancelarRecibo, { idNominaRecibo: a.r.idNominaRecibo, motivo: 'smoke051', idUserLogON });
        const aTrasCancelar = await fn_sql(`SELECT estatus, idNomina FROM comisiones_track WHERE idComisionTrack IN (:ids)`, { ids: aIdsA });
        fn_check('Cancelar libera TODOS los renglones (7 PENDIENTES sin nómina)',
            rCan.status === 0 && aTrasCancelar.every(x => x.estatus === 'PENDIENTE' && x.idNomina === null),
            rCan.message);

        const det2 = await fn_sql(`SELECT conceptoDesc FROM nomina_recibo_detalle WHERE idNominaRecibo = :id AND bEsComisiones = 1`, { id: a.r.idNominaRecibo });
        fn_check('El recibo cancelado conserva sus líneas desglosadas (copia congelada)', det2.length === 2);

        // ── Recibos anteriores ──
        const [ oViejos ] = await fn_sql(`
            SELECT COUNT(*) AS n FROM nomina_recibo_detalle D
            INNER JOIN nomina_recibos R ON R.idNominaRecibo = D.idNominaRecibo
            WHERE D.bEsComisiones = 1 AND D.conceptoDesc = 'Comisiones' AND R.idNomina <> :n`, { n: idNomina });
        console.log(`(info) líneas "Comisiones" en recibos anteriores: ${ oViejos.n } — no se tocan (se verifica con el CHECKSUM al final)`);

    } catch (error) {
        fn_check('Sin errores inesperados', false, error.message);
    } finally {

        // Limpieza: solo lo creado por la prueba.
        const t = await dbConnection.transaction();
        try {
            if (idNomina) {
                await dbConnection.query(
                    `DELETE D FROM nomina_recibo_detalle D INNER JOIN nomina_recibos R ON R.idNominaRecibo = D.idNominaRecibo WHERE R.idNomina = :n`,
                    { replacements: { n: idNomina }, transaction: t });
                await dbConnection.query(`DELETE FROM nomina_recibos WHERE idNomina = :n`, { replacements: { n: idNomina }, transaction: t });
                await dbConnection.query(`DELETE FROM nomina WHERE idNomina = :n`, { replacements: { n: idNomina }, transaction: t });
            }
            if (aIdsComisiones.length) {
                await dbConnection.query(`DELETE FROM comisiones_track WHERE idComisionTrack IN (:ids)`, { replacements: { ids: aIdsComisiones }, transaction: t });
            }
            await t.commit();
        } catch (e) {
            await t.rollback();
            fn_check('Limpieza', false, e.message);
        }

        const oChecksumDespues = await fn_checksums();
        const aDiff = TABLAS.filter(x => oChecksumAntes[ x ] !== oChecksumDespues[ x ]);
        fn_check('Base como estaba (CHECKSUM de las 5 tablas igual que antes)', aDiff.length === 0, aDiff.length ? 'cambió: ' + aDiff.join(', ') + ` — restaurar con ${ sRespaldo }` : '');

        const nFallas = aResultados.filter(r => !r.bOK).length;
        console.log(`\n${ aResultados.length - nFallas }/${ aResultados.length } OK${ nFallas ? ` — ${ nFallas } FALLA(S)` : '' }`);

        await dbConnection.close();
        process.exit(nFallas ? 1 : 0);
    }
})();
