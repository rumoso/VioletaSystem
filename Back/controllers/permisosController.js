const { response } = require('express');

const { dbConnection } = require('../database/config');
const { fn_tieneAccion } = require('../helpers/permisos');

// Asignación de permisos de menús y de acciones, a un puesto ('R') o a un
// usuario ('U') (analisis/056; adaptado de AgroEnvases, análisis 002).
//
// Cada switch del modal guarda al instante: aquí no hay "guardar todo".
// Asignado = renglón ACTIVO en `actionsconf` / `menupermisos`, que es lo
// que ya leen el login, el menú y `fn_tieneAccion`. Quitar borra el
// renglón, igual que el Guardar anterior.
//
// Quién puede: la acción se revisa en el SERVIDOR con la sesión
// (`req.idUserSesion`), nunca con lo que mande el navegador. Ningún
// puesto se reconoce por su id.
//
// Queries directas sobre dbConnection; cada cambio en su transacción con
// COMMIT/ROLLBACK.

const ACCION_ASIGNAR_ACCIONES = 'users_actionPermission';
const ACCION_ASIGNAR_MENUS = 'seg_AsignarPermisosMenus';
const ACCION_ESPECIALES = 'seg_AsignarPermisosEspeciales';

const _fn_error = (res, status, message) => res.json({ status, message, data: null });

// relationType 'R' o 'U' e idRelation entero positivo. Regresa null si no.
const _fn_relacion = (body) => {
    const relationType = String(body.relationType || '');
    const idRelation = Number(body.idRelation);
    if (!['R', 'U'].includes(relationType) || !Number.isInteger(idRelation) || idRelation <= 0) {
        return null;
    }
    return { relationType, idRelation };
};

// ── Acciones ──

const getAccionesAsignadas = async(req, res = response) => {

    try {

        const oRel = _fn_relacion(req.body);
        if (!oRel) {
            return _fn_error(res, 1, 'Falta el puesto o el usuario.');
        }

        if (!await fn_tieneAccion(req.idUserSesion, ACCION_ASIGNAR_ACCIONES)) {
            return _fn_error(res, 1, 'No tienes permiso para asignar acciones.');
        }

        const [rows, bEspeciales] = await Promise.all([
            dbConnection.query(
                `SELECT
                    A.idAction,
                    A.name,
                    A.nameHtml,
                    IFNULL(A.description, '') AS description,
                    IFNULL(A.nSpecial, 0) AS nSpecial,
                    S.idActionSection,
                    S.sectionName,
                    EXISTS (
                        SELECT 1 FROM actionsconf AS AC
                        WHERE AC.relationType = :relationType AND AC.idRelation = :idRelation
                          AND AC.idAction = A.idAction AND AC.active = 1
                    ) AS asignada
                 FROM actions AS A
                 INNER JOIN actionsection AS S ON S.idActionSection = A.idActionSection
                 WHERE A.active = 1
                 ORDER BY S.iLugar ASC, S.sectionName ASC, A.nameHtml ASC`,
                { replacements: oRel, type: dbConnection.QueryTypes.SELECT }
            ),
            fn_tieneAccion(req.idUserSesion, ACCION_ESPECIALES)
        ]);

        res.json({
            status: 0,
            message: 'Ejecutado correctamente.',
            data: {
                puedeEspeciales: bEspeciales,
                acciones: rows.map((r) => ({
                    ...r,
                    nSpecial: Number(r.nSpecial) === 1,
                    asignada: Number(r.asignada) === 1
                }))
            }
        });

    } catch (error) {
        res.json({ status: 2, message: 'Sucedió un error inesperado', data: error.message });
    }
};

const toggleAccionAsignada = async(req, res = response) => {

    let tran = null;

    try {

        const oRel = _fn_relacion(req.body);
        const idAction = Number(req.body.idAction);
        if (!oRel || !Number.isInteger(idAction) || idAction <= 0) {
            return _fn_error(res, 1, 'Faltan datos para asignar la acción.');
        }

        if (!await fn_tieneAccion(req.idUserSesion, ACCION_ASIGNAR_ACCIONES)) {
            return _fn_error(res, 1, 'No tienes permiso para asignar acciones.');
        }

        const [oAccion] = await dbConnection.query(
            `SELECT idAction, IFNULL(nSpecial, 0) AS nSpecial FROM actions WHERE idAction = :idAction AND active = 1 LIMIT 1`,
            { replacements: { idAction }, type: dbConnection.QueryTypes.SELECT }
        );
        if (!oAccion) {
            return _fn_error(res, 1, 'La acción no existe.');
        }

        if (Number(oAccion.nSpecial) === 1 && !await fn_tieneAccion(req.idUserSesion, ACCION_ESPECIALES)) {
            return _fn_error(res, 1, 'No tienes permiso para asignar acciones especiales.');
        }

        const oRepl = { ...oRel, idAction };

        tran = await dbConnection.transaction();

        // FOR UPDATE: dos clics seguidos se forman y el segundo ve lo que
        // dejó el primero, en vez de insertar otro renglón.
        const aActivos = await dbConnection.query(
            `SELECT idActionsConf FROM actionsconf
             WHERE relationType = :relationType AND idRelation = :idRelation AND idAction = :idAction AND active = 1
             FOR UPDATE`,
            { replacements: oRepl, type: dbConnection.QueryTypes.SELECT, transaction: tran }
        );

        let bAsignada;

        if (aActivos.length > 0) {
            await dbConnection.query(
                `DELETE FROM actionsconf
                 WHERE relationType = :relationType AND idRelation = :idRelation AND idAction = :idAction AND active = 1`,
                { replacements: oRepl, transaction: tran }
            );
            bAsignada = false;
        } else {
            await dbConnection.query(
                `INSERT INTO actionsconf (createDate, relationType, idRelation, idAction, active)
                 VALUES (NOW(), :relationType, :idRelation, :idAction, 1)`,
                { replacements: oRepl, transaction: tran }
            );
            bAsignada = true;
        }

        await tran.commit();
        tran = null;

        res.json({
            status: 0,
            message: bAsignada ? 'Acción asignada.' : 'Acción quitada.',
            data: { asignada: bAsignada }
        });

    } catch (error) {
        if (tran) {
            await tran.rollback();
        }
        res.json({ status: 2, message: 'Sucedió un error inesperado', data: error.message });
    }
};

// ── Menús ──

const getMenusAsignados = async(req, res = response) => {

    try {

        const oRel = _fn_relacion(req.body);
        if (!oRel) {
            return _fn_error(res, 1, 'Falta el puesto o el usuario.');
        }

        if (!await fn_tieneAccion(req.idUserSesion, ACCION_ASIGNAR_MENUS)) {
            return _fn_error(res, 1, 'No tienes permiso para asignar menús.');
        }

        // Mismas secciones y pantallas que lista la asignación de siempre
        // (getMenuFathersForPermission): aplicación 1, activas; la sección
        // es el menú con idMenuPadre = 0.
        const rows = await dbConnection.query(
            `SELECT
                P.idMenu AS idSeccion,
                P.name AS seccionName,
                P.icon AS seccionIcon,
                P.color AS seccionColor,
                M.idMenu,
                M.name,
                IFNULL(M.description, '') AS description,
                M.icon,
                EXISTS (
                    SELECT 1 FROM menupermisos AS MP
                    WHERE MP.typeRelation = :relationType AND MP.idRelation = :idRelation
                      AND MP.idMenu = M.idMenu AND MP.active = 1
                ) AS asignada
             FROM menus AS P
             INNER JOIN menus AS M ON M.idMenuPadre = P.idMenu AND M.active = 1 AND M.idAplication = 1
             WHERE P.active = 1 AND P.idAplication = 1 AND P.idMenuPadre = 0
             ORDER BY P.lugar ASC, P.idMenu ASC, M.lugar ASC, M.name ASC`,
            { replacements: oRel, type: dbConnection.QueryTypes.SELECT }
        );

        // Misma forma que el menú de siempre ({ name, icon, color,
        // subMenus }) para decorarlo con fn_decorarMenu en el Front.
        const aSecciones = [];
        const oPorId = {};

        rows.forEach((r) => {
            if (!oPorId[r.idSeccion]) {
                oPorId[r.idSeccion] = {
                    idMenu: r.idSeccion,
                    name: r.seccionName,
                    icon: r.seccionIcon,
                    color: r.seccionColor,
                    subMenus: []
                };
                aSecciones.push(oPorId[r.idSeccion]);
            }
            oPorId[r.idSeccion].subMenus.push({
                idMenu: r.idMenu,
                name: r.name,
                description: r.description,
                icon: r.icon,
                asignada: Number(r.asignada) === 1
            });
        });

        res.json({ status: 0, message: 'Ejecutado correctamente.', data: aSecciones });

    } catch (error) {
        res.json({ status: 2, message: 'Sucedió un error inesperado', data: error.message });
    }
};

const toggleMenuAsignado = async(req, res = response) => {

    let tran = null;

    try {

        const oRel = _fn_relacion(req.body);
        const idMenu = Number(req.body.idMenu);
        if (!oRel || !Number.isInteger(idMenu) || idMenu <= 0) {
            return _fn_error(res, 1, 'Faltan datos para asignar el menú.');
        }

        if (!await fn_tieneAccion(req.idUserSesion, ACCION_ASIGNAR_MENUS)) {
            return _fn_error(res, 1, 'No tienes permiso para asignar menús.');
        }

        const [oMenu] = await dbConnection.query(
            `SELECT idMenu FROM menus WHERE idMenu = :idMenu AND active = 1 AND idAplication = 1 AND idMenuPadre <> 0 LIMIT 1`,
            { replacements: { idMenu }, type: dbConnection.QueryTypes.SELECT }
        );
        if (!oMenu) {
            return _fn_error(res, 1, 'La pantalla no existe.');
        }

        const oRepl = { ...oRel, idMenu };

        tran = await dbConnection.transaction();

        const aActivos = await dbConnection.query(
            `SELECT idMenuPermiso FROM menupermisos
             WHERE typeRelation = :relationType AND idRelation = :idRelation AND idMenu = :idMenu AND active = 1
             FOR UPDATE`,
            { replacements: oRepl, type: dbConnection.QueryTypes.SELECT, transaction: tran }
        );

        let bAsignada;

        if (aActivos.length > 0) {
            await dbConnection.query(
                `DELETE FROM menupermisos
                 WHERE typeRelation = :relationType AND idRelation = :idRelation AND idMenu = :idMenu`,
                { replacements: oRepl, transaction: tran }
            );
            bAsignada = false;
        } else {
            // El id de menupermisos no es autoincremental: lo da el mismo
            // SP de siempre (getIDKeyByUserWithOUT por dentro).
            const aAlta = await dbConnection.query(
                `CALL insertMenuPermisoByIdRelation( :relationType, :idRelation, :idMenu, :idUser )`,
                { replacements: { ...oRepl, idUser: req.idUserSesion }, transaction: tran }
            );
            const oAlta = (aAlta && aAlta[0]) || {};
            if (!(Number(oAlta.out_id) > 0)) {
                await tran.rollback();
                tran = null;
                return _fn_error(res, 1, 'No se pudo asignar el menú.');
            }
            bAsignada = true;
        }

        await tran.commit();
        tran = null;

        res.json({
            status: 0,
            message: bAsignada ? 'Menú asignado.' : 'Menú quitado.',
            data: { asignada: bAsignada }
        });

    } catch (error) {
        if (tran) {
            await tran.rollback();
        }
        res.json({ status: 2, message: 'Sucedió un error inesperado', data: error.message });
    }
};

module.exports = {
    getAccionesAsignadas,
    toggleAccionAsignada,
    getMenusAsignados,
    toggleMenuAsignado
};
