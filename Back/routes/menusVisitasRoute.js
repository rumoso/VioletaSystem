const { Router } = require('express');

const { validarSesion } = require('../middlewares/validar-sesion')

const {
    registrarVisita
   } = require('../controllers/menusVisitasController');

// Accesos rápidos del encabezado (analisis/045). Solo exige sesión: son
// datos del propio usuario, tomado del token y no del body.
const router = Router();

router.post('/registrarVisita', [
  validarSesion
], registrarVisita);

module.exports = router;
