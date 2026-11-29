const validaCampos = require('../middlewares/validar-campos');
const validaJWT = require('../middlewares/validar-jwt');
const validaRoles = require('../middlewares/validar-roles');
const limpiaTextos = require('../middlewares/limpiar-textos');


module.exports = {
    ...validaCampos,
    ...validaJWT,
    ...validaRoles,
    ...limpiaTextos
}