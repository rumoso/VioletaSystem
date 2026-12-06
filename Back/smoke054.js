// ══════════════════════════════════════════════════════════════════════════
// PRUEBA DE HUMO — APROBAR NÓMINA RECIBO POR RECIBO Y PAGAR EN CAJA
// (analisis/054-aprobar-nomina-recibo-por-recibo.md)
//
// Uso (desde Back/):   node smoke054.js [carpetaRespaldo]
//
// Solo contra una base LOCAL cuyo nombre no diga "prod" (el ensayo), con
// los scripts alter_nomina_aprobacion_054.sql e insert_actions_nomina_054.sql
// ya aplicados. Llama a los controladores reales con req/res simulados,
// sin levantar el servidor. No imprime códigos de autorización: los lee de
// la base y los manda como lo haría la pantalla.
//
//   1. Respaldo (mysqldump) de las tablas que toca + CHECKSUM de cada una.
//   2. Seis empleados vigentes con código propio (A efectivo, B
//      transferencia, C cajero que cobra su propio recibo, D neto ≤ 0, E
//      sin sucursal, G pagado con rostro y luego en corte) y un aprobador
//      con nomina_Aprobar. A C se le da caja_PagarNomina solo mientras
//      corre la prueba.
//   3. Los 13 criterios del análisis y los casos límite de las tareas.
//   4. Borra lo creado, regresa lo cambiado y compara los CHECKSUM: la
//      base queda como estaba (salvo los AUTO_INCREMENT).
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
const N = require('./controllers/nominaController');
const { disabledEgresos } = require('./controllers/salesController');
const { fn_emitirComprobante } = require('./helpers/faceTicket');
const { SQL_EMPLEADO_VIGENTE } = require('./helpers/empleadoVigente');

const TABLAS = [
    'nomina', 'nomina_recibos', 'nomina_recibo_detalle', 'comisiones_track', 'timecard_jornadas',
    'egresos', 'ids_bysucursal', 'corte_caja', 'corte_caja_egresos', 'actionsconf', 'empleados'
];
const FECHA_INI = '2099-02-01';
const FECHA_FIN = '2099-02-07';
const ID_CORTE_SMOKE = 'SMOKE054-CC';

const aResultados = [];
const fn_check = (sNombre, bOK, sDetalle = '') => {
    aResultados.push({ sNombre, bOK });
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
    const sArchivo = path.join(sDir, `smoke054-${ sBase }-${ Date.now() }.sql`);
    const sDump = process.env.MYSQLDUMP || 'C:/Program Files/MySQL/MySQL Server 8.0/bin/mysqldump.exe';
    const r = spawnSync(sDump, [
        '-h', process.env.SERVER, '-P', String(process.env.PORT_SQL || 3306), '-u', process.env.USERDB,
        '--single-transaction', '--no-tablespaces', `--result-file=${ sArchivo }`, sBase, ...TABLAS, 'face_verification_log'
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
    const [ oMaxLog ] = await fn_sql(`SELECT IFNULL(MAX(idFaceVerificationLog), 0) AS id FROM face_verification_log`).catch(async () => [ { id: null } ]);
    // La fecha como texto: así se reinserta sin conversión de zona horaria.
    const aIdsBySucursal = await fn_sql(`SELECT keyx, idSucursal, relation, id, DATE_FORMAT(createDate, '%Y-%m-%d %H:%i:%s') AS createDate
                                         FROM ids_bysucursal WHERE relation = 'Egresos'`);

    let idNomina = 0;
    let idConfCaja = 0;
    let oSucursalG = null;
    let oSucursalE = null;
    let idEmpleadoE = 0;
    const aEgresos = [];

    try {

        // ── Personas ──
        const [ AP ] = await fn_sql(`
            SELECT U.idUser, U.name FROM users AS U
            WHERE U.active = 1 AND IFNULL(U.authorizationCode, '') <> ''
            AND ( SELECT COUNT(*) FROM users U2 WHERE U2.active = 1 AND U2.authorizationCode = U.authorizationCode ) = 1
            AND EXISTS ( SELECT 1 FROM actions A INNER JOIN actionsconf AC ON AC.idAction = A.idAction AND AC.active = 1
                         INNER JOIN rolesconfig RC ON RC.idRol = AC.idRelation AND AC.relationType = 'R'
                         WHERE A.name = 'nomina_Aprobar' AND A.active = 1 AND RC.idUser = U.idUser )
            AND EXISTS ( SELECT 1 FROM actions A INNER JOIN actionsconf AC ON AC.idAction = A.idAction AND AC.active = 1
                         INNER JOIN rolesconfig RC ON RC.idRol = AC.idRelation AND AC.relationType = 'R'
                         WHERE A.name = 'nomina_Pagar' AND A.active = 1 AND RC.idUser = U.idUser )
            AND EXISTS ( SELECT 1 FROM actions A INNER JOIN actionsconf AC ON AC.idAction = A.idAction AND AC.active = 1
                         INNER JOIN rolesconfig RC ON RC.idRol = AC.idRelation AND AC.relationType = 'R'
                         WHERE A.name = 'nomina_Generar' AND A.active = 1 AND RC.idUser = U.idUser )
            ORDER BY U.idUser LIMIT 1`);
        if (!AP) throw new Error('No hay un usuario con nomina_Aprobar, nomina_Pagar y nomina_Generar y código propio.');

        const aEmp = await fn_sql(`
            SELECT E.idEmpleado, E.idUser, E.idSucursal, U.name AS nombre
            FROM empleados AS E INNER JOIN users AS U ON U.idUser = E.idUser
            WHERE ${ SQL_EMPLEADO_VIGENTE }
            AND E.idSucursal = 1 AND U.idUser <> :ap
            AND IFNULL(U.authorizationCode, '') <> ''
            AND ( SELECT COUNT(*) FROM users U2 WHERE U2.active = 1 AND U2.authorizationCode = U.authorizationCode ) = 1
            AND NOT EXISTS (SELECT 1 FROM nomina_recibos R WHERE R.idEmpleado = E.idEmpleado AND R.estatus = 'BORRADOR')
            AND NOT EXISTS (SELECT 1 FROM actions A INNER JOIN actionsconf AC ON AC.idAction = A.idAction AND AC.active = 1
                            WHERE A.name = 'caja_PagarNomina' AND ( (AC.relationType = 'U' AND AC.idRelation = U.idUser)
                               OR (AC.relationType = 'R' AND AC.idRelation IN (SELECT idRol FROM rolesconfig WHERE idUser = U.idUser)) ))
            ORDER BY E.idEmpleado LIMIT 6`, { ap: AP.idUser });
        if (aEmp.length < 6) throw new Error('Se necesitan 6 empleados vigentes de la sucursal 1 con código propio y sin borrador.');

        const [ A, B, C, D, E, G ] = aEmp;
        console.log(`Aprobador: usuario ${ AP.idUser }. Empleados: A=${ A.idEmpleado}, B=${ B.idEmpleado }, C(cajero)=${ C.idEmpleado }, D=${ D.idEmpleado }, E=${ E.idEmpleado }, G=${ G.idEmpleado }`);

        const fn_codigo = async (idUser) => {
            const [ r ] = await fn_sql(`SELECT authorizationCode FROM users WHERE idUser = :idUser`, { idUser });
            return { authorizationCode: r.authorizationCode };
        };
        const fn_rostro = (idUser) => ({
            ticket: fn_emitirComprobante({ tipoPersona: 'USUARIO', idPersona: idUser, nombrePersona: 'smoke054', similitud: 0.99, proposito: 'AUTORIZACION', modo: 'IDENTIFICAR', referencia: 'smoke054' })
        });

        // Cajero de prueba: caja_PagarNomina directo a C, solo durante la prueba.
        await fn_exec(`
            INSERT INTO actionsconf (createDate, relationType, idRelation, idAction, active)
            SELECT NOW(), 'U', :idUser, idAction, 1 FROM actions WHERE name = 'caja_PagarNomina'`, { idUser: C.idUser });
        const [ oConf ] = await fn_sql(`SELECT LAST_INSERT_ID() AS id`);
        idConfCaja = oConf.id;

        // E sin sucursal.
        oSucursalE = E.idSucursal;
        idEmpleadoE = E.idEmpleado;
        await fn_exec(`UPDATE empleados SET idSucursal = NULL WHERE idEmpleado = :id`, { id: E.idEmpleado });

        // ── Generar ──
        const rGen = await fn_llamar(N.generarNomina, {
            fechaInicio: FECHA_INI, fechaFin: FECHA_FIN, idsEmpleados: aEmp.map(e => e.idEmpleado), idUserLogON: AP.idUser
        });
        idNomina = rGen?.data?.id || 0;
        fn_check('Genera la nómina de prueba', rGen.status === 0 && idNomina > 0, rGen.message);
        if (!idNomina) throw new Error('No se generó la nómina.');

        const fn_rec = async (e) => {
            const [ r ] = await fn_sql(`SELECT * FROM nomina_recibos WHERE idNomina = :n AND idEmpleado = :e`, { n: idNomina, e: e.idEmpleado });
            return r;
        };
        const fn_corrida = async () => (await fn_sql(`SELECT * FROM nomina WHERE idNomina = :n`, { n: idNomina }))[ 0 ];

        // Netos controlados: +1000 a todos y D a -1.
        for (const e of aEmp) {
            const r = await fn_rec(e);
            const bD = e === D;
            const nAjuste = bD ? fn_r2(Number(r.neto) + 1) : 1000;
            const rLin = await fn_llamar(N.insertUpdateReciboDetalle, {
                idNominaRecibo: r.idNominaRecibo, conceptoDesc: 'SMOKE054', tipo: bD ? 'DEDUCCION' : 'PERCEPCION',
                monto: Math.abs(nAjuste) || 1, auth_idUser: AP.idUser, idUserLogON: AP.idUser
            });
            if (rLin.status !== 0) throw new Error('No se pudo ajustar el neto: ' + rLin.message);
        }
        const rA0 = await fn_rec(A), rD0 = await fn_rec(D);
        fn_check('Netos de prueba: A > 0 y D ≤ 0', fn_r2(rA0.neto) > 0 && fn_r2(rD0.neto) <= 0, `A ${ fn_r2(rA0.neto) }, D ${ fn_r2(rD0.neto) }`);

        // ── 5. Forma de pago ──
        const rB0 = await fn_rec(B);
        fn_check('5. Un recibo nuevo nace en Efectivo', Number(rA0.idFormaPago) === 1 && Number(rB0.idFormaPago) === 1);
        const rFpSin = await fn_llamar(N.cambiarFormaPagoRecibo, { idNominaRecibo: rB0.idNominaRecibo, idFormaPago: 6, idUserLogON: C.idUser });
        fn_check('5. Sin nomina_Generar no se cambia la forma de pago', rFpSin.status === 1, rFpSin.message);
        const rFp6 = await fn_llamar(N.cambiarFormaPagoRecibo, { idNominaRecibo: rB0.idNominaRecibo, idFormaPago: 6, idUserLogON: AP.idUser });
        const rFp1 = await fn_llamar(N.cambiarFormaPagoRecibo, { idNominaRecibo: rB0.idNominaRecibo, idFormaPago: 1, idUserLogON: AP.idUser });
        const rFp6b = await fn_llamar(N.cambiarFormaPagoRecibo, { idNominaRecibo: rB0.idNominaRecibo, idFormaPago: 6, idUserLogON: AP.idUser });
        const rFpMal = await fn_llamar(N.cambiarFormaPagoRecibo, { idNominaRecibo: rB0.idNominaRecibo, idFormaPago: 2, idUserLogON: AP.idUser });
        fn_check('5. Efectivo → Transferencia → Efectivo → Transferencia en borrador; Tarjeta no',
            rFp6.status === 0 && rFp1.status === 0 && rFp6b.status === 0 && rFpMal.status === 1 && Number((await fn_rec(B)).idFormaPago) === 6);

        // E sin sucursal: el detalle lo marca.
        const rDet0 = await fn_llamar(N.getNominaDetalle, { id: idNomina, idUserLogON: AP.idUser });
        const oDetE = rDet0.data.recibos.find(x => x.idEmpleado === E.idEmpleado);
        const oDetA = rDet0.data.recibos.find(x => x.idEmpleado === A.idEmpleado);
        fn_check('Detalle marca el recibo en efectivo de un empleado sin sucursal', Number(oDetE.bSinSucursal) === 1 && Number(oDetA.bSinSucursal) === 0);

        // ── 1. Sin lote ──
        const rLote = await fn_llamar(N.pagarNomina, { id: idNomina, idUserLogON: AP.idUser });
        const [ oBorr ] = await fn_sql(`SELECT COUNT(*) AS n FROM nomina_recibos WHERE idNomina = :n AND estatus = 'BORRADOR'`, { n: idNomina });
        fn_check('1. pagarNomina (lote) responde error y no cambia nada', rLote.status === 1 && Number(oBorr.n) === 6, rLote.message);
        const rViejo = await fn_llamar(N.pagarRecibo, { idNominaRecibo: rA0.idNominaRecibo, idUserLogON: AP.idUser });
        fn_check('10. pagarRecibo (ruta vieja) ya no paga', rViejo.status === 1 && (await fn_rec(A)).estatus === 'BORRADOR');

        // ── 10. Borrador por ninguna vía ──
        const rBorrCaja = await fn_llamar(N.pagarReciboEnCaja, { idNominaRecibo: rA0.idNominaRecibo, idCaja: 1, firmaEmpleado: await fn_codigo(A.idUser), firmaCajero: await fn_codigo(C.idUser), idUserLogON: C.idUser });
        const rBorrTr = await fn_llamar(N.pagarReciboTransferencia, { idNominaRecibo: rB0.idNominaRecibo, referenciaPago: 'X1', firmaEmpleado: await fn_codigo(B.idUser), idUserLogON: AP.idUser });
        fn_check('10. Un borrador no se paga ni en caja ni por transferencia', rBorrCaja.status === 1 && rBorrTr.status === 1 && (await fn_rec(A)).estatus === 'BORRADOR', `${ rBorrCaja.message } / ${ rBorrTr.message }`);

        // ── 2. Aprobar exige nomina_Aprobar ──
        const rApSin = await fn_llamar(N.aprobarRecibo, { idNominaRecibo: rA0.idNominaRecibo, auth_idUser: 0, idUserLogON: AP.idUser });
        const rApNo = await fn_llamar(N.aprobarRecibo, { idNominaRecibo: rA0.idNominaRecibo, auth_idUser: C.idUser, idUserLogON: AP.idUser });
        fn_check('2. Sin autorización o con quien no tiene nomina_Aprobar sigue en BORRADOR',
            rApSin.status === 1 && rApNo.status === 1 && (await fn_rec(A)).estatus === 'BORRADOR', rApNo.message);

        // ── 3. Aprobar con el aprobador ──
        const rAp = await fn_llamar(N.aprobarRecibo, { idNominaRecibo: rA0.idNominaRecibo, auth_idUser: AP.idUser, idUserLogON: C.idUser });
        const rA1 = await fn_rec(A);
        fn_check('3. Con la autorización el recibo queda APROBADA, aprobado por quien autorizó (no el conectado)',
            rAp.status === 0 && rA1.estatus === 'APROBADA' && Number(rA1.idAprobacionUser) === AP.idUser && !!rA1.aprobadaDate && !rA1.pagadaDate, rAp.message);
        const rEdit = await fn_llamar(N.insertUpdateReciboDetalle, { idNominaRecibo: rA1.idNominaRecibo, conceptoDesc: 'SMOKE054-B', tipo: 'PERCEPCION', monto: 5, auth_idUser: AP.idUser, idUserLogON: AP.idUser });
        fn_check('3. Un recibo aprobado ya no se edita', rEdit.status === 1, rEdit.message);
        const rRecA = await fn_llamar(N.getRecibo, { idNominaRecibo: rA1.idNominaRecibo, idUserLogON: AP.idUser });
        fn_check('3. El recibo muestra quién aprobó y cuándo', rRecA.status === 0 && rRecA.data.recibo.aproboNombre === AP.name && !!rRecA.data.recibo.aprobadaDateDesc && rRecA.data.recibo.bAprobable === false);
        fn_check('11. Con borradores pendientes la corrida sigue en BORRADOR', (await fn_corrida()).estatus === 'BORRADOR');
        const rAp2 = await fn_llamar(N.aprobarRecibo, { idNominaRecibo: rA0.idNominaRecibo, auth_idUser: AP.idUser, idUserLogON: AP.idUser });
        fn_check('Aprobar dos veces el mismo recibo se rechaza', rAp2.status === 1, rAp2.message);

        // ── 4. El siguiente vuelve a pedir autorización ──
        const rB1 = await fn_rec(B);
        const rApB0 = await fn_llamar(N.aprobarRecibo, { idNominaRecibo: rB1.idNominaRecibo, idUserLogON: AP.idUser });
        fn_check('4. Aprobar el siguiente sin su autorización no pasa', rApB0.status === 1 && (await fn_rec(B)).estatus === 'BORRADOR');

        // Aprobar los demás.
        for (const e of [ B, C, E, G ]) {
            const r = await fn_rec(e);
            const x = await fn_llamar(N.aprobarRecibo, { idNominaRecibo: r.idNominaRecibo, auth_idUser: AP.idUser, idUserLogON: AP.idUser });
            if (x.status !== 0) throw new Error(`No se aprobó ${ e.idEmpleado }: ${ x.message }`);
        }

        // ── Neto ≤ 0 (pendiente de decidir: queda pagado al aprobarse) ──
        const rApD = await fn_llamar(N.aprobarRecibo, { idNominaRecibo: rD0.idNominaRecibo, auth_idUser: AP.idUser, idUserLogON: AP.idUser });
        const rD1 = await fn_rec(D);
        fn_check('Neto ≤ 0: al aprobarse queda PAGADA sin egreso ni firmas',
            rApD.status === 0 && rD1.estatus === 'PAGADA' && !rD1.idEgreso && !rD1.idRecibioUser && Number(rD1.idPagoUser) === AP.idUser && rApD.data?.bPagadoSinEntrega === true, rApD.message);
        fn_check('11. Sin borradores y con aprobados sin pagar la corrida queda APROBADA', (await fn_corrida()).estatus === 'APROBADA' && !!(await fn_corrida()).aprobadaDate);

        // ── 6 y 6b. Lista de caja ──
        const rLsSin = await fn_llamar(N.getRecibosPorPagarEnCaja, { idCaja: 1, idUserLogON: AP.idUser });
        fn_check('6. La lista de caja exige caja_PagarNomina', rLsSin.status === 1, rLsSin.message);
        const rLs = await fn_llamar(N.getRecibosPorPagarEnCaja, { idCaja: 1, start: 0, limiter: 50, idUserLogON: C.idUser });
        const aIdsLs = (rLs.data?.rows || []).filter(x => x.idNomina === idNomina).map(x => x.id);
        const oIds = {};
        for (const e of aEmp) oIds[ e.idEmpleado ] = (await fn_rec(e)).idNominaRecibo;
        fn_check('6. Lista: aprobados en efectivo de la sucursal (A, C, G); no B (transferencia), D (pagado) ni E (sin sucursal)',
            rLs.status === 0 && [ A, C, G ].every(e => aIdsLs.includes(oIds[ e.idEmpleado ])) && ![ B, D, E ].some(e => aIdsLs.includes(oIds[ e.idEmpleado ])),
            `${ aIdsLs.length } de esta nómina`);
        const aLlaves = new Set((rLs.data?.rows || []).flatMap(x => Object.keys(x)));
        const aProhibidas = [ ...aLlaves ].filter(k => /neto|monto|amount|total|percep|deduc|importe/i.test(k));
        fn_check('6b. La respuesta de la lista no trae ningún importe', aProhibidas.length === 0 && aLlaves.size > 0, [ ...aLlaves ].join(', '));
        const aPalabras = String(A.nombre).split(/[\s,]+/).filter(Boolean);
        const sBusca = aPalabras.length > 1 ? `${ aPalabras[ aPalabras.length - 1 ] } ${ aPalabras[ 0 ] }` : aPalabras[ 0 ];
        const rLsBusca = await fn_llamar(N.getRecibosPorPagarEnCaja, { idCaja: 1, search: sBusca, start: 0, limiter: 50, idUserLogON: C.idUser });
        fn_check('6. El filtro por nombre lo encuentra por palabras en otro orden', rLsBusca.status === 0 && rLsBusca.data.rows[ 0 ]?.id === oIds[ A.idEmpleado ], `"${ sBusca.replace(/./g, (c, i) => i < 2 ? c : '·') }" → ${ rLsBusca.data?.count }`);
        const rNeto = await fn_llamar(N.getNetoReciboParaPago, { idNominaRecibo: oIds[ A.idEmpleado ], idCaja: 1, idUserLogON: C.idUser });
        fn_check('6b. El neto se pide aparte al abrir el pago, redondeado', rNeto.status === 0 && rNeto.data.neto === fn_r2(rA1.neto));
        const rNetoB = await fn_llamar(N.getNetoReciboParaPago, { idNominaRecibo: oIds[ B.idEmpleado ], idCaja: 1, idUserLogON: C.idUser });
        fn_check('9. El neto de un recibo por transferencia no se da en caja', rNetoB.status === 1);

        // ── 7. Firmas ──
        const fn_pagarCaja = (e, firmaEmpleado, firmaCajero, idCaja = 1, idUserLogON = C.idUser) =>
            fn_llamar(N.pagarReciboEnCaja, { idNominaRecibo: oIds[ e.idEmpleado ], idCaja, firmaEmpleado, firmaCajero, idUserLogON });
        let x;
        x = await fn_pagarCaja(A, null, await fn_codigo(C.idUser));
        fn_check('7. Sin la firma del empleado no se paga', x.status === 1, x.message);
        x = await fn_pagarCaja(A, await fn_codigo(B.idUser), await fn_codigo(C.idUser));
        fn_check('7. Con la firma de otra persona en lugar del empleado no se paga', x.status === 1 && /no corresponde al empleado/.test(x.message), x.message);
        x = await fn_pagarCaja(A, { authorizationCode: 'SMOKE-NO-EXISTE' }, await fn_codigo(C.idUser));
        fn_check('7. Con un código que no es de nadie no se paga', x.status === 1, x.message);
        x = await fn_pagarCaja(A, await fn_codigo(A.idUser), null);
        fn_check('7. Sin la firma del cajero (y el empleado no es cajero) no se paga', x.status === 1 && /cajero/.test(x.message), x.message);
        x = await fn_pagarCaja(A, await fn_codigo(A.idUser), await fn_codigo(B.idUser));
        fn_check('7. Con un cajero sin caja_PagarNomina no se paga', x.status === 1, x.message);
        x = await fn_pagarCaja(A, await fn_codigo(A.idUser), await fn_codigo(C.idUser), 1, AP.idUser);
        fn_check('7. El usuario conectado sin caja_PagarNomina no paga', x.status === 1, x.message);
        x = await fn_pagarCaja(A, await fn_codigo(A.idUser), await fn_codigo(C.idUser), 999999);
        fn_check('Caja inexistente o inactiva no paga', x.status === 1, x.message);
        x = await fn_pagarCaja(E, await fn_codigo(E.idUser), await fn_codigo(C.idUser));
        fn_check('Empleado sin sucursal no se paga en caja', x.status === 1 && /sucursal/.test(x.message), x.message);
        oSucursalG = G.idSucursal;
        await fn_exec(`UPDATE empleados SET idSucursal = 999 WHERE idEmpleado = :id`, { id: G.idEmpleado });
        x = await fn_pagarCaja(G, await fn_codigo(G.idUser), await fn_codigo(C.idUser));
        await fn_exec(`UPDATE empleados SET idSucursal = :s WHERE idEmpleado = :id`, { s: oSucursalG, id: G.idEmpleado });
        oSucursalG = null;
        fn_check('Caja de otra sucursal no paga', x.status === 1 && /sucursal/.test(x.message), x.message);
        fn_check('Ningún intento fallido dejó egreso ni pago', (await fn_rec(A)).estatus === 'APROBADA'
            && Number((await fn_sql(`SELECT COUNT(*) AS n FROM egresos WHERE description LIKE :d`, { d: `Pago de nómina #${ idNomina } %` }))[ 0 ].n) === 0);

        // ── 8. Pago correcto ──
        const [ oCtrAntes ] = await fn_sql(`SELECT id FROM ids_bysucursal WHERE relation = 'Egresos' ORDER BY keyx DESC LIMIT 1`);
        x = await fn_pagarCaja(A, await fn_codigo(A.idUser), await fn_codigo(C.idUser));
        const rA2 = await fn_rec(A);
        if (rA2.idEgreso) aEgresos.push(rA2.idEgreso);
        const [ oEgA ] = await fn_sql(`SELECT * FROM egresos WHERE idEgreso = :id`, { id: rA2.idEgreso || '' });
        fn_check('8. Con las dos firmas el recibo queda PAGADA con quién recibió, quién entregó y la fecha',
            x.status === 0 && rA2.estatus === 'PAGADA' && Number(rA2.idRecibioUser) === A.idUser && Number(rA2.idPagoUser) === C.idUser && !!rA2.pagadaDate, x.message);
        fn_check('8. Egreso en efectivo por el neto, en la caja, a nombre del cajero, con folio de la regla EG<suc>-<n>',
            !!oEgA && Number(oEgA.idCaja) === 1 && Number(oEgA.idFormaPago) === 1 && fn_r2(oEgA.amount) === fn_r2(rA2.neto)
            && Number(oEgA.idUser) === C.idUser && Number(oEgA.active) === 1
            && oEgA.idEgreso === `EG1-${ Number(oCtrAntes.id) + 1 }` && /^Pago de nómina #\d+ — .+ \(recibo #\d+\)$/.test(oEgA.description),
            oEgA ? `${ oEgA.idEgreso }` : 'sin egreso');
        fn_check('8. El mensaje de éxito no trae el monto', !new RegExp(String(fn_r2(rA2.neto)).replace('.', '\\.')).test(x.message) && /Pago registrado/.test(x.message), x.message);
        const rPre = await dbConnection.query(`call getPreEgresosCorteCaja( 1 )`);
        fn_check('8. El egreso sale en el pre-corte de la caja', rPre.some(r => r.idEgreso === rA2.idEgreso));
        x = await fn_pagarCaja(A, await fn_codigo(A.idUser), await fn_codigo(C.idUser));
        fn_check('Pagar dos veces el mismo recibo se rechaza', x.status === 1 && /ya está pagado/.test(x.message)
            && Number((await fn_sql(`SELECT COUNT(*) AS n FROM egresos WHERE description LIKE :d`, { d: `Pago de nómina #${ idNomina } — % (recibo #${ oIds[ A.idEmpleado ] })` }))[ 0 ].n) === 1, x.message);
        const rLs2 = await fn_llamar(N.getRecibosPorPagarEnCaja, { idCaja: 1, start: 0, limiter: 50, idUserLogON: C.idUser });
        fn_check('El recibo pagado sale de la lista de caja', !rLs2.data.rows.some(r => r.id === oIds[ A.idEmpleado ]));
        const rRecA2 = await fn_llamar(N.getRecibo, { idNominaRecibo: oIds[ A.idEmpleado ], idUserLogON: AP.idUser });
        fn_check('El recibo trae entregó / recibió / egreso para pantalla y PDF',
            rRecA2.data.recibo.recibioNombre === A.nombre && rRecA2.data.recibo.pagoNombre !== '' && rRecA2.data.recibo.idEgreso === rA2.idEgreso);

        // Cajero que cobra su propio recibo: una sola firma.
        x = await fn_pagarCaja(C, await fn_codigo(C.idUser), null);
        const rC2 = await fn_rec(C);
        if (rC2.idEgreso) aEgresos.push(rC2.idEgreso);
        fn_check('7. El cajero cobra su propio recibo con una sola firma (recibió y entregó él)',
            x.status === 0 && rC2.estatus === 'PAGADA' && Number(rC2.idPagoUser) === C.idUser && Number(rC2.idRecibioUser) === C.idUser && !!rC2.idEgreso, x.message);

        // G con rostro (comprobante de un solo uso).
        const oRostroG = fn_rostro(G.idUser);
        x = await fn_pagarCaja(G, oRostroG, await fn_codigo(C.idUser));
        const rG2 = await fn_rec(G);
        if (rG2.idEgreso) aEgresos.push(rG2.idEgreso);
        fn_check('7. La firma por rostro (comprobante del servidor) también vale', x.status === 0 && rG2.estatus === 'PAGADA' && Number(rG2.idRecibioUser) === G.idUser, x.message);
        const rReuso = await fn_llamar(N.pagarReciboTransferencia, { idNominaRecibo: oIds[ B.idEmpleado ], referenciaPago: 'X', firmaEmpleado: oRostroG, idUserLogON: AP.idUser });
        fn_check('El comprobante de rostro no se puede usar dos veces', rReuso.status === 1 && /ya se usó/.test(rReuso.message), rReuso.message);

        // ── 9. Transferencia ──
        x = await fn_llamar(N.pagarReciboTransferencia, { idNominaRecibo: oIds[ B.idEmpleado ], referenciaPago: 'SMK-1', firmaEmpleado: null, idUserLogON: AP.idUser });
        fn_check('9. Transferencia sin la firma del empleado no se marca', x.status === 1, x.message);
        x = await fn_llamar(N.pagarReciboTransferencia, { idNominaRecibo: oIds[ B.idEmpleado ], referenciaPago: 'SMK-1', firmaEmpleado: await fn_codigo(A.idUser), idUserLogON: AP.idUser });
        fn_check('9. Transferencia con la firma de otra persona no se marca', x.status === 1 && /no corresponde/.test(x.message), x.message);
        x = await fn_llamar(N.pagarReciboTransferencia, { idNominaRecibo: oIds[ B.idEmpleado ], referenciaPago: '', firmaEmpleado: await fn_codigo(B.idUser), idUserLogON: AP.idUser });
        fn_check('9. Transferencia sin referencia no se marca', x.status === 1, x.message);
        x = await fn_llamar(N.pagarReciboTransferencia, { idNominaRecibo: oIds[ B.idEmpleado ], referenciaPago: 'SMK-1', firmaEmpleado: await fn_codigo(B.idUser), idUserLogON: C.idUser });
        fn_check('9. Sin nomina_Pagar no se registra la transferencia', x.status === 1, x.message);
        x = await fn_llamar(N.pagarReciboEnCaja, { idNominaRecibo: oIds[ B.idEmpleado ], idCaja: 1, firmaEmpleado: await fn_codigo(B.idUser), firmaCajero: await fn_codigo(C.idUser), idUserLogON: C.idUser });
        fn_check('9. Un recibo por transferencia no se paga en caja', x.status === 1, x.message);
        const [ oEgAntes ] = await fn_sql(`SELECT COUNT(*) AS n FROM egresos`);
        x = await fn_llamar(N.pagarReciboTransferencia, { idNominaRecibo: oIds[ B.idEmpleado ], referenciaPago: 'SMK-1', firmaEmpleado: await fn_codigo(B.idUser), idUserLogON: AP.idUser });
        const rB2 = await fn_rec(B);
        const [ oEgDespues ] = await fn_sql(`SELECT COUNT(*) AS n FROM egresos`);
        fn_check('9. Transferencia con referencia y firma del empleado: PAGADA sin egreso',
            x.status === 0 && rB2.estatus === 'PAGADA' && rB2.referenciaPago === 'SMK-1' && Number(rB2.idRecibioUser) === B.idUser
            && Number(rB2.idPagoUser) === AP.idUser && !rB2.idEgreso && Number(oEgAntes.n) === Number(oEgDespues.n), x.message);
        const rFpPag = await fn_llamar(N.cambiarFormaPagoRecibo, { idNominaRecibo: oIds[ B.idEmpleado ], idFormaPago: 1, idUserLogON: AP.idUser });
        fn_check('5. Ya pagado no se cambia la forma de pago', rFpPag.status === 1, rFpPag.message);

        // E: aprobado sin sucursal → a transferencia (sale de caja si tuviera) y se paga.
        x = await fn_llamar(N.cambiarFormaPagoRecibo, { idNominaRecibo: oIds[ E.idEmpleado ], idFormaPago: 6, idUserLogON: AP.idUser });
        fn_check('5. Un aprobado se puede pasar a transferencia', x.status === 0, x.message);
        fn_check('11. Con aprobados sin pagar la corrida sigue APROBADA', (await fn_corrida()).estatus === 'APROBADA');
        x = await fn_llamar(N.pagarReciboTransferencia, { idNominaRecibo: oIds[ E.idEmpleado ], referenciaPago: 'SMK-2', firmaEmpleado: fn_rostro(E.idUser), idUserLogON: AP.idUser });
        const oCorr = await fn_corrida();
        fn_check('11. Todos pagados → corrida PAGADA', x.status === 0 && oCorr.estatus === 'PAGADA' && !!oCorr.pagadaDate, x.message);

        const rLista = await fn_llamar(N.getNominasList, { pageSize: 50, pageIndex: 0 });
        const oFila = rLista.data.rows.find(r => r.id === idNomina);
        fn_check('Lista de corridas: contadores de pagados / aprobados / borradores', oFila && Number(oFila.iPagados) === 6 && Number(oFila.iAprobados) === 0 && Number(oFila.iPendientes) === 0);

        // ── 12. Cancelar ──
        // G: su egreso entra a un corte (de prueba) → no deja cancelar.
        await fn_exec(`INSERT INTO corte_caja (idCorteCaja, createDate, idCaja, idUser, active) VALUES (:id, NOW(), 1, :u, 1)`, { id: ID_CORTE_SMOKE, u: C.idUser });
        await fn_exec(`INSERT INTO corte_caja_egresos (idSucursal, idCorteCaja, idCaja, idEgreso) VALUES (1, :id, 1, :e)`, { id: ID_CORTE_SMOKE, e: rG2.idEgreso });
        x = await fn_llamar(N.cancelarRecibo, { idNominaRecibo: oIds[ G.idEmpleado ], motivo: 'smoke054', idUserLogON: AP.idUser });
        const [ oEgG ] = await fn_sql(`SELECT active FROM egresos WHERE idEgreso = :id`, { id: rG2.idEgreso });
        fn_check('12. Pagado con egreso ya en un corte: no deja cancelar y lo explica',
            x.status === 1 && /corte de caja/.test(x.message) && (await fn_rec(G)).estatus === 'PAGADA' && Number(oEgG.active) === 1, x.message);

        // A: egreso libre → se cancela junto con su egreso.
        x = await fn_llamar(disabledEgresos, { idEgreso: rA2.idEgreso });
        const [ oEgA1 ] = await fn_sql(`SELECT active FROM egresos WHERE idEgreso = :id`, { id: rA2.idEgreso });
        fn_check('El egreso de nómina no se desactiva desde Egresos', x.status === 1 && Number(oEgA1.active) === 1, x.message);
        x = await fn_llamar(N.cancelarRecibo, { idNominaRecibo: oIds[ A.idEmpleado ], motivo: 'smoke054', idUserLogON: AP.idUser });
        const [ oEgA2 ] = await fn_sql(`SELECT active FROM egresos WHERE idEgreso = :id`, { id: rA2.idEgreso });
        fn_check('12. Cancelar un pagado en efectivo desactiva su egreso', x.status === 0 && (await fn_rec(A)).estatus === 'CANCELADA' && Number(oEgA2.active) === 0, x.message);
        fn_check('11. Pagados + cancelados → la corrida sigue PAGADA', (await fn_corrida()).estatus === 'PAGADA');

        // ── 13. Scripts sin duplicados ──
        const [ oS ] = await fn_sql(`
            SELECT ( SELECT COUNT(*) FROM actions WHERE name = 'nomina_Aprobar' ) AS iAprobar,
                   ( SELECT nSpecial FROM actions WHERE name = 'nomina_Aprobar' LIMIT 1 ) AS nSpecial,
                   ( SELECT COUNT(*) FROM actions WHERE name = 'caja_PagarNomina' ) AS iCaja,
                   ( SELECT COUNT(*) FROM actionsconf AC INNER JOIN actions A ON A.idAction = AC.idAction AND A.name = 'nomina_Aprobar'
                     INNER JOIN roles R ON R.idRol = AC.idRelation AND AC.relationType = 'R' AND R.name IN ('CEO', 'Admin') AND AC.active = 1 ) AS iAsig,
                   ( SELECT COUNT(*) FROM menus WHERE linkList = 'pagoNominas' ) AS iMenu,
                   ( SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'nomina_recibos'
                     AND COLUMN_NAME IN ('aprobadaDate','idAprobacionUser','idFormaPago','idRecibioUser','idEgreso','referenciaPago') ) AS iCols`);
        fn_check('13. Scripts aplicados una sola vez: nomina_Aprobar especial a CEO y Admin, caja_PagarNomina, menú y 6 columnas',
            Number(oS.iAprobar) === 1 && Number(oS.nSpecial) === 1 && Number(oS.iCaja) === 1 && Number(oS.iAsig) === 2 && Number(oS.iMenu) === 1 && Number(oS.iCols) === 6,
            JSON.stringify(oS));

    } catch (error) {
        fn_check('Sin errores inesperados', false, error.message);
    } finally {
        // Limpieza: solo lo creado o cambiado por la prueba.
        const t = await dbConnection.transaction();
        try {
            const q = (s, r = {}) => dbConnection.query(s, { replacements: r, transaction: t });
            await q(`DELETE FROM corte_caja_egresos WHERE idCorteCaja = :id`, { id: ID_CORTE_SMOKE });
            await q(`DELETE FROM corte_caja WHERE idCorteCaja = :id`, { id: ID_CORTE_SMOKE });
            if (idNomina) {
                const aEg = await dbConnection.query(`SELECT idEgreso FROM nomina_recibos WHERE idNomina = :n AND idEgreso IS NOT NULL`,
                    { replacements: { n: idNomina }, type: dbConnection.QueryTypes.SELECT, transaction: t });
                for (const e of aEg) if (!aEgresos.includes(e.idEgreso)) aEgresos.push(e.idEgreso);
                await q(`UPDATE comisiones_track SET estatus = 'PENDIENTE', idNomina = NULL WHERE idNomina = :n`, { n: idNomina });
                await q(`UPDATE timecard_jornadas SET estatus = 'PENDIENTE', idNomina = NULL WHERE idNomina = :n`, { n: idNomina });
                await q(`DELETE D FROM nomina_recibo_detalle D INNER JOIN nomina_recibos R ON R.idNominaRecibo = D.idNominaRecibo WHERE R.idNomina = :n`, { n: idNomina });
                await q(`DELETE FROM nomina_recibos WHERE idNomina = :n`, { n: idNomina });
                await q(`DELETE FROM nomina WHERE idNomina = :n`, { n: idNomina });
            }
            if (aEgresos.length) await q(`DELETE FROM egresos WHERE idEgreso IN (:ids)`, { ids: aEgresos });
            // Contador de folios de egresos tal como estaba.
            await q(`DELETE FROM ids_bysucursal WHERE relation = 'Egresos'`);
            for (const r of aIdsBySucursal) {
                await q(`INSERT INTO ids_bysucursal (keyx, idSucursal, relation, id, createDate) VALUES (:keyx, :idSucursal, :relation, :id, :createDate)`, r);
            }
            if (idConfCaja) await q(`DELETE FROM actionsconf WHERE idActionsConf = :id`, { id: idConfCaja });
            if (idEmpleadoE) await q(`UPDATE empleados SET idSucursal = :s WHERE idEmpleado = :id`, { s: oSucursalE, id: idEmpleadoE });
            if (oMaxLog && oMaxLog.id !== null) {
                await q(`DELETE EV FROM face_verification_evidencia EV INNER JOIN face_verification_log L ON L.idFaceVerificationLog = EV.idFaceVerificationLog
                         WHERE L.idFaceVerificationLog > :id AND L.referencia LIKE '%nómina%'`, { id: oMaxLog.id });
                await q(`DELETE FROM face_verification_log WHERE idFaceVerificationLog > :id AND referencia LIKE '%nómina%'`, { id: oMaxLog.id });
            }
            await t.commit();
        } catch (e) {
            await t.rollback();
            fn_check('Limpieza', false, e.message);
        }
        const oChecksumDespues = await fn_checksums();
        const aDiff = TABLAS.filter(x => oChecksumAntes[ x ] !== oChecksumDespues[ x ]);
        fn_check(`Base como estaba (CHECKSUM de las ${ TABLAS.length } tablas igual que antes)`, aDiff.length === 0, aDiff.length ? 'cambió: ' + aDiff.join(', ') + ` — restaurar con ${ sRespaldo }` : '');
        const nFallas = aResultados.filter(r => !r.bOK).length;
        console.log(`\n${ aResultados.length - nFallas }/${ aResultados.length } OK${ nFallas ? ` — ${ nFallas } FALLA(S)` : '' }`);
        await dbConnection.close();
        process.exit(nFallas ? 1 : 0);
    }
})();
