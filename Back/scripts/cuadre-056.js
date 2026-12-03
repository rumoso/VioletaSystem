// Verificación de la asignación de permisos (analisis/056 de VioletaPlan).
//
//   node scripts/cuadre-056.js
//
// Llama a los controladores en este proceso. Trabaja sobre los permisos
// DIRECTOS de un usuario de prueba ('U') y deja todo como estaba: al
// final compara los renglones de ese usuario contra los del inicio.
// Solo en Local.

require('dotenv').config();
const { dbConnection } = require('../database/config');
dbConnection.options.logging = false;

const perm = require('../controllers/permisosController');
const { fn_tieneAccion, fn_tieneMenu } = require('../helpers/permisos');

const Q = (sql, replacements = {}) => dbConnection.query(sql, { replacements, type: dbConnection.QueryTypes.SELECT });

let iChecks = 0;
let iFallas = 0;
const ok = (sDesc, b, extra = '') => {
    iChecks++;
    if (!b) iFallas++;
    console.log(`${ b ? 'ok   ' : 'FALLA' } ${ sDesc }${ extra !== '' ? `  (${ extra })` : '' }`);
};

const llamar = (fn, idUserSesion, body) => new Promise((resolve) => {
    const res = { status() { return res; }, json(d) { resolve(d); } };
    fn({ body, idUserSesion }, res);
});

const fn_foto = async(idUser) => JSON.stringify({
    ac: await Q(`SELECT relationType, idRelation, idAction, active FROM actionsconf WHERE relationType = 'U' AND idRelation = :idUser ORDER BY idAction, active`, { idUser }),
    mp: await Q(`SELECT typeRelation, idRelation, idMenu, active FROM menupermisos WHERE typeRelation = 'U' AND idRelation = :idUser ORDER BY idMenu, active`, { idUser })
});

// Usuario activo que tenga (o no) cierta acción.
const fn_usuarioCon = async(aCon, aSin) => {
    const aUsers = await Q(`SELECT idUser, name FROM users WHERE active = 1 ORDER BY idUser`);
    for (const u of aUsers) {
        let bOk = true;
        for (const s of aCon) if (!await fn_tieneAccion(u.idUser, s)) { bOk = false; break; }
        if (!bOk) continue;
        for (const s of aSin) if (await fn_tieneAccion(u.idUser, s)) { bOk = false; break; }
        if (bOk) return u;
    }
    return null;
};

(async() => {

    console.log(`BASE ${ process.env.DATABASE }\n`);

    const oAdmin = await fn_usuarioCon(['users_actionPermission', 'seg_AsignarPermisosMenus', 'seg_AsignarPermisosEspeciales'], []);
    const oSinEspeciales = await fn_usuarioCon(['users_actionPermission'], ['seg_AsignarPermisosEspeciales']);
    const oSinNada = await fn_usuarioCon([], ['users_actionPermission', 'seg_AsignarPermisosMenus']);
    const [oPrueba] = await Q(`SELECT idUser, name FROM users WHERE active = 1 AND idUser NOT IN (:aIds) ORDER BY idUser DESC LIMIT 1`,
        { aIds: [oAdmin && oAdmin.idUser, oSinEspeciales && oSinEspeciales.idUser, oSinNada && oSinNada.idUser].filter(Boolean) });

    console.log('asigna todo:      ', oAdmin);
    console.log('sin especiales:   ', oSinEspeciales);
    console.log('sin permisos:     ', oSinNada);
    console.log('usuario de prueba:', oPrueba, '\n');

    const U = { relationType: 'U', idRelation: oPrueba.idUser };
    const sFotoInicial = await fn_foto(oPrueba.idUser);

    try {

        // ── Acciones ──
        const rA = await llamar(perm.getAccionesAsignadas, oAdmin.idUser, U);
        ok('acciones: responde', rA.status === 0, rA.message);
        ok('acciones: puedeEspeciales con el permiso', rA.data.puedeEspeciales === true);
        const aAcc = rA.data.acciones;
        ok('acciones: trae el catálogo activo', aAcc.length === Number((await Q(`SELECT COUNT(*) n FROM actions WHERE active = 1`))[0].n), aAcc.length);

        const oNormal = aAcc.find((a) => !a.nSpecial && !a.asignada);
        const oEspecial = aAcc.find((a) => a.nSpecial && !a.asignada);

        let r = await llamar(perm.toggleAccionAsignada, oAdmin.idUser, { ...U, idAction: oNormal.idAction });
        ok(`toggle acción "${ oNormal.name }": asigna`, r.status === 0 && r.data.asignada === true, r.message);
        ok('fn_tieneAccion la reconoce', await fn_tieneAccion(oPrueba.idUser, oNormal.name));
        r = await llamar(perm.toggleAccionAsignada, oAdmin.idUser, { ...U, idAction: oNormal.idAction });
        ok('toggle otra vez: quita', r.status === 0 && r.data.asignada === false, r.message);
        ok('fn_tieneAccion ya no la reconoce', !await fn_tieneAccion(oPrueba.idUser, oNormal.name));

        // Doble clic: dos toggles al mismo tiempo nunca dejan dos renglones.
        await Promise.all([
            llamar(perm.toggleAccionAsignada, oAdmin.idUser, { ...U, idAction: oNormal.idAction }),
            llamar(perm.toggleAccionAsignada, oAdmin.idUser, { ...U, idAction: oNormal.idAction })
        ]);
        const [oDup] = await Q(`SELECT COUNT(*) n FROM actionsconf WHERE relationType = 'U' AND idRelation = :id AND idAction = :a AND active = 1`, { id: oPrueba.idUser, a: oNormal.idAction });
        ok('doble clic: a lo más un renglón activo', Number(oDup.n) <= 1, oDup.n);

        // Especial.
        if (oSinEspeciales) {
            const rSE = await llamar(perm.getAccionesAsignadas, oSinEspeciales.idUser, U);
            ok('sin especiales: ve la lista con puedeEspeciales = false', rSE.status === 0 && rSE.data.puedeEspeciales === false);
            r = await llamar(perm.toggleAccionAsignada, oSinEspeciales.idUser, { ...U, idAction: oEspecial.idAction });
            ok(`sin especiales: rechaza "${ oEspecial.name }"`, r.status !== 0, r.message);
            r = await llamar(perm.toggleAccionAsignada, oSinEspeciales.idUser, { ...U, idAction: oNormal.idAction });
            ok('sin especiales: una normal sí la mueve', r.status === 0, r.message);
            await llamar(perm.toggleAccionAsignada, oSinEspeciales.idUser, { ...U, idAction: oNormal.idAction });
        } else {
            console.log('(no hay usuario con users_actionPermission y sin especiales: se salta esa parte)');
        }
        r = await llamar(perm.toggleAccionAsignada, oAdmin.idUser, { ...U, idAction: oEspecial.idAction });
        ok('con especiales: asigna la especial', r.status === 0 && r.data.asignada === true, r.message);
        await llamar(perm.toggleAccionAsignada, oAdmin.idUser, { ...U, idAction: oEspecial.idAction });

        // Sin permiso.
        if (oSinNada) {
            r = await llamar(perm.getAccionesAsignadas, oSinNada.idUser, U);
            ok('sin users_actionPermission: rechaza la consulta', r.status !== 0, r.message);
            r = await llamar(perm.toggleAccionAsignada, oSinNada.idUser, { ...U, idAction: oNormal.idAction });
            ok('sin users_actionPermission: rechaza el cambio', r.status !== 0, r.message);
            r = await llamar(perm.getMenusAsignados, oSinNada.idUser, U);
            ok('sin seg_AsignarPermisosMenus: rechaza la consulta', r.status !== 0, r.message);
        }

        // Datos inválidos.
        r = await llamar(perm.toggleAccionAsignada, oAdmin.idUser, { relationType: 'X', idRelation: oPrueba.idUser, idAction: oNormal.idAction });
        ok('relationType inválido: rechaza', r.status !== 0, r.message);
        r = await llamar(perm.toggleAccionAsignada, oAdmin.idUser, { ...U, idAction: 999999999 });
        ok('acción inexistente: rechaza', r.status !== 0, r.message);

        // ── Menús ──
        const rM = await llamar(perm.getMenusAsignados, oAdmin.idUser, U);
        ok('menús: responde con secciones', rM.status === 0 && rM.data.length > 0, rM.data && rM.data.length);
        const oMenu = rM.data.flatMap((s) => s.subMenus).find((m) => !m.asignada);
        const [oLink] = await Q(`SELECT linkList FROM menus WHERE idMenu = :id`, { id: oMenu.idMenu });

        r = await llamar(perm.toggleMenuAsignado, oAdmin.idUser, { ...U, idMenu: oMenu.idMenu });
        ok(`toggle menú "${ oMenu.name }": asigna`, r.status === 0 && r.data.asignada === true, r.message);
        ok('fn_tieneMenu lo reconoce', await fn_tieneMenu(oPrueba.idUser, oLink.linkList));
        r = await llamar(perm.toggleMenuAsignado, oAdmin.idUser, { ...U, idMenu: oMenu.idMenu });
        ok('toggle otra vez: quita', r.status === 0 && r.data.asignada === false, r.message);
        ok('fn_tieneMenu ya no lo reconoce', !await fn_tieneMenu(oPrueba.idUser, oLink.linkList));

        await Promise.all([
            llamar(perm.toggleMenuAsignado, oAdmin.idUser, { ...U, idMenu: oMenu.idMenu }),
            llamar(perm.toggleMenuAsignado, oAdmin.idUser, { ...U, idMenu: oMenu.idMenu })
        ]);
        const [oDupM] = await Q(`SELECT COUNT(*) n FROM menupermisos WHERE typeRelation = 'U' AND idRelation = :id AND idMenu = :m`, { id: oPrueba.idUser, m: oMenu.idMenu });
        ok('doble clic en menú: a lo más un renglón', Number(oDupM.n) <= 1, oDupM.n);

        const [oSecc] = await Q(`SELECT idMenu FROM menus WHERE idMenuPadre = 0 AND active = 1 AND idAplication = 1 LIMIT 1`);
        r = await llamar(perm.toggleMenuAsignado, oAdmin.idUser, { ...U, idMenu: oSecc.idMenu });
        ok('una sección (menú padre) no se asigna', r.status !== 0, r.message);

    } finally {

        // Restaurar los permisos directos del usuario de prueba.
        const oIni = JSON.parse(sFotoInicial);
        await dbConnection.query(`DELETE FROM actionsconf WHERE relationType = 'U' AND idRelation = :id`, { replacements: { id: oPrueba.idUser } });
        for (const a of oIni.ac) {
            await dbConnection.query(`INSERT INTO actionsconf (createDate, relationType, idRelation, idAction, active) VALUES (NOW(), 'U', :id, :a, :act)`,
                { replacements: { id: oPrueba.idUser, a: a.idAction, act: a.active } });
        }
        const aMenusAhora = await Q(`SELECT idMenu FROM menupermisos WHERE typeRelation = 'U' AND idRelation = :id`, { id: oPrueba.idUser });
        const aMenusIni = oIni.mp.map((m) => m.idMenu);
        for (const m of aMenusAhora) {
            if (!aMenusIni.includes(m.idMenu)) {
                await dbConnection.query(`DELETE FROM menupermisos WHERE typeRelation = 'U' AND idRelation = :id AND idMenu = :m`, { replacements: { id: oPrueba.idUser, m: m.idMenu } });
            }
        }
        ok('permisos del usuario de prueba restaurados', await fn_foto(oPrueba.idUser) === sFotoInicial);

        console.log(`\n${ iChecks } comprobaciones, ${ iFallas } fallas`);
        await dbConnection.close();
        process.exit(iFallas ? 1 : 0);
    }

})();
