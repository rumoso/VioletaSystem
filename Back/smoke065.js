// ══════════════════════════════════════════════════════════════════════════
// PRUEBA DE HUMO — COMIDA DENTRO O FUERA DE LA JORNADA
// (analisis/065-comida-en-jornada-y-horas-del-horario.md)
//
// Uso (desde Back/):   node smoke065.js
//
// Solo contra una base LOCAL cuyo nombre no diga "prod" (el ensayo), con
// alter_empleados_comida_065.sql ya aplicado.
//
//   1. Reglas puras de helpers/jornadaLaboral.js (la tabla del análisis).
//   2. Cálculo real con la base: toma un empleado vigente y, DENTRO DE UNA
//      TRANSACCIÓN QUE SIEMPRE SE REVIERTE, le pone horario 9:00–18:00 de
//      lunes a viernes y 9:00–14:00 el sábado, le captura marcajes en el
//      año 2099 y recalcula con cada tipo de comida.
//   3. La validación del horario (salida ≤ entrada).
//
// No deja nada escrito: todo lo de la base termina en ROLLBACK.
// ══════════════════════════════════════════════════════════════════════════

require('dotenv').config();

const moment = require('moment');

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
const T = require('./controllers/timecardController');
const J = require('./helpers/jornadaLaboral');
const { SQL_EMPLEADO_VIGENTE } = require('./helpers/empleadoVigente');

const aResultados = [];
const fn_check = (sNombre, bOK, sDetalle = '') => {
    aResultados.push({ sNombre, bOK });
    console.log(`${ bOK ? 'OK   ' : 'FALLA' } ${ sNombre }${ sDetalle ? ' — ' + sDetalle : '' }`);
};
const fn_igual = (sNombre, valor, esperado) =>
    fn_check(sNombre, Math.abs(Number(valor) - esperado) < 0.005, `obtuvo ${ valor }, esperaba ${ esperado }`);

const FUERA_60 = { minutos: 60, bEnJornada: false };
const DENTRO_60 = { minutos: 60, bEnJornada: true };
const SIN_COMIDA = { minutos: 0, bEnJornada: false };

const fn_reglasPuras = () => {

    console.log('\n── 1. Reglas puras ──');

    fn_igual('esperadas 9–18 fuera 60 = 480 min', J.fn_minutosEsperadosDia('09:00:00', '18:00:00', FUERA_60), 480);
    fn_igual('esperadas 9–18 dentro 60 = 540 min', J.fn_minutosEsperadosDia('09:00', '18:00', DENTRO_60), 540);
    fn_igual('esperadas 9–18 sin comida = 540 min', J.fn_minutosEsperadosDia('09:00', '18:00', SIN_COMIDA), 540);
    fn_igual('esperadas día corto 9–14 fuera 60 = 240 min', J.fn_minutosEsperadosDia('09:00', '14:00', FUERA_60), 240);
    fn_igual('esperadas nunca bajan de 0', J.fn_minutosEsperadosDia('09:00', '09:30', FUERA_60), 0);

    let r = J.fn_minutosComidaARestar(540, 60, true, FUERA_60);
    fn_check('fuera: marcó 60 → resta 60', r.minutos === 60 && !r.bComidaNoMarcada);
    r = J.fn_minutosComidaARestar(540, 80, true, FUERA_60);
    fn_check('fuera: marcó 80 → resta 80', r.minutos === 80 && !r.bComidaNoMarcada);
    r = J.fn_minutosComidaARestar(540, 0, false, FUERA_60);
    fn_check('fuera: no marcó → resta 60 con aviso', r.minutos === 60 && r.bComidaNoMarcada);
    r = J.fn_minutosComidaARestar(300, 0, false, FUERA_60);
    fn_check('fuera: día corto sin marcar → resta 60 con aviso', r.minutos === 60 && r.bComidaNoMarcada);
    r = J.fn_minutosComidaARestar(540, 60, true, DENTRO_60);
    fn_check('dentro: marcó 60 → no resta', r.minutos === 0 && !r.bComidaNoMarcada);
    r = J.fn_minutosComidaARestar(540, 80, true, DENTRO_60);
    fn_check('dentro: marcó 80 → resta 20', r.minutos === 20 && !r.bComidaNoMarcada);
    r = J.fn_minutosComidaARestar(540, 0, false, DENTRO_60);
    fn_check('dentro: no marcó → no resta, sin aviso', r.minutos === 0 && !r.bComidaNoMarcada);
    r = J.fn_minutosComidaARestar(540, 60, true, SIN_COMIDA);
    fn_check('0 minutos: marcó 60 → resta 60 (cálculo de antes)', r.minutos === 60 && !r.bComidaNoMarcada);
    r = J.fn_minutosComidaARestar(540, 0, false, SIN_COMIDA);
    fn_check('0 minutos: no marcó → no resta, sin aviso', r.minutos === 0 && !r.bComidaNoMarcada);
    r = J.fn_minutosComidaARestar(540, 60, true, { minutos: 0, bEnJornada: true });
    fn_check('dentro con 0 minutos: toda la comida es excedente', r.minutos === 60);
    r = J.fn_minutosComidaARestar(30, 0, false, FUERA_60);
    fn_check('nunca resta más que la jornada real', r.minutos === 30);

    // "Sale a comer" por día del horario
    fn_check('día con bComida = 1: aplica la comida del empleado', J.fn_comidaDelDia(FUERA_60, { bComida: 1 }).minutos === 60);
    fn_check('día sin bComida (dato viejo): aplica la comida', J.fn_comidaDelDia(FUERA_60, { horaEntrada: '09:00' }).minutos === 60);
    fn_check('día con bComida = 0: sin tiempo asignado', J.fn_comidaDelDia(FUERA_60, { bComida: 0 }).minutos === 0);
    fn_check('día sin horario: sin tiempo asignado', J.fn_comidaDelDia(FUERA_60, null).minutos === 0);
    fn_check('bComida = 0 conserva el tipo (dentro)', J.fn_comidaDelDia(DENTRO_60, { bComida: 0 }).bEnJornada === true);
};

const fn_conBase = async () => {

    console.log('\n── 2. Cálculo con la base (todo se revierte) ──');

    const [emp] = await dbConnection.query(
        `SELECT E.idEmpleado, E.idUser FROM empleados AS E
         INNER JOIN users AS U ON U.idUser = E.idUser
         WHERE ${ SQL_EMPLEADO_VIGENTE } ORDER BY E.idEmpleado ASC LIMIT 1`,
        { type: dbConnection.QueryTypes.SELECT }
    );

    if (!emp) {
        fn_check('hay un empleado vigente para probar', false);
        return;
    }

    const idE = emp.idEmpleado;
    const mLunes = moment('2099-03-05', 'YYYY-MM-DD').startOf('isoWeek');
    const fn_fecha = (i) => mLunes.clone().add(i, 'day').format('YYYY-MM-DD');
    const D1 = fn_fecha(0), D2 = fn_fecha(1), D3 = fn_fecha(2), D4 = fn_fecha(3), SAB = fn_fecha(5);

    const transaction = await dbConnection.transaction();

    const fn_q = (sql, replacements = {}) => dbConnection.query(sql, { replacements, transaction });
    const fn_comida = (minutos, bEnJornada) =>
        fn_q(`UPDATE empleados SET minutosComida = :minutos, bComidaEnJornada = :b WHERE idEmpleado = :idE`, { minutos, b: bEnJornada ? 1 : 0, idE });
    const fn_marcar = (fecha, tipo, hora) =>
        fn_q(`INSERT INTO timecard_marcajes (idEmpleado, idUser, fecha, fechaHora, tipo, origen, bAnulado, createDate, idCreateUser)
              VALUES (:idE, :idUser, :fecha, :fechaHora, :tipo, 'FACIAL', 0, NOW(), 1)`,
            { idE, idUser: emp.idUser, fecha, fechaHora: `${ fecha } ${ hora }:00`, tipo });
    const fn_dia = async (fecha) => {
        await T.fn_recalcularJornada(idE, fecha, 1, transaction);
        const [row] = await dbConnection.query(
            `SELECT horasTrabajadas, horasEsperadas, bComidaNoMarcada, bIncompleta, estatus FROM timecard_jornadas WHERE idEmpleado = :idE AND fecha = :fecha`,
            { replacements: { idE, fecha }, type: dbConnection.QueryTypes.SELECT, transaction });
        return row;
    };

    try {

        await fn_q(`DELETE FROM empleado_horarios WHERE idEmpleado = :idE`, { idE });
        for (let d = 1; d <= 6; d++) {
            await fn_q(`INSERT INTO empleado_horarios (idEmpleado, diaSemana, horaEntrada, horaSalida, createDate, idCreateUser)
                        VALUES (:idE, :d, '09:00:00', :salida, NOW(), 1)`, { idE, d, salida: d === 6 ? '14:00:00' : '18:00:00' });
        }

        // D1: comida de 60 min · D2: comida de 80 min · D3: sin marcar
        // comida · D4: dos comidas de 30 min · SAB: día corto sin comida.
        for (const [fecha, aM] of [
            [D1, [['ENTRADA_JORNADA', '09:00'], ['SALIDA_COMIDA', '13:00'], ['ENTRADA_COMIDA', '14:00'], ['SALIDA_JORNADA', '18:00']]],
            [D2, [['ENTRADA_JORNADA', '09:00'], ['SALIDA_COMIDA', '13:00'], ['ENTRADA_COMIDA', '14:20'], ['SALIDA_JORNADA', '18:00']]],
            [D3, [['ENTRADA_JORNADA', '09:00'], ['SALIDA_JORNADA', '18:00']]],
            [D4, [['ENTRADA_JORNADA', '09:00'], ['SALIDA_COMIDA', '12:00'], ['ENTRADA_COMIDA', '12:30'],
                  ['SALIDA_COMIDA', '15:00'], ['ENTRADA_COMIDA', '15:30'], ['SALIDA_JORNADA', '18:00']]],
            [SAB, [['ENTRADA_JORNADA', '09:00'], ['SALIDA_JORNADA', '14:00']]]
        ]) {
            for (const [tipo, hora] of aM) await fn_marcar(fecha, tipo, hora);
        }

        // ── Comida FUERA de la jornada, 60 min ──
        await fn_comida(60, false);
        let j = await fn_dia(D1);
        fn_igual('fuera · marcó 60: esperadas 8 h', j.horasEsperadas, 8);
        fn_igual('fuera · marcó 60: trabajadas 8 h', j.horasTrabajadas, 8);
        fn_check('fuera · marcó 60: sin aviso', Number(j.bComidaNoMarcada) === 0);
        j = await fn_dia(D2);
        fn_igual('fuera · marcó 80: trabajadas 7 h 40 min', j.horasTrabajadas, 7.67);
        j = await fn_dia(D3);
        fn_igual('fuera · no marcó: trabajadas 8 h', j.horasTrabajadas, 8);
        fn_check('fuera · no marcó: aviso "Comida no marcada"', Number(j.bComidaNoMarcada) === 1 && Number(j.bIncompleta) === 0);
        j = await fn_dia(D4);
        fn_igual('fuera · dos comidas de 30: trabajadas 8 h (se suman las dos)', j.horasTrabajadas, 8);
        j = await fn_dia(SAB);
        fn_igual('fuera · día corto 9–14: esperadas 4 h', j.horasEsperadas, 4);
        fn_igual('fuera · día corto sin marcar: trabajadas 4 h', j.horasTrabajadas, 4);
        fn_check('fuera · día corto sin marcar: aviso', Number(j.bComidaNoMarcada) === 1);

        fn_igual('fuera · semana del horario: 44 h (5×8 + 4)', await T.fn_getHorasSemanaHorario(idE, transaction), 44);

        let resumen = await T.fn_getResumenPeriodo(idE, D1, fn_fecha(6), transaction);
        fn_igual('fuera · resumen: esperadas de la semana 44 h', resumen.totales.horasEsperadas, 44);
        fn_check('fuera · resumen: 2 comidas no marcadas', resumen.totales.iComidasNoMarcadas === 2);
        fn_check('fuera · resumen: el día trae bComidaNoMarcada', resumen.dias.find(d => d.fecha === D3).bComidaNoMarcada === true);
        fn_igual('fuera · resumen: viernes sin checar espera 8 h (falta)', resumen.dias.find(d => d.fecha === fn_fecha(4)).horasEsperadas, 8);

        // ── Lo ya incluido en nómina no se recalcula ──
        await fn_q(`UPDATE timecard_jornadas SET estatus = 'INCLUIDA_EN_NOMINA' WHERE idEmpleado = :idE AND fecha = :D1`, { idE, D1 });

        // ── Comida DENTRO de la jornada, 60 min ──
        await fn_comida(60, true);
        j = await fn_dia(D1);
        fn_check('día ya incluido en nómina no cambia al mover la comida',
            Math.abs(Number(j.horasEsperadas) - 8) < 0.005 && Math.abs(Number(j.horasTrabajadas) - 8) < 0.005 && j.estatus === 'INCLUIDA_EN_NOMINA');
        j = await fn_dia(D2);
        fn_igual('dentro · marcó 80: esperadas 9 h', j.horasEsperadas, 9);
        fn_igual('dentro · marcó 80: trabajadas 8 h 40 min', j.horasTrabajadas, 8.67);
        j = await fn_dia(D3);
        fn_igual('dentro · no marcó: trabajadas 9 h', j.horasTrabajadas, 9);
        fn_check('dentro · no marcó: sin aviso', Number(j.bComidaNoMarcada) === 0);
        j = await fn_dia(D4);
        fn_igual('dentro · dos comidas de 30 (60 en total): trabajadas 9 h', j.horasTrabajadas, 9);
        fn_igual('dentro · semana del horario: 50 h (5×9 + 5)', await T.fn_getHorasSemanaHorario(idE, transaction), 50);

        // ── 0 minutos, fuera de la jornada: el cálculo de antes ──
        await fn_comida(0, false);
        j = await fn_dia(D2);
        fn_igual('0 min · marcó 80: esperadas 9 h (como antes)', j.horasEsperadas, 9);
        fn_igual('0 min · marcó 80: trabajadas 7 h 40 min (como antes)', j.horasTrabajadas, 7.67);
        j = await fn_dia(D3);
        fn_igual('0 min · no marcó: trabajadas 9 h (como antes)', j.horasTrabajadas, 9);
        fn_check('0 min · no marcó: sin aviso', Number(j.bComidaNoMarcada) === 0);
        fn_igual('0 min · semana del horario: 50 h (como antes)', await T.fn_getHorasSemanaHorario(idE, transaction), 50);

        // ── "Sale a comer" por día: el sábado corto no come ──
        await fn_comida(60, false);
        await fn_q(`UPDATE empleado_horarios SET bComida = 0 WHERE idEmpleado = :idE AND diaSemana = 6`, { idE });
        j = await fn_dia(SAB);
        fn_igual('sábado sin comida: esperadas 5 h (no se resta)', j.horasEsperadas, 5);
        fn_igual('sábado sin comida, no marcó: trabajadas 5 h', j.horasTrabajadas, 5);
        fn_check('sábado sin comida: sin aviso', Number(j.bComidaNoMarcada) === 0);
        j = await fn_dia(D3);
        fn_check('los demás días siguen con su comida (aviso el miércoles)', Number(j.bComidaNoMarcada) === 1 && Math.abs(Number(j.horasTrabajadas) - 8) < 0.005);
        fn_igual('semana con sábado sin comida: 45 h (5×8 + 5)', await T.fn_getHorasSemanaHorario(idE, transaction), 45);

        // Día de descanso trabajado (domingo, sin horario): no tiene comida
        // asignada, así que no se le descuenta la que no marcó.
        const DOM = fn_fecha(6);
        await fn_marcar(DOM, 'ENTRADA_JORNADA', '09:00');
        await fn_marcar(DOM, 'SALIDA_JORNADA', '13:00');
        j = await fn_dia(DOM);
        fn_igual('descanso trabajado sin marcar comida: trabajadas 4 h', j.horasTrabajadas, 4);
        fn_check('descanso trabajado: sin aviso', Number(j.bComidaNoMarcada) === 0);

        // Dentro de la jornada, en un día que no sale a comer: la comida
        // que marque se descuenta completa.
        await fn_comida(60, true);
        await fn_q(`UPDATE empleado_horarios SET bComida = 0 WHERE idEmpleado = :idE AND diaSemana = 2`, { idE });
        j = await fn_dia(D2);
        fn_igual('dentro · día que no sale a comer y marcó 80: trabajadas 7 h 40 min', j.horasTrabajadas, 7.67);
        await fn_q(`UPDATE empleado_horarios SET bComida = 1 WHERE idEmpleado = :idE`, { idE });
        await fn_comida(0, false);

        // ── Valor de la hora del ejemplo del análisis: 9–18 de lunes a sábado ──
        await fn_q(`UPDATE empleado_horarios SET horaSalida = '18:00:00' WHERE idEmpleado = :idE AND diaSemana = 6`, { idE });
        fn_igual('lunes a sábado 9–18 sin comida: 54 h', await T.fn_getHorasSemanaHorario(idE, transaction), 54);
        await fn_comida(60, false);
        fn_igual('lunes a sábado 9–18 con 60 min fuera: 48 h', await T.fn_getHorasSemanaHorario(idE, transaction), 48);

        // ── Hereda el horario de su sucursal con SU comida ──
        const [suc] = await dbConnection.query(
            `SELECT SH.idSucursal, SUM(TIME_TO_SEC(TIMEDIFF(SH.horaSalida, SH.horaEntrada)) / 60) AS minutos, COUNT(*) AS dias
             FROM sucursal_horarios AS SH GROUP BY SH.idSucursal HAVING MIN(SH.horaSalida > SH.horaEntrada) = 1 LIMIT 1`,
            { type: dbConnection.QueryTypes.SELECT, transaction });
        if (suc) {
            await fn_q(`DELETE FROM empleado_horarios WHERE idEmpleado = :idE`, { idE });
            await fn_q(`UPDATE empleados SET idSucursal = :idSucursal WHERE idEmpleado = :idE`, { idSucursal: suc.idSucursal, idE });
            const esperado = Math.round((Number(suc.minutos) - 60 * Number(suc.dias)) / 60 * 100) / 100;
            fn_igual(`horario heredado de sucursal con 60 min fuera: ${ esperado } h`, await T.fn_getHorasSemanaHorario(idE, transaction), esperado);
        } else {
            console.log('AVISO no hay horario de sucursal en la base: no se probó el heredado.');
        }

    } finally {
        await transaction.rollback();
    }

    const [queda] = await dbConnection.query(
        `SELECT COUNT(*) AS c FROM timecard_marcajes WHERE idEmpleado = :idE AND fecha >= '2099-01-01'`,
        { replacements: { idE }, type: dbConnection.QueryTypes.SELECT });
    fn_check('la base quedó como estaba (ROLLBACK)', Number(queda.c) === 0);
};

const fn_validacionHorario = async () => {

    console.log('\n── 3. Validación del horario ──');

    const fn_llamar = (fn, body) => new Promise((resolve) => fn({ body }, { json: resolve }));

    let r = await fn_llamar(T.guardarHorarioEmpleado, { idEmpleado: -1, dias: [{ diaSemana: 2, horaEntrada: '18:00', horaSalida: '09:00' }] });
    fn_check('empleado: salida antes que entrada no guarda', r.status === 1 && /martes/.test(r.message), r.message);
    r = await fn_llamar(T.guardarHorarioEmpleado, { idEmpleado: -1, dias: [{ diaSemana: 6, horaEntrada: '09:00', horaSalida: '09:00' }] });
    fn_check('empleado: salida igual que entrada no guarda', r.status === 1 && /sábado/.test(r.message), r.message);
    r = await fn_llamar(T.guardarHorarioSucursal, { idSucursal: -1, dias: [{ diaSemana: 1, horaEntrada: '10:00', horaSalida: '09:59' }] });
    fn_check('sucursal: salida antes que entrada no guarda', r.status === 1 && /lunes/.test(r.message), r.message);
};

(async () => {

    console.log(`Base: ${ sBase }`);

    fn_reglasPuras();
    await fn_conBase();
    await fn_validacionHorario();

    const iFallas = aResultados.filter(r => !r.bOK).length;
    console.log(`\n${ aResultados.length - iFallas } de ${ aResultados.length } verificaciones correctas.`);
    process.exit(iFallas > 0 ? 1 : 0);

})().catch((error) => {
    console.error('ERROR', error);
    process.exit(1);
});
