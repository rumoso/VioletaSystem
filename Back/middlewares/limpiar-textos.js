// Textos sin espacios sobrantes (analisis/049).
//
// Antes de llegar a cualquier controlador, todo texto de `req.body` y
// `req.query` queda sin espacios al inicio/fin ni dobles entre palabras
// (regla y exclusiones en helpers/limpiarTexto.js). Así ninguna pantalla
// —ni las nuevas— guarda o busca con espacios de más.
//
// Se registra global en models/server.js después de express.json(). Las
// rutas con archivos (multer) arman el body después: ahí se vuelve a poner
// después del upload.
const { fn_limpiarObjeto } = require('../helpers/limpiarTexto');

const limpiarTextos = ( req, res, next ) => {

    if( req.body && typeof req.body === 'object' ) fn_limpiarObjeto( req.body );

    if( req.query && typeof req.query === 'object' ) fn_limpiarObjeto( req.query );

    next();
};

module.exports = { limpiarTextos };
