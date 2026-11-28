const { response } = require('express');
const moment = require('moment');

const { dbConnection } = require('../database/config');
const { fn_tieneMenu } = require('../helpers/permisos');

//////////////////////////////////////////////////////////////////////////////////////////////////
// Administración de menús (analisis/048-colores-e-iconos-de-menus.md).
//
// Secciones (menús padre, `idMenuPadre = 0`) y pantallas de la tabla
// `menus`, solo de la aplicación de Violeta (`idAplication = 1`). Todas
// las rutas exigen sesión (validarSesion) y que el usuario tenga la
// pantalla `menusList`, revisado aquí.
//
// Reglas:
//   * Nunca se borra nada: secciones y pantallas solo se desactivan
//     (hay permisos, accesos rápidos e historial que apuntan a ellas).
//   * Dar de alta una pantalla NO la asigna a nadie: no toca
//     `menupermisos`. Desactivarla conserva sus permisos.
//   * La ruta de una pantalla es obligatoria y no se repite entre
//     pantallas activas.
//   * La pantalla `menusList` no se desactiva, no cambia de sección ni
//     de ruta, y su sección no se desactiva (para no perder el acceso).
//
// Queries directas sobre `dbConnection` — nunca createConexion(), sin SPs.
//////////////////////////////////////////////////////////////////////////////////////////////////

const LINK_MENUS = 'menusList';
const ID_APLICACION = 1;

const MAX_NOMBRE = 150;
const MAX_DESCRIPCION = 1000;
const MAX_RUTA = 1000;
const MAX_ICONO = 60;
const MAX_LUGAR = 9999;

const RX_COLOR = /^#[0-9A-Fa-f]{6}$/;
const RX_ICONO = /^[a-z0-9_]+$/;
const RX_RUTA = /^[A-Za-z0-9_\-\/]+$/;

const _fn_errorInesperado = (res, error) => res.json({
    status: 2,
    message: 'Sucedió un error inesperado',
    data: error.message
});

const _fn_sinPermiso = (res) => res.json({ status: 1, message: 'No tienes permiso para administrar los menús.' });

const _fn_texto = (v) => (v === null || v === undefined ? '' : String(v)).trim();

// Sin diagonales en los extremos, igual que en menusVisitasController.
const _fn_normalizarRuta = (v) => _fn_texto(v).replace(/^\/+|\/+$/g, '');

// Valida los campos comunes de sección y pantalla. Regresa el mensaje del
// primer error o '' si todo está bien; deja los valores normalizados en `o`.
const _fn_validarComunes = (body, o) => {

    o.name = _fn_texto(body.name);
    o.description = _fn_texto(body.description);
    o.icon = _fn_texto(body.icon);
    o.lugar = Number(body.lugar);

    if (!o.name) {
        return 'El nombre es obligatorio.';
    }
    if (o.name.length > MAX_NOMBRE) {
        return `El nombre no puede pasar de ${ MAX_NOMBRE } caracteres.`;
    }
    if (o.description.length > MAX_DESCRIPCION) {
        return `La descripción no puede pasar de ${ MAX_DESCRIPCION } caracteres.`;
    }
    if (o.icon && (o.icon.length > MAX_ICONO || !RX_ICONO.test(o.icon))) {
        return 'El ícono no es válido: escógelo de la lista.';
    }
    if (body.lugar === '' || body.lugar === null || body.lugar === undefined
        || !Number.isInteger(o.lugar) || o.lugar < 0 || o.lugar > MAX_LUGAR) {
        return `El orden debe ser un número entero entre 0 y ${ MAX_LUGAR }.`;
    }

    o.description = o.description || null;
    o.icon = o.icon || null;

    return '';
};

const _fn_getMenu = async (idMenu) => {
    const [oMenu] = await dbConnection.query(
        `SELECT idMenu, idMenuPadre, name, linkList, active
         FROM menus
         WHERE idMenu = :idMenu AND idAplication = :idAplicacion`,
        { replacements: { idMenu: Number(idMenu) || 0, idAplicacion: ID_APLICACION }, type: dbConnection.QueryTypes.SELECT }
    );
    return oMenu || null;
};

// ¿Otra pantalla ACTIVA ya usa esa ruta?
const _fn_rutaOcupada = async (sRuta, idMenu) => {
    const [oOtra] = await dbConnection.query(
        `SELECT idMenu, name
         FROM menus
         WHERE idAplication = :idAplicacion AND idMenuPadre > 0 AND active = 1
           AND linkList = :sRuta AND idMenu <> :idMenu
         LIMIT 1`,
        { replacements: { sRuta, idMenu: Number(idMenu) || 0, idAplicacion: ID_APLICACION }, type: dbConnection.QueryTypes.SELECT }
    );
    return oOtra || null;
};

// POST /api/menusAdmin/getMenusAdmin
// data: { secciones: [{ idMenu, name, description, icon, color, lugar, active,
//         pantallas: [{ idMenu, idMenuPadre, name, description, icon, linkList, lugar, active }] }],
//         linkMenus }
const getMenusAdmin = async (req, res = response) => {

    try {

        if (!await fn_tieneMenu(req.idUserSesion, LINK_MENUS)) {
            return _fn_sinPermiso(res);
        }

        const aMenus = await dbConnection.query(
            `SELECT idMenu, idMenuPadre, lugar, name, description, icon, color, linkList, active
             FROM menus
             WHERE idAplication = :idAplicacion
             ORDER BY lugar, idMenu`,
            { replacements: { idAplicacion: ID_APLICACION }, type: dbConnection.QueryTypes.SELECT }
        );

        const aSecciones = aMenus
            .filter((m) => Number(m.idMenuPadre) === 0)
            .map((m) => ({
                idMenu: m.idMenu,
                name: m.name,
                description: m.description,
                icon: m.icon,
                color: m.color,
                lugar: m.lugar,
                active: Number(m.active) === 1 ? 1 : 0,
                pantallas: aMenus
                    .filter((p) => Number(p.idMenuPadre) === Number(m.idMenu))
                    .map((p) => ({
                        idMenu: p.idMenu,
                        idMenuPadre: p.idMenuPadre,
                        name: p.name,
                        description: p.description,
                        icon: p.icon,
                        linkList: p.linkList,
                        lugar: p.lugar,
                        active: Number(p.active) === 1 ? 1 : 0
                    }))
            }));

        res.json({ status: 0, message: 'Ejecutado correctamente.', data: { secciones: aSecciones, linkMenus: LINK_MENUS } });

    } catch (error) {
        _fn_errorInesperado(res, error);
    }
};

// POST /api/menusAdmin/saveSeccion   Body: { idMenu?, name, description, icon, color, lugar }
const saveSeccion = async (req, res = response) => {

    try {

        if (!await fn_tieneMenu(req.idUserSesion, LINK_MENUS)) {
            return _fn_sinPermiso(res);
        }

        const idMenu = Number(req.body.idMenu) || 0;
        const o = {};

        const sError = _fn_validarComunes(req.body, o);
        if (sError) {
            return res.json({ status: 1, message: sError });
        }

        const sColor = _fn_texto(req.body.color);
        if (sColor && !RX_COLOR.test(sColor)) {
            return res.json({ status: 1, message: 'El color no es válido. Escógelo de la paleta o escríbelo como #RRGGBB.' });
        }
        o.color = sColor ? sColor.toUpperCase() : null;

        if (idMenu > 0) {

            const oMenu = await _fn_getMenu(idMenu);

            if (!oMenu || Number(oMenu.idMenuPadre) !== 0) {
                return res.json({ status: 1, message: 'La sección no existe.' });
            }

            await dbConnection.query(
                `UPDATE menus
                 SET name = :name, description = :description, icon = :icon, color = :color, lugar = :lugar
                 WHERE idMenu = :idMenu AND idMenuPadre = 0 AND idAplication = :idAplicacion`,
                { replacements: { ...o, idMenu, idAplicacion: ID_APLICACION }, type: dbConnection.QueryTypes.UPDATE }
            );

            return res.json({ status: 0, message: 'Sección actualizada.', data: { idMenu } });
        }

        const [idNuevo] = await dbConnection.query(
            `INSERT INTO menus (createDate, idMenuPadre, lugar, name, description, icon, color, linkCat, linkList, imgDash, imgDashSize, idAplication, active)
             VALUES (:createDate, 0, :lugar, :name, :description, :icon, :color, NULL, NULL, NULL, NULL, :idAplicacion, 1)`,
            {
                replacements: { ...o, createDate: moment().format('YYYY-MM-DD HH:mm:ss'), idAplicacion: ID_APLICACION },
                type: dbConnection.QueryTypes.INSERT
            }
        );

        res.json({ status: 0, message: 'Sección creada. Agrégale pantallas para que aparezca en el menú.', data: { idMenu: idNuevo } });

    } catch (error) {
        _fn_errorInesperado(res, error);
    }
};

// POST /api/menusAdmin/savePantalla   Body: { idMenu?, idMenuPadre, name, description, icon, linkList, lugar }
// El alta no inserta nada en `menupermisos`: nadie la ve hasta que se le
// asigna en Puestos o Empleados.
const savePantalla = async (req, res = response) => {

    try {

        if (!await fn_tieneMenu(req.idUserSesion, LINK_MENUS)) {
            return _fn_sinPermiso(res);
        }

        const idMenu = Number(req.body.idMenu) || 0;
        const idMenuPadre = Number(req.body.idMenuPadre) || 0;
        const o = {};

        const sError = _fn_validarComunes(req.body, o);
        if (sError) {
            return res.json({ status: 1, message: sError });
        }

        o.linkList = _fn_normalizarRuta(req.body.linkList);

        if (!o.linkList) {
            return res.json({ status: 1, message: 'La ruta es obligatoria.' });
        }
        if (o.linkList.length > MAX_RUTA || !RX_RUTA.test(o.linkList)) {
            return res.json({ status: 1, message: 'La ruta solo puede tener letras sin acento, números, guion, guion bajo y diagonal.' });
        }

        const oSeccion = await _fn_getMenu(idMenuPadre);

        if (!oSeccion || Number(oSeccion.idMenuPadre) !== 0) {
            return res.json({ status: 1, message: 'La sección escogida no existe.' });
        }
        if (Number(oSeccion.active) !== 1) {
            return res.json({ status: 1, message: `La sección ${ oSeccion.name } está inactiva. Escoge una sección activa.` });
        }

        let oPantalla = null;

        if (idMenu > 0) {

            oPantalla = await _fn_getMenu(idMenu);

            if (!oPantalla || Number(oPantalla.idMenuPadre) === 0) {
                return res.json({ status: 1, message: 'La pantalla no existe.' });
            }

            if (oPantalla.linkList === LINK_MENUS) {
                if (o.linkList !== LINK_MENUS) {
                    return res.json({ status: 1, message: 'La ruta de la pantalla Menús no se puede cambiar.' });
                }
                if (Number(oPantalla.idMenuPadre) !== idMenuPadre) {
                    return res.json({ status: 1, message: 'La pantalla Menús no se puede sacar de su sección.' });
                }
            }
        }

        // Una pantalla nueva nace activa; una inactiva se revisa al reactivarla.
        const bQuedaActiva = !oPantalla || Number(oPantalla.active) === 1;

        if (bQuedaActiva) {
            const oOtra = await _fn_rutaOcupada(o.linkList, idMenu);
            if (oOtra) {
                return res.json({ status: 1, message: `La ruta ${ o.linkList } ya la usa la pantalla activa ${ oOtra.name }.` });
            }
        }

        if (oPantalla) {

            await dbConnection.query(
                `UPDATE menus
                 SET idMenuPadre = :idMenuPadre, name = :name, description = :description, icon = :icon,
                     linkList = :linkList, lugar = :lugar
                 WHERE idMenu = :idMenu AND idMenuPadre > 0 AND idAplication = :idAplicacion`,
                { replacements: { ...o, idMenu, idMenuPadre, idAplicacion: ID_APLICACION }, type: dbConnection.QueryTypes.UPDATE }
            );

            return res.json({ status: 0, message: 'Pantalla actualizada.', data: { idMenu } });
        }

        const [idNuevo] = await dbConnection.query(
            `INSERT INTO menus (createDate, idMenuPadre, lugar, name, description, icon, color, linkCat, linkList, imgDash, imgDashSize, idAplication, active)
             VALUES (:createDate, :idMenuPadre, :lugar, :name, :description, :icon, NULL, NULL, :linkList, NULL, NULL, :idAplicacion, 1)`,
            {
                replacements: { ...o, idMenuPadre, createDate: moment().format('YYYY-MM-DD HH:mm:ss'), idAplicacion: ID_APLICACION },
                type: dbConnection.QueryTypes.INSERT
            }
        );

        res.json({
            status: 0,
            message: 'Pantalla creada. Asígnala en Puestos o Empleados para que alguien la vea.',
            data: { idMenu: idNuevo }
        });

    } catch (error) {
        _fn_errorInesperado(res, error);
    }
};

// POST /api/menusAdmin/setMenuActivo   Body: { idMenu, active }
// Sirve para secciones y pantallas. Los permisos no se tocan: al
// reactivar una pantalla la ven de nuevo los mismos usuarios.
const setMenuActivo = async (req, res = response) => {

    try {

        if (!await fn_tieneMenu(req.idUserSesion, LINK_MENUS)) {
            return _fn_sinPermiso(res);
        }

        const idMenu = Number(req.body.idMenu) || 0;
        const iActivo = Number(req.body.active) === 0 ? 0 : 1;

        const oMenu = await _fn_getMenu(idMenu);

        if (!oMenu) {
            return res.json({ status: 1, message: 'El menú no existe.' });
        }

        const bEsSeccion = Number(oMenu.idMenuPadre) === 0;

        if (iActivo === 0) {

            if (!bEsSeccion && oMenu.linkList === LINK_MENUS) {
                return res.json({ status: 1, message: 'La pantalla Menús no se puede desactivar.' });
            }

            if (bEsSeccion) {

                const [oMenus] = await dbConnection.query(
                    `SELECT 1 AS ok FROM menus
                     WHERE idMenuPadre = :idMenu AND linkList = :linkMenus AND idAplication = :idAplicacion
                     LIMIT 1`,
                    { replacements: { idMenu, linkMenus: LINK_MENUS, idAplicacion: ID_APLICACION }, type: dbConnection.QueryTypes.SELECT }
                );

                if (oMenus) {
                    return res.json({ status: 1, message: 'Esta sección tiene la pantalla Menús y no se puede desactivar.' });
                }

                const [oConteo] = await dbConnection.query(
                    `SELECT COUNT(*) AS iActivas FROM menus
                     WHERE idMenuPadre = :idMenu AND active = 1 AND idAplication = :idAplicacion`,
                    { replacements: { idMenu, idAplicacion: ID_APLICACION }, type: dbConnection.QueryTypes.SELECT }
                );

                const iActivas = Number(oConteo.iActivas) || 0;

                if (iActivas > 0) {
                    return res.json({
                        status: 1,
                        message: `La sección tiene ${ iActivas } ${ iActivas === 1 ? 'pantalla activa' : 'pantallas activas' }. Primero muévelas a otra sección o desactívalas.`
                    });
                }
            }

        } else if (!bEsSeccion) {

            const oSeccion = await _fn_getMenu(oMenu.idMenuPadre);

            if (!oSeccion || Number(oSeccion.active) !== 1) {
                return res.json({ status: 1, message: 'Su sección está inactiva: actívala primero o mueve la pantalla a otra sección.' });
            }

            const sRuta = _fn_normalizarRuta(oMenu.linkList);

            if (!sRuta) {
                return res.json({ status: 1, message: 'La pantalla no tiene ruta. Edítala y captura su ruta antes de activarla.' });
            }

            const oOtra = await _fn_rutaOcupada(sRuta, idMenu);
            if (oOtra) {
                return res.json({ status: 1, message: `La ruta ${ sRuta } ya la usa la pantalla activa ${ oOtra.name }.` });
            }
        }

        await dbConnection.query(
            `UPDATE menus SET active = :active WHERE idMenu = :idMenu AND idAplication = :idAplicacion`,
            { replacements: { idMenu, active: iActivo, idAplicacion: ID_APLICACION }, type: dbConnection.QueryTypes.UPDATE }
        );

        const sQue = bEsSeccion ? 'Sección' : 'Pantalla';
        res.json({ status: 0, message: iActivo === 0 ? `${ sQue } desactivada.` : `${ sQue } activada.` });

    } catch (error) {
        _fn_errorInesperado(res, error);
    }
};

module.exports = {
    getMenusAdmin
    , saveSeccion
    , savePantalla
    , setMenuActivo
};
