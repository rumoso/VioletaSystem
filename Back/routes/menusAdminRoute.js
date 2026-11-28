const { Router } = require('express');

const { validarSesion } = require('../middlewares/validar-sesion')

const {
    getMenusAdmin
    , saveSeccion
    , savePantalla
    , setMenuActivo
   } = require('../controllers/menusAdminController');

// Administración de menús (analisis/048). Todas exigen sesión; el
// controller revisa además que el usuario tenga la pantalla `menusList`
// y valida cada campo con su mensaje (status 1).
const router = Router();

router.post('/getMenusAdmin', [
  validarSesion
], getMenusAdmin);

router.post('/saveSeccion', [
  validarSesion
], saveSeccion);

router.post('/savePantalla', [
  validarSesion
], savePantalla);

router.post('/setMenuActivo', [
  validarSesion
], setMenuActivo);

module.exports = router;
