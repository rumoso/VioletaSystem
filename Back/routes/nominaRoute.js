const { Router }= require('express');
const { check } = require('express-validator');

const { validarCampos } = require('../middlewares/validar-campos');

const {
    generarNomina
    , getNominasList
    , getNominaDetalle
    , getRecibo
    , insertUpdateReciboDetalle
    , deleteReciboDetalle
    , restablecerAjusteHoras
    , excluirRecibo
    , aprobarRecibo
    , pagarRecibo
    , cancelarRecibo
    , pagarNomina
    , cancelarNomina
    , deleteNomina
    , getNominasByEmpleado
    , cambiarFormaPagoRecibo
    , getRecibosPorPagarEnCaja
    , getNetoReciboParaPago
    , pagarReciboEnCaja
    , pagarReciboTransferencia
     } = require('../controllers/nominaController');

const router = Router();

router.post('/generarNomina',[
    check('fechaInicio','La fecha de inicio debe ser una fecha válida').optional({ checkFalsy: true }).isISO8601(),
    check('fechaFin','La fecha final debe ser una fecha válida').optional({ checkFalsy: true }).isISO8601(),
    check('idsEmpleados','Los empleados elegidos deben ser una lista').optional().isArray(),
    validarCampos

], generarNomina );

router.post('/getNominasList',[
    check('idsEmpleados','Los empleados elegidos deben ser una lista').optional().isArray(),
    validarCampos

], getNominasList );

router.post('/getNominaDetalle',[
    check('id','El id es obligatorio').not().isEmpty(),
    validarCampos

], getNominaDetalle );

router.post('/getRecibo',[
    check('idNominaRecibo','El recibo es obligatorio').not().isEmpty(),
    validarCampos

], getRecibo );

router.post('/insertUpdateReciboDetalle',[
    check('idNominaRecibo','El recibo es obligatorio').not().isEmpty(),
    check('conceptoDesc','El concepto es obligatorio').not().isEmpty(),
    check('tipo','El tipo es obligatorio').isIn(['PERCEPCION','DEDUCCION']),
    check('monto','El monto es obligatorio').isFloat(),
    check('auth_idUser','La autorización especial es obligatoria').isInt({ gt: 0 }),
    validarCampos

], insertUpdateReciboDetalle );

router.post('/deleteReciboDetalle',[
    check('id','El id es obligatorio').not().isEmpty(),
    check('auth_idUser','La autorización especial es obligatoria').isInt({ gt: 0 }),
    validarCampos

], deleteReciboDetalle );

router.post('/restablecerAjusteHoras',[
    check('idNominaRecibo','El recibo es obligatorio').not().isEmpty(),
    check('auth_idUser','La autorización especial es obligatoria').isInt({ gt: 0 }),
    validarCampos

], restablecerAjusteHoras );

router.post('/excluirRecibo',[
    check('idNominaRecibo','El recibo es obligatorio').not().isEmpty(),
    validarCampos

], excluirRecibo );

// Aprobar un recibo (analisis/054): permiso nomina_Aprobar. Sin
// auth_idUser (0) aprueba el conectado si tiene el permiso; con él,
// aprueba quien autorizó. El controller valida el permiso.
router.post('/aprobarRecibo',[
    check('idNominaRecibo','El recibo es obligatorio').not().isEmpty(),
    check('auth_idUser','La autorización no es válida').optional().isInt({ min: 0 }),
    validarCampos

], aprobarRecibo );

router.post('/cambiarFormaPagoRecibo',[
    check('idNominaRecibo','El recibo es obligatorio').not().isEmpty(),
    check('idFormaPago','La forma de pago debe ser Efectivo o Transferencia').isIn([1, 6, '1', '6']),
    validarCampos

], cambiarFormaPagoRecibo );

router.post('/getRecibosPorPagarEnCaja',[
    check('idCaja','La caja es obligatoria').isInt({ gt: 0 }),
    validarCampos

], getRecibosPorPagarEnCaja );

router.post('/getNetoReciboParaPago',[
    check('idNominaRecibo','El recibo es obligatorio').not().isEmpty(),
    check('idCaja','La caja es obligatoria').isInt({ gt: 0 }),
    validarCampos

], getNetoReciboParaPago );

router.post('/pagarReciboEnCaja',[
    check('idNominaRecibo','El recibo es obligatorio').not().isEmpty(),
    check('idCaja','La caja es obligatoria').isInt({ gt: 0 }),
    validarCampos

], pagarReciboEnCaja );

router.post('/pagarReciboTransferencia',[
    check('idNominaRecibo','El recibo es obligatorio').not().isEmpty(),
    check('referenciaPago','La referencia de la transferencia es obligatoria').not().isEmpty(),
    validarCampos

], pagarReciboTransferencia );

router.post('/pagarRecibo',[
    check('idNominaRecibo','El recibo es obligatorio').not().isEmpty(),
    validarCampos

], pagarRecibo );

router.post('/cancelarRecibo',[
    check('idNominaRecibo','El recibo es obligatorio').not().isEmpty(),
    check('motivo','El motivo es obligatorio').not().isEmpty(),
    validarCampos

], cancelarRecibo );

router.post('/pagarNomina',[
    check('id','El id es obligatorio').not().isEmpty(),
    validarCampos

], pagarNomina );

router.post('/cancelarNomina',[
    check('id','El id es obligatorio').not().isEmpty(),
    check('motivo','El motivo es obligatorio').not().isEmpty(),
    validarCampos

], cancelarNomina );

router.post('/deleteNomina',[
    check('id','El id es obligatorio').not().isEmpty(),
    validarCampos

], deleteNomina );

router.post('/getNominasByEmpleado',[
    check('idEmpleado','El empleado es obligatorio').not().isEmpty(),
    validarCampos

], getNominasByEmpleado );

module.exports = router;
