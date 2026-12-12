const { response } = require('express');
const moment = require('moment');

const { dbConnection } = require('../database/config');
const { fn_validarComprobante, fn_gastarComprobante } = require('../helpers/faceTicket');
const { fn_logExitoComprobante } = require('../helpers/faceBitacora');
const { fn_imgPersona } = require('../helpers/facePersona');
const { ID_ROL_EMPLEADO } = require('../helpers/constantes');
const { SQL_EMPLEADO_VIGENTE } = require('../helpers/empleadoVigente');
const { fn_tieneAccion } = require('../helpers/permisos');
const {
    fn_comidaDeEmpleado, fn_comidaDelDia, fn_minutosEsperadosDia, fn_minutosComidaARestar, fn_minutosAHoras
} = require('../helpers/jornadaLaboral');

// TimeCard: control de horas trabajadas (analisis/011-timecard.md).
// Cinco capas, cada una se corrige distinto:
//   - Horario esperado (sucursal_horarios/empleado_horarios): config,
//     no se deduce de nada.
//   - Marcaje (timecard_marcajes): el hecho crudo, append-only, nunca
//     se edita ni se borra (mismo patrón que comisiones_track).
//   - Jornada (timecard_jornadas): lo que se DEDUCE de los marcajes de
//     un día — se recalcula sola mientras siga PENDIENTE.
//   - Periodo: la suma de jornadas del rango que la nómina va a pagar.
//   - Cierre: al pagar la nómina, las jornadas quedan INCLUIDA_EN_NOMINA
//     y ya no se recalculan (copia congelada, igual que 007/008).
// Queries directas sobre `dbConnection` compartida — nunca
// createConexion(); todo lo multi-statement con
// `dbConnection.transaction()` y COMMIT/ROLLBACK estricto.

const TIPOS_MARCAJE = [
    'ENTRADA_JORNADA', 'SALIDA_COMIDA', 'ENTRADA_COMIDA',
    'SALIDA_PERMISO', 'ENTRADA_PERMISO', 'SALIDA_JORNADA'
];

// Minutos dentro de los cuales un segundo marcaje del mismo tipo se
// considera un doble-chequeo accidental, no un evento nuevo.
const MINUTOS_VENTANA_DUPLICADO = 5;

// --------------------------------------------------------------
// Máquina de estados: dado el último marcaje NO anulado del día,
// qué tipos son válidos ahora. Vive en el Back para que el Front (y
// la captura manual) nunca puedan producir un orden ilógico por una
// regla duplicada que se desincronice.
// --------------------------------------------------------------
const _fn_tiposValidos = (ultimoTipo) => {

    switch (ultimoTipo) {
        case undefined:
        case null:
            return ['ENTRADA_JORNADA'];
        case 'ENTRADA_JORNADA':
        case 'ENTRADA_COMIDA':
        case 'ENTRADA_PERMISO':
            return ['SALIDA_COMIDA', 'SALIDA_PERMISO', 'SALIDA_JORNADA'];
        case 'SALIDA_COMIDA':
            return ['ENTRADA_COMIDA'];
        case 'SALIDA_PERMISO':
            return ['ENTRADA_PERMISO'];
        case 'SALIDA_JORNADA':
            return [];
        default:
            return [];
    }
};

const _fn_diaSemanaISO = (fecha) => moment(fecha, 'YYYY-MM-DD').isoWeekday(); // 1=lunes ... 7=domingo

// --------------------------------------------------------------
// Horario esperado de un empleado en una fecha. El horario propio
// (si tiene AUNQUE SEA un renglón) gana COMPLETO sobre el de su
// sucursal — un día suyo sin renglón es su descanso, no cae al de la
// sucursal. Solo si no tiene NINGÚN renglón propio se usa el de la
// sucursal. Regresa null si no hay horario para ese día (descanso o
// sin configurar).
// --------------------------------------------------------------
const fn_getHorarioEsperado = async(idEmpleado, fecha, transaction) => {

    const diaSemana = _fn_diaSemanaISO(fecha);

    const horariosEmpleado = await dbConnection.query(
        `SELECT diaSemana, horaEntrada, horaSalida, bComida FROM empleado_horarios WHERE idEmpleado = :idEmpleado`,
        { replacements: { idEmpleado }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    if (horariosEmpleado.length > 0) {
        const dia = horariosEmpleado.find(h => h.diaSemana === diaSemana);
        return dia ? { horaEntrada: dia.horaEntrada, horaSalida: dia.horaSalida, bComida: dia.bComida } : null;
    }

    const [empleado] = await dbConnection.query(
        `SELECT idSucursal FROM empleados WHERE idEmpleado = :idEmpleado LIMIT 1`,
        { replacements: { idEmpleado }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    if (!empleado || !empleado.idSucursal) {
        return null;
    }

    const [horarioSucursal] = await dbConnection.query(
        `SELECT horaEntrada, horaSalida, bComida FROM sucursal_horarios WHERE idSucursal = :idSucursal AND diaSemana = :diaSemana LIMIT 1`,
        { replacements: { idSucursal: empleado.idSucursal, diaSemana }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    return horarioSucursal || null;
};

// Datos de comida del empleado (analisis/065): minutos al día y si
// cuenta dentro de la jornada. Las reglas viven en helpers/jornadaLaboral.
const fn_getComidaEmpleado = async(idEmpleado, transaction) => {
    const [row] = await dbConnection.query(
        `SELECT minutosComida, bComidaEnJornada FROM empleados WHERE idEmpleado = :idEmpleado LIMIT 1`,
        { replacements: { idEmpleado }, type: dbConnection.QueryTypes.SELECT, transaction }
    );
    return fn_comidaDeEmpleado(row);
};

// Horas esperadas de un día de horario, ya con la comida del empleado
// si ese día sale a comer (horario.bComida).
const _fn_horasEsperadasDia = (horario, oComida) =>
    fn_minutosAHoras(fn_minutosEsperadosDia(horario.horaEntrada, horario.horaSalida, fn_comidaDelDia(oComida, horario)));

// --------------------------------------------------------------
// Recalcula timecard_jornadas para un empleado+día a partir de sus
// marcajes NO anulados. No toca la jornada si ya quedó congelada
// (INCLUIDA_EN_NOMINA/CANCELADA) — copia congelada, igual que nómina.
// --------------------------------------------------------------
const fn_recalcularJornada = async(idEmpleado, fecha, idUserLogON, transaction) => {

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    const [existente] = await dbConnection.query(
        `SELECT idJornada, estatus FROM timecard_jornadas WHERE idEmpleado = :idEmpleado AND fecha = :fecha LIMIT 1`,
        { replacements: { idEmpleado, fecha }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    if (existente && existente.estatus !== 'PENDIENTE') {
        return;
    }

    const marcajes = await dbConnection.query(
        `SELECT tipo, fechaHora FROM timecard_marcajes
         WHERE idEmpleado = :idEmpleado AND fecha = :fecha AND bAnulado = 0
         ORDER BY fechaHora ASC`,
        { replacements: { idEmpleado, fecha }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    const porTipo = {};
    for (const m of marcajes) {
        if (!porTipo[m.tipo]) {
            porTipo[m.tipo] = m.fechaHora;
        }
    }

    const entrada = porTipo['ENTRADA_JORNADA'];
    const salida = porTipo['SALIDA_JORNADA'];
    const salidaPermiso = porTipo['SALIDA_PERMISO'];
    const entradaPermiso = porTipo['ENTRADA_PERMISO'];

    // Un día puede tener más de una comida: se emparejan en orden y se
    // suman todas (analisis/065).
    const aSalidasComida = marcajes.filter(m => m.tipo === 'SALIDA_COMIDA');
    const aEntradasComida = marcajes.filter(m => m.tipo === 'ENTRADA_COMIDA');
    const bMarcoComida = aSalidasComida.length > 0;
    let minutosComidaMarcada = 0;
    for (let i = 0; i < Math.min(aSalidasComida.length, aEntradasComida.length); i++) {
        minutosComidaMarcada += Math.max(0, moment(aEntradasComida[i].fechaHora).diff(moment(aSalidasComida[i].fechaHora), 'minutes'));
    }

    // La comida aplica solo si ese día del horario sale a comer.
    const horario = await fn_getHorarioEsperado(idEmpleado, fecha, transaction);
    const oComidaEmpleado = await fn_getComidaEmpleado(idEmpleado, transaction);
    const oComida = fn_comidaDelDia(oComidaEmpleado, horario);
    let bComidaNoMarcada = false;

    const bComidaIncompleta = aSalidasComida.length !== aEntradasComida.length;
    const bPermisoIncompleta = (!!salidaPermiso) !== (!!entradaPermiso);
    const bJornadaAbierta = !!entrada && !salida;

    let horasTrabajadas = 0;
    let bIncompleta = false;

    if (entrada && salida && !bComidaIncompleta && !bPermisoIncompleta) {

        let minutosJornada = moment(salida).diff(moment(entrada), 'minutes');

        if (salidaPermiso && entradaPermiso) {
            minutosJornada -= moment(entradaPermiso).diff(moment(salidaPermiso), 'minutes');
        }

        // La comida se resta según el tipo del empleado: fuera de la
        // jornada, lo marcado (o su tiempo asignado si no la marcó);
        // dentro de la jornada, solo el excedente.
        const oRestar = fn_minutosComidaARestar(minutosJornada, minutosComidaMarcada, bMarcoComida, oComida);
        minutosJornada -= oRestar.minutos;
        bComidaNoMarcada = oRestar.bComidaNoMarcada;

        horasTrabajadas = Math.max(0, minutosJornada / 60);

    } else if (entrada && (bComidaIncompleta || bPermisoIncompleta || bJornadaAbierta)) {
        bIncompleta = true;
    }

    let horasEsperadas = 0;
    let bFalta = false;
    let bRetardo = false;
    let minutosRetardo = 0;

    if (horario) {
        horasEsperadas = _fn_horasEsperadasDia(horario, oComidaEmpleado);

        if (!entrada) {
            bFalta = true;
        } else {
            // Comparar solo hora-del-dia. MySQL2 devuelve las columnas
            // DATETIME como Date cuya representacion UTC coincide con la
            // hora de pared guardada (no hay conversion de huso real) —
            // por eso se lee con moment.utc(), nunca con moment() a secas.
            const horaEntradaReal = moment.utc(entrada);
            const horaEntradaEsperada = moment(horario.horaEntrada, 'HH:mm:ss');
            const minutosReal = horaEntradaReal.hours() * 60 + horaEntradaReal.minutes();
            const minutosEsperados = horaEntradaEsperada.hours() * 60 + horaEntradaEsperada.minutes();
            if (minutosReal > minutosEsperados) {
                bRetardo = true;
                minutosRetardo = minutosReal - minutosEsperados;
            }
        }
    }

    horasTrabajadas = Math.round(horasTrabajadas * 100) / 100;
    horasEsperadas = Math.round(horasEsperadas * 100) / 100;

    if (existente) {
        await dbConnection.query(
            `UPDATE timecard_jornadas
             SET horasTrabajadas = :horasTrabajadas, horasEsperadas = :horasEsperadas,
                 bIncompleta = :bIncompleta, bFalta = :bFalta, bRetardo = :bRetardo,
                 minutosRetardo = :minutosRetardo, bComidaNoMarcada = :bComidaNoMarcada, updateDate = :updateDate
             WHERE idJornada = :idJornada`,
            {
                replacements: {
                    horasTrabajadas, horasEsperadas,
                    bIncompleta: bIncompleta ? 1 : 0, bFalta: bFalta ? 1 : 0,
                    bRetardo: bRetardo ? 1 : 0, minutosRetardo,
                    bComidaNoMarcada: bComidaNoMarcada ? 1 : 0,
                    updateDate: oGetDateNow, idJornada: existente.idJornada
                },
                type: dbConnection.QueryTypes.UPDATE, transaction
            }
        );
    } else {
        // INSERT ... ON DUPLICATE KEY UPDATE (no un INSERT plano): dos
        // marcajes casi simultaneos del mismo dia (doble-tap, reintento
        // de red) pueden competir por crear la PRIMERA fila de
        // timecard_jornadas para ese idEmpleado+fecha — con un INSERT
        // plano el perdedor de la carrera truena contra el UNIQUE KEY en
        // vez de simplemente actualizar.
        await dbConnection.query(
            `INSERT INTO timecard_jornadas
                (idEmpleado, fecha, horasTrabajadas, horasEsperadas, bIncompleta, bFalta, bRetardo, minutosRetardo, bComidaNoMarcada, estatus, createDate, idCreateUser)
             VALUES
                (:idEmpleado, :fecha, :horasTrabajadas, :horasEsperadas, :bIncompleta, :bFalta, :bRetardo, :minutosRetardo, :bComidaNoMarcada, 'PENDIENTE', :createDate, :idCreateUser)
             ON DUPLICATE KEY UPDATE
                horasTrabajadas = VALUES(horasTrabajadas), horasEsperadas = VALUES(horasEsperadas),
                bIncompleta = VALUES(bIncompleta), bFalta = VALUES(bFalta), bRetardo = VALUES(bRetardo),
                minutosRetardo = VALUES(minutosRetardo), bComidaNoMarcada = VALUES(bComidaNoMarcada),
                updateDate = VALUES(createDate)`,
            {
                replacements: {
                    idEmpleado, fecha, horasTrabajadas, horasEsperadas,
                    bIncompleta: bIncompleta ? 1 : 0, bFalta: bFalta ? 1 : 0,
                    bRetardo: bRetardo ? 1 : 0, minutosRetardo,
                    bComidaNoMarcada: bComidaNoMarcada ? 1 : 0,
                    createDate: oGetDateNow, idCreateUser: idUserLogON
                },
                type: dbConnection.QueryTypes.INSERT, transaction
            }
        );
    }
};

// --------------------------------------------------------------
// Resumen de un periodo para un empleado: recorre día por día entre
// fechaInicio y fechaFin. Un día sin jornada registrada pero CON
// horario esperado es una falta que nunca se marcó (nadie checó) — se
// sintetiza aquí porque no existe fila que la represente; un día sin
// horario es descanso y no suma nada. Se usa en la consulta de
// asistencia y al generar la nómina.
// --------------------------------------------------------------
const fn_getResumenPeriodo = async(idEmpleado, fechaInicio, fechaFin, transaction) => {

    const jornadas = await dbConnection.query(
        `SELECT * FROM timecard_jornadas
         WHERE idEmpleado = :idEmpleado AND fecha BETWEEN :fechaInicio AND :fechaFin
         ORDER BY fecha ASC`,
        { replacements: { idEmpleado, fechaInicio, fechaFin }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    const porFecha = {};
    for (const j of jornadas) {
        porFecha[moment(j.fecha).format('YYYY-MM-DD')] = j;
    }

    const dias = [];
    let horasTrabajadas = 0;
    let horasEsperadas = 0;
    let iRetardos = 0;
    let iFaltas = 0;
    let iIncompletas = 0;
    let iComidasNoMarcadas = 0;

    const oComida = await fn_getComidaEmpleado(idEmpleado, transaction);

    const cursor = moment(fechaInicio, 'YYYY-MM-DD');
    const fin = moment(fechaFin, 'YYYY-MM-DD');

    while (cursor.isSameOrBefore(fin, 'day')) {

        const fechaStr = cursor.format('YYYY-MM-DD');
        const jornada = porFecha[fechaStr];

        if (jornada) {

            horasTrabajadas += parseFloat(jornada.horasTrabajadas) || 0;
            horasEsperadas += parseFloat(jornada.horasEsperadas) || 0;
            if (jornada.bRetardo) iRetardos++;
            if (jornada.bFalta) iFaltas++;
            if (jornada.bIncompleta) iIncompletas++;
            if (jornada.bComidaNoMarcada) iComidasNoMarcadas++;

            dias.push({
                fecha: fechaStr,
                horasTrabajadas: jornada.horasTrabajadas,
                horasEsperadas: jornada.horasEsperadas,
                bIncompleta: !!jornada.bIncompleta,
                bFalta: !!jornada.bFalta,
                bRetardo: !!jornada.bRetardo,
                minutosRetardo: jornada.minutosRetardo,
                bComidaNoMarcada: !!jornada.bComidaNoMarcada,
                estatus: jornada.estatus,
                idNomina: jornada.idNomina,
                bSinMarcar: false
            });

        } else {

            const horario = await fn_getHorarioEsperado(idEmpleado, fechaStr, transaction);

            if (horario) {
                const horasDia = _fn_horasEsperadasDia(horario, oComida);
                horasEsperadas += horasDia;
                iFaltas++;
                dias.push({
                    fecha: fechaStr, horasTrabajadas: 0, horasEsperadas: horasDia,
                    bIncompleta: false, bFalta: true, bRetardo: false, minutosRetardo: 0,
                    estatus: null, idNomina: null, bSinMarcar: true
                });
            } else {
                dias.push({
                    fecha: fechaStr, horasTrabajadas: 0, horasEsperadas: 0,
                    bIncompleta: false, bFalta: false, bRetardo: false, minutosRetardo: 0,
                    estatus: null, idNomina: null, bSinMarcar: true, bDescanso: true
                });
            }
        }

        cursor.add(1, 'day');
    }

    return {
        dias,
        totales: {
            horasTrabajadas: Math.round(horasTrabajadas * 100) / 100,
            horasEsperadas: Math.round(horasEsperadas * 100) / 100,
            iRetardos,
            iFaltas,
            iIncompletas,
            iComidasNoMarcadas
        }
    };
};

// --------------------------------------------------------------
// Resumen de TODAS las jornadas PENDIENTE de un empleado, sin acotar
// fecha — mismo criterio que usa pagarNomina para ligar timecard_jornadas
// cuando la nómina no tiene fechaInicio/fechaFin (barre todo lo
// pendiente, sin importar la fecha). generarNomina lo usa en ese mismo
// caso para que el bloque informativo del recibo refleje exactamente
// lo que se va a congelar al pagar, en vez de quedar en cero.
// A diferencia de fn_getResumenPeriodo, NO sintetiza faltas de días sin
// fila (no hay rango del que partir para saber qué días "deberían"
// tener jornada) — solo suma jornadas que ya existen.
// --------------------------------------------------------------
const fn_getResumenPendiente = async(idEmpleado, transaction) => {

    const [row] = await dbConnection.query(
        `SELECT
            COALESCE(SUM(horasTrabajadas), 0) AS horasTrabajadas,
            COALESCE(SUM(horasEsperadas), 0) AS horasEsperadas,
            COALESCE(SUM(bRetardo), 0) AS iRetardos,
            COALESCE(SUM(bFalta), 0) AS iFaltas,
            COALESCE(SUM(bIncompleta), 0) AS iIncompletas
         FROM timecard_jornadas
         WHERE idEmpleado = :idEmpleado AND estatus = 'PENDIENTE'`,
        { replacements: { idEmpleado }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    return {
        horasTrabajadas: Math.round(parseFloat(row.horasTrabajadas) * 100) / 100,
        horasEsperadas: Math.round(parseFloat(row.horasEsperadas) * 100) / 100,
        iRetardos: Number(row.iRetardos),
        iFaltas: Number(row.iFaltas),
        iIncompletas: Number(row.iIncompletas)
    };
};

// --------------------------------------------------------------
// ¿Este empleado tiene ALGÚN horario configurado (propio o de su
// sucursal)? A diferencia de fn_getHorarioEsperado (que resuelve un
// día puntual), esto contesta "existe con qué comparar" en general —
// lo usa el reporte semanal para no pintar de rojo/verde a alguien
// contra quien no hay nada que comparar (analisis/012).
// --------------------------------------------------------------
const fn_tieneHorarioConfigurado = async(idEmpleado, transaction) => {

    const propios = await dbConnection.query(
        `SELECT 1 FROM empleado_horarios WHERE idEmpleado = :idEmpleado LIMIT 1`,
        { replacements: { idEmpleado }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    if (propios.length > 0) {
        return true;
    }

    const [empleado] = await dbConnection.query(
        `SELECT idSucursal FROM empleados WHERE idEmpleado = :idEmpleado LIMIT 1`,
        { replacements: { idEmpleado }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    if (!empleado || !empleado.idSucursal) {
        return false;
    }

    const sucursal = await dbConnection.query(
        `SELECT 1 FROM sucursal_horarios WHERE idSucursal = :idSucursal LIMIT 1`,
        { replacements: { idSucursal: empleado.idSucursal }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    return sucursal.length > 0;
};

// --------------------------------------------------------------
// Horas de una semana COMPLETA según el horario efectivo del empleado
// (analisis/019): misma regla que fn_getHorarioEsperado — si tiene
// aunque sea un renglón propio gana completo; si no, el de su
// sucursal. Lee el horario una sola vez. 0 si no hay horario. Es la
// base del valor de la hora (sueldo base ÷ estas horas).
// --------------------------------------------------------------
const fn_getHorasSemanaHorario = async(idEmpleado, transaction) => {

    let dias = await dbConnection.query(
        `SELECT horaEntrada, horaSalida, bComida FROM empleado_horarios WHERE idEmpleado = :idEmpleado`,
        { replacements: { idEmpleado }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    if (dias.length === 0) {

        const [empleado] = await dbConnection.query(
            `SELECT idSucursal FROM empleados WHERE idEmpleado = :idEmpleado LIMIT 1`,
            { replacements: { idEmpleado }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!empleado || !empleado.idSucursal) {
            return 0;
        }

        dias = await dbConnection.query(
            `SELECT horaEntrada, horaSalida, bComida FROM sucursal_horarios WHERE idSucursal = :idSucursal`,
            { replacements: { idSucursal: empleado.idSucursal }, type: dbConnection.QueryTypes.SELECT, transaction }
        );
    }

    // Cada día se redondea igual que en fn_getResumenPeriodo, para que
    // una semana completa sin faltas dé exactamente estas horas. Ya con
    // la comida del empleado aplicada (analisis/065).
    const oComida = await fn_getComidaEmpleado(idEmpleado, transaction);
    let horas = 0;
    for (const d of dias) {
        horas += _fn_horasEsperadasDia(d, oComida);
    }

    return Math.round(horas * 100) / 100;
};

// --------------------------------------------------------------
// Estado de pago de un rango (semana) para un empleado (analisis/012).
// "Pagada" es una señal directa sobre timecard_jornadas.idNomina, NUNCA
// se infiere por traslape de fechas contra nomina (una nómina con
// fechaInicio/fechaFin NULL barre TODAS las jornadas pendientes sin
// importar la fecha, así que el traslape solo sirve para detectar
// nóminas en BORRADOR que todavía no marcaron nada).
// --------------------------------------------------------------
const fn_getEstadoPagoSemana = async(idEmpleado, fechaInicio, fechaFin, transaction) => {

    // Las jornadas se ligan al APROBAR el recibo (analisis/054); el
    // estatus del recibo dice si ya además se pagó (sEstatusRecibo).
    const [pagada] = await dbConnection.query(
        `SELECT J.idNomina, N.fechaInicio, N.fechaFin, N.pagadaDate, COUNT(*) AS c,
                ( SELECT R.estatus FROM nomina_recibos AS R
                  WHERE R.idNomina = J.idNomina AND R.idEmpleado = J.idEmpleado LIMIT 1 ) AS sEstatusRecibo
         FROM timecard_jornadas AS J
         INNER JOIN nomina AS N ON N.idNomina = J.idNomina
         WHERE J.idEmpleado = :idEmpleado AND J.fecha BETWEEN :fechaInicio AND :fechaFin
           AND J.estatus = 'INCLUIDA_EN_NOMINA' AND J.idNomina IS NOT NULL
         GROUP BY J.idNomina, J.idEmpleado, N.fechaInicio, N.fechaFin, N.pagadaDate
         ORDER BY c DESC LIMIT 1`,
        { replacements: { idEmpleado, fechaInicio, fechaFin }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    // Solo cuenta una nómina BORRADOR con fechaInicio/fechaFin CAPTURADAS
    // que traslapen la semana. Una nómina con fechas NULL barre TODAS las
    // jornadas pendientes del empleado sin importar la fecha (ver nota en
    // fn_getEstadoPagoSemana) — tratarla como traslape aquí marcaría CADA
    // semana como "en borrador" para siempre mientras esa nómina exista,
    // un falso positivo mucho peor que el falso negativo de no avisar.
    const [enBorrador] = await dbConnection.query(
        `SELECT N.idNomina
         FROM nomina_recibos AS R
         INNER JOIN nomina AS N ON N.idNomina = R.idNomina
         WHERE R.idEmpleado = :idEmpleado AND N.estatus = 'BORRADOR'
           AND N.fechaInicio IS NOT NULL AND N.fechaFin IS NOT NULL
           AND N.fechaInicio <= :fechaFin AND N.fechaFin >= :fechaInicio
         LIMIT 1`,
        { replacements: { idEmpleado, fechaInicio, fechaFin }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    return {
        bPagada: !!pagada,
        idNomina: pagada ? pagada.idNomina : null,
        pagadaDate: pagada ? pagada.pagadaDate : null,
        sEstatusRecibo: pagada ? pagada.sEstatusRecibo : null,
        bEnNominaBorrador: !!enBorrador,
        idNominaBorrador: enBorrador ? enBorrador.idNomina : null
    };
};

// --------------------------------------------------------------
// Resumen semanal (analisis/012): un renglón por empleado con sus
// horas/chips del rango. Reusa fn_getResumenPeriodo POR EMPLEADO en
// vez de una query agrupada nueva — cuesta una consulta extra por
// empleado (aceptable en un padrón de decenas de personas), pero
// GARANTIZA que el total del listado y el del detalle de un mismo
// empleado nunca puedan divergir, porque salen del mismo código.
// --------------------------------------------------------------
const fn_getResumenSemanal = async(fechaInicio, fechaFin, idEmpleado, transaction) => {

    const filtroEmpleado = idEmpleado ? 'AND E.idEmpleado = :idEmpleado' : '';

    // Nombre y puestos salen de users/roles (analisis/018). Solo quien
    // tiene el puesto de sistema "Empleado"; la baja la acotan las fechas
    // para que las semanas pasadas sigan mostrando a quien ya se fue.
    const empleados = await dbConnection.query(
        `SELECT E.idEmpleado, U.name AS nombre,
                IFNULL( ( SELECT GROUP_CONCAT( R.name ORDER BY R.name SEPARATOR ', ' )
                   FROM rolesconfig AS RC INNER JOIN roles AS R ON R.idRol = RC.idRol
                   WHERE RC.idUser = U.idUser AND R.active = 1 AND R.bSistema = 0 ), '' ) AS puesto
         FROM empleados AS E
         INNER JOIN users AS U ON U.idUser = E.idUser
         WHERE E.fechaIngreso <= :fechaFin
           AND (E.fechaBaja IS NULL OR E.fechaBaja >= :fechaInicio)
           AND EXISTS ( SELECT 1 FROM rolesconfig AS RC7 WHERE RC7.idUser = U.idUser AND RC7.idRol = ${ ID_ROL_EMPLEADO } )
           ${filtroEmpleado}
         ORDER BY U.name ASC`,
        { replacements: { idEmpleado, fechaInicio, fechaFin }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    // Las tres lecturas de cada empleado no dependen entre sí ni de los
    // demás empleados: sin transacción se piden todas en paralelo
    // (analisis/047; antes eran 3 por empleado, una tras otra). Dentro de
    // una transacción van en orden, como siempre.
    const fn_datosEmpleado = async (emp) => {
        if (transaction) {
            const resumen = await fn_getResumenPeriodo(emp.idEmpleado, fechaInicio, fechaFin, transaction);
            const bConHorario = await fn_tieneHorarioConfigurado(emp.idEmpleado, transaction);
            const estadoPago = await fn_getEstadoPagoSemana(emp.idEmpleado, fechaInicio, fechaFin, transaction);
            return { resumen, bConHorario, estadoPago };
        }
        const [ resumen, bConHorario, estadoPago ] = await Promise.all([
            fn_getResumenPeriodo(emp.idEmpleado, fechaInicio, fechaFin),
            fn_tieneHorarioConfigurado(emp.idEmpleado),
            fn_getEstadoPagoSemana(emp.idEmpleado, fechaInicio, fechaFin)
        ]);
        return { resumen, bConHorario, estadoPago };
    };

    const aDatos = [];
    if (transaction) {
        for (const emp of empleados) aDatos.push(await fn_datosEmpleado(emp));
    } else {
        aDatos.push(...await Promise.all(empleados.map(fn_datosEmpleado)));
    }

    const resultado = [];

    for (let i = 0; i < empleados.length; i++) {

        const emp = empleados[i];
        const { resumen, estadoPago } = aDatos[i];
        const bSinHorario = !aDatos[i].bConHorario;

        resultado.push({
            idEmpleado: emp.idEmpleado,
            nombre: emp.nombre,
            puesto: emp.puesto,
            horasEsperadas: resumen.totales.horasEsperadas,
            horasTrabajadas: resumen.totales.horasTrabajadas,
            diferencia: Math.round((resumen.totales.horasTrabajadas - resumen.totales.horasEsperadas) * 100) / 100,
            iRetardos: resumen.totales.iRetardos,
            iFaltas: resumen.totales.iFaltas,
            iIncompletas: resumen.totales.iIncompletas,
            iComidasNoMarcadas: resumen.totales.iComidasNoMarcadas,
            bSinHorario,
            ...estadoPago
        });

    }

    return resultado;
};

// ================================================================
// Endpoints del checador — se usan desde el login (sin sesión) y
// desde el header (con sesión); ninguno depende del JWT (igual que
// /api/auth/loginByFace, del que heredan el modelo de confianza: el
// reconocimiento corre en el navegador, el Back recibe a quién
// identificó).
// ================================================================

// Dado el idUser que el facial identificó (IDENTIFICAR, tipoPersona
// USUARIO), regresa si es empleado y qué puede marcar ahora.
// Estado del empleado en el checador (analisis/020). Exige el
// comprobante facial del checador y lo valida SIN gastarlo: el mismo
// comprobante se gasta al registrar el marcaje. Quién es sale del
// comprobante, no del navegador.
const getEstadoTimecard = async(req, res = response) => {

    const { ticket } = req.body;

    const oComprobante = fn_validarComprobante(ticket, { proposito: 'TIMECARD', tipoPersona: 'USUARIO', bGastar: false });

    if (!oComprobante.ok) {
        return res.json({ status: 1, message: oComprobante.message, data: { bComprobanteInvalido: true } });
    }

    const idUser = oComprobante.datos.idPersona;

    try {

        const [empleado] = await dbConnection.query(
            `SELECT E.idEmpleado, U.name AS nombre
             FROM empleados AS E
             INNER JOIN users AS U ON U.idUser = E.idUser
             WHERE E.idUser = :idUser AND ${ SQL_EMPLEADO_VIGENTE }
             LIMIT 1`,
            { replacements: { idUser }, type: dbConnection.QueryTypes.SELECT }
        );

        if (!empleado) {
            return res.json({
                status: 1,
                message: "No estás dado de alta como empleado.",
                data: { bEsEmpleado: false }
            });
        }

        const hoy = moment().format('YYYY-MM-DD');

        const marcajesHoy = await dbConnection.query(
            `SELECT idMarcaje, tipo, fechaHora FROM timecard_marcajes
             WHERE idEmpleado = :idEmpleado AND fecha = :hoy AND bAnulado = 0
             ORDER BY fechaHora ASC`,
            { replacements: { idEmpleado: empleado.idEmpleado, hoy }, type: dbConnection.QueryTypes.SELECT }
        );

        const porTipo = {};
        for (const m of marcajesHoy) {
            porTipo[m.tipo] = m; // se queda el ultimo (ya vienen ordenados asc)
        }

        const ultimoMarcaje = marcajesHoy.length > 0 ? marcajesHoy[marcajesHoy.length - 1] : null;
        const tiposValidos = _fn_tiposValidos(ultimoMarcaje?.tipo);

        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: {
                bEsEmpleado: true,
                idEmpleado: empleado.idEmpleado,
                nombre: empleado.nombre,
                // Foto de perfil o miniatura del Face ID (analisis/042): solo
                // con el comprobante válido, nunca por id suelto.
                imgPersona: await fn_imgPersona(idUser),
                marcajesHoy: porTipo,
                ultimoTipo: ultimoMarcaje?.tipo || null,
                tiposValidos,
                bJornadaCerrada: tiposValidos.length === 0
            }
        });

    } catch (error) {

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// Registra un marcaje desde el checador (facial). Revalida en el Back
// que el tipo sea válido para el estado actual (aunque la pantalla
// solo ofrezca los válidos) e ignora un duplicado del mismo tipo
// dentro de la ventana de minutos definida arriba.
//
// analisis/020: exige el comprobante facial del checador. Quién marca y
// con qué similitud salen del comprobante; antes venían del navegador y
// cualquiera podía checar por cualquier empleado sin mostrar un rostro.
const insertMarcaje = async(req, res = response) => {

    const {
        ticket
        , tipo
        , idSucursal = null
    } = req.body;

    const oComprobante = fn_validarComprobante(ticket, { proposito: 'TIMECARD', tipoPersona: 'USUARIO', bGastar: false });

    if (!oComprobante.ok) {
        return res.json({ status: 1, message: oComprobante.message, data: { bComprobanteInvalido: true } });
    }

    const idUser = oComprobante.datos.idPersona;
    const similitud = oComprobante.datos.similitud;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');
    const hoy = moment().format('YYYY-MM-DD');

    try {

        if (!TIPOS_MARCAJE.includes(tipo)) {
            return res.json({ status: 1, message: "Tipo de marcaje inválido." });
        }

        const [empleado] = await dbConnection.query(
            `SELECT E.idEmpleado, U.name AS nombre
             FROM empleados AS E
             INNER JOIN users AS U ON U.idUser = E.idUser
             WHERE E.idUser = :idUser AND ${ SQL_EMPLEADO_VIGENTE }
             LIMIT 1`,
            { replacements: { idUser }, type: dbConnection.QueryTypes.SELECT }
        );

        if (!empleado) {
            return res.json({ status: 1, message: "No estás dado de alta como empleado.", data: { bEsEmpleado: false } });
        }

        const ultimo = await dbConnection.query(
            `SELECT tipo, fechaHora FROM timecard_marcajes
             WHERE idEmpleado = :idEmpleado AND fecha = :hoy AND bAnulado = 0
             ORDER BY fechaHora DESC LIMIT 1`,
            { replacements: { idEmpleado: empleado.idEmpleado, hoy }, type: dbConnection.QueryTypes.SELECT }
        );

        const ultimoTipo = ultimo.length > 0 ? ultimo[0].tipo : null;
        const tiposValidos = _fn_tiposValidos(ultimoTipo);

        if (!tiposValidos.includes(tipo)) {
            return res.json({
                status: 1,
                message: tiposValidos.length === 0
                    ? "Ya cerraste tu jornada de hoy."
                    : "Ese marcaje no es válido en este momento."
            });
        }

        // El comprobante se gasta aquí: el marcaje ya es válido. Si otra
        // petición lo gastó primero (doble clic, reenvío), esta no marca.
        if (!fn_gastarComprobante(oComprobante.datos)) {
            return res.json({
                status: 1,
                message: 'Esta identificación facial ya se usó. Vuelve a escanear tu rostro.',
                data: { bComprobanteInvalido: true }
            });
        }

        // Doble chequeo accidental: mismo tipo, mismo empleado, hace pocos minutos
        const [ultimoMismoTipo] = await dbConnection.query(
            `SELECT fechaHora FROM timecard_marcajes
             WHERE idEmpleado = :idEmpleado AND tipo = :tipo AND bAnulado = 0
             ORDER BY fechaHora DESC LIMIT 1`,
            { replacements: { idEmpleado: empleado.idEmpleado, tipo }, type: dbConnection.QueryTypes.SELECT }
        );

        if (ultimoMismoTipo && moment().diff(moment(ultimoMismoTipo.fechaHora), 'minutes') < MINUTOS_VENTANA_DUPLICADO) {
            return res.json({
                status: 0,
                message: "Ya habías registrado ese marcaje hace un momento.",
                data: { bDuplicado: true, nombre: empleado.nombre, imgPersona: await fn_imgPersona(idUser) }
            });
        }

        const transaction = await dbConnection.transaction();

        try {

            await dbConnection.query(
                `INSERT INTO timecard_marcajes
                    (idEmpleado, idUser, fecha, fechaHora, tipo, idSucursal, origen, similitud, createDate, idCreateUser)
                 VALUES
                    (:idEmpleado, :idUser, :hoy, :fechaHora, :tipo, :idSucursal, 'FACIAL', :similitud, :createDate, :idCreateUser)`,
                {
                    replacements: {
                        idEmpleado: empleado.idEmpleado, idUser, hoy, fechaHora: oGetDateNow, tipo,
                        idSucursal, similitud, createDate: oGetDateNow, idCreateUser: idUser
                    },
                    type: dbConnection.QueryTypes.INSERT, transaction
                }
            );

            await fn_recalcularJornada(empleado.idEmpleado, hoy, idUser, transaction);

            await transaction.commit();

        } catch (errorTx) {
            await transaction.rollback();
            throw errorTx;
        }

        await fn_logExitoComprobante(oComprobante.datos, `TimeCard: ${ tipo }`);

        res.json({
            status: 0,
            message: "Marcaje registrado con éxito.",
            data: { nombre: empleado.nombre, imgPersona: await fn_imgPersona(idUser), tipo, fechaHora: oGetDateNow }
        });

    } catch (error) {

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// Captura/corrección manual RETIRADA (analisis/062): los marcajes son la
// evidencia del checador y no se capturan ni se corrigen a mano. La ruta
// se conserva para que un cliente viejo o un intento directo reciba un
// mensaje claro; no toca la base. Lo único que RH puede hacer es comentar
// (insertComentarioAsistencia).
const insertMarcajeManual = async(req, res = response) => {
    res.json({
        status: 1,
        message: 'Los marcajes no se capturan ni se corrigen a mano. Deja un comentario en el día.'
    });
};

// ================================================================
// Comentarios de RH (analisis/062)
// Solo altas: un comentario no se edita ni se borra, y no cambia
// marcajes, horas, retardos ni faltas.
// ================================================================

const COMENTARIO_MAX = 500;

// Comentarios de un empleado en un rango, con autor, en orden de captura.
// Una sola consulta; regresa una lista plana (cada uno con su `fecha`).
const fn_getComentariosAsistencia = async(idEmpleado, fechaInicio, fechaFin, transaction) => {

    const filas = await dbConnection.query(
        `SELECT C.idComentario AS id, C.idEmpleado, DATE_FORMAT(C.fecha, '%Y-%m-%d') AS fecha,
                C.comentario, C.idMarcaje,
                DATE_FORMAT(C.createDate, '%Y-%m-%d %H:%i:%s') AS createDate,
                IFNULL(U.name, '') AS autor
         FROM timecard_comentarios AS C
         LEFT JOIN users AS U ON U.idUser = C.idCreateUser
         WHERE C.idEmpleado = :idEmpleado AND C.fecha BETWEEN :fechaInicio AND :fechaFin
         ORDER BY C.fecha ASC, C.createDate ASC, C.idComentario ASC`,
        { replacements: { idEmpleado, fechaInicio, fechaFin }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    return filas;
};

const insertComentarioAsistencia = async(req, res = response) => {

    const {
        idEmpleado
        , fecha
        , idMarcaje = null
    } = req.body;

    const comentario = String(req.body.comentario || '').trim();
    const idUser = req.idUserSesion;

    try {

        if (!await fn_tieneAccion(idUser, 'timecard_Comentar')) {
            return res.json({ status: 1, message: 'No tienes permiso para comentar la asistencia.' });
        }

        if (comentario.length === 0) {
            return res.json({ status: 1, message: 'Escribe el comentario.' });
        }
        if (comentario.length > COMENTARIO_MAX) {
            return res.json({ status: 1, message: `El comentario no puede pasar de ${ COMENTARIO_MAX } caracteres.` });
        }

        const sFecha = String(fecha || '').substring(0, 10);
        if (!moment(sFecha, 'YYYY-MM-DD', true).isValid()) {
            return res.json({ status: 1, message: 'La fecha no es válida.' });
        }

        const [empleado] = await dbConnection.query(
            `SELECT idEmpleado FROM empleados WHERE idEmpleado = :idEmpleado LIMIT 1`,
            { replacements: { idEmpleado }, type: dbConnection.QueryTypes.SELECT }
        );

        if (!empleado) {
            return res.json({ status: 1, message: 'El empleado no existe.' });
        }

        if (idMarcaje) {
            const [marcaje] = await dbConnection.query(
                `SELECT idMarcaje FROM timecard_marcajes
                 WHERE idMarcaje = :idMarcaje AND idEmpleado = :idEmpleado AND fecha = :sFecha LIMIT 1`,
                { replacements: { idMarcaje, idEmpleado, sFecha }, type: dbConnection.QueryTypes.SELECT }
            );
            if (!marcaje) {
                return res.json({ status: 1, message: 'El marcaje no es de este empleado ni de este día.' });
            }
        }

        const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

        const [idComentario] = await dbConnection.query(
            `INSERT INTO timecard_comentarios (idEmpleado, fecha, comentario, idMarcaje, createDate, idCreateUser)
             VALUES (:idEmpleado, :sFecha, :comentario, :idMarcaje, :createDate, :idUser)`,
            {
                replacements: { idEmpleado, sFecha, comentario, idMarcaje: idMarcaje || null, createDate: oGetDateNow, idUser },
                type: dbConnection.QueryTypes.INSERT
            }
        );

        res.json({
            status: 0,
            message: 'Comentario agregado.',
            insertID: idComentario
        });

    } catch (error) {

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// ================================================================
// Consulta de asistencia
// ================================================================

// Qué grupo de operación forma cada tipo de marcaje, y si lo abre
// (inicio) o lo cierra (fin). Vive en el Back porque es la misma
// máquina de estados de _fn_tiposValidos vista del otro lado — quién
// abre con quién no debe poder desincronizarse en dos lugares.
const _TIPO_A_OPERACION = {
    'ENTRADA_JORNADA': { grupo: 'JORNADA', rol: 'inicio' },
    'SALIDA_JORNADA': { grupo: 'JORNADA', rol: 'fin' },
    'SALIDA_COMIDA': { grupo: 'COMIDA', rol: 'inicio' },
    'ENTRADA_COMIDA': { grupo: 'COMIDA', rol: 'fin' },
    'SALIDA_PERMISO': { grupo: 'PERMISO', rol: 'inicio' },
    'ENTRADA_PERMISO': { grupo: 'PERMISO', rol: 'fin' }
};

// Empareja los marcajes VIGENTES (no anulados) de un día en
// operaciones (Jornada laboral / Comida / Permiso especial), cada una
// con inicio, fin y duración — para que el detalle de la semana
// (analisis/012) no obligue a leer una lista de eventos sueltos. Un
// día puede tener más de una comida o permiso: se emparejan en orden
// cronológico (cola por grupo). Una operación sin su pareja se
// devuelve igual, con el extremo faltante en null — es la señal de
// por qué el día quedó incompleto.
const _fn_construirOperacionesDia = (marcajesDelDia) => {

    const pendientesPorGrupo = { JORNADA: [], COMIDA: [], PERMISO: [] };
    const operaciones = [];

    for (const m of marcajesDelDia) {

        const info = _TIPO_A_OPERACION[m.tipo];
        if (!info) continue;

        if (info.rol === 'inicio') {
            pendientesPorGrupo[info.grupo].push({
                grupo: info.grupo, inicio: m.fechaHora, idMarcajeInicio: m.id, fin: null, idMarcajeFin: null,
                bManual: m.origen === 'MANUAL'
            });
        } else {
            const pendiente = pendientesPorGrupo[info.grupo].shift();
            if (pendiente) {
                pendiente.fin = m.fechaHora;
                pendiente.idMarcajeFin = m.id;
                pendiente.bManual = pendiente.bManual || m.origen === 'MANUAL';
                operaciones.push(pendiente);
            } else {
                // Un "fin" sin "inicio" previo no debería pasar por la
                // máquina de estados normal, pero una captura manual
                // podría producirlo — se muestra igual, con el inicio vacío.
                operaciones.push({ grupo: info.grupo, inicio: null, idMarcajeInicio: null, fin: m.fechaHora, idMarcajeFin: m.id, bManual: m.origen === 'MANUAL' });
            }
        }
    }

    // Lo que quedó sin cerrar también se muestra — es la causa de la
    // jornada incompleta.
    for (const grupo of Object.keys(pendientesPorGrupo)) {
        operaciones.push(...pendientesPorGrupo[grupo]);
    }

    return operaciones
        .map(op => ({
            ...op,
            duracionMinutos: (op.inicio && op.fin) ? moment(op.fin).diff(moment(op.inicio), 'minutes') : null
        }))
        .sort((a, b) => moment(a.inicio || a.fin).diff(moment(b.inicio || b.fin)));
};

const getAsistenciaList = async(req, res = response) => {

    const {
        idEmpleado
        , startDate
        , endDate
    } = req.body;

    try {

        const [empleado] = await dbConnection.query(
            `SELECT E.idEmpleado, U.name AS nombre
             FROM empleados AS E
             INNER JOIN users AS U ON U.idUser = E.idUser
             WHERE E.idEmpleado = :idEmpleado LIMIT 1`,
            { replacements: { idEmpleado }, type: dbConnection.QueryTypes.SELECT }
        );

        if (!empleado) {
            return res.json({ status: 1, message: "El empleado no existe." });
        }

        const resumen = await fn_getResumenPeriodo(idEmpleado, startDate.substring(0, 10), endDate.substring(0, 10));

        const marcajes = await dbConnection.query(
            `SELECT idMarcaje AS id, tipo, fecha, fechaHora, origen, similitud, motivo, bAnulado, idMarcajeCorrige
             FROM timecard_marcajes
             WHERE idEmpleado = :idEmpleado AND fecha BETWEEN :startDate AND :endDate
             ORDER BY fechaHora ASC`,
            { replacements: { idEmpleado, startDate: startDate.substring(0, 10), endDate: endDate.substring(0, 10) }, type: dbConnection.QueryTypes.SELECT }
        );

        const marcajesPorDia = {};
        for (const m of marcajes) {
            if (m.bAnulado) continue; // los anulados no forman operaciones, la corrección los reemplaza
            const fechaStr = moment(m.fecha).format('YYYY-MM-DD');
            if (!marcajesPorDia[fechaStr]) marcajesPorDia[fechaStr] = [];
            marcajesPorDia[fechaStr].push(m);
        }

        // Comentarios de RH por día (analisis/062), en orden de captura.
        const comentarios = await fn_getComentariosAsistencia(idEmpleado, startDate.substring(0, 10), endDate.substring(0, 10));
        const comentariosPorDia = {};
        for (const c of comentarios) {
            if (!comentariosPorDia[c.fecha]) comentariosPorDia[c.fecha] = [];
            comentariosPorDia[c.fecha].push(c);
        }

        for (const dia of resumen.dias) {
            dia.operaciones = _fn_construirOperacionesDia(marcajesPorDia[dia.fecha] || []);
            dia.comentarios = comentariosPorDia[dia.fecha] || [];
        }

        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: {
                nombreEmpleado: empleado.nombre,
                dias: resumen.dias,
                totales: resumen.totales,
                marcajes
            }
        });

    } catch (error) {

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// Reporte semanal (analisis/012): el Back solo recibe un rango de
// fechas ya calculado por el Front — no sabe de "semanas", eso vive
// del lado del calendario sábado-viernes del Front, igual que
// getAsistenciaList tampoco sabe de periodos de nómina.
const getAsistenciaSemanal = async(req, res = response) => {

    const {
        startDate
        , endDate
        , idEmpleado = null
    } = req.body;

    try {

        const sIni = startDate.substring(0, 10);
        const sFin = endDate.substring(0, 10);

        const resultado = await fn_getResumenSemanal(sIni, sFin, idEmpleado || null);

        // Comentarios de RH de la semana (analisis/062): una sola consulta
        // agrupada para todos los empleados.
        const conteos = await dbConnection.query(
            `SELECT idEmpleado, COUNT(*) AS n FROM timecard_comentarios
             WHERE fecha BETWEEN :sIni AND :sFin
             GROUP BY idEmpleado`,
            { replacements: { sIni, sFin }, type: dbConnection.QueryTypes.SELECT }
        );
        const nPorEmpleado = {};
        for (const c of conteos) nPorEmpleado[c.idEmpleado] = Number(c.n) || 0;
        for (const r of resultado) r.iComentarios = nPorEmpleado[r.idEmpleado] || 0;

        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: resultado
        });

    } catch (error) {

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// ================================================================
// Reporte de asistencia (analisis/062): un renglón por empleado y día,
// con los marcajes, las horas, la condición y los comentarios de RH.
// Todo en bloque (empleados, jornadas, marcajes, comentarios y horarios
// en una consulta cada uno); los días sin jornada se resuelven con el
// mismo criterio que fn_getResumenPeriodo, para que reporte y pantalla
// den lo mismo.
// ================================================================

const REPORTE_MAX_DIAS = 93;

const _fn_hora = (fechaHora) => fechaHora ? moment.utc(fechaHora).format('HH:mm') : '';

const getReporteAsistencia = async(req, res = response) => {

    const { idEmpleado = null } = req.body;
    const sIni = String(req.body.startDate || '').substring(0, 10);
    const sFin = String(req.body.endDate || '').substring(0, 10);

    try {

        if (!await fn_tieneAccion(req.idUserSesion, 'timecard_Consultar')) {
            return res.json({ status: 1, message: 'No tienes permiso para consultar la asistencia.' });
        }

        const mIni = moment(sIni, 'YYYY-MM-DD', true);
        const mFin = moment(sFin, 'YYYY-MM-DD', true);
        if (!mIni.isValid() || !mFin.isValid() || mFin.isBefore(mIni)) {
            return res.json({ status: 1, message: 'El rango de fechas no es válido.' });
        }
        if (mFin.diff(mIni, 'days') + 1 > REPORTE_MAX_DIAS) {
            return res.json({ status: 1, message: `El rango no puede pasar de ${ REPORTE_MAX_DIAS } días.` });
        }

        const filtroEmpleado = idEmpleado ? 'AND E.idEmpleado = :idEmpleado' : '';
        const repl = { sIni, sFin, idEmpleado };

        // Mismo universo que la pantalla de Asistencia (fn_getResumenSemanal).
        const empleados = await dbConnection.query(
            `SELECT E.idEmpleado, E.idSucursal, U.name AS nombre, E.minutosComida, E.bComidaEnJornada,
                    DATE_FORMAT(E.fechaIngreso, '%Y-%m-%d') AS fechaIngreso,
                    DATE_FORMAT(E.fechaBaja, '%Y-%m-%d') AS fechaBaja
             FROM empleados AS E
             INNER JOIN users AS U ON U.idUser = E.idUser
             WHERE E.fechaIngreso <= :sFin
               AND (E.fechaBaja IS NULL OR E.fechaBaja >= :sIni)
               AND EXISTS ( SELECT 1 FROM rolesconfig AS RC7 WHERE RC7.idUser = U.idUser AND RC7.idRol = ${ ID_ROL_EMPLEADO } )
               ${ filtroEmpleado }
             ORDER BY U.name ASC`,
            { replacements: repl, type: dbConnection.QueryTypes.SELECT }
        );

        if (empleados.length === 0) {
            return res.json({ status: 0, message: 'Ejecutado correctamente.', data: { dias: [], totales: [] } });
        }

        const aIds = empleados.map(e => e.idEmpleado);
        const aSuc = [ ...new Set(empleados.map(e => e.idSucursal).filter(x => x)) ];
        const replIds = { sIni, sFin, aIds };

        const [ jornadas, marcajes, comentarios, horariosEmp, horariosSuc ] = await Promise.all([
            dbConnection.query(
                `SELECT idEmpleado, DATE_FORMAT(fecha, '%Y-%m-%d') AS fecha, horasTrabajadas, horasEsperadas,
                        bIncompleta, bFalta, bRetardo, minutosRetardo, bComidaNoMarcada, estatus
                 FROM timecard_jornadas WHERE idEmpleado IN (:aIds) AND fecha BETWEEN :sIni AND :sFin`,
                { replacements: replIds, type: dbConnection.QueryTypes.SELECT }),
            dbConnection.query(
                `SELECT idEmpleado, DATE_FORMAT(fecha, '%Y-%m-%d') AS fecha, tipo, fechaHora, origen
                 FROM timecard_marcajes
                 WHERE idEmpleado IN (:aIds) AND fecha BETWEEN :sIni AND :sFin AND bAnulado = 0
                 ORDER BY fechaHora ASC`,
                { replacements: replIds, type: dbConnection.QueryTypes.SELECT }),
            dbConnection.query(
                `SELECT C.idEmpleado, DATE_FORMAT(C.fecha, '%Y-%m-%d') AS fecha, C.comentario,
                        DATE_FORMAT(C.createDate, '%d-%m-%Y %H:%i') AS createDateDesc, IFNULL(U.name, '') AS autor
                 FROM timecard_comentarios AS C
                 LEFT JOIN users AS U ON U.idUser = C.idCreateUser
                 WHERE C.idEmpleado IN (:aIds) AND C.fecha BETWEEN :sIni AND :sFin
                 ORDER BY C.createDate ASC, C.idComentario ASC`,
                { replacements: replIds, type: dbConnection.QueryTypes.SELECT }),
            dbConnection.query(
                `SELECT idEmpleado, diaSemana, horaEntrada, horaSalida, bComida FROM empleado_horarios WHERE idEmpleado IN (:aIds)`,
                { replacements: replIds, type: dbConnection.QueryTypes.SELECT }),
            aSuc.length > 0
                ? dbConnection.query(
                    `SELECT idSucursal, diaSemana, horaEntrada, horaSalida, bComida FROM sucursal_horarios WHERE idSucursal IN (:aSuc)`,
                    { replacements: { aSuc }, type: dbConnection.QueryTypes.SELECT })
                : Promise.resolve([])
        ]);

        const k = (idE, f) => `${ idE }|${ f }`;
        const mJornada = {}; for (const j of jornadas) mJornada[k(j.idEmpleado, j.fecha)] = j;
        const mMarcajes = {}; for (const m of marcajes) (mMarcajes[k(m.idEmpleado, m.fecha)] = mMarcajes[k(m.idEmpleado, m.fecha)] || []).push(m);
        const mComent = {}; for (const c of comentarios) (mComent[k(c.idEmpleado, c.fecha)] = mComent[k(c.idEmpleado, c.fecha)] || []).push(c);
        const mHorEmp = {}; for (const h of horariosEmp) (mHorEmp[h.idEmpleado] = mHorEmp[h.idEmpleado] || []).push(h);
        const mHorSuc = {}; for (const h of horariosSuc) (mHorSuc[h.idSucursal] = mHorSuc[h.idSucursal] || []).push(h);

        // Mismo criterio que fn_getHorarioEsperado: el horario propio (si
        // tiene aunque sea un renglón) gana completo sobre el de la sucursal.
        const fn_horario = (emp, diaSemana) => {
            const propios = mHorEmp[emp.idEmpleado] || [];
            const lista = propios.length > 0 ? propios : ( mHorSuc[emp.idSucursal] || [] );
            return lista.find(h => Number(h.diaSemana) === diaSemana) || null;
        };

        const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
        const mAyer = moment().startOf('day').subtract(1, 'day');
        const dias = [];
        const totales = [];

        for (const emp of empleados) {

            const t = { idEmpleado: emp.idEmpleado, nombre: emp.nombre, horasTrabajadas: 0, horasEsperadas: 0, iRetardos: 0, iFaltas: 0, iIncompletas: 0, iComidasNoMarcadas: 0, iComentarios: 0 };
            const oComida = fn_comidaDeEmpleado(emp);

            // Solo días ya cerrados (hasta ayer, igual que la pantalla de
            // Asistencia) y dentro de la vigencia del empleado: hoy, el
            // futuro o antes del ingreso no pueden contar como falta.
            let mDesde = mIni.clone();
            let mHasta = moment.min(mFin.clone(), mAyer.clone());
            if (emp.fechaIngreso && moment(emp.fechaIngreso, 'YYYY-MM-DD').isAfter(mDesde)) mDesde = moment(emp.fechaIngreso, 'YYYY-MM-DD');
            if (emp.fechaBaja && moment(emp.fechaBaja, 'YYYY-MM-DD').isBefore(mHasta)) mHasta = moment(emp.fechaBaja, 'YYYY-MM-DD');

            const cursor = mDesde.clone();

            while (cursor.isSameOrBefore(mHasta, 'day')) {

                const fecha = cursor.format('YYYY-MM-DD');
                const diaSemana = cursor.isoWeekday();
                cursor.add(1, 'day');

                const jornada = mJornada[k(emp.idEmpleado, fecha)];
                const aM = mMarcajes[k(emp.idEmpleado, fecha)] || [];
                const aC = mComent[k(emp.idEmpleado, fecha)] || [];

                let horasTrabajadas = 0, horasEsperadas = 0, bRetardo = false, minutosRetardo = 0, bFalta = false, bIncompleta = false, bDescanso = false, bComidaNoMarcada = false;

                if (jornada) {
                    horasTrabajadas = parseFloat(jornada.horasTrabajadas) || 0;
                    horasEsperadas = parseFloat(jornada.horasEsperadas) || 0;
                    bRetardo = !!jornada.bRetardo;
                    minutosRetardo = Number(jornada.minutosRetardo) || 0;
                    bFalta = !!jornada.bFalta;
                    bIncompleta = !!jornada.bIncompleta;
                    bComidaNoMarcada = !!jornada.bComidaNoMarcada;
                } else {
                    const horario = fn_horario(emp, diaSemana);
                    if (horario) {
                        horasEsperadas = _fn_horasEsperadasDia(horario, oComida);
                        bFalta = true;
                    } else {
                        bDescanso = true;
                    }
                }

                // Descanso sin nada que contar: no se lista.
                if (bDescanso && aM.length === 0 && aC.length === 0) continue;

                const primero = (tipo) => { const m = aM.find(x => x.tipo === tipo); return m ? _fn_hora(m.fechaHora) : ''; };

                const aCond = [];
                if (bFalta) aCond.push('Falta');
                if (bIncompleta) aCond.push('Incompleto');
                if (bRetardo) aCond.push(`Retardo ${ minutosRetardo } min`);
                if (bComidaNoMarcada) aCond.push('Comida no marcada');
                if (bDescanso) aCond.push('Descanso');

                t.horasTrabajadas += horasTrabajadas;
                t.horasEsperadas += horasEsperadas;
                if (bRetardo) t.iRetardos++;
                if (bFalta) t.iFaltas++;
                if (bIncompleta) t.iIncompletas++;
                if (bComidaNoMarcada) t.iComidasNoMarcadas++;
                t.iComentarios += aC.length;

                dias.push({
                    idEmpleado: emp.idEmpleado,
                    nombre: emp.nombre,
                    fecha,
                    entrada: primero('ENTRADA_JORNADA'),
                    salidaComida: primero('SALIDA_COMIDA'),
                    regresoComida: primero('ENTRADA_COMIDA'),
                    salidaPermiso: primero('SALIDA_PERMISO'),
                    regresoPermiso: primero('ENTRADA_PERMISO'),
                    salida: primero('SALIDA_JORNADA'),
                    horasTrabajadas: r2(horasTrabajadas),
                    horasEsperadas: r2(horasEsperadas),
                    diferencia: r2(horasTrabajadas - horasEsperadas),
                    bRetardo, minutosRetardo, bFalta, bIncompleta, bDescanso, bComidaNoMarcada,
                    condicion: aCond.join(', '),
                    bManual: aM.some(m => m.origen === 'MANUAL'),
                    bPagado: !!jornada && jornada.estatus === 'INCLUIDA_EN_NOMINA',
                    comentarios: aC.map(c => ({ comentario: c.comentario, autor: c.autor, createDateDesc: c.createDateDesc }))
                });
            }

            t.horasTrabajadas = r2(t.horasTrabajadas);
            t.horasEsperadas = r2(t.horasEsperadas);
            t.diferencia = r2(t.horasTrabajadas - t.horasEsperadas);
            totales.push(t);
        }

        res.json({
            status: 0,
            message: 'Ejecutado correctamente.',
            data: { dias, totales }
        });

    } catch (error) {

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// ================================================================
// Horarios (sucursal / empleado) — guardado completo de los 7 días
// de una vez; el día que no viene en la lista queda como descanso.
// ================================================================

const getHorarioSucursal = async(req, res = response) => {

    const { idSucursal } = req.body;

    try {

        const dias = await dbConnection.query(
            `SELECT diaSemana, horaEntrada, horaSalida, bComida FROM sucursal_horarios WHERE idSucursal = :idSucursal ORDER BY diaSemana ASC`,
            { replacements: { idSucursal }, type: dbConnection.QueryTypes.SELECT }
        );

        res.json({ status: 0, message: "Ejecutado correctamente.", data: dias });

    } catch (error) {

        res.json({ status: 2, message: "Sucedió un error inesperado", data: error.message });

    }
};

// Valida la semana que se va a guardar (analisis/021): cada día de 1
// (lunes) a 7 (domingo) una sola vez, horas HH:MM y salida posterior a la
// entrada. Regresa el mensaje de error o null.
const _DIAS_NOMBRE = [ '', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo' ];

const _fn_validarDiasHorario = (dias) => {

    if (!Array.isArray(dias)) {
        return 'Los días del horario no son válidos.';
    }

    const reHora = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
    const aVistos = new Set();

    for (const dia of dias) {

        const nDia = Number(dia && dia.diaSemana);

        if (!Number.isInteger(nDia) || nDia < 1 || nDia > 7 || aVistos.has(nDia)) {
            return 'Los días del horario no son válidos.';
        }
        aVistos.add(nDia);

        const sEntrada = String(dia.horaEntrada || '');
        const sSalida = String(dia.horaSalida || '');

        if (!reHora.test(sEntrada) || !reHora.test(sSalida)) {
            return 'Las horas del horario deben tener el formato HH:MM.';
        }

        // Comparación como texto: HH:MM(:SS) con ceros a la izquierda ordena bien.
        if (sSalida.substring(0, 5) <= sEntrada.substring(0, 5)) {
            return `El ${ _DIAS_NOMBRE[nDia] } tiene la salida antes o igual que la entrada: la hora de salida debe ser posterior.`;
        }
    }

    return null;

};

// "Sale a comer" de cada día que se va a guardar (analisis/065). Si el
// día no trae bComida (una pantalla que aún no lo manda) conserva lo que
// tenía; un día nuevo nace en 1. Regresa además si alguna casilla cambió.
const _fn_comidaPorDia = (dias, aAnteriores) => {

    const mAntes = {};
    for (const a of aAnteriores) mAntes[Number(a.diaSemana)] = Number(a.bComida) === 1 ? 1 : 0;

    const mNuevo = {};
    for (const dia of dias) {
        const nDia = Number(dia.diaSemana);
        const bVino = dia.bComida !== undefined && dia.bComida !== null;
        mNuevo[nDia] = bVino
            ? ( dia.bComida === true || Number(dia.bComida) === 1 ? 1 : 0 )
            : ( mAntes[nDia] !== undefined ? mAntes[nDia] : 1 );
    }

    let bCambio = false;
    for (let d = 1; d <= 7; d++) {
        const antes = mAntes[d] !== undefined ? mAntes[d] : 1;
        const nuevo = mNuevo[d] !== undefined ? mNuevo[d] : 1;
        if (antes !== nuevo) bCambio = true;
    }

    return { mNuevo, bCambio };
};

// Recalcula los días pendientes de pago de un empleado (los ya incluidos
// en una nómina están congelados y fn_recalcularJornada no los toca).
const _fn_recalcularPendientes = async(idEmpleado, idUserLogON, transaction) => {
    const aPendientes = await dbConnection.query(
        `SELECT DATE_FORMAT(fecha, '%Y-%m-%d') AS fecha FROM timecard_jornadas
         WHERE idEmpleado = :idEmpleado AND estatus = 'PENDIENTE' ORDER BY fecha ASC`,
        { replacements: { idEmpleado }, type: dbConnection.QueryTypes.SELECT, transaction }
    );
    for (const j of aPendientes) {
        await fn_recalcularJornada(idEmpleado, j.fecha, idUserLogON, transaction);
    }
};

const guardarHorarioSucursal = async(req, res = response) => {

    const {
        idSucursal
        , dias = [] // [{ diaSemana, horaEntrada, horaSalida }] -- solo los dias que SI trabajan

        , idUserLogON
    } = req.body;

    // analisis/021: el catálogo de sucursales también guarda por aquí.
    // Antes no se validaba nada: días fuera de 1..7, repetidos, o salida
    // antes de la entrada rompían el cálculo de horas esperadas.
    const sErrorHorario = _fn_validarDiasHorario(dias);
    if (sErrorHorario) {
        return res.json({ status: 1, message: sErrorHorario });
    }

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');
    const transaction = await dbConnection.transaction();

    try {

        const aAnteriores = await dbConnection.query(
            `SELECT diaSemana, bComida FROM sucursal_horarios WHERE idSucursal = :idSucursal`,
            { replacements: { idSucursal }, type: dbConnection.QueryTypes.SELECT, transaction }
        );
        const { mNuevo, bCambio } = _fn_comidaPorDia(dias, aAnteriores);

        await dbConnection.query(
            `DELETE FROM sucursal_horarios WHERE idSucursal = :idSucursal`,
            { replacements: { idSucursal }, type: dbConnection.QueryTypes.DELETE, transaction }
        );

        for (const dia of dias) {
            await dbConnection.query(
                `INSERT INTO sucursal_horarios (idSucursal, diaSemana, horaEntrada, horaSalida, bComida, createDate, idCreateUser)
                 VALUES (:idSucursal, :diaSemana, :horaEntrada, :horaSalida, :bComida, :createDate, :idCreateUser)`,
                {
                    replacements: { idSucursal, diaSemana: dia.diaSemana, horaEntrada: dia.horaEntrada, horaSalida: dia.horaSalida, bComida: mNuevo[Number(dia.diaSemana)], createDate: oGetDateNow, idCreateUser: idUserLogON },
                    type: dbConnection.QueryTypes.INSERT, transaction
                }
            );
        }

        // Si cambió qué días se sale a comer, se recalculan los días
        // pendientes de pago de quienes usan este horario (los que no
        // tienen uno propio) y tienen tiempo de comida.
        if (bCambio) {
            const aEmpleados = await dbConnection.query(
                `SELECT E.idEmpleado FROM empleados AS E
                 WHERE E.idSucursal = :idSucursal AND E.minutosComida > 0
                   AND NOT EXISTS ( SELECT 1 FROM empleado_horarios AS EH WHERE EH.idEmpleado = E.idEmpleado )`,
                { replacements: { idSucursal }, type: dbConnection.QueryTypes.SELECT, transaction }
            );
            for (const emp of aEmpleados) {
                await _fn_recalcularPendientes(emp.idEmpleado, idUserLogON, transaction);
            }
        }

        await transaction.commit();

        res.json({ status: 0, message: "Horario guardado con éxito." });

    } catch (error) {

        await transaction.rollback();

        res.json({ status: 2, message: "Sucedió un error inesperado", data: error.message });

    }
};

const getHorarioEmpleado = async(req, res = response) => {

    const { idEmpleado } = req.body;

    try {

        const dias = await dbConnection.query(
            `SELECT diaSemana, horaEntrada, horaSalida, bComida FROM empleado_horarios WHERE idEmpleado = :idEmpleado ORDER BY diaSemana ASC`,
            { replacements: { idEmpleado }, type: dbConnection.QueryTypes.SELECT }
        );

        // El horario de su sucursal, que es el que le aplica mientras no
        // tenga uno propio: la pantalla muestra su total heredado (065).
        const sucursal = await dbConnection.query(
            `SELECT SH.diaSemana, SH.horaEntrada, SH.horaSalida, SH.bComida
             FROM empleados AS E
             INNER JOIN sucursal_horarios AS SH ON SH.idSucursal = E.idSucursal
             WHERE E.idEmpleado = :idEmpleado
             ORDER BY SH.diaSemana ASC`,
            { replacements: { idEmpleado }, type: dbConnection.QueryTypes.SELECT }
        );

        res.json({ status: 0, message: "Ejecutado correctamente.", data: dias, sucursal });

    } catch (error) {

        res.json({ status: 2, message: "Sucedió un error inesperado", data: error.message });

    }
};

const guardarHorarioEmpleado = async(req, res = response) => {

    const {
        idEmpleado
        , dias = []

        , idUserLogON
    } = req.body;

    // Misma validación que el horario de sucursal (analisis/065): un día
    // con salida anterior o igual a la entrada no es un horario válido.
    const sErrorHorario = _fn_validarDiasHorario(dias);
    if (sErrorHorario) {
        return res.json({ status: 1, message: sErrorHorario });
    }

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');
    const transaction = await dbConnection.transaction();

    try {

        const aAnteriores = await dbConnection.query(
            `SELECT diaSemana, bComida FROM empleado_horarios WHERE idEmpleado = :idEmpleado`,
            { replacements: { idEmpleado }, type: dbConnection.QueryTypes.SELECT, transaction }
        );
        const { mNuevo, bCambio } = _fn_comidaPorDia(dias, aAnteriores);

        await dbConnection.query(
            `DELETE FROM empleado_horarios WHERE idEmpleado = :idEmpleado`,
            { replacements: { idEmpleado }, type: dbConnection.QueryTypes.DELETE, transaction }
        );

        for (const dia of dias) {
            await dbConnection.query(
                `INSERT INTO empleado_horarios (idEmpleado, diaSemana, horaEntrada, horaSalida, bComida, createDate, idCreateUser)
                 VALUES (:idEmpleado, :diaSemana, :horaEntrada, :horaSalida, :bComida, :createDate, :idCreateUser)`,
                {
                    replacements: { idEmpleado, diaSemana: dia.diaSemana, horaEntrada: dia.horaEntrada, horaSalida: dia.horaSalida, bComida: mNuevo[Number(dia.diaSemana)], createDate: oGetDateNow, idCreateUser: idUserLogON },
                    type: dbConnection.QueryTypes.INSERT, transaction
                }
            );
        }

        // Si cambió qué días sale a comer, se recalculan sus días
        // pendientes de pago.
        if (bCambio) {
            await _fn_recalcularPendientes(idEmpleado, idUserLogON, transaction);
        }

        await transaction.commit();

        res.json({ status: 0, message: "Horario guardado con éxito." });

    } catch (error) {

        await transaction.rollback();

        res.json({ status: 2, message: "Sucedió un error inesperado", data: error.message });

    }
};

module.exports = {
    getEstadoTimecard
    , insertMarcaje
    , insertMarcajeManual
    , insertComentarioAsistencia
    , getReporteAsistencia
    , getAsistenciaList
    , getAsistenciaSemanal
    , getHorarioSucursal
    , guardarHorarioSucursal
    , getHorarioEmpleado
    , guardarHorarioEmpleado

    // Helpers reutilizados por nominaController.js (analisis/011 T10)
    , fn_getResumenPeriodo
    , fn_getResumenPendiente
    , fn_getHorasSemanaHorario
    , fn_getComentariosAsistencia

    // Para Back/demo-asistencia.js (datos de demostración, solo desarrollo)
    // y para recalcular los días pendientes al cambiar la comida (065)
    , fn_recalcularJornada
}
