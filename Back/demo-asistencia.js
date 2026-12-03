// Datos de DEMOSTRACIÓN de asistencia: llena unos 3 meses de marcajes del
// checador para que el cliente vea cómo se ve la pantalla Asistencia.
// SOLO desarrollo / ensayo — NO se corre en producción.
//
// Uso (desde Back/):
//   node demo-asistencia.js llenar <ruta-del-respaldo.sql> [fechaInicio] [fechaFin]
//   node demo-asistencia.js quitar
//   node demo-asistencia.js empleados <ruta-del-respaldo.sql> [fechaIngreso]
//
// `empleados` da de alta como empleado (datos + horario propio) a cada
// usuario activo que ya tiene el puesto "Empleado" y todavía no tiene
// datos de empleado. El respaldo trae los DELETE para deshacerlo.
//
//   node demo-asistencia.js sueldos <ruta-del-respaldo.sql>
//
// `sueldos` captura en el listado base el "Sueldo base" semanal a cada
// empleado vigente que no lo tenga (según su puesto) y un "Bono por
// productividad" fijo a algunos. Crea ese concepto si no existe. No toca
// sueldos ya capturados.
//
// - Toma a todos los empleados con datos de empleado y el puesto "Empleado".
// - Los marcajes de demo quedan marcados con idCreateUser = usuario
//   "userSystem" y origen FACIAL; `quitar` borra solo esos y sus jornadas
//   pendientes.
// - Si la fecha de ingreso del empleado es posterior al inicio del rango,
//   la recorre al inicio (si no, la pantalla no lo lista en esas semanas).
//   El respaldo trae el UPDATE para regresarla.
// - Las jornadas las calcula el mismo código del checador
//   (fn_recalcularJornada), no se inventan aquí.
// - Es repetible: la misma semilla genera los mismos marcajes.
// - Horas extra: cada empleado tiene "semanas de trabajo extra" (más las
//   de temporada: Buen Fin y diciembre) en las que se queda 1–3 h de más
//   casi todos los días y a veces viene en su día de descanso; fuera de
//   esas semanas, de vez en cuando se queda un rato más.
require('dotenv').config();
const fs = require('fs');
const moment = require('moment');
const { dbConnection } = require('./database/config');
const { ID_ROL_EMPLEADO } = require('./helpers/constantes');
const { fn_recalcularJornada } = require('./controllers/timecardController');

dbConnection.options.logging = false;

const q = (s, r, transaction) => dbConnection.query(s, { replacements: r || {}, type: dbConnection.QueryTypes.SELECT, transaction });

const MODO = process.argv[2];
const USER_DEMO = 'userSystem';

// ── Guardas: solo una base local de desarrollo o ensayo ──
const SERVIDOR = String(process.env.SERVER || '').toLowerCase();
const BASE = String(process.env.DATABASE || '');

if (!['localhost', '127.0.0.1', '::1'].includes(SERVIDOR)) {
    console.log('ABORTA: el servidor de la base no es local. Este script es solo para desarrollo.');
    process.exit(1);
}
if (/prod/i.test(BASE)) {
    console.log(`ABORTA: la base "${ BASE }" parece de producción.`);
    process.exit(1);
}

// Aleatorio repetible (mulberry32).
let iSemilla = 20261202;
const rnd = () => {
    iSemilla |= 0; iSemilla = iSemilla + 0x6D2B79F5 | 0;
    let t = Math.imul(iSemilla ^ iSemilla >>> 15, 1 | iSemilla);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const entre = (a, b) => a + Math.floor(rnd() * (b - a + 1));

const val = (v) => v === null || v === undefined ? 'NULL'
    : ( typeof v === 'number' ? String(v)
    : ( v instanceof Date ? `'${ moment(v).format('YYYY-MM-DD HH:mm:ss') }'`
    : `'${ String(v).replace(/'/g, "''") }'` ));

const fn_idUserDemo = async () => {
    const [u] = await q('SELECT idUser FROM users WHERE userName = :userName LIMIT 1', { userName: USER_DEMO });
    if (!u) {
        console.log(`ABORTA: no existe el usuario "${ USER_DEMO }" con el que se marcan los datos de demo.`);
        process.exit(1);
    }
    return Number(u.idUser);
};

const fn_quitar = async () => {

    const idUserDemo = await fn_idUserDemo();

    const transaction = await dbConnection.transaction();
    try {

        const dias = await q(
            `SELECT DISTINCT idEmpleado, fecha FROM timecard_marcajes WHERE idCreateUser = :idUserDemo AND origen = 'FACIAL'`,
            { idUserDemo }, transaction );

        const [j] = await dbConnection.query(
            `DELETE J FROM timecard_jornadas AS J
             INNER JOIN ( SELECT DISTINCT idEmpleado, fecha FROM timecard_marcajes
                          WHERE idCreateUser = :idUserDemo AND origen = 'FACIAL' ) AS M
                ON M.idEmpleado = J.idEmpleado AND M.fecha = J.fecha
             WHERE J.estatus = 'PENDIENTE'`,
            { replacements: { idUserDemo }, transaction } );

        await dbConnection.query(
            `DELETE FROM timecard_marcajes WHERE idCreateUser = :idUserDemo AND origen = 'FACIAL'`,
            { replacements: { idUserDemo }, transaction } );

        await transaction.commit();
        console.log(`Listo: se quitaron los marcajes de demo de ${ dias.length } dia(s)-empleado y ${ j.affectedRows } jornada(s) pendientes.`);
        console.log('La fecha de ingreso de los empleados NO se regresa sola: el UPDATE esta en el respaldo.');

    } catch (error) {
        await transaction.rollback();
        throw error;
    }
};

// Semanas de temporada (inicio en sábado): todos trabajan de más.
const SEMANAS_TEMPORADA = ['2026-11-14', '2026-11-28'];

// Sábado con el que arranca la semana de una fecha.
const fn_semanaDe = (m) => m.clone().subtract((m.isoWeekday() - 6 + 7) % 7, 'days').format('YYYY-MM-DD');

// Turnos para los empleados de demo: variedad de horarios y descansos.
// diaSemana ISO: 1 = lunes … 7 = domingo.
const TURNOS = [
    { nombre: 'Lunes a sábado 9–18', dias: [1, 2, 3, 4, 5, 6].map(d => [d, '09:00:00', '18:00:00']) },
    { nombre: 'Lunes a sábado 10–19', dias: [1, 2, 3, 4, 5, 6].map(d => [d, '10:00:00', '19:00:00']) },
    { nombre: 'Martes a domingo (domingo 9–14)', dias: [2, 3, 4, 5, 6].map(d => [d, '09:00:00', '18:00:00']).concat([[7, '09:00:00', '14:00:00']]) }
];

const fn_empleados = async () => {

    const RESPALDO = process.argv[3];
    if (!RESPALDO) {
        console.log('Falta la ruta del respaldo: node demo-asistencia.js empleados <archivo.sql> [fechaIngreso]');
        process.exit(1);
    }
    const fechaIngreso = process.argv[4] || '2026-08-29';

    const idUserDemo = await fn_idUserDemo();

    const usuarios = await q(
        `SELECT U.idUser, U.name, U.userName
         FROM users AS U
         WHERE U.active = 1
           AND EXISTS ( SELECT 1 FROM rolesconfig AS RC WHERE RC.idUser = U.idUser AND RC.idRol = ${ ID_ROL_EMPLEADO } )
           AND NOT EXISTS ( SELECT 1 FROM empleados AS E WHERE E.idUser = U.idUser )
         ORDER BY U.idUser` );

    if (usuarios.length === 0) {
        console.log('Todos los usuarios con puesto "Empleado" ya tienen datos de empleado.');
        return;
    }

    const [suc] = await q('SELECT idSucursal FROM sucursales ORDER BY idSucursal LIMIT 1');
    const idSucursal = suc ? Number(suc.idSucursal) : null;
    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    const transaction = await dbConnection.transaction();
    const lineas = [
        `-- Respaldo antes de "demo-asistencia.js empleados" (${ moment().format('YYYY-MM-DD HH:mm') }) — base ${ BASE }`,
        `-- Para deshacer el alta de empleados de demo (correr antes "quitar" si ya se llenaron marcajes):`
    ];

    try {

        let i = 0;
        for (const u of usuarios) {

            const turno = TURNOS[i % TURNOS.length];
            i++;

            await dbConnection.query(
                `INSERT INTO empleados
                    (idUser, fechaIngreso, idSucursal, telefono, contactoEmergencia, rfc, curp, nss, periodicidadComisiones, horasSemana, createDate, idCreateUser)
                 VALUES (:idUser, :fechaIngreso, :idSucursal, '', '', '', '', '', 'SEMANA', 48, :createDate, :idCreateUser)`,
                { replacements: { idUser: u.idUser, fechaIngreso, idSucursal, createDate: oGetDateNow, idCreateUser: idUserDemo }, transaction } );

            const [nuevo] = await q(`SELECT idEmpleado FROM empleados WHERE idUser = :idUser LIMIT 1`, { idUser: u.idUser }, transaction);

            for (const [diaSemana, horaEntrada, horaSalida] of turno.dias) {
                await dbConnection.query(
                    `INSERT INTO empleado_horarios (idEmpleado, diaSemana, horaEntrada, horaSalida, createDate, idCreateUser)
                     VALUES (:idEmpleado, :diaSemana, :horaEntrada, :horaSalida, :createDate, :idCreateUser)`,
                    { replacements: { idEmpleado: nuevo.idEmpleado, diaSemana, horaEntrada, horaSalida, createDate: oGetDateNow, idCreateUser: idUserDemo }, transaction } );
            }

            lineas.push(`DELETE FROM empleado_horarios WHERE idEmpleado = ${ nuevo.idEmpleado }; DELETE FROM empleados WHERE idEmpleado = ${ nuevo.idEmpleado }; -- ${ u.name }`);
            console.log(`  ${ u.name } (${ u.userName }) → ${ turno.nombre }`);
        }

        fs.writeFileSync(RESPALDO, lineas.join('\n') + '\n', 'utf8');
        await transaction.commit();

    } catch (error) {
        await transaction.rollback();
        throw error;
    }

    console.log(`Listo: ${ usuarios.length } empleado(s) de demo dados de alta desde ${ fechaIngreso }. Respaldo: ${ RESPALDO }`);
};

// Sueldo base semanal de demo según el puesto más alto que tenga.
const fn_sueldoDemo = (roles) => {
    const r = String(roles || '');
    if (/Administraci[oó]n|Encargado de sucursal/.test(r)) return 3400;
    if (/Vendedor Master/.test(r)) return 2800;
    if (/T[eé]cnico/.test(r)) return 2700;
    if (/Auxiliar administrativo/.test(r)) return 2400;
    if (/Cajero/.test(r)) return 2100;
    return 1900;
};

// Bono fijo por productividad a "uno que otro" (por usuario de demo).
const BONOS_DEMO = { userAmelia2: 500, userYaneth: 400, userPatricia: 350, userManny: 300, userReyna: 250, userMary: 250, userJose: 300 };
const CONCEPTO_BONO = 'Bono por productividad';

const fn_sueldos = async () => {

    const RESPALDO = process.argv[3];
    if (!RESPALDO) {
        console.log('Falta la ruta del respaldo: node demo-asistencia.js sueldos <archivo.sql>');
        process.exit(1);
    }

    const idUserDemo = await fn_idUserDemo();
    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    const empleados = await q(
        `SELECT E.idEmpleado, U.userName, U.name,
            ( SELECT GROUP_CONCAT(R.name) FROM rolesconfig AS RC INNER JOIN roles AS R ON R.idRol = RC.idRol WHERE RC.idUser = U.idUser ) AS roles
         FROM empleados AS E
         INNER JOIN users AS U ON U.idUser = E.idUser
         WHERE U.active = 1 AND E.fechaBaja IS NULL
         ORDER BY U.name` );

    const [sueldo] = await q(`SELECT idNominaConcepto FROM nomina_conceptos WHERE name = 'Sueldo base' LIMIT 1`);
    if (!sueldo) {
        console.log('ABORTA: no existe el concepto "Sueldo base".');
        process.exit(1);
    }

    const lineas = [ `-- Respaldo antes de "demo-asistencia.js sueldos" (${ moment().format('YYYY-MM-DD HH:mm') }) — base ${ BASE }`,
                     `-- Para deshacer, correr estos DELETE:` ];

    const transaction = await dbConnection.transaction();
    try {

        let [bono] = await q(`SELECT idNominaConcepto FROM nomina_conceptos WHERE name = :name LIMIT 1`, { name: CONCEPTO_BONO }, transaction);
        if (!bono) {
            await dbConnection.query(
                `INSERT INTO nomina_conceptos (name, tipo, bSistema, active, createDate, idCreateUser)
                 VALUES (:name, 'PERCEPCION', 0, 1, :createDate, :idCreateUser)`,
                { replacements: { name: CONCEPTO_BONO, createDate: oGetDateNow, idCreateUser: idUserDemo }, transaction } );
            [bono] = await q(`SELECT idNominaConcepto FROM nomina_conceptos WHERE name = :name LIMIT 1`, { name: CONCEPTO_BONO }, transaction);
            lineas.push(`-- (al final) DELETE FROM nomina_conceptos WHERE idNominaConcepto = ${ bono.idNominaConcepto }; -- ${ CONCEPTO_BONO }, creado por la demo`);
            console.log(`Concepto nuevo: "${ CONCEPTO_BONO }" (percepción).`);
        }

        const fn_tiene = async (idEmpleado, idNominaConcepto) => {
            const [r] = await q(`SELECT COUNT(*) AS n FROM empleado_conceptos_base WHERE idEmpleado = :idEmpleado AND idNominaConcepto = :idNominaConcepto`,
                { idEmpleado, idNominaConcepto }, transaction);
            return Number(r.n) > 0;
        };

        const fn_agregar = async (emp, idNominaConcepto, monto, sDesc) => {
            await dbConnection.query(
                `INSERT INTO empleado_conceptos_base (idEmpleado, idNominaConcepto, monto, createDate, idCreateUser)
                 VALUES (:idEmpleado, :idNominaConcepto, :monto, :createDate, :idCreateUser)`,
                { replacements: { idEmpleado: emp.idEmpleado, idNominaConcepto, monto, createDate: oGetDateNow, idCreateUser: idUserDemo }, transaction } );
            lineas.push(`DELETE FROM empleado_conceptos_base WHERE idEmpleado = ${ emp.idEmpleado } AND idNominaConcepto = ${ idNominaConcepto }; -- ${ emp.name }: ${ sDesc }`);
        };

        let iSueldos = 0, iBonos = 0;
        for (const emp of empleados) {

            const partes = [];

            if (!(await fn_tiene(emp.idEmpleado, sueldo.idNominaConcepto))) {
                const monto = fn_sueldoDemo(emp.roles);
                await fn_agregar(emp, sueldo.idNominaConcepto, monto, `Sueldo base $${ monto }`);
                partes.push(`sueldo $${ monto }`);
                iSueldos++;
            }

            const montoBono = BONOS_DEMO[emp.userName];
            if (montoBono && !(await fn_tiene(emp.idEmpleado, bono.idNominaConcepto))) {
                await fn_agregar(emp, bono.idNominaConcepto, montoBono, `${ CONCEPTO_BONO } $${ montoBono }`);
                partes.push(`bono $${ montoBono }`);
                iBonos++;
            }

            if (partes.length > 0) console.log(`  ${ emp.name }: ${ partes.join(' + ') }`);
        }

        fs.writeFileSync(RESPALDO, lineas.join('\n') + '\n', 'utf8');
        await transaction.commit();
        console.log(`Listo: ${ iSueldos } sueldo(s) base y ${ iBonos } bono(s) por productividad. Respaldo: ${ RESPALDO }`);

    } catch (error) {
        await transaction.rollback();
        throw error;
    }
};

const fn_llenar = async () => {

    const RESPALDO = process.argv[3];
    if (!RESPALDO) {
        console.log('Falta la ruta del respaldo: node demo-asistencia.js llenar <archivo.sql> [fechaInicio] [fechaFin]');
        process.exit(1);
    }

    // Semanas de sábado a viernes: el rango arranca en sábado.
    const fechaFin = process.argv[5] || moment().subtract(1, 'day').format('YYYY-MM-DD');
    let mInicio = process.argv[4] ? moment(process.argv[4], 'YYYY-MM-DD') : moment(fechaFin, 'YYYY-MM-DD').subtract(3, 'months');
    while (mInicio.isoWeekday() !== 6) mInicio.subtract(1, 'day');
    const fechaInicio = mInicio.format('YYYY-MM-DD');

    const idUserDemo = await fn_idUserDemo();

    const empleados = await q(
        `SELECT E.idEmpleado, E.idUser, E.idSucursal, E.fechaIngreso, U.name
         FROM empleados AS E
         INNER JOIN users AS U ON U.idUser = E.idUser
         WHERE U.active = 1 AND E.fechaBaja IS NULL
           AND EXISTS ( SELECT 1 FROM rolesconfig AS RC WHERE RC.idUser = U.idUser AND RC.idRol = ${ ID_ROL_EMPLEADO } )
         ORDER BY E.idEmpleado` );

    if (empleados.length === 0) {
        console.log('No hay empleados con datos de empleado: nada que llenar.');
        return;
    }

    // No se encima sobre marcajes que ya existan en el rango.
    const [ya] = await q(
        `SELECT COUNT(*) AS n FROM timecard_marcajes WHERE fecha BETWEEN :fechaInicio AND :fechaFin`,
        { fechaInicio, fechaFin } );
    if (Number(ya.n) > 0) {
        console.log(`ABORTA: ya hay ${ ya.n } marcaje(s) entre ${ fechaInicio } y ${ fechaFin }. Corre primero "quitar" o usa otro rango.`);
        process.exit(1);
    }

    const horariosEmp = await q('SELECT idEmpleado, diaSemana, horaEntrada, horaSalida FROM empleado_horarios');
    const horariosSuc = await q('SELECT idSucursal, diaSemana, horaEntrada, horaSalida FROM sucursal_horarios');

    const fn_horario = (emp, diaSemana) => {
        const propios = horariosEmp.filter(h => Number(h.idEmpleado) === Number(emp.idEmpleado));
        if (propios.length > 0) {
            return propios.find(h => Number(h.diaSemana) === diaSemana) || null;
        }
        return horariosSuc.find(h => Number(h.idSucursal) === Number(emp.idSucursal) && Number(h.diaSemana) === diaSemana) || null;
    };

    // ── Respaldo ──
    const lineas = [
        `-- Respaldo antes de demo-asistencia.js (${ moment().format('YYYY-MM-DD HH:mm') }) — base ${ BASE }`,
        `-- Rango de demo: ${ fechaInicio } a ${ fechaFin }. Para quitar la demo: node demo-asistencia.js quitar`,
        `-- y luego estos UPDATE para regresar la fecha de ingreso original:`
    ];
    for (const e of empleados) {
        lineas.push(`UPDATE empleados SET fechaIngreso = ${ val(moment(e.fechaIngreso).format('YYYY-MM-DD')) } WHERE idEmpleado = ${ e.idEmpleado }; -- ${ e.name }`);
    }
    const previos = await q('SELECT COUNT(*) AS n FROM timecard_marcajes');
    const previosJ = await q('SELECT COUNT(*) AS n FROM timecard_jornadas');
    lineas.push(`-- Antes de llenar: ${ previos[0].n } marcaje(s) y ${ previosJ[0].n } jornada(s) en total (no se tocan).`);
    fs.writeFileSync(RESPALDO, lineas.join('\n') + '\n', 'utf8');
    console.log(`Respaldo: ${ RESPALDO }`);

    // ── Generación ──
    const filas = [];
    const diasConMarcaje = [];
    const cuenta = { dias: 0, faltas: 0, incompletas: 0, retardos: 0, permisos: 0, comidas: 0, extra: 0, semanasExtra: 0, descansoTrabajado: 0 };

    const fn_hm = (fecha, minutos) => moment(fecha, 'YYYY-MM-DD').add(minutos, 'minutes').format('YYYY-MM-DD HH:mm:ss');
    const fn_min = (hora) => { const [h, m] = String(hora).split(':').map(Number); return h * 60 + m; };

    empleados.forEach((emp, iEmp) => {

        // Cada empleado con su carácter: uno puntual, otro que llega tarde.
        const pRetardo = [0.08, 0.22, 0.14][iEmp % 3];
        const pFalta = [0.02, 0.04, 0.03][iEmp % 3];
        // Horas extra: probabilidad de semana completa de extra y de un
        // día suelto con un rato de más.
        const pSemanaExtra = [0.35, 0.15, 0.22][iEmp % 3];
        const pDiaExtra = [0.25, 0.08, 0.12][iEmp % 3];
        const semanasExtra = {};
        const fn_esSemanaExtra = (sSemana) => {
            if (semanasExtra[sSemana] === undefined) {
                semanasExtra[sSemana] = SEMANAS_TEMPORADA.includes(sSemana) || rnd() < pSemanaExtra;
                if (semanasExtra[sSemana]) cuenta.semanasExtra++;
            }
            return semanasExtra[sSemana];
        };

        const cursor = moment(fechaInicio, 'YYYY-MM-DD');
        const fin = moment(fechaFin, 'YYYY-MM-DD');

        while (cursor.isSameOrBefore(fin, 'day')) {

            const fecha = cursor.format('YYYY-MM-DD');
            const horario = fn_horario(emp, cursor.isoWeekday());
            const bSemanaExtra = fn_esSemanaExtra(fn_semanaDe(cursor));
            cursor.add(1, 'day');

            const fn_marcajeDia = (tipo, minutos) => filas.push({
                idEmpleado: emp.idEmpleado, idUser: emp.idUser, fecha, fechaHora: fn_hm(fecha, minutos) , tipo,
                idSucursal: emp.idSucursal, similitud: (0.60 + rnd() * 0.2).toFixed(4)
            });

            // Día de descanso: en semana de extra a veces viene unas horas.
            if (!horario) {
                if (bSemanaExtra && rnd() < 0.55) {
                    const llega = 10 * 60 + entre(-20, 30);
                    fn_marcajeDia('ENTRADA_JORNADA', llega);
                    fn_marcajeDia('SALIDA_JORNADA', llega + entre(180, 300));
                    diasConMarcaje.push({ idEmpleado: emp.idEmpleado, fecha });
                    cuenta.descansoTrabajado++;
                }
                continue;
            }

            cuenta.dias++;
            const mEntrada = fn_min(horario.horaEntrada);
            const mSalida = fn_min(horario.horaSalida);
            const r = rnd();

            if (r < pFalta) { cuenta.faltas++; continue; }

            const fn_marcaje = fn_marcajeDia;

            diasConMarcaje.push({ idEmpleado: emp.idEmpleado, fecha });

            // Entrada
            let entrada = mEntrada - entre(0, 12);
            if (rnd() < pRetardo) { entrada = mEntrada + entre(2, 25); cuenta.retardos++; }
            fn_marcaje('ENTRADA_JORNADA', entrada);

            // Día incompleto: se le olvidó marcar la salida.
            if (r < pFalta + 0.02) { cuenta.incompletas++; continue; }

            // Permiso a media mañana
            if (rnd() < 0.07 && mSalida - mEntrada >= 300) {
                const sale = mEntrada + entre(100, 150);
                fn_marcaje('SALIDA_PERMISO', sale);
                fn_marcaje('ENTRADA_PERMISO', sale + entre(40, 90));
                cuenta.permisos++;
            }

            // Comida marcada casi todos los días (cerca de 1 h)
            if (rnd() < 0.92 && mSalida - mEntrada >= 480) {
                const sale = 14 * 60 + entre(-15, 20);
                fn_marcaje('SALIDA_COMIDA', sale);
                fn_marcaje('ENTRADA_COMIDA', sale + entre(50, 70));
                cuenta.comidas++;
            }

            // Salida
            let salida = mSalida + entre(0, 12);
            const rs = rnd();
            if (bSemanaExtra && rs < 0.85) { salida = mSalida + entre(70, 180); cuenta.extra++; }
            else if (!bSemanaExtra && rs < pDiaExtra) { salida = mSalida + entre(30, 120); cuenta.extra++; }
            else if (!bSemanaExtra && rs < pDiaExtra + 0.06) { salida = mSalida - entre(20, 60); }
            fn_marcaje('SALIDA_JORNADA', salida);
        }
    });

    // ── Escritura ──
    const transaction = await dbConnection.transaction();
    try {

        for (const e of empleados) {
            if (moment(e.fechaIngreso).format('YYYY-MM-DD') > fechaInicio) {
                await dbConnection.query(
                    `UPDATE empleados SET fechaIngreso = :fechaInicio WHERE idEmpleado = :idEmpleado`,
                    { replacements: { fechaInicio, idEmpleado: e.idEmpleado }, transaction } );
            }
        }

        const TAM = 500;
        for (let i = 0; i < filas.length; i += TAM) {
            const lote = filas.slice(i, i + TAM);
            await dbConnection.query(
                `INSERT INTO timecard_marcajes
                    (idEmpleado, idUser, fecha, fechaHora, tipo, idSucursal, origen, similitud, createDate, idCreateUser)
                 VALUES ${ lote.map(() => `(?, ?, ?, ?, ?, ?, 'FACIAL', ?, ?, ?)`).join(',') }`,
                {
                    replacements: lote.flatMap(f => [ f.idEmpleado, f.idUser, f.fecha, f.fechaHora, f.tipo, f.idSucursal, f.similitud, f.fechaHora, idUserDemo ]),
                    type: dbConnection.QueryTypes.INSERT, transaction
                } );
        }

        for (const d of diasConMarcaje) {
            await fn_recalcularJornada(d.idEmpleado, d.fecha, idUserDemo, transaction);
        }

        await transaction.commit();

    } catch (error) {
        await transaction.rollback();
        throw error;
    }

    console.log(`Listo: ${ empleados.length } empleado(s), ${ fechaInicio } a ${ fechaFin }.`);
    console.log(`${ filas.length } marcajes en ${ diasConMarcaje.length } dias trabajados de ${ cuenta.dias } dias de horario.`);
    console.log(`Faltas ${ cuenta.faltas } · incompletas ${ cuenta.incompletas } · retardos ${ cuenta.retardos } · permisos ${ cuenta.permisos } · comidas marcadas ${ cuenta.comidas } · salidas con tiempo extra ${ cuenta.extra }`);
    console.log(`Semanas de trabajo extra ${ cuenta.semanasExtra } · días de descanso trabajados ${ cuenta.descansoTrabajado }`);
};

(async () => {
    try {
        if (MODO === 'llenar') await fn_llenar();
        else if (MODO === 'quitar') await fn_quitar();
        else if (MODO === 'empleados') await fn_empleados();
        else if (MODO === 'sueldos') await fn_sueldos();
        else console.log('Uso: node demo-asistencia.js llenar <respaldo.sql> [fechaInicio] [fechaFin]  |  node demo-asistencia.js quitar');
    } catch (error) {
        console.error('ERROR:', error.message);
        process.exitCode = 1;
    } finally {
        await dbConnection.close();
    }
})();
