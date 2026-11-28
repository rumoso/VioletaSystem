const { response } = require('express');
const moment = require('moment');

const { dbConnection } = require('../database/config');

// Accesos rápidos del encabezado (analisis/045): se guarda qué pantallas
// del menú visita cada usuario y se le regresan las que más usa.
//
// Tabla `menus_visitas`: un renglón por usuario + pantalla + día, con un
// contador. El usuario es siempre el de la sesión (`req.idUserSesion`).

const I_TOP = 5;            // accesos que se muestran
const I_DIAS_ACTIVIDAD = 2; // últimos días con actividad que cuentan

// Misma regla que getMenuDetailsByPermission y helpers/permisos.fn_tieneMenu:
// por puesto ('R', vía rolesconfig) o directo al usuario ('U').
const _SQL_MENU_PERMITIDO = `
    EXISTS (
        SELECT 1
        FROM menupermisos AS MP
        INNER JOIN rolesconfig AS RC ON RC.idRol = MP.idRelation
        WHERE MP.idMenu = M.idMenu AND MP.typeRelation = 'R' AND MP.active = 1
          AND RC.idUser = :idUser
    )
    OR EXISTS (
        SELECT 1
        FROM menupermisos AS MP
        WHERE MP.idMenu = M.idMenu AND MP.typeRelation = 'U' AND MP.active = 1
          AND MP.idRelation = :idUser
    )`;

// Solo pantallas (no menús padre) activas y con ruta.
const _SQL_MENU_ES_PANTALLA = `
    M.active = 1 AND M.idAplication = 1 AND M.idMenuPadre > 0
    AND TRIM(IFNULL(M.linkList, '')) <> ''`;

// Sin parámetros (?x=1, #x, ;x=1) ni diagonales en los extremos.
const _fn_normalizarRuta = (sRuta) => String(sRuta || '')
    .split(/[?#;]/)[0]
    .replace(/^\/+|\/+$/g, '')
    .trim()
    .substring(0, 1000);

// Top del usuario en sus últimos días CON ACTIVIDAD (no "hoy y ayer":
// quien no entró el fin de semana sigue viendo lo del viernes). Solo
// pantallas que sigue teniendo permitidas y activas.
const _fn_getAccesosRapidos = async (idUser) => {

    const [oDesde] = await dbConnection.query(
        `SELECT MIN(D.fecha) AS fecha
         FROM (
             SELECT DISTINCT DATE_FORMAT(fecha, '%Y-%m-%d') AS fecha
             FROM menus_visitas
             WHERE idUser = :idUser
             ORDER BY fecha DESC
             LIMIT ${ I_DIAS_ACTIVIDAD }
         ) AS D`,
        { replacements: { idUser }, type: dbConnection.QueryTypes.SELECT }
    );

    if (!oDesde || !oDesde.fecha) {
        return [];
    }

    return await dbConnection.query(
        `SELECT M.idMenu, M.name, M.linkList, M.imgDash, M.icon
             , MPadre.icon AS iconSeccion, MPadre.color
             , V.visitas
         FROM (
             SELECT idMenu
                 , CAST(SUM(visitas) AS UNSIGNED) AS visitas
                 , MAX(ultimaVisita) AS ultimaVisita
             FROM menus_visitas
             WHERE idUser = :idUser AND fecha >= :desde
             GROUP BY idMenu
         ) AS V
         INNER JOIN menus AS M ON M.idMenu = V.idMenu
         LEFT JOIN menus AS MPadre ON MPadre.idMenu = M.idMenuPadre
         WHERE ${ _SQL_MENU_ES_PANTALLA }
           AND (${ _SQL_MENU_PERMITIDO })
         ORDER BY V.visitas DESC, V.ultimaVisita DESC, M.idMenu ASC
         LIMIT ${ I_TOP }`,
        { replacements: { idUser, desde: oDesde.fecha }, type: dbConnection.QueryTypes.SELECT }
    );

};

// POST /api/menusVisitas/registrarVisita   Body: { ruta }
// Suma 1 a la visita de hoy del usuario en sesión para la pantalla cuyo
// `menus.linkList` es `ruta`, y regresa sus accesos rápidos ya con esa
// visita. Si la ruta no es de un menú (dashboard, pantallas de detalle) o
// el usuario no la tiene permitida, no guarda nada y aun así regresa los
// accesos: no es un error para quien navega.
// data: [{ idMenu, name, linkList, imgDash, icon, iconSeccion, color, visitas }]
// (`icon` es el de la pantalla; `iconSeccion` y `color`, los de su
// sección — analisis/048. `imgDash` se conserva por compatibilidad.)
const registrarVisita = async (req, res = response) => {

    const idUser = req.idUserSesion;
    const sRuta = _fn_normalizarRuta(req.body.ruta);

    try {

        if (sRuta) {

            // La sesión de MySQL está en +00:00: el día y la hora del
            // negocio se mandan como texto, no con CURDATE()/NOW().
            const oAhora = moment();

            await dbConnection.query(
                `INSERT INTO menus_visitas (idUser, idMenu, fecha, visitas, ultimaVisita)
                 SELECT :idUser, M.idMenu, :fecha, 1, :ahora
                 FROM menus AS M
                 WHERE ${ _SQL_MENU_ES_PANTALLA }
                   AND M.linkList = :ruta
                   AND (${ _SQL_MENU_PERMITIDO })
                 ORDER BY M.idMenu
                 LIMIT 1
                 ON DUPLICATE KEY UPDATE
                     menus_visitas.visitas = menus_visitas.visitas + 1
                     , menus_visitas.ultimaVisita = :ahora`,
                {
                    replacements: {
                        idUser
                        , ruta: sRuta
                        , fecha: oAhora.format('YYYY-MM-DD')
                        , ahora: oAhora.format('YYYY-MM-DD HH:mm:ss')
                    }
                    , type: dbConnection.QueryTypes.INSERT
                }
            );

        }

        const oAccesos = await _fn_getAccesosRapidos(idUser);

        res.json({
            status: 0,
            message: 'Ejecutado correctamente.',
            data: oAccesos
        });

    } catch (error) {

        res.status(500).json({
            status: 2,
            message: 'Sucedió un error inesperado',
            data: error.message
        });

    }

};

module.exports = {
    registrarVisita
};
