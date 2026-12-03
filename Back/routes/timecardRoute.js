const { Router } = require('express');
const { check } = require('express-validator');

const { validarCampos } = require('../middlewares/validar-campos');
const { validarSesion } = require('../middlewares/validar-sesion');

const {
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
     } = require('../controllers/timecardController');

const router = Router();

// --- Checador (público — se usa desde el login, sin sesión) ---

router.post('/getEstadoTimecard', [
    check('ticket', 'Falta la identificación facial').not().isEmpty(),
    validarCampos
], getEstadoTimecard);

router.post('/insertMarcaje', [
    check('ticket', 'Falta la identificación facial').not().isEmpty(),
    check('tipo', 'El tipo de marcaje es obligatorio').not().isEmpty(),
    validarCampos
], insertMarcaje);

// --- Captura/corrección manual: RETIRADA (analisis/062) ---
// Responde que no se puede, sin tocar la base.

router.post('/insertMarcajeManual', insertMarcajeManual);

// --- Comentarios de RH (analisis/062): solo altas ---

router.post('/insertComentarioAsistencia', [
    validarSesion,
    check('idEmpleado', 'El empleado es obligatorio').isInt({ gt: 0 }),
    check('fecha', 'La fecha es obligatoria').not().isEmpty(),
    check('comentario', 'El comentario es obligatorio').not().isEmpty(),
    validarCampos
], insertComentarioAsistencia);

// --- Reporte de asistencia (analisis/062) ---

router.post('/getReporteAsistencia', [
    validarSesion,
    check('startDate', 'La fecha de inicio es obligatoria').not().isEmpty(),
    check('endDate', 'La fecha final es obligatoria').not().isEmpty(),
    validarCampos
], getReporteAsistencia);

// --- Consulta ---

router.post('/getAsistenciaList', [
    check('idEmpleado', 'El empleado es obligatorio').not().isEmpty(),
    check('startDate', 'La fecha de inicio es obligatoria').not().isEmpty(),
    check('endDate', 'La fecha final es obligatoria').not().isEmpty(),
    validarCampos
], getAsistenciaList);

router.post('/getAsistenciaSemanal', [
    check('startDate', 'La fecha de inicio es obligatoria').not().isEmpty(),
    check('endDate', 'La fecha final es obligatoria').not().isEmpty(),
    validarCampos
], getAsistenciaSemanal);

// --- Horarios ---

router.post('/getHorarioSucursal', [
    check('idSucursal', 'La sucursal es obligatoria').not().isEmpty(),
    validarCampos
], getHorarioSucursal);

router.post('/guardarHorarioSucursal', [
    check('idSucursal', 'La sucursal es obligatoria').not().isEmpty(),
    check('dias', 'Los días deben ser una lista').isArray(),
    validarCampos
], guardarHorarioSucursal);

router.post('/getHorarioEmpleado', [
    check('idEmpleado', 'El empleado es obligatorio').not().isEmpty(),
    validarCampos
], getHorarioEmpleado);

router.post('/guardarHorarioEmpleado', [
    check('idEmpleado', 'El empleado es obligatorio').not().isEmpty(),
    check('dias', 'Los días deben ser una lista').isArray(),
    validarCampos
], guardarHorarioEmpleado);

module.exports = router;
