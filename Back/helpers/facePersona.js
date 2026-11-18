// ══════════════════════════════════════════════════════════════
// AUTORIZACIÓN Y FOTO DE LA PERSONA DEL FACE ID
// (analisis/042-facial-mejoras-de-agroenvases.md)
//
//   face_consentimiento   la persona autorizó el uso de su rostro
//   face_reference        idConsentUser / consentDate
//   user_foto             foto de perfil del usuario (la que se MUESTRA)
//
// Si todavía no se corre `SQL/face_mejoras_042.sql`, todo funciona como
// antes: registrar no pide autorización y no hay foto de perfil. Mismo
// criterio que fn_esquemaEvidencia: se revisa information_schema y, si
// falta algo, se vuelve a revisar al minuto.
// ══════════════════════════════════════════════════════════════

const { dbConnection } = require('../database/config');

const MS_RECHEQUEO_ESQUEMA = 60 * 1000;

let _oEsquema = { bConsentimiento: false, bColumnasConsent: false, bFoto: false };
let _tUltimoChequeo = 0;

const _fn_completo = () => _oEsquema.bConsentimiento && _oEsquema.bColumnasConsent && _oEsquema.bFoto;

// { bConsentimiento, bColumnasConsent, bFoto }
const fn_esquemaPersona = async () => {

    if (_fn_completo() || Date.now() - _tUltimoChequeo < MS_RECHEQUEO_ESQUEMA) {
        return _oEsquema;
    }

    _tUltimoChequeo = Date.now();

    try {
        const [fila] = await dbConnection.query(
            `SELECT
                ( SELECT COUNT(*) FROM information_schema.TABLES
                  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'face_consentimiento' ) AS bConsentimiento,
                ( SELECT COUNT(*) FROM information_schema.COLUMNS
                  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'face_reference'
                  AND COLUMN_NAME IN ('idConsentUser', 'consentDate') ) AS iColumnas,
                ( SELECT COUNT(*) FROM information_schema.TABLES
                  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'user_foto' ) AS bFoto`,
            { type: dbConnection.QueryTypes.SELECT }
        );
        _oEsquema = {
            bConsentimiento: Number(fila.bConsentimiento) > 0,
            bColumnasConsent: Number(fila.iColumnas) === 2,
            bFoto: Number(fila.bFoto) > 0
        };
    } catch (error) {
        _oEsquema = { bConsentimiento: false, bColumnasConsent: false, bFoto: false };
    }

    return _oEsquema;
};

// Para pruebas: forzar la siguiente revisión.
const fn_reiniciarEsquemaPersona = () => { _tUltimoChequeo = 0; };

// La imagen que se MUESTRA de un usuario: su foto de perfil o, si no
// tiene, la miniatura de su Face ID; si tampoco, null. Solo se pide para
// quien ya se identificó (con comprobante), nunca en la búsqueda 1:N ni
// por id suelto. Nunca tumba el flujo que la llama.
const fn_imgPersona = async (idUser) => {

    try {

        const { bFoto } = await fn_esquemaPersona();

        const [fila] = await dbConnection.query(
            `SELECT ${ bFoto ? 'COALESCE(UF.imgFoto, FR.imgThumb)' : 'FR.imgThumb' } AS img
             FROM users AS U
             ${ bFoto ? 'LEFT JOIN user_foto AS UF ON UF.idUser = U.idUser' : '' }
             LEFT JOIN face_reference AS FR ON FR.tipoPersona = 'USUARIO' AND FR.idPersona = U.idUser
             WHERE U.idUser = :idUser
             LIMIT 1`,
            { replacements: { idUser: Number(idUser) }, type: dbConnection.QueryTypes.SELECT }
        );

        return fila && fila.img ? fila.img : null;

    } catch (error) {
        console.log('No se pudo leer la foto de la persona:', error.message);
        return null;
    }
};

module.exports = {
    fn_esquemaPersona,
    fn_reiniciarEsquemaPersona,
    fn_imgPersona
};
