const { response } = require('express');
const moment = require('moment');

const { dbConnection } = require('../database/config');

const { fn_parsearDescriptor, fn_comparar, fn_umbral } = require('../helpers/faceMatch');
const { fn_propositoValido, fn_emitirComprobante } = require('../helpers/faceTicket');
const { fn_logVerificacion } = require('../helpers/faceBitacora');
const { fn_validarSecuencia, fn_validarVida, fn_descriptorPromedio, fn_revisarCalidad } = require('../helpers/faceLiveness');
const { fn_ipCliente } = require('../helpers/ipCliente');
const { fn_guardarEvidenciaPendiente, fn_esquemaEvidencia } = require('../helpers/faceEvidencia');
const { fn_tieneMenu, fn_tieneAccion } = require('../helpers/permisos');
const { fn_propositoRetoValido, fn_generarReto, fn_consumirReto, fn_registrarFalloLogin } = require('../helpers/faceReto');
const { fn_getConstanteNumero } = require('../helpers/constantesSistema');
const { fn_esquemaPersona, fn_imgPersona } = require('../helpers/facePersona');
const { fn_busquedaPalabras, fn_ordenListado } = require('../helpers/busquedaListado');

// Reconocimiento facial (analisis/004-reconocimiento-facial.md y
// analisis/020-reconocimiento-facial-validado-en-servidor.md).
//
// El navegador captura y calcula el descriptor; la COMPARACIÓN ocurre
// aquí. Antes ocurría en el navegador y el servidor creía el resultado:
// cualquiera podía decir "es el usuario X" sin mostrar un rostro. Si
// coincide, se entrega un comprobante firmado de un solo uso que exigen
// login facial, checador y autorización de acciones.
//
// Los descriptores guardados NUNCA salen del servidor.
//
// Queries directas sobre la instancia compartida `dbConnection` (pool
// propio, se libera sola) — nunca createConexion().

// Nombre de la persona dueña de una referencia, según su tipo.
const _SQL_NOMBRE_PERSONA = `
    CASE WHEN FR.tipoPersona = 'CLIENTE' THEN TRIM(CONCAT(IFNULL(C.name,''),' ',IFNULL(C.lastName,'')))
         ELSE U.name END`;

const _SQL_JOIN_PERSONA = `
    LEFT JOIN customers AS C ON FR.tipoPersona = 'CLIENTE' AND C.idCustomer = FR.idPersona
    LEFT JOIN users AS U ON FR.tipoPersona = 'USUARIO' AND U.idUser = FR.idPersona`;

// Validación común de identificar y verificar.
const _fn_validarPeticionRostro = ({ tipoPersona, proposito }) => {

    if (!tipoPersona) {
        return 'Falta el tipo de persona.';
    }

    if (!fn_propositoValido(proposito)) {
        return 'La operación de la identificación no es válida.';
    }

    return null;

};

const MENSAJE_SIN_VIDA = 'No pudimos confirmar que haya una persona frente a la cámara. Intenta de nuevo.';

// IP real del equipo (analisis/039): normalizada y detrás de proxy si lo hay.
const _fn_ip = (req) => fn_ipCliente(req);

// Prueba de vida (analisis/037): gasta el reto, valida la forma de la
// secuencia y revisa los giros de cabeza y que sea la misma cara. Regresa
//   { error, resultado }              la petición no sirve (reto vencido,
//                                     usado, de otra operación, o captura
//                                     mal formada);
//   { descriptor, vida: { ok, motivo } }  el descriptor promedio de la
//                                     secuencia y si pasó la prueba.
// Quien llama compara el descriptor aunque no haya pasado la prueba, para
// dejar en la bitácora a quién se parecía (posible foto de esa persona).
const _fn_leerCaptura = (idReto, frames, proposito) => {

    const oReto = fn_consumirReto(idReto, proposito);

    if (!oReto.ok) {
        return { error: oReto.error, resultado: 'RETO_INVALIDO' };
    }

    const oSecuencia = fn_validarSecuencia(frames);

    if (!oSecuencia.ok) {
        return { error: oSecuencia.error, resultado: 'CAPTURA_INVALIDA' };
    }

    return {
        descriptor: fn_descriptorPromedio(oSecuencia.descriptores),
        vida: fn_validarVida(oSecuencia, oReto.pasos),
        secuencia: oSecuencia
    };
};

// ── Aviso de actualizar el Face ID (analisis/038) ──
// Si la similitud de una persona viene baja de forma sostenida, el
// resultado le sugiere volver a registrar su rostro. Promedio de la
// actual y hasta 4 éxitos anteriores, contando solo los posteriores a la
// referencia vigente. Nunca tumba la identificación: si falla, no avisa.
// El umbral se lee de la constante FACIAL_AVISO_SIMILITUD (analisis/042).
const SIMILITUD_SUGERIR_ACTUALIZAR = 0.57;
const MIN_MUESTRAS_SUGERIR = 3;
const MAX_EXITOS_ANTERIORES = 4;

const _fn_sugerirActualizarFaceId = async (tipoPersona, idPersona, similitudActual) => {

    try {

        const rows = await dbConnection.query(
            `SELECT L.similitud
             FROM face_verification_log AS L
             INNER JOIN face_reference AS FR
                ON FR.tipoPersona = L.tipoPersonaIdentificada AND FR.idPersona = L.idPersonaIdentificada
             WHERE L.resultado = 'EXITO'
             AND L.tipoPersonaIdentificada = :tipoPersona
             AND L.idPersonaIdentificada = :idPersona
             AND L.similitud IS NOT NULL
             AND L.createDate >= IFNULL(FR.updateDate, FR.createDate)
             ORDER BY L.idFaceVerificationLog DESC
             LIMIT ${ MAX_EXITOS_ANTERIORES }`,
            { replacements: { tipoPersona, idPersona }, type: dbConnection.QueryTypes.SELECT }
        );

        const valores = [Number(similitudActual), ...rows.map((r) => Number(r.similitud))];

        if (valores.length < MIN_MUESTRAS_SUGERIR) {
            return false;
        }

        const promedio = valores.reduce((s, v) => s + v, 0) / valores.length;

        const nAviso = await fn_getConstanteNumero('FACIAL_AVISO_SIMILITUD', SIMILITUD_SUGERIR_ACTUALIZAR, 0, 1);

        return promedio < nAviso;

    } catch (error) {
        return false;
    }

};

// Imagen que se muestra de quien se identificó (analisis/042): solo
// usuarios; los clientes no llevan foto de perfil.
const _fn_imgPersonaIdentificada = (persona) => persona.tipoPersona === 'USUARIO'
    ? fn_imgPersona(persona.idPersona)
    : Promise.resolve(null);

// ── Pedir reto (analisis/037) ──
// Público como identificar/verificar: login y checador no tienen sesión.
const pedirReto = async(req, res = response) => {

    const { proposito = '' } = req.body;

    if (!fn_propositoRetoValido(proposito)) {
        return res.json({ status: 1, message: 'La operación no es válida.' });
    }

    try {

        res.json({ status: 0, message: 'Reto generado.', data: fn_generarReto(proposito, _fn_ip(req)) });

    } catch (error) {

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// ── Identificar (1:N) ──
// Busca entre todas las referencias del tipo de persona. Con UNA
// coincidencia entrega su comprobante. Con varias NO entrega ninguno:
// regresa los candidatos (sin descriptores) para que el operador elija y
// se verifique 1:1 con una captura nueva.
const identificarRostro = async(req, res = response) => {

    const {
        tipoPersona = '',
        idReto = '',
        frames,
        imgEvidencia = null,
        proposito = '',
        referencia = '',
        idUserLogON = 0
    } = req.body;

    const sError = _fn_validarPeticionRostro({ tipoPersona, proposito });

    if (sError) {
        return res.json({ status: 1, message: sError });
    }

    const oCaptura = _fn_leerCaptura(idReto, frames, proposito);

    if (oCaptura.error) {
        return res.json({ status: 1, message: oCaptura.error, data: { resultado: oCaptura.resultado } });
    }

    const descriptor = oCaptura.descriptor;

    try {

        const rows = await dbConnection.query(
            `SELECT FR.tipoPersona, FR.idPersona, FR.descriptor, ${ _SQL_NOMBRE_PERSONA } AS nombrePersona
             FROM face_reference AS FR
             ${ _SQL_JOIN_PERSONA }
             WHERE FR.tipoPersona = :tipoPersona`,
            { replacements: { tipoPersona }, type: dbConnection.QueryTypes.SELECT }
        );

        const candidatos = [];

        const umbral = await fn_umbral();

        for (const r of rows) {

            const refDescriptor = fn_parsearDescriptor(r.descriptor);

            if (!refDescriptor) {
                continue;
            }

            const oCmp = fn_comparar(descriptor, refDescriptor, umbral);

            // La plantilla guardada reenviada: se rechaza la petición
            // completa, no solo ese candidato.
            if (oCmp.bPlantilla) {

                await fn_logVerificacion({
                    ip: _fn_ip(req),
                    modo: 'IDENTIFICAR', resultado: 'FALLO', similitud: oCmp.similitud,
                    referencia: `${ referencia } (captura rechazada: idéntica a la referencia guardada)`,
                    idCreateUser: idUserLogON
                });

                return res.json({ status: 1, message: 'La captura del rostro no es válida. Intenta de nuevo.' });
            }

            if (oCmp.bCoincide) {
                candidatos.push({
                    tipoPersona: r.tipoPersona,
                    idPersona: Number(r.idPersona),
                    nombrePersona: r.nombrePersona || '',
                    similitud: oCmp.similitud,
                    _distancia: oCmp.distancia
                });
            }
        }

        candidatos.sort((a, b) => a._distancia - b._distancia);
        candidatos.forEach((c) => { delete c._distancia; });

        // Sin prueba de vida no hay comprobante, aunque la cara coincida.
        // En la bitácora queda a quién se parecía: posible foto de esa
        // persona.
        if (!oCaptura.vida.ok) {

            const oParecido = candidatos[0] || null;

            await fn_logVerificacion({
                ip: _fn_ip(req),
                modo: 'IDENTIFICAR',
                imgEvidencia,
                resultado: 'SIN_VIDA',
                tipoPersonaIdentificada: oParecido ? oParecido.tipoPersona : null,
                idPersonaIdentificada: oParecido ? oParecido.idPersona : null,
                similitud: oParecido ? oParecido.similitud : 0,
                referencia: `${ referencia } (prueba de vida: ${ oCaptura.vida.motivo })`,
                idCreateUser: idUserLogON
            });

            if (proposito === 'LOGIN') {
                fn_registrarFalloLogin(_fn_ip(req));
            }

            return res.json({ status: 1, message: MENSAJE_SIN_VIDA, data: { resultado: 'SIN_VIDA' } });
        }

        if (candidatos.length === 0) {

            await fn_logVerificacion({
                ip: _fn_ip(req),
                modo: 'IDENTIFICAR', resultado: 'FALLO', similitud: 0, referencia, idCreateUser: idUserLogON
            });

            if (proposito === 'LOGIN') {
                fn_registrarFalloLogin(_fn_ip(req));
            }

            return res.json({ status: 0, message: 'No se encontró coincidencia.', data: { resultado: 'SIN_COINCIDENCIA' } });
        }

        // Sin similitud (analisis/042): al operador no le sirve y ayuda a
        // afinar una foto contra el sistema. La bitácora la sigue guardando.
        if (candidatos.length > 1) {
            return res.json({
                status: 0,
                message: 'Hay varias coincidencias posibles.',
                data: {
                    resultado: 'VARIOS',
                    candidatos: candidatos.map((c) => ({ tipoPersona: c.tipoPersona, idPersona: c.idPersona, nombrePersona: c.nombrePersona }))
                }
            });
        }

        const persona = candidatos[0];

        const ticket = fn_emitirComprobante({ ...persona, proposito, modo: 'IDENTIFICAR', referencia, ip: _fn_ip(req) });

        // Checador: la miniatura espera al marcaje (analisis/039).
        if (proposito === 'TIMECARD') {
            fn_guardarEvidenciaPendiente(ticket, imgEvidencia);
        }

        persona.sugerirActualizarFaceId = await _fn_sugerirActualizarFaceId(persona.tipoPersona, persona.idPersona, persona.similitud);
        persona.imgPersona = await _fn_imgPersonaIdentificada(persona);

        res.json({ status: 0, message: 'Rostro identificado.', data: { resultado: 'UNICO', persona, ticket } });

    } catch (error) {

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// ── Verificar (1:1) ──
// Compara contra UNA persona. También es el segundo paso cuando la
// identificación dio varios candidatos y el operador eligió uno.
const verificarRostro = async(req, res = response) => {

    const {
        tipoPersona = '',
        idPersona = 0,
        idReto = '',
        frames,
        imgEvidencia = null,
        proposito = '',
        referencia = '',
        idUserLogON = 0
    } = req.body;

    const sError = _fn_validarPeticionRostro({ tipoPersona, proposito });

    if (sError) {
        return res.json({ status: 1, message: sError });
    }

    const oCaptura = _fn_leerCaptura(idReto, frames, proposito);

    if (oCaptura.error) {
        return res.json({ status: 1, message: oCaptura.error, data: { resultado: oCaptura.resultado } });
    }

    const descriptor = oCaptura.descriptor;

    try {

        const [r] = await dbConnection.query(
            `SELECT FR.tipoPersona, FR.idPersona, FR.descriptor, ${ _SQL_NOMBRE_PERSONA } AS nombrePersona
             FROM face_reference AS FR
             ${ _SQL_JOIN_PERSONA }
             WHERE FR.tipoPersona = :tipoPersona AND FR.idPersona = :idPersona
             LIMIT 1`,
            { replacements: { tipoPersona, idPersona }, type: dbConnection.QueryTypes.SELECT }
        );

        const refDescriptor = r ? fn_parsearDescriptor(r.descriptor) : null;

        if (!refDescriptor) {
            return res.json({ status: 1, message: 'Esta persona no tiene un rostro registrado.', data: { resultado: 'SIN_REFERENCIA' } });
        }

        const oCmp = fn_comparar(descriptor, refDescriptor, await fn_umbral());

        if (oCmp.bPlantilla) {

            await fn_logVerificacion({
                ip: _fn_ip(req),
                modo: 'VERIFICAR', tipoPersonaEsperada: tipoPersona, idPersonaEsperada: idPersona,
                resultado: 'FALLO', similitud: oCmp.similitud,
                referencia: `${ referencia } (captura rechazada: idéntica a la referencia guardada)`,
                idCreateUser: idUserLogON
            });

            return res.json({ status: 1, message: 'La captura del rostro no es válida. Intenta de nuevo.' });
        }

        if (!oCaptura.vida.ok) {

            await fn_logVerificacion({
                ip: _fn_ip(req),
                modo: 'VERIFICAR', tipoPersonaEsperada: tipoPersona, idPersonaEsperada: idPersona,
                imgEvidencia,
                resultado: 'SIN_VIDA', similitud: oCmp.similitud,
                referencia: `${ referencia } (prueba de vida: ${ oCaptura.vida.motivo })`,
                idCreateUser: idUserLogON
            });

            if (proposito === 'LOGIN') {
                fn_registrarFalloLogin(_fn_ip(req));
            }

            return res.json({ status: 1, message: MENSAJE_SIN_VIDA, data: { resultado: 'SIN_VIDA' } });
        }

        if (!oCmp.bCoincide) {

            await fn_logVerificacion({
                ip: _fn_ip(req),
                modo: 'VERIFICAR', tipoPersonaEsperada: tipoPersona, idPersonaEsperada: idPersona,
                resultado: 'FALLO', similitud: oCmp.similitud, referencia, idCreateUser: idUserLogON
            });

            if (proposito === 'LOGIN') {
                fn_registrarFalloLogin(_fn_ip(req));
            }

            return res.json({
                status: 0,
                message: 'No coincide.',
                data: { resultado: 'NO_COINCIDE', similitud: oCmp.similitud, nombrePersona: r.nombrePersona || '' }
            });
        }

        const persona = {
            tipoPersona: r.tipoPersona,
            idPersona: Number(r.idPersona),
            nombrePersona: r.nombrePersona || '',
            similitud: oCmp.similitud
        };

        const ticket = fn_emitirComprobante({ ...persona, proposito, modo: 'VERIFICAR', referencia, ip: _fn_ip(req) });

        if (proposito === 'TIMECARD') {
            fn_guardarEvidenciaPendiente(ticket, imgEvidencia);
        }

        persona.sugerirActualizarFaceId = await _fn_sugerirActualizarFaceId(persona.tipoPersona, persona.idPersona, persona.similitud);
        persona.imgPersona = await _fn_imgPersonaIdentificada(persona);

        res.json({ status: 0, message: 'Rostro verificado.', data: { resultado: 'COINCIDE', persona, ticket } });

    } catch (error) {

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// ── Autorización de la persona (analisis/042) ──
// El rostro es un dato biométrico: registrar un Face ID exige que la
// persona haya autorizado el uso de su rostro. Se guarda aparte del rostro
// (face_consentimiento). Sin el script del 042 no se exige.
const MENSAJE_SIN_AUTORIZACION = 'Primero marca que la persona autorizó el uso de su rostro.';

const TIPOS_PERSONA = ['USUARIO', 'CLIENTE'];

const _fn_personaExiste = async (tipoPersona, idPersona) => {

    const [fila] = await dbConnection.query(
        tipoPersona === 'CLIENTE'
            ? `SELECT idCustomer AS id FROM customers WHERE idCustomer = :idPersona LIMIT 1`
            : `SELECT idUser AS id FROM users WHERE idUser = :idPersona LIMIT 1`,
        { replacements: { idPersona }, type: dbConnection.QueryTypes.SELECT }
    );

    return !!fila;
};

// Autorización guardada de la persona, o null. Fechas como texto: la
// conexión está en +00:00 y el Back en America/Mazatlan.
const _fn_leerConsentimiento = async (tipoPersona, idPersona) => {

    const [fila] = await dbConnection.query(
        `SELECT C.bAutorizado, C.idUpdateUser, UA.name AS por,
                DATE_FORMAT( C.updateDate, '%Y-%m-%d %H:%i:%s' ) AS sUpdateDate,
                DATE_FORMAT( C.updateDate, '%d-%m-%Y %h:%i %p' ) AS fecha
         FROM face_consentimiento AS C
         LEFT JOIN users AS UA ON UA.idUser = C.idUpdateUser
         WHERE C.tipoPersona = :tipoPersona AND C.idPersona = :idPersona
         LIMIT 1`,
        { replacements: { tipoPersona, idPersona }, type: dbConnection.QueryTypes.SELECT }
    );

    return fila || null;
};

// Exige sesión (validarSesion en la ruta): antes era público y cualquiera
// podía poner su propio rostro en la referencia de otra persona.
const saveFaceReference = async(req, res = response) => {

    const {
        tipoPersona,
        idPersona,
        idReto = '',
        frames,
        imgThumb = null
    } = req.body;

    // Si falla la prueba de vida, la miniatura del registro es la evidencia.
    const imgEvidencia = imgThumb;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    // Autorización antes de gastar el reto (analisis/042).
    let oEsquema;
    let oConsentimiento = null;

    try {

        oEsquema = await fn_esquemaPersona();

        if (oEsquema.bConsentimiento) {

            oConsentimiento = await _fn_leerConsentimiento(tipoPersona, idPersona);

            if (!oConsentimiento || Number(oConsentimiento.bAutorizado) !== 1) {
                return res.json({ status: 1, message: MENSAJE_SIN_AUTORIZACION, data: { resultado: 'SIN_AUTORIZACION' } });
            }
        }

    } catch (error) {

        return res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }

    // Enrolar también exige prueba de vida (analisis/037): si no, se
    // podría registrar la foto de alguien como su referencia. Se guarda el
    // promedio de la secuencia.
    const oCaptura = _fn_leerCaptura(idReto, frames, 'ENROLAR');

    if (oCaptura.error) {
        return res.json({ status: 1, message: oCaptura.error, data: { resultado: oCaptura.resultado } });
    }

    if (!oCaptura.vida.ok) {

        await fn_logVerificacion({
            ip: _fn_ip(req),
            modo: 'VERIFICAR', tipoPersonaEsperada: tipoPersona, idPersonaEsperada: idPersona,
            imgEvidencia,
                resultado: 'SIN_VIDA', similitud: null,
            referencia: `Registro de Face ID (prueba de vida: ${ oCaptura.vida.motivo })`,
            idCreateUser: req.idUserSesion
        });

        return res.json({ status: 1, message: MENSAJE_SIN_VIDA, data: { resultado: 'SIN_VIDA' } });
    }

    // analisis/060 (de RH): un registro de mala calidad empeora todas las
    // identificaciones de esa persona. Se exigen tomas y calidad mínimas;
    // el Face ID anterior, si hay, se queda como estaba.
    try {

        const nTomasMin = await fn_getConstanteNumero('FACIAL_TOMAS_REGISTRO', 5, 3, 12);
        const nTomas = oCaptura.secuencia.descriptores.length;

        if (nTomas < nTomasMin) {
            return res.json({
                status: 1,
                message: `Se necesitan ${ nTomasMin } tomas del rostro; hubo ${ nTomas }. Intenta de nuevo con más calma.`,
                data: { resultado: 'CALIDAD_BAJA' }
            });
        }

        const oCalidad = fn_revisarCalidad(oCaptura.secuencia, await fn_getConstanteNumero('FACIAL_CALIDAD_MINIMA', 0.6, 0.3, 0.99));

        if (!oCalidad.ok) {
            return res.json({ status: 1, message: oCalidad.motivo, data: { resultado: 'CALIDAD_BAJA', calidad: oCalidad.calidad } });
        }

    } catch (error) {

        return res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }

    const descriptor = oCaptura.descriptor;

    // Con qué autorización se registró ESTE rostro.
    const bCopiarConsent = !!oConsentimiento && oEsquema.bColumnasConsent;

    try{

        await dbConnection.query(
            `INSERT INTO face_reference (createDate, updateDate, tipoPersona, idPersona, descriptor, imgThumb, idCreateUser${ bCopiarConsent ? ', idConsentUser, consentDate' : '' })
             VALUES (:createDate, :updateDate, :tipoPersona, :idPersona, :descriptor, :imgThumb, :idCreateUser${ bCopiarConsent ? ', :idConsentUser, :consentDate' : '' })
             ON DUPLICATE KEY UPDATE
                updateDate = :updateDate,
                descriptor = :descriptor,
                imgThumb = :imgThumb${ bCopiarConsent ? `,
                idConsentUser = :idConsentUser,
                consentDate = :consentDate` : '' }`,
            {
                replacements: {
                    createDate: oGetDateNow,
                    updateDate: oGetDateNow,
                    tipoPersona,
                    idPersona,
                    descriptor: JSON.stringify(descriptor),
                    imgThumb,
                    idCreateUser: req.idUserSesion,
                    idConsentUser: bCopiarConsent ? oConsentimiento.idUpdateUser : null,
                    consentDate: bCopiarConsent ? oConsentimiento.sUpdateDate : null
                },
                type: dbConnection.QueryTypes.INSERT
            }
        );

        // Alta / actualización en la Bitácora Facial (analisis/042).
        await fn_logVerificacion({
            ip: _fn_ip(req),
            modo: 'VERIFICAR', tipoPersonaEsperada: tipoPersona, idPersonaEsperada: idPersona,
            resultado: 'REGISTRADO', similitud: null,
            referencia: 'Face ID registrado',
            idCreateUser: req.idUserSesion
        });

        res.json({
            status: 0,
            message: "Rostro de referencia guardado con éxito."
        });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// Siempre regresa un objeto (analisis/042):
//   referencia                 el rostro registrado (sin descriptor) o null
//   bConsentimientoDisponible  false si aún no se corre el script del 042
//   consentimiento             { bAutorizado, por, fecha } o null
const getFaceReference = async(req, res = response) => {

    const {
        tipoPersona,
        idPersona
    } = req.body;

    try{

        const oEsquema = await fn_esquemaPersona();

        const row = await dbConnection.query(
            `SELECT FR.idFaceReference, FR.tipoPersona, FR.idPersona, FR.imgThumb, FR.updateDate
                ${ oEsquema.bColumnasConsent
                    ? `, FR.idConsentUser, UC.name AS consentPor, DATE_FORMAT( FR.consentDate, '%d-%m-%Y %h:%i %p' ) AS consentFecha`
                    : '' }
             FROM face_reference AS FR
             ${ oEsquema.bColumnasConsent ? 'LEFT JOIN users AS UC ON UC.idUser = FR.idConsentUser' : '' }
             WHERE FR.tipoPersona = :tipoPersona AND FR.idPersona = :idPersona
             LIMIT 1`,
            { replacements: { tipoPersona, idPersona }, type: dbConnection.QueryTypes.SELECT }
        );

        let referencia = null;

        if (row.length > 0) {

            const r = row[0];

            referencia = {
                idFaceReference: r.idFaceReference,
                tipoPersona: r.tipoPersona,
                idPersona: r.idPersona,
                imgThumb: r.imgThumb,
                updateDate: r.updateDate,
                // Con qué autorización se registró; null en los rostros de
                // antes del 042 (siguen funcionando, la ficha lo señala).
                autorizacionRegistro: r.idConsentUser
                    ? { por: r.consentPor || '', fecha: r.consentFecha || '' }
                    : null
            };
        }

        let consentimiento = null;

        if (oEsquema.bConsentimiento) {

            const c = await _fn_leerConsentimiento(tipoPersona, idPersona);

            consentimiento = c
                ? { bAutorizado: Number(c.bAutorizado) === 1, por: c.por || '', fecha: c.fecha || '' }
                : null;
        }

        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: {
                referencia,
                bConsentimientoDisponible: oEsquema.bConsentimiento,
                consentimiento
            }
        });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// Marcar o retirar la autorización (analisis/042). Con un Face ID
// registrado no se puede retirar: primero se quita el rostro.
const saveFaceConsentimiento = async(req, res = response) => {

    const {
        tipoPersona = '',
        idPersona = 0
    } = req.body;

    const bAutorizado = [true, 1, '1', 'true'].includes(req.body.bAutorizado);

    if (!TIPOS_PERSONA.includes(tipoPersona)) {
        return res.json({ status: 1, message: 'El tipo de persona no es válido.' });
    }

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    try{

        const oEsquema = await fn_esquemaPersona();

        if (!oEsquema.bConsentimiento) {
            return res.json({ status: 1, message: 'La autorización todavía no está disponible: falta actualizar la base de datos.' });
        }

        if (!await _fn_personaExiste(tipoPersona, idPersona)) {
            return res.json({ status: 1, message: 'La persona no existe.' });
        }

        if (!bAutorizado) {

            const [fr] = await dbConnection.query(
                `SELECT 1 AS x FROM face_reference WHERE tipoPersona = :tipoPersona AND idPersona = :idPersona LIMIT 1`,
                { replacements: { tipoPersona, idPersona }, type: dbConnection.QueryTypes.SELECT }
            );

            if (fr) {
                return res.json({ status: 1, message: 'Tiene un Face ID registrado: para retirar la autorización, primero quita su Face ID.' });
            }
        }

        await dbConnection.query(
            `INSERT INTO face_consentimiento (tipoPersona, idPersona, bAutorizado, updateDate, idUpdateUser)
             VALUES (:tipoPersona, :idPersona, :bAutorizado, :updateDate, :idUpdateUser)
             ON DUPLICATE KEY UPDATE
                bAutorizado = :bAutorizado,
                updateDate = :updateDate,
                idUpdateUser = :idUpdateUser`,
            {
                replacements: {
                    tipoPersona,
                    idPersona,
                    bAutorizado: bAutorizado ? 1 : 0,
                    updateDate: oGetDateNow,
                    idUpdateUser: req.idUserSesion
                },
                type: dbConnection.QueryTypes.INSERT
            }
        );

        const c = await _fn_leerConsentimiento(tipoPersona, idPersona);

        res.json({
            status: 0,
            message: bAutorizado ? 'Autorización guardada.' : 'Autorización retirada.',
            data: {
                consentimiento: c
                    ? { bAutorizado: Number(c.bAutorizado) === 1, por: c.por || '', fecha: c.fecha || '' }
                    : null
            }
        });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// Quitar el rostro no borra la autorización ni sus renglones de bitácora.
// Si había rostro, queda un renglón BORRADO (analisis/042).
const deleteFaceReference = async(req, res = response) => {

    const {
        tipoPersona,
        idPersona
    } = req.body;

    try{

        const [fr] = await dbConnection.query(
            `SELECT idFaceReference FROM face_reference WHERE tipoPersona = :tipoPersona AND idPersona = :idPersona LIMIT 1`,
            { replacements: { tipoPersona, idPersona }, type: dbConnection.QueryTypes.SELECT }
        );

        await dbConnection.query(
            `DELETE FROM face_reference WHERE tipoPersona = :tipoPersona AND idPersona = :idPersona`,
            { replacements: { tipoPersona, idPersona }, type: dbConnection.QueryTypes.DELETE }
        );

        if (fr) {
            await fn_logVerificacion({
                ip: _fn_ip(req),
                modo: 'VERIFICAR', tipoPersonaEsperada: tipoPersona, idPersonaEsperada: idPersona,
                resultado: 'BORRADO', similitud: null,
                referencia: 'Face ID quitado',
                idCreateUser: req.idUserSesion
            });
        }

        res.json({
            status: 0,
            message: "Rostro de referencia eliminado."
        });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// ── Foto de perfil del usuario (analisis/042) ──
// La que se muestra en el checador y en "Identificamos a…". Distinta de la
// miniatura del Face ID. Llega ya recortada y reducida del navegador.
// Editarla pide la misma acción que editar el usuario.
const ACCION_EDITAR_USUARIO = 'users_CrearModificar';
const RE_FOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_FOTO = 450 * 1024;   // caracteres del data URL (~450 KB en base64)

const MENSAJE_FOTO_NO_DISPONIBLE = 'La foto de perfil todavía no está disponible: falta actualizar la base de datos.';

const getUserFoto = async(req, res = response) => {

    const { idUser = 0 } = req.body;

    try{

        const { bFoto } = await fn_esquemaPersona();

        let imgFoto = null;

        if (bFoto) {
            const [f] = await dbConnection.query(
                `SELECT imgFoto FROM user_foto WHERE idUser = :idUser LIMIT 1`,
                { replacements: { idUser: Number(idUser) }, type: dbConnection.QueryTypes.SELECT }
            );
            imgFoto = f ? f.imgFoto : null;
        }

        res.json({ status: 0, message: "Ejecutado correctamente.", data: { imgFoto } });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

const saveUserFoto = async(req, res = response) => {

    const idUser = Number(req.body.idUser);
    const imgFoto = typeof req.body.imgFoto === 'string' ? req.body.imgFoto : '';

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    try{

        if (!await fn_tieneAccion(req.idUserSesion, ACCION_EDITAR_USUARIO)) {
            return res.json({ status: 1, message: 'No tienes permiso para modificar usuarios.' });
        }

        if (imgFoto.length > MAX_FOTO) {
            return res.json({ status: 1, message: 'La foto es demasiado grande (máximo 450 KB).' });
        }

        if (!RE_FOTO.test(imgFoto)) {
            return res.json({ status: 1, message: 'La foto no es una imagen válida (JPG, PNG o WebP).' });
        }

        const { bFoto } = await fn_esquemaPersona();

        if (!bFoto) {
            return res.json({ status: 1, message: MENSAJE_FOTO_NO_DISPONIBLE });
        }

        if (!await _fn_personaExiste('USUARIO', idUser)) {
            return res.json({ status: 1, message: 'El usuario no existe.' });
        }

        await dbConnection.query(
            `INSERT INTO user_foto (idUser, imgFoto, updateDate, idUpdateUser)
             VALUES (:idUser, :imgFoto, :updateDate, :idUpdateUser)
             ON DUPLICATE KEY UPDATE imgFoto = :imgFoto, updateDate = :updateDate, idUpdateUser = :idUpdateUser`,
            {
                replacements: { idUser, imgFoto, updateDate: oGetDateNow, idUpdateUser: req.idUserSesion },
                type: dbConnection.QueryTypes.INSERT
            }
        );

        res.json({ status: 0, message: "Foto de perfil guardada con éxito." });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

const deleteUserFoto = async(req, res = response) => {

    const idUser = Number(req.body.idUser);

    try{

        if (!await fn_tieneAccion(req.idUserSesion, ACCION_EDITAR_USUARIO)) {
            return res.json({ status: 1, message: 'No tienes permiso para modificar usuarios.' });
        }

        const { bFoto } = await fn_esquemaPersona();

        if (!bFoto) {
            return res.json({ status: 1, message: MENSAJE_FOTO_NO_DISPONIBLE });
        }

        await dbConnection.query(
            `DELETE FROM user_foto WHERE idUser = :idUser`,
            { replacements: { idUser }, type: dbConnection.QueryTypes.DELETE }
        );

        res.json({ status: 0, message: "Foto de perfil eliminada." });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// (getFaceReferences se eliminó en el análisis 020: era público y
// entregaba los descriptores guardados de todas las personas. Con eso
// cualquiera podía reenviar el descriptor de otro usuario a loginByFace.
// La identificación 1:N ahora ocurre en identificarRostro.)

const logFaceVerification = async(req, res = response) => {

    const {
        modo,
        tipoPersonaEsperada = null,
        idPersonaEsperada = null,
        tipoPersonaIdentificada = null,
        idPersonaIdentificada = null,
        resultado,
        similitud = null,
        referencia = null,

        idUserLogON = 0
    } = req.body;

    // Los éxitos los escribe el servidor al gastar el comprobante. Desde
    // el navegador solo se registra lo que el servidor no puede ver:
    // cámara no disponible, identificación descartada por el operador,
    // candidatos cancelados o autorización manual.
    // REGISTRADO / BORRADO (analisis/042) también los escribe solo el servidor.
    if (['EXITO', 'REGISTRADO', 'BORRADO'].includes(String(resultado).toUpperCase())) {
        return res.json({ status: 1, message: 'Resultado no permitido.' });
    }

    const idLog = await fn_logVerificacion({
        ip: _fn_ip(req),
        modo,
        tipoPersonaEsperada,
        idPersonaEsperada,
        tipoPersonaIdentificada,
        idPersonaIdentificada,
        resultado,
        similitud,
        referencia,
        idCreateUser: idUserLogON
    });

    res.json(idLog
        ? { status: 0, message: "Registrado." }
        : { status: 2, message: "Sucedió un error inesperado" });
};

// ── Consulta de la bitácora (analisis/039) ──
// Exige sesión y el menú de la Bitácora Facial: muestra fotos de personas.
const MENU_BITACORA_FACIAL = 'facialLog';

const _fn_puedeVerBitacora = (req) => fn_tieneMenu(req.idUserSesion, MENU_BITACORA_FACIAL);

// Nombre de la persona esperada / identificada, según su tipo.
const _SQL_PERSONA_ESPERADA = `CASE L.tipoPersonaEsperada
                    WHEN 'CLIENTE' THEN CONCAT(IFNULL(CE.name,''),' ',IFNULL(CE.lastName,''))
                    WHEN 'USUARIO' THEN UE.name
                    ELSE NULL END`;

const _SQL_PERSONA_IDENTIFICADA = `CASE L.tipoPersonaIdentificada
                    WHEN 'CLIENTE' THEN CONCAT(IFNULL(CI.name,''),' ',IFNULL(CI.lastName,''))
                    WHEN 'USUARIO' THEN UI.name
                    ELSE NULL END`;

const _SQL_JOINS_BITACORA = `
             LEFT JOIN customers AS CE ON L.tipoPersonaEsperada = 'CLIENTE' AND CE.idCustomer = L.idPersonaEsperada
             LEFT JOIN users AS UE ON L.tipoPersonaEsperada = 'USUARIO' AND UE.idUser = L.idPersonaEsperada
             LEFT JOIN customers AS CI ON L.tipoPersonaIdentificada = 'CLIENTE' AND CI.idCustomer = L.idPersonaIdentificada
             LEFT JOIN users AS UI ON L.tipoPersonaIdentificada = 'USUARIO' AND UI.idUser = L.idPersonaIdentificada`;

// analisis/061: la persona se busca por palabras sobre el nombre esperado
// y el identificado juntos (cuenta la coincidencia en cualquiera).
const _SQL_PERSONA_BUSQUEDA = `CONCAT_WS( ' ', ${ _SQL_PERSONA_ESPERADA }, ${ _SQL_PERSONA_IDENTIFICADA } )`;

const _fn_filtrosBitacora = ( sWherePersona ) => `
             WHERE ( :modo = '' OR L.modo = :modo )
             AND ( :resultado = '' OR L.resultado = :resultado )
             AND ( :startDate IS NULL OR L.createDate >= :startDate )
             AND ( :endDate IS NULL OR L.createDate < DATE_ADD(:endDate, INTERVAL 1 DAY) )
             AND ${ sWherePersona }`;

const getFaceVerificationLogTrack = async(req, res = response) => {

    const {
        modo = ''
        , resultado = ''
        , startDate = ''
        , endDate = ''
        , persona = ''

        , limiter = 10
        , start = 0
    } = req.body;

    try{

        if (!await _fn_puedeVerBitacora(req)) {
            return res.json({ status: 1, message: 'No tienes acceso a la Bitácora Facial.' });
        }

        // Sin fecha se manda NULL, no '': MySQL en modo estricto marca
        // "Incorrect DATE value: ''" aunque esa parte del OR no aplique.
        const sStart = startDate ? startDate.substring(0, 10) : null;
        const sEnd = endDate ? endDate.substring(0, 10) : null;
        const oPersona = fn_busquedaPalabras( _SQL_PERSONA_BUSQUEDA, persona, 'bqPer' );
        const sFiltros = _fn_filtrosBitacora( oPersona.sWhere );

        const replacements = {
            modo, resultado, startDate: sStart, endDate: sEnd,
            ...oPersona.oReplacements,
            start: Number(start), limiter: Number(limiter)
        };

        // Sin el script del 039 no hay columna `ip` ni tabla de evidencia.
        const bEsquema = await fn_esquemaEvidencia();

        const [countRow] = await dbConnection.query(
            `SELECT COUNT(*) AS iRows
             FROM face_verification_log AS L
             ${ _SQL_JOINS_BITACORA }
             ${ sFiltros }`,
            { replacements, type: dbConnection.QueryTypes.SELECT }
        );

        const rows = await dbConnection.query(
            `SELECT
                L.idFaceVerificationLog,
                L.createDate,
                DATE_FORMAT( L.createDate, '%d-%m-%Y %h:%i %p' ) AS createDateDesc,
                L.modo,
                L.tipoPersonaEsperada,
                L.idPersonaEsperada,
                ${ _SQL_PERSONA_ESPERADA } AS personaEsperadaDesc,
                L.tipoPersonaIdentificada,
                L.idPersonaIdentificada,
                ${ _SQL_PERSONA_IDENTIFICADA } AS personaIdentificadaDesc,
                L.resultado,
                L.similitud,
                L.referencia,
                ${ bEsquema ? 'L.ip' : 'NULL' } AS ip,
                ${ bEsquema ? 'EXISTS ( SELECT 1 FROM face_verification_evidencia AS E WHERE E.idFaceVerificationLog = L.idFaceVerificationLog )' : '0' } AS bEvidencia,
                UC.name AS createUserDesc
             FROM face_verification_log AS L
             ${ _SQL_JOINS_BITACORA }
             LEFT JOIN users AS UC ON UC.idUser = L.idCreateUser
             ${ sFiltros }
             ORDER BY ${ fn_ordenListado( [ oPersona ], 'L.createDate DESC, L.idFaceVerificationLog DESC' ) }
             LIMIT :start, :limiter`,
            { replacements, type: dbConnection.QueryTypes.SELECT }
        );

        rows.forEach((r) => { r.bEvidencia = Number(r.bEvidencia) === 1; });

        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: {
                count: countRow.iRows,
                rows
            }
        });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// Miniatura de evidencia de un renglón, junto con la foto del Face ID de
// la persona (identificada, o la esperada si no se identificó a nadie)
// para compararlas.
const getFaceEvidencia = async(req, res = response) => {

    const { idFaceVerificationLog = 0 } = req.body;

    try{

        if (!await _fn_puedeVerBitacora(req)) {
            return res.json({ status: 1, message: 'No tienes acceso a la Bitácora Facial.' });
        }

        if (!await fn_esquemaEvidencia()) {
            return res.json({ status: 1, message: 'Este renglón no tiene evidencia.' });
        }

        const [fila] = await dbConnection.query(
            `SELECT
                E.imgEvidencia,
                DATE_FORMAT( E.createDate, '%d-%m-%Y %h:%i %p' ) AS createDateDesc,
                L.resultado,
                L.similitud,
                L.referencia,
                L.ip,
                COALESCE( ${ _SQL_PERSONA_IDENTIFICADA }, ${ _SQL_PERSONA_ESPERADA } ) AS personaDesc,
                FR.imgThumb AS imgReferencia
             FROM face_verification_evidencia AS E
             INNER JOIN face_verification_log AS L ON L.idFaceVerificationLog = E.idFaceVerificationLog
             ${ _SQL_JOINS_BITACORA }
             LEFT JOIN face_reference AS FR
                ON FR.tipoPersona = COALESCE(L.tipoPersonaIdentificada, L.tipoPersonaEsperada)
               AND FR.idPersona = COALESCE(L.idPersonaIdentificada, L.idPersonaEsperada)
             WHERE E.idFaceVerificationLog = :idFaceVerificationLog`,
            { replacements: { idFaceVerificationLog: Number(idFaceVerificationLog) }, type: dbConnection.QueryTypes.SELECT }
        );

        if (!fila) {
            return res.json({ status: 1, message: 'Este renglón no tiene evidencia (o ya venció).' });
        }

        res.json({ status: 0, message: "Ejecutado correctamente.", data: fila });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

const getCameraPreference = async(req, res = response) => {

    const {
        idUser
    } = req.body;

    try{

        const row = await dbConnection.query(
            `SELECT idUser, deviceId, label FROM face_camera_preference WHERE idUser = :idUser LIMIT 1`,
            { replacements: { idUser }, type: dbConnection.QueryTypes.SELECT }
        );

        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: row.length > 0 ? row[0] : null
        });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

const saveCameraPreference = async(req, res = response) => {

    const {
        idUser,
        deviceId,
        label = null
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    try{

        await dbConnection.query(
            `INSERT INTO face_camera_preference (idUser, deviceId, label, updateDate)
             VALUES (:idUser, :deviceId, :label, :updateDate)
             ON DUPLICATE KEY UPDATE deviceId = :deviceId, label = :label, updateDate = :updateDate`,
            { replacements: { idUser, deviceId, label, updateDate: oGetDateNow }, type: dbConnection.QueryTypes.INSERT }
        );

        res.json({
            status: 0,
            message: "Cámara preferida guardada."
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
    saveFaceReference
    , getFaceReference
    , deleteFaceReference
    , logFaceVerification
    , getFaceVerificationLogTrack
    , getCameraPreference
    , saveCameraPreference
    , identificarRostro
    , verificarRostro
    , pedirReto
    , getFaceEvidencia
    , saveFaceConsentimiento
    , getUserFoto
    , saveUserFoto
    , deleteUserFoto
}
