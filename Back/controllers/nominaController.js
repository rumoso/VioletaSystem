const { response } = require('express');
const moment = require('moment');

const { dbConnection } = require('../database/config');
const { SQL_EMPLEADO_VIGENTE } = require('../helpers/empleadoVigente');
const { fn_getResumenPeriodo, fn_getResumenPendiente, fn_getHorasSemanaHorario, fn_getComentariosAsistencia } = require('./timecardController');
const { fn_identificarFirma } = require('./authorizationActionsController');
const { fn_tieneAccion } = require('../helpers/permisos');
const { fn_busquedaPalabras, fn_combinarBusquedas, fn_ordenListado, fn_paginaListado } = require('../helpers/busquedaListado');

// Formas de pago de un recibo (analisis/054).
const FORMA_PAGO_EFECTIVO = 1;
const FORMA_PAGO_TRANSFERENCIA = 6;

// Datos de aprobación y pago de un recibo `R` (analisis/054), para el
// detalle de la corrida y el recibo. Necesitan SQL_JOINS_PAGO_RECIBO y el
// empleado como `E`.
const SQL_PAGO_RECIBO = `
    R.idFormaPago, IFNULL(FP_R.name, '') AS formaPagoNombre,
    R.aprobadaDate, DATE_FORMAT(R.aprobadaDate, '%d-%m-%Y %H:%i') AS aprobadaDateDesc,
    IFNULL(U_AP.name, '') AS aproboNombre,
    DATE_FORMAT(R.pagadaDate, '%d-%m-%Y %H:%i') AS pagadaDateHoraDesc,
    IFNULL(U_PG.name, '') AS pagoNombre,
    IFNULL(U_RC.name, '') AS recibioNombre,
    R.idEgreso, R.referenciaPago,
    ( R.idFormaPago = ${ FORMA_PAGO_EFECTIVO } AND R.estatus IN ('BORRADOR', 'APROBADA') AND E.idSucursal IS NULL ) AS bSinSucursal`;

const SQL_JOINS_PAGO_RECIBO = `
    LEFT JOIN forma_pago AS FP_R ON FP_R.idFormaPago = R.idFormaPago
    LEFT JOIN users AS U_AP ON U_AP.idUser = R.idAprobacionUser
    LEFT JOIN users AS U_PG ON U_PG.idUser = R.idPagoUser
    LEFT JOIN users AS U_RC ON U_RC.idUser = R.idRecibioUser`;

// Pago de nómina (analisis/007-pago-nomina.md). Registro histórico en
// tres niveles (nomina, nomina_recibos, nomina_recibo_detalle) como
// COPIA CONGELADA — no referencian en vivo el listado base ni el
// catálogo de conceptos. Queries directas sobre `dbConnection`
// compartida — nunca createConexion(); toda operación multi-statement
// va con `dbConnection.transaction()` y COMMIT/ROLLBACK estricto.

// Totales de un recibo a partir de sus líneas de detalle. Las líneas de
// comisión (bEsComisiones: una por tipo de la bitácora, analisis/051, o
// la "Comisiones" única de recibos anteriores) son las únicas cuyo monto
// puede venir en negativo; en ese caso se suma tal cual al neto aunque esté tipada PERCEPCION.
// Para las demás líneas, el monto siempre es positivo y el signo lo
// da el tipo (PERCEPCION suma, DEDUCCION resta).
const _fn_calcularTotales = (rows) => {

    let totalPercepciones = 0;
    let totalDeducciones = 0;

    for (const r of rows) {
        const monto = parseFloat(r.monto) || 0;

        if (r.bEsComisiones) {
            if (monto >= 0) {
                totalPercepciones += monto;
            } else {
                totalDeducciones += Math.abs(monto);
            }
        } else if (r.tipo === 'PERCEPCION') {
            totalPercepciones += monto;
        } else {
            totalDeducciones += monto;
        }
    }

    totalPercepciones = Math.round(totalPercepciones * 100) / 100;
    totalDeducciones = Math.round(totalDeducciones * 100) / 100;

    return {
        totalPercepciones,
        totalDeducciones,
        neto: Math.round((totalPercepciones - totalDeducciones) * 100) / 100
    };
};

const _fn_recalcularRecibo = async(idNominaRecibo, transaction) => {

    const rows = await dbConnection.query(
        `SELECT tipo, monto, bEsComisiones FROM nomina_recibo_detalle WHERE idNominaRecibo = :idNominaRecibo`,
        { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    const totales = _fn_calcularTotales(rows);

    await dbConnection.query(
        `UPDATE nomina_recibos
         SET totalPercepciones = :totalPercepciones, totalDeducciones = :totalDeducciones, neto = :neto
         WHERE idNominaRecibo = :idNominaRecibo`,
        { replacements: { ...totales, idNominaRecibo }, type: dbConnection.QueryTypes.UPDATE, transaction }
    );

    return totales;
};

const _fn_recalcularNomina = async(idNomina, transaction) => {

    const [totales] = await dbConnection.query(
        `SELECT
            IFNULL(SUM(totalPercepciones), 0) AS totalPercepciones,
            IFNULL(SUM(totalDeducciones), 0) AS totalDeducciones,
            IFNULL(SUM(neto), 0) AS totalNeto
         FROM nomina_recibos WHERE idNomina = :idNomina`,
        { replacements: { idNomina }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    await dbConnection.query(
        `UPDATE nomina
         SET totalPercepciones = :totalPercepciones, totalDeducciones = :totalDeducciones, totalNeto = :totalNeto
         WHERE idNomina = :idNomina`,
        { replacements: { totalPercepciones: totales.totalPercepciones, totalDeducciones: totales.totalDeducciones, totalNeto: totales.totalNeto, idNomina }, type: dbConnection.QueryTypes.UPDATE, transaction }
    );
};

// Desde analisis/013 valida el RECIBO, no la corrida: un recibo pagado
// es inmutable aunque su corrida siga en BORRADOR porque otros
// compañeros no han cobrado.
const _fn_validarBorrador = async(idNominaRecibo, transaction) => {

    const [row] = await dbConnection.query(
        `SELECT estatus FROM nomina_recibos WHERE idNominaRecibo = :idNominaRecibo LIMIT 1`,
        { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    if (!row) {
        return 'El recibo no existe.';
    }
    if (row.estatus !== 'BORRADOR') {
        return 'Este recibo ya no está en borrador — no se puede editar.';
    }
    return null;
};

// ---- Ajuste por horas (analisis/019) ----
//
// valor de la hora = sueldo base del recibo ÷ horas de una semana
// completa del horario; la diferencia trabajadas − esperadas del
// periodo (solo días ya cerrados) se paga como "Horas extra" o se
// descuenta como "Horas no trabajadas". Vivo en BORRADOR, congelado al
// pagar. El estado (manual, calculado, motivo) vive en el RECIBO para
// recordar que se quitó a mano aunque la línea ya no exista.

const _fn_redondear = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Conceptos de sistema por nombre (los crea insert_nomina_conceptos.sql
// y alter_nomina_ajuste_horas.sql).
const _fn_getConceptoSistema = async(name, transaction) => {
    const [row] = await dbConnection.query(
        `SELECT idNominaConcepto, name, tipo FROM nomina_conceptos WHERE name = :name AND bSistema = 1 LIMIT 1`,
        { replacements: { name }, type: dbConnection.QueryTypes.SELECT, transaction }
    );
    return row || null;
};

// Solo CALCULA, no escribe. sMotivo != null = no hay ajuste (y por qué).
const _fn_calcularAjusteHoras = async(idNominaRecibo, transaction) => {

    const [recibo] = await dbConnection.query(
        `SELECT R.idEmpleado, N.fechaInicio, N.fechaFin
         FROM nomina_recibos AS R
         INNER JOIN nomina AS N ON N.idNomina = R.idNomina
         WHERE R.idNominaRecibo = :idNominaRecibo LIMIT 1`,
        { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    const calc = {
        sMotivo: null,
        horasTrabajadas: 0, horasEsperadas: 0, iRetardos: 0, iFaltas: 0, iIncompletas: 0,
        horasSemana: null, valorHora: null, diferencia: 0, monto: 0,
        sFechaInicio: null, sFechaFinEfectiva: null
    };

    const sIni = recibo.fechaInicio ? moment(recibo.fechaInicio).format('YYYY-MM-DD') : null;
    const sFin = recibo.fechaFin ? moment(recibo.fechaFin).format('YYYY-MM-DD') : null;

    const fn_copiarHoras = (h) => {
        calc.horasTrabajadas = h.horasTrabajadas;
        calc.horasEsperadas = h.horasEsperadas;
        calc.iRetardos = h.iRetardos;
        calc.iFaltas = h.iFaltas;
        calc.iIncompletas = h.iIncompletas || 0;
    };

    // Sin rango no hay periodo contra el cual medir: las horas se
    // reportan como hasta hoy (todo lo pendiente) y no hay ajuste.
    if (!sIni || !sFin) {
        fn_copiarHoras(await fn_getResumenPendiente(recibo.idEmpleado, transaction));
        calc.sMotivo = 'SIN_FECHAS';
        return calc;
    }

    // Corte de días cerrados (regla de 012): hoy y lo que falta todavía
    // no cuentan, ni en esperadas ni en trabajadas.
    const sAyer = moment().subtract(1, 'day').format('YYYY-MM-DD');
    const sFinEfectiva = sFin < sAyer ? sFin : sAyer;
    calc.sFechaInicio = sIni;
    calc.sFechaFinEfectiva = sFinEfectiva;

    if (sIni > sFinEfectiva) {
        calc.sMotivo = 'SIN_DIAS_CERRADOS';
        return calc;
    }

    fn_copiarHoras((await fn_getResumenPeriodo(recibo.idEmpleado, sIni, sFinEfectiva, transaction)).totales);

    const horasSemana = await fn_getHorasSemanaHorario(recibo.idEmpleado, transaction);
    if (!(horasSemana > 0)) {
        calc.sMotivo = 'SIN_HORARIO';
        return calc;
    }
    calc.horasSemana = horasSemana;

    const oSueldo = await _fn_getConceptoSistema('Sueldo base', transaction);
    const [sueldoRow] = await dbConnection.query(
        `SELECT IFNULL(SUM(monto), 0) AS total FROM nomina_recibo_detalle
         WHERE idNominaRecibo = :idNominaRecibo AND idNominaConcepto = :idConcepto AND bAjusteHoras = 0`,
        { replacements: { idNominaRecibo, idConcepto: oSueldo ? oSueldo.idNominaConcepto : 0 }, type: dbConnection.QueryTypes.SELECT, transaction }
    );
    const sueldo = _fn_redondear(sueldoRow.total);

    if (!(sueldo > 0)) {
        calc.sMotivo = 'SIN_SUELDO';
        return calc;
    }

    calc.diferencia = _fn_redondear(calc.horasTrabajadas - calc.horasEsperadas);
    // Sin redondear antes el valor de la hora, para no acumular centavos.
    calc.monto = _fn_redondear(sueldo * calc.diferencia / horasSemana);
    calc.valorHora = Math.round(sueldo / horasSemana * 10000) / 10000;

    return calc;
};

// Único camino que ESCRIBE el ajuste. Solo actúa en BORRADOR; regresa
// null si el recibo ya no lo está (lo pagado/cancelado no se toca).
const _fn_aplicarAjusteHoras = async(idNominaRecibo, idUserLogON, transaction) => {

    const [recibo] = await dbConnection.query(
        `SELECT estatus, bAjusteHorasManual, idCreateUser FROM nomina_recibos WHERE idNominaRecibo = :idNominaRecibo LIMIT 1`,
        { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    if (!recibo || recibo.estatus !== 'BORRADOR') {
        return null;
    }

    const calc = await _fn_calcularAjusteHoras(idNominaRecibo, transaction);

    // Siempre, aunque esté ajustado a mano: así el recibo enseña el
    // calculado junto al manual.
    await dbConnection.query(
        `UPDATE nomina_recibos
         SET horasTrabajadas = :ht, horasEsperadas = :he, iRetardos = :ir, iFaltas = :ifa, iIncompletas = :iin,
             horasSemanaHorario = :hs, valorHora = :vh, montoAjusteCalculado = :mc, sAjusteHorasMotivo = :mo
         WHERE idNominaRecibo = :idNominaRecibo`,
        {
            replacements: {
                ht: calc.horasTrabajadas, he: calc.horasEsperadas, ir: calc.iRetardos, ifa: calc.iFaltas, iin: calc.iIncompletas,
                hs: calc.horasSemana, vh: calc.valorHora, mc: calc.sMotivo ? null : calc.monto, mo: calc.sMotivo,
                idNominaRecibo
            },
            type: dbConnection.QueryTypes.UPDATE, transaction
        }
    );

    if (!recibo.bAjusteHorasManual) {

        let oConcepto = null;
        if (!calc.sMotivo && calc.monto !== 0) {
            oConcepto = await _fn_getConceptoSistema(calc.monto > 0 ? 'Horas extra' : 'Horas no trabajadas', transaction);
        }

        const lineas = await dbConnection.query(
            `SELECT idNominaReciboDetalle AS id, idNominaConcepto, monto FROM nomina_recibo_detalle
             WHERE idNominaRecibo = :idNominaRecibo AND bAjusteHoras = 1`,
            { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        // Se actualiza en su lugar cuando el concepto no cambia, para no
        // mover el id de la línea en cada lectura del recibo.
        const oMisma = oConcepto ? lineas.find(l => Number(l.idNominaConcepto) === Number(oConcepto.idNominaConcepto)) : null;
        const aBorrar = lineas.filter(l => l !== oMisma).map(l => l.id);

        if (aBorrar.length > 0) {
            await dbConnection.query(
                `DELETE FROM nomina_recibo_detalle WHERE idNominaReciboDetalle IN (:aBorrar)`,
                { replacements: { aBorrar }, type: dbConnection.QueryTypes.DELETE, transaction }
            );
        }

        if (oConcepto) {
            const monto = Math.abs(calc.monto);
            if (oMisma) {
                if (_fn_redondear(oMisma.monto) !== monto) {
                    await dbConnection.query(
                        `UPDATE nomina_recibo_detalle SET monto = :monto, updateDate = :f WHERE idNominaReciboDetalle = :id`,
                        { replacements: { monto, f: moment().format('YYYY-MM-DD HH:mm:ss'), id: oMisma.id }, type: dbConnection.QueryTypes.UPDATE, transaction }
                    );
                }
            } else {
                await dbConnection.query(
                    `INSERT INTO nomina_recibo_detalle (idNominaRecibo, idNominaConcepto, conceptoDesc, tipo, monto, bEsComisiones, bAjusteHoras, createDate, idCreateUser)
                     VALUES (:idNominaRecibo, :idNominaConcepto, :conceptoDesc, :tipo, :monto, 0, 1, :createDate, :idCreateUser)`,
                    {
                        replacements: {
                            idNominaRecibo, idNominaConcepto: oConcepto.idNominaConcepto, conceptoDesc: oConcepto.name, tipo: oConcepto.tipo, monto,
                            createDate: moment().format('YYYY-MM-DD HH:mm:ss'), idCreateUser: idUserLogON || recibo.idCreateUser
                        },
                        type: dbConnection.QueryTypes.INSERT, transaction
                    }
                );
            }
        }
    }

    await _fn_recalcularRecibo(idNominaRecibo, transaction);

    return calc;
};

// --------------------------------------------------------------

// Comisiones desglosadas (analisis/051): una línea del recibo por cada
// `comisiones_track.tipo`. El catálogo de tipos es abierto (008): un
// tipo que no esté aquí sale con su propio nombre en formato legible,
// sin tocar la nómina.
const _aLineasComision = [
    { tipo: 'DESTAJO',         nombre: 'Destajo' },
    { tipo: 'DESTAJO_INTERNO', nombre: 'Destajo taller interno' },
    { tipo: 'VENTA',           nombre: 'Comisiones por venta' },
    { tipo: 'MANUAL',          nombre: 'Comisiones manuales' }
];

const fn_nombreLineaComision = (tipo) => {
    const sTipo = String(tipo || '').trim();
    const oConocido = _aLineasComision.find(l => l.tipo === sTipo.toUpperCase());
    if (oConocido) return oConocido.nombre;

    const sLegible = sTipo.replace(/_/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
    return sLegible ? sLegible.charAt(0).toUpperCase() + sLegible.slice(1) : 'Comisiones';
};

// Orden de salida: los tipos conocidos en el orden de la tabla y
// después los demás por nombre.
const fn_ordenarLineasComision = (lineas) => {
    const fnPos = (tipo) => {
        const i = _aLineasComision.findIndex(l => l.tipo === String(tipo || '').toUpperCase());
        return i >= 0 ? i : _aLineasComision.length;
    };
    return [ ...lineas ].sort((a, b) =>
        (fnPos(a.tipo) - fnPos(b.tipo)) || fn_nombreLineaComision(a.tipo).localeCompare(fn_nombreLineaComision(b.tipo), 'es')
    );
};

const generarNomina = async(req, res = response) => {

    const {
        fechaInicio = null
        , fechaFin = null
        , idsEmpleados = []

        , idUserLogON
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');
    // El rango de fechas es opcional: solo acota qué comisiones
    // pendientes se suman a cada recibo. Sin fechas, se toman todas.
    const sFechaInicio = fechaInicio ? fechaInicio.substring(0, 10) : null;
    const sFechaFin = fechaFin ? fechaFin.substring(0, 10) : null;

    const transaction = await dbConnection.transaction();

    try{

        await dbConnection.query(
            `INSERT INTO nomina (fechaInicio, fechaFin, estatus, createDate, idCreateUser)
             VALUES (:fechaInicio, :fechaFin, 'BORRADOR', :createDate, :idCreateUser)`,
            { replacements: { fechaInicio: sFechaInicio, fechaFin: sFechaFin, createDate: oGetDateNow, idCreateUser: idUserLogON }, type: dbConnection.QueryTypes.INSERT, transaction }
        );

        const [idResult] = await dbConnection.query(`SELECT LAST_INSERT_ID() AS id`, { type: dbConnection.QueryTypes.SELECT, transaction });
        const idNomina = idResult.id;

        // Sin empleados elegidos = todos los activos (comportamiento
        // default, ya avisado en el Front antes de generar). Con
        // empleados elegidos, la corrida se limita a esos.
        const bFiltrarEmpleados = Array.isArray(idsEmpleados) && idsEmpleados.length > 0;

        // Solo empleados vigentes (activo + datos de empleado + puesto de
        // sistema "Empleado"), definición única en helpers/empleadoVigente.
        const empleados = await dbConnection.query(
            `SELECT E.idEmpleado, E.idUser, U.name AS nombre
             FROM empleados AS E
             INNER JOIN users AS U ON U.idUser = E.idUser
             WHERE ${ SQL_EMPLEADO_VIGENTE }
             ${ bFiltrarEmpleados ? 'AND E.idEmpleado IN (:idsEmpleados)' : '' }`,
            { replacements: bFiltrarEmpleados ? { idsEmpleados } : {}, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        // Sin empleados vigentes no hay nada que generar — se avisa
        // aparte para no confundirlo con "ya tienen nómina pendiente".
        if (empleados.length === 0) {
            await transaction.rollback();
            return res.json({
                status: 1,
                message: bFiltrarEmpleados
                    ? 'Ninguno de los empleados elegidos está vigente (usuario activo, con datos de empleado y con el puesto "Empleado").'
                    : 'No hay empleados vigentes: revisa que tengan usuario activo, datos de empleado y el puesto "Empleado" (Empleados → Puestos).'
            });
        }

        // Un empleado nunca puede tener dos nóminas BORRADOR a la vez
        // (evita duplicar). Si el empleado se eligió explícitamente se
        // rechaza toda la operación con su nombre; sin elegir empleados
        // (todos los activos) simplemente se omite de la corrida.
        // Mira el estatus del RECIBO, no el de la corrida (analisis/013):
        // lo que estorba es que la persona tenga un recibo sin cobrar, no
        // que la corrida siga abierta porque otros no han cobrado.
        const pendientesRows = await dbConnection.query(
            `SELECT DISTINCT idEmpleado FROM nomina_recibos WHERE estatus = 'BORRADOR'`,
            { type: dbConnection.QueryTypes.SELECT, transaction }
        );
        const idsConPendiente = new Set(pendientesRows.map(r => r.idEmpleado));

        let empleadosOmitidos = [];
        let empleadosAGenerar = empleados;

        if (bFiltrarEmpleados) {
            const conflicto = empleados.filter(e => idsConPendiente.has(e.idEmpleado));
            if (conflicto.length > 0) {
                await transaction.rollback();
                return res.json({
                    status: 1,
                    message: `Ya tienen una nómina pendiente sin pagar: ${ conflicto.map(e => e.nombre).join(', ') }. Págala o cancélala antes de generar otra.`
                });
            }
        } else {
            empleadosAGenerar = empleados.filter(e => !idsConPendiente.has(e.idEmpleado));
            empleadosOmitidos = empleados.filter(e => idsConPendiente.has(e.idEmpleado));
        }

        if (empleadosAGenerar.length === 0) {
            await transaction.rollback();
            return res.json({
                status: 1,
                message: 'Todos los empleados activos ya tienen una nómina pendiente sin pagar. Págala o cancélala antes de generar otra.'
            });
        }

        for (const emp of empleadosAGenerar) {

            // Las horas (y el ajuste por horas, analisis/019) las escribe
            // _fn_aplicarAjusteHoras al final, ya con el listado base
            // copiado: el sueldo base del recibo es el que da el valor
            // de la hora.
            await dbConnection.query(
                `INSERT INTO nomina_recibos (idNomina, idEmpleado, idUser, nombreEmpleado, createDate, idCreateUser)
                 VALUES (:idNomina, :idEmpleado, :idUser, :nombreEmpleado, :createDate, :idCreateUser)`,
                { replacements: { idNomina, idEmpleado: emp.idEmpleado, idUser: emp.idUser, nombreEmpleado: emp.nombre, createDate: oGetDateNow, idCreateUser: idUserLogON }, type: dbConnection.QueryTypes.INSERT, transaction }
            );

            const [idReciboResult] = await dbConnection.query(`SELECT LAST_INSERT_ID() AS id`, { type: dbConnection.QueryTypes.SELECT, transaction });
            const idNominaRecibo = idReciboResult.id;

            // Copia congelada del listado base — un solo INSERT...SELECT, sin loop de conceptos
            await dbConnection.query(
                `INSERT INTO nomina_recibo_detalle (idNominaRecibo, idNominaConcepto, conceptoDesc, tipo, monto, bEsComisiones, createDate, idCreateUser)
                 SELECT :idNominaRecibo, B.idNominaConcepto, C.name, C.tipo, B.monto, 0, :createDate, :idCreateUser
                 FROM empleado_conceptos_base AS B
                 INNER JOIN nomina_conceptos AS C ON C.idNominaConcepto = B.idNominaConcepto
                 WHERE B.idEmpleado = :idEmpleado`,
                { replacements: { idNominaRecibo, idEmpleado: emp.idEmpleado, createDate: oGetDateNow, idCreateUser: idUserLogON }, type: dbConnection.QueryTypes.INSERT, transaction }
            );

            const [conteoDetalle] = await dbConnection.query(
                `SELECT COUNT(*) AS n FROM nomina_recibo_detalle WHERE idNominaRecibo = :idNominaRecibo`,
                { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.SELECT, transaction }
            );

            if (conteoDetalle.n === 0) {
                await dbConnection.query(
                    `UPDATE nomina_recibos SET bSinListadoBase = 1 WHERE idNominaRecibo = :idNominaRecibo`,
                    { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.UPDATE, transaction }
                );
            }

            // Comisiones pendientes (bitácora analisis/008) — sin fechas
            // se toman TODAS las pendientes del empleado; con fechas,
            // solo las del rango. Una línea por tipo (analisis/051), cada
            // una neta de su tipo: puede quedar negativa aunque las otras
            // no, y no se compensan entre sí. Un tipo que suma 0 no lleva
            // línea. Pagar/cancelar siguen ligando/liberando todos los
            // renglones del rango; el desglose es solo del recibo.
            const comisionesRows = await dbConnection.query(
                `SELECT tipo, IFNULL(SUM(monto), 0) AS total FROM comisiones_track
                 WHERE idUser = :idUser AND estatus = 'PENDIENTE'
                 AND ( :fechaInicio IS NULL OR fecha >= :fechaInicio )
                 AND ( :fechaFin IS NULL OR fecha <= :fechaFin )
                 GROUP BY tipo`,
                { replacements: { idUser: emp.idUser, fechaInicio: sFechaInicio, fechaFin: sFechaFin }, type: dbConnection.QueryTypes.SELECT, transaction }
            );

            for (const c of fn_ordenarLineasComision(comisionesRows)) {

                const montoTipo = Math.round((parseFloat(c.total) || 0) * 100) / 100;
                if (montoTipo === 0) continue;

                await dbConnection.query(
                    `INSERT INTO nomina_recibo_detalle (idNominaRecibo, conceptoDesc, tipo, monto, bEsComisiones, createDate, idCreateUser)
                     VALUES (:idNominaRecibo, :conceptoDesc, 'PERCEPCION', :monto, 1, :createDate, :idCreateUser)`,
                    { replacements: { idNominaRecibo, conceptoDesc: fn_nombreLineaComision(c.tipo), monto: montoTipo, createDate: oGetDateNow, idCreateUser: idUserLogON }, type: dbConnection.QueryTypes.INSERT, transaction }
                );
            }

            // Horas + ajuste por horas; termina con _fn_recalcularRecibo.
            await _fn_aplicarAjusteHoras(idNominaRecibo, idUserLogON, transaction);
        }

        await _fn_recalcularNomina(idNomina, transaction);

        await transaction.commit();

        const sOmitidos = empleadosOmitidos.length > 0
            ? ` (${ empleadosOmitidos.length } omitido(s) por tener una nómina pendiente: ${ empleadosOmitidos.map(e => e.nombre).join(', ') })`
            : '';

        res.json({
            status: 0,
            message: `Nómina generada con ${ empleadosAGenerar.length } empleado(s).${ sOmitidos }`,
            data: { id: idNomina }
        });

    }catch(error){

        await transaction.rollback();

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// Listado por corrida (lote). El detalle por empleado NO viene aquí —
// se carga bajo demanda con getNominaDetalle cuando el usuario expande
// el renglón en el Front, para no traer cientos de recibos que quizá
// nadie va a abrir.
const getNominasList = async(req, res = response) => {

    const {
        estatus = ''
        , idsEmpleados = []
        , pageSize = 10
        , pageIndex = 0
    } = req.body;

    // Filtro opcional por empleados: corridas que incluyan a
    // cualquiera de los elegidos (combobox de búsqueda bajo demanda).
    const bFiltrarEmpleados = Array.isArray(idsEmpleados) && idsEmpleados.length > 0;
    const sJoinEmpleados = bFiltrarEmpleados
        ? `INNER JOIN ( SELECT DISTINCT idNomina FROM nomina_recibos WHERE idEmpleado IN (:idsEmpleados) ) AS RF ON RF.idNomina = N.idNomina`
        : '';

    try{

        const [countRow] = await dbConnection.query(
            `SELECT COUNT(*) AS iRows FROM nomina AS N
             ${ sJoinEmpleados }
             WHERE ( :estatus = '' OR N.estatus = :estatus )`,
            { replacements: { estatus, idsEmpleados }, type: dbConnection.QueryTypes.SELECT }
        );

        const rows = await dbConnection.query(
            `SELECT
                N.idNomina AS id, N.fechaInicio, N.fechaFin, N.estatus,
                DATE_FORMAT(N.fechaInicio, '%d-%m-%Y') AS fechaInicioDesc,
                DATE_FORMAT(N.fechaFin, '%d-%m-%Y') AS fechaFinDesc,
                DATE_FORMAT(N.createDate, '%d-%m-%Y') AS createDateDesc,
                N.totalPercepciones, N.totalDeducciones, N.totalNeto,
                ( SELECT COUNT(*) FROM nomina_recibos WHERE idNomina = N.idNomina ) AS iEmpleados,
                ( SELECT COUNT(*) FROM nomina_recibos WHERE idNomina = N.idNomina AND estatus = 'PAGADA' ) AS iPagados,
                ( SELECT COUNT(*) FROM nomina_recibos WHERE idNomina = N.idNomina AND estatus = 'APROBADA' ) AS iAprobados,
                ( SELECT COUNT(*) FROM nomina_recibos WHERE idNomina = N.idNomina AND estatus = 'CANCELADA' ) AS iCancelados,
                ( SELECT COUNT(*) FROM nomina_recibos WHERE idNomina = N.idNomina AND estatus = 'BORRADOR' ) AS iPendientes
             FROM nomina AS N
             ${ sJoinEmpleados }
             WHERE ( :estatus = '' OR N.estatus = :estatus )
             ORDER BY N.idNomina DESC
             LIMIT :offset, :limit`,
            { replacements: { estatus, idsEmpleados, offset: Number(pageIndex) * Number(pageSize), limit: Number(pageSize) }, type: dbConnection.QueryTypes.SELECT }
        );

        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: { count: countRow.iRows, rows }
        });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

const getNominaDetalle = async(req, res = response) => {

    const { id, idUserLogON } = req.body;

    try{

        const row = await dbConnection.query(
            `SELECT * FROM nomina WHERE idNomina = :id LIMIT 1`,
            { replacements: { id }, type: dbConnection.QueryTypes.SELECT }
        );

        if (row.length === 0) {
            return res.json({ status: 1, message: "La nómina no existe." });
        }

        // Los recibos en BORRADOR tienen horas vivas (analisis/013) y,
        // desde 019, el ajuste por horas: se recalculan antes de listar
        // para que los totales de la corrida no queden viejos.
        const borradores = await dbConnection.query(
            `SELECT idNominaRecibo FROM nomina_recibos WHERE idNomina = :id AND estatus = 'BORRADOR'`,
            { replacements: { id }, type: dbConnection.QueryTypes.SELECT }
        );

        if (borradores.length > 0) {
            const transaction = await dbConnection.transaction();
            try {
                for (const b of borradores) {
                    await _fn_aplicarAjusteHoras(b.idNominaRecibo, idUserLogON, transaction);
                }
                await _fn_recalcularNomina(id, transaction);
                await transaction.commit();
            } catch (errorAjuste) {
                await transaction.rollback();
                throw errorAjuste;
            }
        }

        const nomina = borradores.length > 0
            ? await dbConnection.query(
                `SELECT * FROM nomina WHERE idNomina = :id LIMIT 1`,
                { replacements: { id }, type: dbConnection.QueryTypes.SELECT }
            )
            : row;

        // Aprobación y pago (analisis/054): forma de pago, quién aprobó,
        // quién entregó y quién recibió. bSinSucursal marca los recibos en
        // efectivo cuyo empleado no tiene sucursal: no saldrán en ninguna
        // caja hasta que se le asigne una (o se pasen a transferencia).
        const recibos = await dbConnection.query(
            `SELECT R.idNominaRecibo AS id, R.idEmpleado, R.idUser, R.nombreEmpleado, R.totalPercepciones, R.totalDeducciones, R.neto, R.bSinListadoBase,
                    R.estatus, R.pagadaDate, R.motivoCancelacion, R.iIncompletas, R.sAjusteHorasMotivo,
                    ( R.estatus = 'BORRADOR' ) AS bAprobable,
                    DATE_FORMAT(R.pagadaDate, '%d-%m-%Y') AS pagadaDateDesc,
                    ${ SQL_PAGO_RECIBO }
             FROM nomina_recibos AS R
             LEFT JOIN empleados AS E ON E.idEmpleado = R.idEmpleado
             ${ SQL_JOINS_PAGO_RECIBO }
             WHERE R.idNomina = :id ORDER BY R.nombreEmpleado ASC`,
            { replacements: { id }, type: dbConnection.QueryTypes.SELECT }
        );

        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: { nomina: nomina[0], recibos }
        });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

const getRecibo = async(req, res = response) => {

    const { idNominaRecibo, idUserLogON } = req.body;

    try{

        // BORRADOR: horas vivas (analisis/013) y ajuste por horas
        // (analisis/019) se recalculan y se ESCRIBEN antes de leer, para
        // que cabecera, detalle y totales de la corrida coincidan.
        // PAGADA/CANCELADA se devuelven congelados, sin tocar nada.
        const [estado] = await dbConnection.query(
            `SELECT idNomina, estatus FROM nomina_recibos WHERE idNominaRecibo = :idNominaRecibo LIMIT 1`,
            { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.SELECT }
        );

        if (estado && estado.estatus === 'BORRADOR') {
            const transaction = await dbConnection.transaction();
            try {
                await _fn_aplicarAjusteHoras(idNominaRecibo, idUserLogON, transaction);
                await _fn_recalcularNomina(estado.idNomina, transaction);
                await transaction.commit();
            } catch (errorAjuste) {
                await transaction.rollback();
                throw errorAjuste;
            }
        }

        // El periodo y el puesto son para el encabezado del recibo (y su
        // PDF). `puesto` = puestos activos de la persona (sin el de
        // sistema "Empleado"). Ojo: sale del catálogo vivo, no de la copia
        // congelada — si el empleado cambia de puesto, un recibo viejo
        // mostrará el nuevo. Se acepta porque es un dato de
        // identificación, no un monto (los montos sí están congelados
        // en nomina_recibos/nomina_recibo_detalle).
        const cabecera = await dbConnection.query(
            `SELECT R.*, N.estatus AS estatusNomina,
                    N.fechaInicio, N.fechaFin,
                    DATE_FORMAT(N.fechaInicio, '%d-%m-%Y') AS fechaInicioDesc,
                    DATE_FORMAT(N.fechaFin, '%d-%m-%Y') AS fechaFinDesc,
                    DATE_FORMAT(R.pagadaDate, '%d-%m-%Y') AS pagadaDateDesc,
                    ${ SQL_PAGO_RECIBO },
                    IFNULL( ( SELECT GROUP_CONCAT( R.name ORDER BY R.name SEPARATOR ', ' )
                   FROM rolesconfig AS RC INNER JOIN roles AS R ON R.idRol = RC.idRol
                   WHERE RC.idUser = R_U.idUser AND R.active = 1 AND R.bSistema = 0 ), '' ) AS puesto,
                    E.rfc, E.curp, E.nss,
                    DATE_FORMAT(E.fechaIngreso, '%d-%m-%Y') AS fechaIngresoDesc,
                    S.name AS sucursalNombre, S.description AS sucursalDescripcion, S.address AS sucursalDireccion
             FROM nomina_recibos AS R
             INNER JOIN nomina AS N ON N.idNomina = R.idNomina
             LEFT JOIN empleados AS E ON E.idEmpleado = R.idEmpleado
             LEFT JOIN users AS R_U ON R_U.idUser = R.idUser
             LEFT JOIN sucursales AS S ON S.idSucursal = E.idSucursal
             ${ SQL_JOINS_PAGO_RECIBO }
             WHERE R.idNominaRecibo = :idNominaRecibo LIMIT 1`,
            { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.SELECT }
        );

        if (cabecera.length === 0) {
            return res.json({ status: 1, message: "El recibo no existe." });
        }

        const recibo = cabecera[0];

        // Las horas ya quedaron al día arriba (BORRADOR) o están
        // congeladas (PAGADA). bHorasVivas solo le dice al Front qué aviso
        // mostrar.
        recibo.bHorasVivas = recibo.estatus === 'BORRADOR';
        // Un día incompleto ya no impide pagar (analisis/062): los
        // marcajes no se corrigen a mano, así que ese día simplemente no
        // suma horas. iIncompletas se sigue entregando para el aviso.
        recibo.bAprobable = recibo.estatus === 'BORRADOR';

        // Comentarios de RH de los días del periodo (analisis/062). Se
        // leen vivos —no se congelan con el recibo— y no tocan importes.
        // Sin periodo no hay días que comentar.
        recibo.comentariosAsistencia = ( recibo.fechaInicio && recibo.fechaFin )
            ? await fn_getComentariosAsistencia( recibo.idEmpleado, moment(recibo.fechaInicio).format('YYYY-MM-DD'), moment(recibo.fechaFin).format('YYYY-MM-DD') )
            : [];

        const detalle = await dbConnection.query(
            `SELECT idNominaReciboDetalle AS id, idNominaConcepto, conceptoDesc, tipo, monto, bEsComisiones, bAjusteHoras
             FROM nomina_recibo_detalle WHERE idNominaRecibo = :idNominaRecibo
             ORDER BY bEsComisiones ASC, bAjusteHoras ASC, tipo ASC, conceptoDesc ASC`,
            { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.SELECT }
        );

        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: { recibo, detalle }
        });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// ---- Edición de borrador ----

const insertUpdateReciboDetalle = async(req, res = response) => {

    const {
        id = 0
        , idNominaRecibo
        , idNominaConcepto = null
        , conceptoDesc
        , tipo
        , monto

        , idUserLogON
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');
    const transaction = await dbConnection.transaction();

    try{

        const [recibo] = await dbConnection.query(
            `SELECT idNomina FROM nomina_recibos WHERE idNominaRecibo = :idNominaRecibo LIMIT 1`,
            { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!recibo) {
            await transaction.rollback();
            return res.json({ status: 1, message: "El recibo no existe." });
        }

        const sError = await _fn_validarBorrador(idNominaRecibo, transaction);
        if (sError) {
            await transaction.rollback();
            return res.json({ status: 1, message: sError });
        }

        // Las líneas de comisión (bEsComisiones: una por tipo, analisis/051,
        // o la "Comisiones" de recibos anteriores) son la única excepción
        // al monto siempre positivo (analisis/007) — se detecta por el registro existente,
        // nunca por lo que mande el cliente, para que no se pueda crear
        // una línea nueva en negativo desde este endpoint.
        let bEsLineaComisiones = false;
        let bEsLineaAjusteHoras = false;

        if (id > 0) {
            const [actual] = await dbConnection.query(
                `SELECT bEsComisiones, bAjusteHoras FROM nomina_recibo_detalle WHERE idNominaReciboDetalle = :id AND idNominaRecibo = :idNominaRecibo LIMIT 1`,
                { replacements: { id, idNominaRecibo }, type: dbConnection.QueryTypes.SELECT, transaction }
            );
            if (!actual) {
                await transaction.rollback();
                return res.json({ status: 1, message: "El concepto no existe." });
            }
            bEsLineaComisiones = !!actual.bEsComisiones;
            bEsLineaAjusteHoras = !!actual.bAjusteHoras;
        } else if (idNominaConcepto) {

            // Con ajuste automático vigente, agregar a mano otra línea de
            // horas pagaría dos veces el mismo tiempo (analisis/019).
            const [ajuste] = await dbConnection.query(
                `SELECT R.bAjusteHorasManual, R.sAjusteHorasMotivo
                 FROM nomina_recibos AS R
                 WHERE R.idNominaRecibo = :idNominaRecibo
                 AND EXISTS ( SELECT 1 FROM nomina_conceptos AS C
                              WHERE C.idNominaConcepto = :idNominaConcepto AND C.bSistema = 1
                              AND C.name IN ('Horas extra', 'Horas no trabajadas') )
                 LIMIT 1`,
                { replacements: { idNominaRecibo, idNominaConcepto }, type: dbConnection.QueryTypes.SELECT, transaction }
            );
            if (ajuste && !ajuste.bAjusteHorasManual && !ajuste.sAjusteHorasMotivo) {
                await transaction.rollback();
                return res.json({ status: 1, message: "Este recibo ya calcula las horas en automático: edita la línea automática en vez de agregar otra." });
            }
        }

        if (bEsLineaComisiones ? Number(monto) === 0 : Number(monto) <= 0) {
            await transaction.rollback();
            return res.json({ status: 1, message: bEsLineaComisiones ? "El monto no puede ser cero." : "El monto debe ser mayor a cero." });
        }

        if (id > 0) {
            await dbConnection.query(
                `UPDATE nomina_recibo_detalle
                 SET conceptoDesc = :conceptoDesc, tipo = :tipo, monto = :monto, updateDate = :updateDate
                 WHERE idNominaReciboDetalle = :id`,
                { replacements: { conceptoDesc, tipo, monto, updateDate: oGetDateNow, id }, type: dbConnection.QueryTypes.UPDATE, transaction }
            );

            // Editar la línea automática la deja "ajustada a mano": ya no
            // se recalcula sola hasta que se restablezca.
            if (bEsLineaAjusteHoras) {
                await dbConnection.query(
                    `UPDATE nomina_recibos SET bAjusteHorasManual = 1 WHERE idNominaRecibo = :idNominaRecibo`,
                    { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.UPDATE, transaction }
                );
            }
        } else {
            await dbConnection.query(
                `INSERT INTO nomina_recibo_detalle (idNominaRecibo, idNominaConcepto, conceptoDesc, tipo, monto, bEsComisiones, createDate, idCreateUser)
                 VALUES (:idNominaRecibo, :idNominaConcepto, :conceptoDesc, :tipo, :monto, 0, :createDate, :idCreateUser)`,
                { replacements: { idNominaRecibo, idNominaConcepto, conceptoDesc, tipo, monto, createDate: oGetDateNow, idCreateUser: idUserLogON }, type: dbConnection.QueryTypes.INSERT, transaction }
            );
        }

        // Un cambio al sueldo base mueve el valor de la hora (analisis/019).
        await _fn_aplicarAjusteHoras(idNominaRecibo, idUserLogON, transaction);
        await _fn_recalcularNomina(recibo.idNomina, transaction);

        await transaction.commit();

        res.json({ status: 0, message: "Concepto guardado con éxito." });

    }catch(error){

        await transaction.rollback();

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

const deleteReciboDetalle = async(req, res = response) => {

    const { id, idUserLogON } = req.body;

    const transaction = await dbConnection.transaction();

    try{

        const [detalle] = await dbConnection.query(
            `SELECT idNominaRecibo, bAjusteHoras FROM nomina_recibo_detalle WHERE idNominaReciboDetalle = :id LIMIT 1`,
            { replacements: { id }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!detalle) {
            await transaction.rollback();
            return res.json({ status: 1, message: "El concepto no existe." });
        }

        const [recibo] = await dbConnection.query(
            `SELECT idNomina FROM nomina_recibos WHERE idNominaRecibo = :idNominaRecibo LIMIT 1`,
            { replacements: { idNominaRecibo: detalle.idNominaRecibo }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        const sError = await _fn_validarBorrador(detalle.idNominaRecibo, transaction);
        if (sError) {
            await transaction.rollback();
            return res.json({ status: 1, message: sError });
        }

        await dbConnection.query(
            `DELETE FROM nomina_recibo_detalle WHERE idNominaReciboDetalle = :id`,
            { replacements: { id }, type: dbConnection.QueryTypes.DELETE, transaction }
        );

        // Quitar la línea automática equivale a ajustarla a $0: queda
        // "ajustada a mano" y no se vuelve a crear sola (analisis/019).
        if (detalle.bAjusteHoras) {
            await dbConnection.query(
                `UPDATE nomina_recibos SET bAjusteHorasManual = 1 WHERE idNominaRecibo = :idNominaRecibo`,
                { replacements: { idNominaRecibo: detalle.idNominaRecibo }, type: dbConnection.QueryTypes.UPDATE, transaction }
            );
        }

        await _fn_aplicarAjusteHoras(detalle.idNominaRecibo, idUserLogON, transaction);
        await _fn_recalcularNomina(recibo.idNomina, transaction);

        await transaction.commit();

        res.json({ status: 0, message: "Concepto quitado del recibo." });

    }catch(error){

        await transaction.rollback();

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// "Volver al cálculo" (analisis/019): quita lo ajustado a mano y deja
// que el sistema vuelva a calcular la línea de horas.
const restablecerAjusteHoras = async(req, res = response) => {

    const { idNominaRecibo, idUserLogON } = req.body;

    const transaction = await dbConnection.transaction();

    try{

        const [recibo] = await dbConnection.query(
            `SELECT idNomina FROM nomina_recibos WHERE idNominaRecibo = :idNominaRecibo LIMIT 1`,
            { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!recibo) {
            await transaction.rollback();
            return res.json({ status: 1, message: "El recibo no existe." });
        }

        const sError = await _fn_validarBorrador(idNominaRecibo, transaction);
        if (sError) {
            await transaction.rollback();
            return res.json({ status: 1, message: sError });
        }

        await dbConnection.query(
            `UPDATE nomina_recibos SET bAjusteHorasManual = 0 WHERE idNominaRecibo = :idNominaRecibo`,
            { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.UPDATE, transaction }
        );

        await dbConnection.query(
            `DELETE FROM nomina_recibo_detalle WHERE idNominaRecibo = :idNominaRecibo AND bAjusteHoras = 1`,
            { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.DELETE, transaction }
        );

        await _fn_aplicarAjusteHoras(idNominaRecibo, idUserLogON, transaction);
        await _fn_recalcularNomina(recibo.idNomina, transaction);

        await transaction.commit();

        res.json({ status: 0, message: "El ajuste por horas volvió al cálculo automático." });

    }catch(error){

        await transaction.rollback();

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

const excluirRecibo = async(req, res = response) => {

    const { idNominaRecibo } = req.body;

    const transaction = await dbConnection.transaction();

    try{

        const [recibo] = await dbConnection.query(
            `SELECT idNomina FROM nomina_recibos WHERE idNominaRecibo = :idNominaRecibo LIMIT 1`,
            { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!recibo) {
            await transaction.rollback();
            return res.json({ status: 1, message: "El recibo no existe." });
        }

        // Excluir un recibo YA PAGADO borraria el comprobante de un pago
        // ya entregado — el guard del recibo (no de la corrida) lo impide.
        const sError = await _fn_validarBorrador(idNominaRecibo, transaction);
        if (sError) {
            await transaction.rollback();
            return res.json({ status: 1, message: sError });
        }

        await dbConnection.query(
            `DELETE FROM nomina_recibo_detalle WHERE idNominaRecibo = :idNominaRecibo`,
            { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.DELETE, transaction }
        );

        await dbConnection.query(
            `DELETE FROM nomina_recibos WHERE idNominaRecibo = :idNominaRecibo`,
            { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.DELETE, transaction }
        );

        await _fn_recalcularNomina(recibo.idNomina, transaction);

        await transaction.commit();

        res.json({ status: 0, message: "Empleado excluido de la nómina." });

    }catch(error){

        await transaction.rollback();

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// ---- Pagar / cancelar ----
//
// Desde analisis/013 el pago vive en el RECIBO, no en la corrida. El
// estatus de `nomina` deja de ser fuente de verdad y pasa a deducirse
// siempre de sus recibos: cualquier codigo que necesite saber si algo
// esta pagado debe mirar el recibo.

// Deduce el estatus de la corrida a partir de sus recibos y lo escribe.
// Se llama despues de CADA aprobación, pago o cancelación (analisis/054):
//   BORRADOR  mientras quede algún recibo en borrador;
//   APROBADA  sin borradores pero con alguno aprobado sin pagar;
//   PAGADA    todos los no cancelados están pagados;
//   CANCELADA todos cancelados.
const _fn_recalcularEstatusNomina = async(idNomina, transaction) => {

    const [conteo] = await dbConnection.query(
        `SELECT COUNT(*) AS iTotal,
                SUM(estatus = 'BORRADOR') AS iBorradores,
                SUM(estatus = 'PAGADA') AS iPagados,
                SUM(estatus = 'CANCELADA') AS iCancelados,
                MAX(aprobadaDate) AS aprobadaDate
         FROM nomina_recibos WHERE idNomina = :idNomina`,
        { replacements: { idNomina }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    const iTotal = Number(conteo.iTotal) || 0;
    const iBorradores = Number(conteo.iBorradores) || 0;
    const iPagados = Number(conteo.iPagados) || 0;
    const iCancelados = Number(conteo.iCancelados) || 0;

    let estatus = 'BORRADOR';
    if (iTotal > 0 && iCancelados === iTotal) {
        estatus = 'CANCELADA';
    } else if (iTotal > 0 && iBorradores === 0 && (iPagados + iCancelados) === iTotal) {
        estatus = 'PAGADA';
    } else if (iTotal > 0 && iBorradores === 0) {
        estatus = 'APROBADA';
    }

    if (estatus === 'PAGADA') {

        // La fecha/usuario de la corrida son los del ultimo recibo
        // pagado, para que el comprobante conserve cuando y quien.
        const [ultimo] = await dbConnection.query(
            `SELECT pagadaDate, idPagoUser FROM nomina_recibos
             WHERE idNomina = :idNomina AND estatus = 'PAGADA'
             ORDER BY pagadaDate DESC LIMIT 1`,
            { replacements: { idNomina }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        await dbConnection.query(
            `UPDATE nomina SET estatus = 'PAGADA', aprobadaDate = :a, pagadaDate = :f, idPagoUser = :u,
                    canceladaDate = NULL, idCancelUser = NULL, motivoCancelacion = NULL
             WHERE idNomina = :idNomina`,
            { replacements: { a: conteo.aprobadaDate || null, f: ultimo ? ultimo.pagadaDate : null, u: ultimo ? ultimo.idPagoUser : null, idNomina }, type: dbConnection.QueryTypes.UPDATE, transaction }
        );

    } else if (estatus === 'APROBADA') {

        await dbConnection.query(
            `UPDATE nomina SET estatus = 'APROBADA', aprobadaDate = :a, pagadaDate = NULL, idPagoUser = NULL,
                    canceladaDate = NULL, idCancelUser = NULL, motivoCancelacion = NULL
             WHERE idNomina = :idNomina`,
            { replacements: { a: conteo.aprobadaDate || null, idNomina }, type: dbConnection.QueryTypes.UPDATE, transaction }
        );

    } else if (estatus === 'CANCELADA') {

        const [ultimo] = await dbConnection.query(
            `SELECT canceladaDate, idCancelUser, motivoCancelacion FROM nomina_recibos
             WHERE idNomina = :idNomina AND estatus = 'CANCELADA'
             ORDER BY canceladaDate DESC LIMIT 1`,
            { replacements: { idNomina }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        await dbConnection.query(
            `UPDATE nomina SET estatus = 'CANCELADA', canceladaDate = :f, idCancelUser = :u, motivoCancelacion = :m
             WHERE idNomina = :idNomina`,
            { replacements: { f: ultimo ? ultimo.canceladaDate : null, u: ultimo ? ultimo.idCancelUser : null, m: ultimo ? ultimo.motivoCancelacion : null, idNomina }, type: dbConnection.QueryTypes.UPDATE, transaction }
        );

    } else {

        // BORRADOR: se limpian las marcas de un estado que ya no aplica,
        // para no dejar una fecha de aprobación o de pago en algo abierto.
        await dbConnection.query(
            `UPDATE nomina SET estatus = 'BORRADOR', aprobadaDate = NULL, pagadaDate = NULL, idPagoUser = NULL,
                    canceladaDate = NULL, idCancelUser = NULL, motivoCancelacion = NULL
             WHERE idNomina = :idNomina`,
            { replacements: { idNomina }, type: dbConnection.QueryTypes.UPDATE, transaction }
        );
    }
};

// Aprueba UN recibo (analisis/054; antes "pagar"): congela sus horas con
// el valor de este momento y liga las comisiones y jornadas de ESE
// empleado. No entrega dinero: el pago es otro paso (caja o
// transferencia). Devuelve { ok, message } en vez de responder.
const _fn_aprobarUnRecibo = async(idNominaRecibo, idAutoriza, idUserLogON, transaction) => {

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    const [recibo] = await dbConnection.query(
        `SELECT R.idNominaRecibo, R.idNomina, R.idEmpleado, R.idUser, R.estatus, R.nombreEmpleado,
                N.fechaInicio, N.fechaFin
         FROM nomina_recibos AS R
         INNER JOIN nomina AS N ON N.idNomina = R.idNomina
         WHERE R.idNominaRecibo = :idNominaRecibo LIMIT 1
         FOR UPDATE`,
        { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    if (!recibo) {
        return { ok: false, message: "El recibo no existe." };
    }
    if (recibo.estatus !== 'BORRADOR') {
        return { ok: false, message: `El recibo de ${ recibo.nombreEmpleado } ya no está en borrador.` };
    }

    // 1) Ajuste por horas con el valor FINAL (analisis/019): escribe
    //    horas, valor de la hora y línea de ajuste con lo de este
    //    momento. Al aprobar ya nada de eso se vuelve a tocar.
    //    Va en la MISMA transacción que el ligado de jornadas de abajo —
    //    eso garantiza que recibo y jornadas digan lo mismo.
    //    Un día incompleto no detiene la aprobación (analisis/062).
    const calc = await _fn_aplicarAjusteHoras(idNominaRecibo, idUserLogON, transaction);

    await dbConnection.query(
        `UPDATE nomina_recibos
         SET estatus = 'APROBADA', aprobadaDate = :f, idAprobacionUser = :u, updateDate = :f
         WHERE idNominaRecibo = :idNominaRecibo`,
        { replacements: { f: oGetDateNow, u: idAutoriza, idNominaRecibo }, type: dbConnection.QueryTypes.UPDATE, transaction }
    );

    // 2) Ligar SOLO lo de este empleado.
    await dbConnection.query(
        `UPDATE comisiones_track AS CT
         INNER JOIN nomina_recibos AS R ON R.idUser = CT.idUser AND R.idNominaRecibo = :idNominaRecibo
         INNER JOIN nomina AS N ON N.idNomina = R.idNomina
         SET CT.estatus = 'INCLUIDA_EN_NOMINA', CT.idNomina = R.idNomina
         WHERE CT.estatus = 'PENDIENTE'
         AND ( N.fechaInicio IS NULL OR CT.fecha >= N.fechaInicio )
         AND ( N.fechaFin IS NULL OR CT.fecha <= N.fechaFin )`,
        { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.UPDATE, transaction }
    );

    await dbConnection.query(
        `UPDATE timecard_jornadas AS J
         INNER JOIN nomina_recibos AS R ON R.idEmpleado = J.idEmpleado AND R.idNominaRecibo = :idNominaRecibo
         INNER JOIN nomina AS N ON N.idNomina = R.idNomina
         SET J.estatus = 'INCLUIDA_EN_NOMINA', J.idNomina = R.idNomina
         WHERE J.estatus = 'PENDIENTE'
         AND ( N.fechaInicio IS NULL OR J.fecha >= N.fechaInicio )
         AND ( N.fechaFin IS NULL OR J.fecha <= N.fechaFin )
         AND ( :sFinEfectiva IS NULL OR J.fecha <= :sFinEfectiva )`,
        // Mismo corte de días cerrados que las horas congeladas: lo de
        // hoy en adelante queda PENDIENTE para la siguiente nómina.
        { replacements: { idNominaRecibo, sFinEfectiva: calc.sFechaFinEfectiva }, type: dbConnection.QueryTypes.UPDATE, transaction }
    );

    // 3) Neto en cero o negativo: no hay dinero que entregar.
    const bPagadoSinEntrega = await _fn_resolverNetoSinPago(idNominaRecibo, idAutoriza, oGetDateNow, transaction);

    return { ok: true, idNomina: recibo.idNomina, bPagadoSinEntrega };
};

// PENDIENTE DE DECIDIR por Rubén (analisis/054): un recibo aprobado con
// neto redondeado en cero o negativo no tiene dinero que entregar, así que
// queda PAGADA en el mismo momento, sin caja, sin egreso y sin firmas;
// quien "entregó" es quien aprobó. Alternativa en estudio: no dejar
// aprobarlo hasta que se ajuste. Todo lo de esta regla vive SOLO aquí.
// Regresa true si lo dejó pagado.
const _fn_resolverNetoSinPago = async(idNominaRecibo, idAutoriza, sFecha, transaction) => {

    const [r] = await dbConnection.query(
        `SELECT neto FROM nomina_recibos WHERE idNominaRecibo = :idNominaRecibo LIMIT 1`,
        { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    if (!r || _fn_redondear(r.neto) > 0) {
        return false;
    }

    await dbConnection.query(
        `UPDATE nomina_recibos
         SET estatus = 'PAGADA', pagadaDate = :f, idPagoUser = :u, updateDate = :f
         WHERE idNominaRecibo = :idNominaRecibo AND estatus = 'APROBADA'`,
        { replacements: { f: sFecha, u: idAutoriza, idNominaRecibo }, type: dbConnection.QueryTypes.UPDATE, transaction }
    );

    return true;
};

// Cancela UN recibo aprobado o pagado: libera SUS comisiones y SUS
// jornadas, sin tocar a los demas empleados del lote. Si se pagó en caja,
// desactiva su egreso, salvo que ya haya entrado a un corte de caja
// (analisis/054).
const _fn_cancelarUnRecibo = async(idNominaRecibo, motivo, idUserLogON, transaction) => {

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    const [recibo] = await dbConnection.query(
        `SELECT idNominaRecibo, idNomina, idEmpleado, idUser, estatus, nombreEmpleado, idEgreso
         FROM nomina_recibos WHERE idNominaRecibo = :idNominaRecibo LIMIT 1
         FOR UPDATE`,
        { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    if (!recibo) {
        return { ok: false, message: "El recibo no existe." };
    }
    if (recibo.estatus !== 'APROBADA' && recibo.estatus !== 'PAGADA') {
        return { ok: false, message: `Solo se puede cancelar un recibo aprobado o pagado (${ recibo.nombreEmpleado }).` };
    }

    if (recibo.idEgreso) {

        const [enCorte] = await dbConnection.query(
            // Mismo criterio que el pre-corte (getPreEgresosCorteCaja):
            // un egreso ligado a un corte ya no es de la caja abierta.
            `SELECT CCE.idCorteCaja
             FROM corte_caja_egresos AS CCE
             WHERE CCE.idEgreso = :idEgreso
             LIMIT 1`,
            { replacements: { idEgreso: recibo.idEgreso }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (enCorte) {
            return { ok: false, message: `No se puede cancelar el recibo de ${ recibo.nombreEmpleado }: el pago ya entró al corte de caja #${ enCorte.idCorteCaja }.` };
        }

        // Igual que disabledEgresos (procedimiento del mismo nombre).
        await dbConnection.query(
            `UPDATE egresos SET active = 0 WHERE idEgreso = :idEgreso`,
            { replacements: { idEgreso: recibo.idEgreso }, type: dbConnection.QueryTypes.UPDATE, transaction }
        );
        await dbConnection.query(
            `DELETE FROM sync_up WHERE tabla = 'Egresos' AND idRelation = :idEgreso`,
            { replacements: { idEgreso: recibo.idEgreso }, type: dbConnection.QueryTypes.DELETE, transaction }
        );
    }

    await dbConnection.query(
        `UPDATE comisiones_track SET estatus = 'PENDIENTE', idNomina = NULL
         WHERE idNomina = :idNomina AND idUser = :idUser AND estatus = 'INCLUIDA_EN_NOMINA'`,
        { replacements: { idNomina: recibo.idNomina, idUser: recibo.idUser }, type: dbConnection.QueryTypes.UPDATE, transaction }
    );

    await dbConnection.query(
        `UPDATE timecard_jornadas SET estatus = 'PENDIENTE', idNomina = NULL
         WHERE idNomina = :idNomina AND idEmpleado = :idEmpleado AND estatus = 'INCLUIDA_EN_NOMINA'`,
        { replacements: { idNomina: recibo.idNomina, idEmpleado: recibo.idEmpleado }, type: dbConnection.QueryTypes.UPDATE, transaction }
    );

    await dbConnection.query(
        `UPDATE nomina_recibos
         SET estatus = 'CANCELADA', canceladaDate = :f, idCancelUser = :u, motivoCancelacion = :m, updateDate = :f
         WHERE idNominaRecibo = :idNominaRecibo`,
        { replacements: { f: oGetDateNow, u: idUserLogON, m: motivo, idNominaRecibo }, type: dbConnection.QueryTypes.UPDATE, transaction }
    );

    return { ok: true, idNomina: recibo.idNomina };
};

// Aprueba un solo recibo (analisis/054) con la autorización súper
// especial `nomina_Aprobar`. Si el conectado tiene el permiso aprueba
// directo, sin código (el Front no manda auth_idUser); si no lo tiene,
// alguien que sí lo tenga autoriza con código o rostro (auth_idUser).
// Quien aprueba queda registrado: el que autorizó o, sin él, el conectado.
const aprobarRecibo = async(req, res = response) => {

    const {
        idNominaRecibo
        , auth_idUser

        , idUserLogON
    } = req.body;

    let transaction;

    try{

        const idAprueba = Number(auth_idUser) > 0 ? Number(auth_idUser) : Number(idUserLogON);

        if (!(idAprueba > 0) || !(await fn_tieneAccion(idAprueba, 'nomina_Aprobar'))) {
            return res.json({ status: 1, message: "No tiene permiso para aprobar recibos de nómina." });
        }

        transaction = await dbConnection.transaction();

        const resultado = await _fn_aprobarUnRecibo(idNominaRecibo, idAprueba, idUserLogON, transaction);

        if (!resultado.ok) {
            await transaction.rollback();
            return res.json({ status: 1, message: resultado.message });
        }

        // El ajuste por horas pudo moverse al aprobar: totales de la corrida al día.
        await _fn_recalcularNomina(resultado.idNomina, transaction);
        await _fn_recalcularEstatusNomina(resultado.idNomina, transaction);

        await transaction.commit();

        res.json({
            status: 0,
            message: resultado.bPagadoSinEntrega
                ? "Recibo aprobado. Su neto no es mayor a cero: queda pagado sin entrega de dinero."
                : "Recibo aprobado con éxito.",
            data: { bPagadoSinEntrega: resultado.bPagadoSinEntrega }
        });

    }catch(error){

        if (transaction) await transaction.rollback();

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// Antes pagaba el recibo; desde analisis/054 aprobar y pagar son pasos
// distintos. Se conserva la ruta para que nada viejo pague por aquí.
const pagarRecibo = async(req, res = response) => {
    res.json({ status: 1, message: "El recibo se aprueba (con autorización) y se paga en caja o por transferencia." });
};

const cancelarRecibo = async(req, res = response) => {

    const {
        idNominaRecibo
        , motivo

        , idUserLogON
    } = req.body;

    const transaction = await dbConnection.transaction();

    try{

        if (!motivo || !motivo.trim()) {
            await transaction.rollback();
            return res.json({ status: 1, message: "El motivo es obligatorio." });
        }

        const resultado = await _fn_cancelarUnRecibo(idNominaRecibo, motivo, idUserLogON, transaction);

        if (!resultado.ok) {
            await transaction.rollback();
            return res.json({ status: 1, message: resultado.message });
        }

        await _fn_recalcularEstatusNomina(resultado.idNomina, transaction);

        await transaction.commit();

        res.json({ status: 0, message: "Recibo cancelado con éxito." });

    }catch(error){

        await transaction.rollback();

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// Sin aprobación ni pago en lote (analisis/054): se conserva la ruta,
// pero ya no hace nada.
const pagarNomina = async(req, res = response) => {
    res.json({ status: 1, message: "La nómina se aprueba y se paga recibo por recibo." });
};

// ---- Forma de pago y pago (analisis/054) ----

// Efectivo (1) o Transferencia (6), mientras el recibo no esté pagado.
const cambiarFormaPagoRecibo = async(req, res = response) => {

    const {
        idNominaRecibo
        , idFormaPago

        , idUserLogON
    } = req.body;

    let transaction;

    try{

        const iForma = Number(idFormaPago);
        if (iForma !== FORMA_PAGO_EFECTIVO && iForma !== FORMA_PAGO_TRANSFERENCIA) {
            return res.json({ status: 1, message: "La forma de pago debe ser Efectivo o Transferencia." });
        }

        if (!(await fn_tieneAccion(idUserLogON, 'nomina_Generar'))) {
            return res.json({ status: 1, message: "No tienes permiso para preparar la nómina." });
        }

        transaction = await dbConnection.transaction();

        const [recibo] = await dbConnection.query(
            `SELECT estatus FROM nomina_recibos WHERE idNominaRecibo = :idNominaRecibo LIMIT 1 FOR UPDATE`,
            { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!recibo) {
            await transaction.rollback();
            return res.json({ status: 1, message: "El recibo no existe." });
        }
        if (recibo.estatus !== 'BORRADOR' && recibo.estatus !== 'APROBADA') {
            await transaction.rollback();
            return res.json({ status: 1, message: "La forma de pago solo se cambia mientras el recibo no esté pagado." });
        }

        await dbConnection.query(
            `UPDATE nomina_recibos SET idFormaPago = :iForma, updateDate = :f WHERE idNominaRecibo = :idNominaRecibo`,
            { replacements: { iForma, f: moment().format('YYYY-MM-DD HH:mm:ss'), idNominaRecibo }, type: dbConnection.QueryTypes.UPDATE, transaction }
        );

        await transaction.commit();

        res.json({ status: 0, message: "Forma de pago actualizada." });

    }catch(error){

        if (transaction) await transaction.rollback();

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// Recibos que se pueden pagar en una caja: aprobados, en efectivo, con
// neto mayor a cero y de empleados de la sucursal de esa caja. La lista
// va SIN IMPORTES (Rubén: "el dinero es muy celoso"): ni en la pantalla
// ni en la respuesta. Lo comparten la lista y el neto para pago.
const _SQL_RECIBOS_EN_CAJA = `
    FROM nomina_recibos AS R
    INNER JOIN nomina AS N ON N.idNomina = R.idNomina
    INNER JOIN empleados AS E ON E.idEmpleado = R.idEmpleado
    INNER JOIN cajas AS C ON C.idCaja = :idCaja AND C.active = 1 AND C.idSucursal = E.idSucursal
    WHERE R.estatus = 'APROBADA'
      AND R.idFormaPago = ${ FORMA_PAGO_EFECTIVO }
      AND ROUND(R.neto, 2) > 0`;

const getRecibosPorPagarEnCaja = async(req, res = response) => {

    const {
        idCaja = 0
        , search = ''
        , start = 0
        , limiter = 10

        , idUserLogON
    } = req.body;

    try{

        if (!(await fn_tieneAccion(idUserLogON, 'caja_PagarNomina'))) {
            return res.json({ status: 1, message: "No tienes permiso para pagar nóminas en caja." });
        }

        const oPagina = fn_paginaListado(start, limiter);
        const oNombre = fn_busquedaPalabras('R.nombreEmpleado', search, 'bqNom');
        const { sWhere, oReplacements } = fn_combinarBusquedas([ oNombre ]);
        const oRep = { ...oReplacements, idCaja: Number(idCaja) || 0 };

        const [conteo] = await dbConnection.query(
            `SELECT COUNT(*) AS iRows ${ _SQL_RECIBOS_EN_CAJA } AND ${ sWhere }`,
            { replacements: oRep, type: dbConnection.QueryTypes.SELECT }
        );

        const rows = await dbConnection.query(
            `SELECT R.idNominaRecibo AS id, R.idNomina, R.idUser, R.nombreEmpleado,
                    DATE_FORMAT(N.fechaInicio, '%d-%m-%Y') AS fechaInicioDesc,
                    DATE_FORMAT(N.fechaFin, '%d-%m-%Y') AS fechaFinDesc,
                    DATE_FORMAT(R.aprobadaDate, '%d-%m-%Y') AS aprobadaDateDesc
             ${ _SQL_RECIBOS_EN_CAJA } AND ${ sWhere }
             ORDER BY ${ fn_ordenListado([ oNombre ], 'R.nombreEmpleado ASC, R.idNominaRecibo ASC') }
             LIMIT :start, :limiter`,
            { replacements: { ...oRep, start: oPagina.start, limiter: oPagina.limiter }, type: dbConnection.QueryTypes.SELECT }
        );

        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: { count: Number(conteo.iRows) || 0, rows }
        });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// El neto de UN recibo, al abrir el pago en caja (mismas condiciones y
// permiso que la lista). La pantalla lo enseña solo en el tooltip.
const getNetoReciboParaPago = async(req, res = response) => {

    const {
        idNominaRecibo
        , idCaja = 0

        , idUserLogON
    } = req.body;

    try{

        if (!(await fn_tieneAccion(idUserLogON, 'caja_PagarNomina'))) {
            return res.json({ status: 1, message: "No tienes permiso para pagar nóminas en caja." });
        }

        const [recibo] = await dbConnection.query(
            `SELECT R.idNominaRecibo AS id, R.idUser, R.nombreEmpleado, ROUND(R.neto, 2) AS neto
             ${ _SQL_RECIBOS_EN_CAJA } AND R.idNominaRecibo = :idNominaRecibo
             LIMIT 1`,
            { replacements: { idCaja: Number(idCaja) || 0, idNominaRecibo }, type: dbConnection.QueryTypes.SELECT }
        );

        if (!recibo) {
            return res.json({ status: 1, message: "Este recibo ya no está pendiente de pago en esta caja." });
        }

        recibo.neto = _fn_redondear(recibo.neto);

        res.json({ status: 0, message: "Ejecutado correctamente.", data: recibo });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// Folio del egreso con la misma regla del procedimiento insertEgresos /
// getIDs_BySucursal: un consecutivo por relación ('Egresos') y el folio
// "EG<sucursal>-<n>". El renglón se bloquea para que dos pagos no tomen
// el mismo número.
const _fn_siguienteIdEgreso = async(idSucursal, transaction) => {

    const [actual] = await dbConnection.query(
        `SELECT id FROM ids_BySucursal WHERE relation = 'Egresos' ORDER BY keyx DESC LIMIT 1 FOR UPDATE`,
        { type: dbConnection.QueryTypes.SELECT, transaction }
    );

    const iSiguiente = actual ? Number(actual.id) + 1 : 1;

    await dbConnection.query(
        `DELETE FROM ids_BySucursal WHERE relation = 'Egresos' AND keyx > 1`,
        { type: dbConnection.QueryTypes.DELETE, transaction }
    );
    await dbConnection.query(
        `INSERT INTO ids_BySucursal (idSucursal, relation, id, createDate) VALUES (:idSucursal, 'Egresos', :id, NOW())`,
        { replacements: { idSucursal, id: iSiguiente }, type: dbConnection.QueryTypes.INSERT, transaction }
    );

    return `EG${ idSucursal }-${ iSiguiente }`;
};

// ¿Se puede pagar este recibo con esta forma de pago? Regresa el motivo
// o null.
const _fn_validarPagable = (recibo, iFormaPago) => {
    if (!recibo) return "El recibo no existe.";
    if (recibo.estatus === 'PAGADA') return "Este recibo ya está pagado.";
    if (recibo.estatus === 'BORRADOR') return "Este recibo todavía no está aprobado.";
    if (recibo.estatus !== 'APROBADA') return "Este recibo está cancelado.";
    if (Number(recibo.idFormaPago) !== iFormaPago) {
        return iFormaPago === FORMA_PAGO_EFECTIVO
            ? "Este recibo se paga por transferencia, no en caja."
            : "Este recibo se paga en efectivo, en caja.";
    }
    if (recibo.neto !== undefined && _fn_redondear(recibo.neto) <= 0) return "Este recibo no tiene dinero que entregar.";
    return null;
};

// Pago en caja (analisis/054): firma del empleado (recibe) y del cajero
// (entrega), validadas aquí; genera un egreso en efectivo ligado al
// recibo. Si el cajero cobra su propio recibo, firma una sola vez: el
// Front manda solo `firmaEmpleado` y esa misma persona queda como quien
// entrega (con su permiso caja_PagarNomina).
const pagarReciboEnCaja = async(req, res = response) => {

    const {
        idNominaRecibo
        , idCaja
        , firmaEmpleado = null
        , firmaCajero = null

        , idUserLogON
    } = req.body;

    let transaction;

    try{

        if (!(await fn_tieneAccion(idUserLogON, 'caja_PagarNomina'))) {
            return res.json({ status: 1, message: "No tienes permiso para pagar nóminas en caja." });
        }

        // Revisión previa (sin bloquear) para no gastar firmas de rostro
        // en un recibo que de todos modos no se puede pagar.
        const [previo] = await dbConnection.query(
            `SELECT estatus, idFormaPago, neto FROM nomina_recibos WHERE idNominaRecibo = :idNominaRecibo LIMIT 1`,
            { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.SELECT }
        );
        const sErrorPrevio = _fn_validarPagable(previo, FORMA_PAGO_EFECTIVO);
        if (sErrorPrevio) {
            return res.json({ status: 1, message: sErrorPrevio });
        }

        const oFirmaEmp = await fn_identificarFirma(firmaEmpleado, `Pago de nómina: recibe (recibo #${ idNominaRecibo })`);
        if (!oFirmaEmp.ok) {
            return res.json({ status: 1, message: `Firma de quien recibe: ${ oFirmaEmp.message }` });
        }

        let idCajero = oFirmaEmp.idUser;
        const bUnaFirma = !(firmaCajero && (firmaCajero.authorizationCode || firmaCajero.ticket));
        if (!bUnaFirma) {
            const oFirmaCaj = await fn_identificarFirma(firmaCajero, `Pago de nómina: entrega (recibo #${ idNominaRecibo })`);
            if (!oFirmaCaj.ok) {
                return res.json({ status: 1, message: `Firma de quien entrega: ${ oFirmaCaj.message }` });
            }
            idCajero = oFirmaCaj.idUser;
        }

        transaction = await dbConnection.transaction();

        // 1. Recibo aprobado, en efectivo y con neto > 0, bloqueado para
        //    que no se pague dos veces.
        const [recibo] = await dbConnection.query(
            `SELECT R.idNominaRecibo, R.idNomina, R.idUser, R.nombreEmpleado, R.estatus, R.idFormaPago, R.neto,
                    E.idSucursal
             FROM nomina_recibos AS R
             LEFT JOIN empleados AS E ON E.idEmpleado = R.idEmpleado
             WHERE R.idNominaRecibo = :idNominaRecibo LIMIT 1
             FOR UPDATE`,
            { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        const sError = _fn_validarPagable(recibo, FORMA_PAGO_EFECTIVO);
        if (sError) {
            await transaction.rollback();
            return res.json({ status: 1, message: sError });
        }

        // 2. La firma de quien recibe es la del empleado del recibo.
        if (Number(oFirmaEmp.idUser) !== Number(recibo.idUser)) {
            await transaction.rollback();
            return res.json({ status: 1, message: "La firma no corresponde al empleado del recibo." });
        }

        // 3. Quien entrega tiene caja_PagarNomina (también si es el mismo
        //    empleado cobrando su propio recibo con una sola firma).
        if (!(await fn_tieneAccion(idCajero, 'caja_PagarNomina'))) {
            await transaction.rollback();
            return res.json({
                status: 1,
                message: bUnaFirma
                    ? "Falta la firma de quien entrega (cajero)."
                    : "Quien entrega no tiene permiso para pagar nóminas en caja."
            });
        }

        // 4. La caja existe, está activa y es de la sucursal del empleado.
        const [caja] = await dbConnection.query(
            `SELECT idCaja, idSucursal FROM cajas WHERE idCaja = :idCaja AND active = 1 LIMIT 1`,
            { replacements: { idCaja: Number(idCaja) || 0 }, type: dbConnection.QueryTypes.SELECT, transaction }
        );
        if (!caja) {
            await transaction.rollback();
            return res.json({ status: 1, message: "Selecciona una caja activa." });
        }
        if (!recibo.idSucursal) {
            await transaction.rollback();
            return res.json({ status: 1, message: "El empleado no tiene sucursal asignada: no se puede pagar en caja." });
        }
        if (Number(caja.idSucursal) !== Number(recibo.idSucursal)) {
            await transaction.rollback();
            return res.json({ status: 1, message: "Este recibo se paga en una caja de la sucursal del empleado." });
        }

        // 5. Egreso en efectivo por el neto, en la caja del cajero.
        const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');
        const nNeto = _fn_redondear(recibo.neto);
        const idEgreso = await _fn_siguienteIdEgreso(Number(caja.idSucursal), transaction);

        await dbConnection.query(
            `INSERT INTO egresos (idEgreso, createDate, idCaja, idFormaPago, description, amount, idUser, active)
             VALUES (:idEgreso, :f, :idCaja, :idFormaPago, :description, :amount, :idUser, 1)`,
            {
                replacements: {
                    idEgreso, f: oGetDateNow, idCaja: caja.idCaja, idFormaPago: FORMA_PAGO_EFECTIVO,
                    description: `Pago de nómina #${ recibo.idNomina } — ${ recibo.nombreEmpleado } (recibo #${ recibo.idNominaRecibo })`,
                    amount: nNeto, idUser: idCajero
                },
                type: dbConnection.QueryTypes.INSERT, transaction
            }
        );

        // 6. Recibo pagado: quién entregó, quién recibió y su egreso.
        await dbConnection.query(
            `UPDATE nomina_recibos
             SET estatus = 'PAGADA', pagadaDate = :f, idPagoUser = :idCajero, idRecibioUser = :idRecibio,
                 idEgreso = :idEgreso, updateDate = :f
             WHERE idNominaRecibo = :idNominaRecibo`,
            { replacements: { f: oGetDateNow, idCajero, idRecibio: oFirmaEmp.idUser, idEgreso, idNominaRecibo }, type: dbConnection.QueryTypes.UPDATE, transaction }
        );

        // 7. Estatus de la corrida.
        await _fn_recalcularEstatusNomina(recibo.idNomina, transaction);

        await transaction.commit();

        res.json({ status: 0, message: `Pago registrado. Egreso ${ idEgreso }.`, data: { idEgreso } });

    }catch(error){

        if (transaction) await transaction.rollback();

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// Transferencia (analisis/054): se registra desde nómina con la
// referencia y la firma de conformidad del empleado. Sin egreso.
const pagarReciboTransferencia = async(req, res = response) => {

    const {
        idNominaRecibo
        , referenciaPago = ''
        , firmaEmpleado = null

        , idUserLogON
    } = req.body;

    let transaction;

    try{

        if (!(await fn_tieneAccion(idUserLogON, 'nomina_Pagar'))) {
            return res.json({ status: 1, message: "No tienes permiso para registrar pagos por transferencia." });
        }

        const sReferencia = String(referenciaPago || '').trim();
        if (!sReferencia) {
            return res.json({ status: 1, message: "La referencia de la transferencia es obligatoria." });
        }
        if (sReferencia.length > 100) {
            return res.json({ status: 1, message: "La referencia no puede pasar de 100 caracteres." });
        }

        const [previo] = await dbConnection.query(
            `SELECT estatus, idFormaPago, neto FROM nomina_recibos WHERE idNominaRecibo = :idNominaRecibo LIMIT 1`,
            { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.SELECT }
        );
        const sErrorPrevio = _fn_validarPagable(previo, FORMA_PAGO_TRANSFERENCIA);
        if (sErrorPrevio) {
            return res.json({ status: 1, message: sErrorPrevio });
        }

        const oFirma = await fn_identificarFirma(firmaEmpleado, `Pago de nómina por transferencia (recibo #${ idNominaRecibo })`);
        if (!oFirma.ok) {
            return res.json({ status: 1, message: `Firma del empleado: ${ oFirma.message }` });
        }

        transaction = await dbConnection.transaction();

        const [recibo] = await dbConnection.query(
            `SELECT idNominaRecibo, idNomina, idUser, estatus, idFormaPago, neto
             FROM nomina_recibos WHERE idNominaRecibo = :idNominaRecibo LIMIT 1
             FOR UPDATE`,
            { replacements: { idNominaRecibo }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        const sError = _fn_validarPagable(recibo, FORMA_PAGO_TRANSFERENCIA);
        if (sError) {
            await transaction.rollback();
            return res.json({ status: 1, message: sError });
        }

        if (Number(oFirma.idUser) !== Number(recibo.idUser)) {
            await transaction.rollback();
            return res.json({ status: 1, message: "La firma no corresponde al empleado del recibo." });
        }

        const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

        await dbConnection.query(
            `UPDATE nomina_recibos
             SET estatus = 'PAGADA', pagadaDate = :f, idPagoUser = :u, idRecibioUser = :idRecibio,
                 referenciaPago = :ref, updateDate = :f
             WHERE idNominaRecibo = :idNominaRecibo`,
            { replacements: { f: oGetDateNow, u: idUserLogON, idRecibio: oFirma.idUser, ref: sReferencia, idNominaRecibo }, type: dbConnection.QueryTypes.UPDATE, transaction }
        );

        await _fn_recalcularEstatusNomina(recibo.idNomina, transaction);

        await transaction.commit();

        res.json({ status: 0, message: "Transferencia registrada." });

    }catch(error){

        if (transaction) await transaction.rollback();

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

const cancelarNomina = async(req, res = response) => {

    const {
        id
        , motivo

        , idUserLogON
    } = req.body;

    const transaction = await dbConnection.transaction();

    try{

        if (!motivo || !motivo.trim()) {
            await transaction.rollback();
            return res.json({ status: 1, message: "El motivo es obligatorio." });
        }

        const [nomina] = await dbConnection.query(
            `SELECT estatus FROM nomina WHERE idNomina = :id LIMIT 1`,
            { replacements: { id }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!nomina) {
            await transaction.rollback();
            return res.json({ status: 1, message: "La nómina no existe." });
        }

        // Aprobados y pagados (analisis/054): los dos tienen horas y
        // comisiones ligadas; un pagado en caja además su egreso.
        const pagados = await dbConnection.query(
            `SELECT idNominaRecibo FROM nomina_recibos WHERE idNomina = :id AND estatus IN ('APROBADA', 'PAGADA')`,
            { replacements: { id }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (pagados.length === 0) {
            await transaction.rollback();
            return res.json({ status: 1, message: "Esta nómina no tiene recibos aprobados o pagados que cancelar." });
        }

        for (const p of pagados) {
            const resultado = await _fn_cancelarUnRecibo(p.idNominaRecibo, motivo, idUserLogON, transaction);
            if (!resultado.ok) {
                await transaction.rollback();
                return res.json({ status: 1, message: resultado.message });
            }
        }

        await _fn_recalcularEstatusNomina(id, transaction);

        await transaction.commit();

        res.json({ status: 0, message: `Nómina cancelada con éxito (${ pagados.length } recibo(s)).` });

    }catch(error){

        await transaction.rollback();

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// Eliminación física de una nómina completa (permiso nomina_Eliminar,
// separado y más restringido que Generar). Se permite en BORRADOR
// (nada se pagó ni se ligó comisiones todavía) y en CANCELADA (al
// cancelar ya se liberaron sus comisiones a PENDIENTE, no queda nada
// ligado a ella — no destruye historial real). Una PAGADA nunca se
// borra: es el comprobante permanente de lo que sí se pagó.
const deleteNomina = async(req, res = response) => {

    const { id } = req.body;

    const transaction = await dbConnection.transaction();

    try{

        const [nomina] = await dbConnection.query(
            `SELECT estatus FROM nomina WHERE idNomina = :id LIMIT 1`,
            { replacements: { id }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!nomina) {
            await transaction.rollback();
            return res.json({ status: 1, message: "La nómina no existe." });
        }

        // Basta UN recibo pagado para bloquear (analisis/013): con pago
        // por empleado la corrida puede seguir en BORRADOR y aun asi
        // tener dinero ya entregado que quedaria sin comprobante. Un
        // aprobado también (analisis/054): ya tiene horas y comisiones
        // ligadas a esta nómina.
        const [pagados] = await dbConnection.query(
            `SELECT COUNT(*) AS iPagados FROM nomina_recibos WHERE idNomina = :id AND estatus IN ('APROBADA', 'PAGADA')`,
            { replacements: { id }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (Number(pagados.iPagados) > 0) {
            await transaction.rollback();
            return res.json({
                status: 1,
                message: `No se puede eliminar: ya tiene ${ pagados.iPagados } recibo(s) aprobado(s) o pagado(s). Cancélalos en su lugar.`
            });
        }

        await dbConnection.query(
            `DELETE FROM nomina_recibo_detalle
             WHERE idNominaRecibo IN ( SELECT idNominaRecibo FROM nomina_recibos WHERE idNomina = :id )`,
            { replacements: { id }, type: dbConnection.QueryTypes.DELETE, transaction }
        );

        await dbConnection.query(
            `DELETE FROM nomina_recibos WHERE idNomina = :id`,
            { replacements: { id }, type: dbConnection.QueryTypes.DELETE, transaction }
        );

        await dbConnection.query(
            `DELETE FROM nomina WHERE idNomina = :id`,
            { replacements: { id }, type: dbConnection.QueryTypes.DELETE, transaction }
        );

        await transaction.commit();

        res.json({
            status: 0,
            message: "Nómina eliminada por completo."
        });

    }catch(error){

        await transaction.rollback();

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

const getNominasByEmpleado = async(req, res = response) => {

    const { idEmpleado } = req.body;

    try{

        const rows = await dbConnection.query(
            `SELECT
                N.idNomina AS id, N.fechaInicio, N.fechaFin, N.estatus,
                DATE_FORMAT(N.fechaInicio, '%d-%m-%Y') AS fechaInicioDesc,
                DATE_FORMAT(N.fechaFin, '%d-%m-%Y') AS fechaFinDesc,
                R.idNominaRecibo, R.neto
             FROM nomina_recibos AS R
             INNER JOIN nomina AS N ON N.idNomina = R.idNomina
             WHERE R.idEmpleado = :idEmpleado
             ORDER BY N.fechaInicio DESC`,
            { replacements: { idEmpleado }, type: dbConnection.QueryTypes.SELECT }
        );

        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: rows
        });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

module.exports = {
    generarNomina
    , getNominasList
    , getNominaDetalle
    , getRecibo
    , deleteNomina
    , insertUpdateReciboDetalle
    , deleteReciboDetalle
    , restablecerAjusteHoras
    , excluirRecibo
    , aprobarRecibo
    , pagarRecibo
    , cancelarRecibo
    , pagarNomina
    , cambiarFormaPagoRecibo
    , getRecibosPorPagarEnCaja
    , getNetoReciboParaPago
    , pagarReciboEnCaja
    , pagarReciboTransferencia
    , cancelarNomina
    , getNominasByEmpleado
}
