const { Router } = require('express');

const { validarSesion } = require('../middlewares/validar-sesion');

const {
    getAccionesAsignadas,
    toggleAccionAsignada,
    getMenusAsignados,
    toggleMenuAsignado
} = require('../controllers/permisosController');

// Asignación de permisos de menús y de acciones (analisis/056). Todas
// exigen sesión; la acción que hace falta se revisa en el controller.
const router = Router();

router.post('/getAccionesAsignadas', [ validarSesion ], getAccionesAsignadas);
router.post('/toggleAccionAsignada', [ validarSesion ], toggleAccionAsignada);
router.post('/getMenusAsignados', [ validarSesion ], getMenusAsignados);
router.post('/toggleMenuAsignado', [ validarSesion ], toggleMenuAsignado);

module.exports = router;
