// Cuadre del clic de Taller del panel (analisis/053 de VioletaPlan).
//
//   node scripts/cuadre-053.js [--permisos]
//
// Llama a los controladores en este proceso (no necesita un back
// levantado). Para cada fecha: lo que el panel cuenta de taller (viejos y
// nuevos) contra los dos conjuntos del clic, y que ningún folio salga en
// los dos. Con --permisos además revoca DE VERDAD el menú tallerList del
// usuario (menupermisos.active = 0) y lo restaura al terminar; úsese solo
// en Local.

require('dotenv').config();
const { dbConnection } = require('../database/config');
dbConnection.options.logging = false;

const dash = require('../controllers/dashboardController');

const ID_USER = 3;
const FECHAS = ['2026-11-13', '2026-11-20', '2026-11-25', '2026-11-28', '2026-11-29', '2030-01-01'];
const bPermisos = process.argv.includes('--permisos');

let iFallas = 0;
let iChecks = 0;
const fn_check = (sDesc, bOk, extra = '') => {
    iChecks++;
    if (!bOk) iFallas++;
    console.log(`${ bOk ? 'ok   ' : 'FALLA' } ${ sDesc }${ extra ? `  (${ extra })` : '' }`);
};

const fn_llamar = (fn, body) => new Promise((ok) => {
    const res = { status() { return res; }, json(d) { ok(d); } };
    fn({ body }, res);
});

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Todos los renglones de un conjunto, paginando.
const fn_todos = async(fn, body) => {
    let aRows = [];
    let oPrimera = null;
    for (let start = 0; ; start += 200) {
        const r = await fn_llamar(fn, { ...body, start, limiter: 200 });
        if (r.status !== 0) return { r };
        oPrimera = oPrimera || r;
        aRows = aRows.concat(r.data.rows);
        if (aRows.length >= r.data.count || r.data.rows.length === 0) break;
    }
    return { r: oPrimera, aRows };
};

(async() => {

    console.log(`BASE ${ process.env.DATABASE }\n`);

    for (const fecha of FECHAS) {

        const oDia = await fn_llamar(dash.getResumenDia, { idUserLogON: ID_USER, fecha, forzar: 1 });
        const t = oDia.data.taller;
        console.log(`── ${ fecha }: taller notas ${ t.notas } (viejos ${ t.notasViejos }, nuevos ${ t.notasNuevos }), vendido ${ t.vendido }`);

        fn_check('notas = viejos + nuevos', t.notas === t.notasViejos + t.notasNuevos);

        const base = { idUserLogON: ID_USER, idSucursalLogON: 0, fecha };
        const { r: rV, aRows: aV } = await fn_todos(dash.getVentasConjunto, { ...base, panel: 'dia-taller-viejos' });
        const { r: rN, aRows: aN } = await fn_todos(dash.getTallerConjunto, { ...base, panel: 'dia-taller-nuevos' });

        fn_check('viejos responde', rV.status === 0, rV.message);
        if (rV.status !== 0) continue;

        const mV = rV.data.meta;

        // Una base sin el módulo nuevo (la copia de producción) no le da el
        // menú Taller al usuario: el rechazo es lo correcto, y sin nuevos el
        // panel nunca manda ahí. Se revisan solo los viejos.
        if (rN.status !== 0) {
            fn_check('sin menú Taller: se rechaza y no hay nuevos que mostrar', t.notasNuevos === 0, rN.message);
            fn_check('iConjunto viejos = notasViejos', mV.iConjunto === t.notasViejos, `${ mV.iConjunto } vs ${ t.notasViejos }`);
            fn_check('importe viejos = vendido de taller', r2(mV.resumen.importe) === r2(t.vendido), `${ mV.resumen.importe } vs ${ t.vendido }`);
            fn_check('renglones de Ventas = iVisibles', aV.length === mV.iVisibles, `${ aV.length } vs ${ mV.iVisibles }`);
            continue;
        }

        const mN = rN.data.meta;

        fn_check('iConjunto viejos = notasViejos', mV.iConjunto === t.notasViejos, `${ mV.iConjunto } vs ${ t.notasViejos }`);
        fn_check('iConjunto nuevos = notasNuevos', mN.iConjunto === t.notasNuevos, `${ mN.iConjunto } vs ${ t.notasNuevos }`);
        fn_check('importe viejos + nuevos = vendido de taller',
            r2(mV.resumen.importe + mN.resumen.importe) === r2(t.vendido),
            `${ mV.resumen.importe } + ${ mN.resumen.importe } vs ${ t.vendido }`);

        // La lista de Taller pinta `total` = precioTotal: su suma es la de
        // la leyenda (con todas las sucursales visibles).
        if (mN.iVisibles === mN.iConjunto) {
            const nSuma = r2(aN.reduce((s, x) => s + Number(x.total), 0));
            fn_check('suma de la columna Total (Taller) = importe de la leyenda', nSuma === r2(mN.resumen.importe), `${ nSuma } vs ${ mN.resumen.importe }`);
        }

        fn_check('renglones de Taller = iVisibles', aN.length === mN.iVisibles, `${ aN.length } vs ${ mN.iVisibles }`);
        fn_check('renglones de Ventas = iVisibles', aV.length === mV.iVisibles, `${ aV.length } vs ${ mV.iVisibles }`);

        const sV = new Set(aV.map((x) => x.idSale));
        const aAmbos = aN.filter((x) => sV.has(x.idSale));
        fn_check('ningún folio en los dos', aAmbos.length === 0, aAmbos.map((x) => x.idSale).join(','));

        fn_check('ningún viejo en la lista de Taller', aV.every((x) => !aN.find((n) => n.idSale === x.idSale)));
        fn_check('los nuevos son talleres (idTaller)', aN.every((x) => Number(x.idTaller) > 0));
    }

    console.log('\n── Rechazos');
    const b = { idUserLogON: ID_USER, idSucursalLogON: 0, fecha: '2026-11-28' };
    const fn_rechaza = async(sDesc, fn, body) => {
        const r = await fn_llamar(fn, body);
        fn_check(sDesc, r.status !== 0, r.message);
    };
    await fn_rechaza('clave vieja dia-taller', dash.getVentasConjunto, { ...b, panel: 'dia-taller' });
    await fn_rechaza('dia-taller-nuevos en Ventas', dash.getVentasConjunto, { ...b, panel: 'dia-taller-nuevos' });
    await fn_rechaza('dia-taller-viejos en Taller', dash.getTallerConjunto, { ...b, panel: 'dia-taller-viejos' });
    await fn_rechaza('dia-mostrador en Taller', dash.getTallerConjunto, { ...b, panel: 'dia-mostrador' });
    await fn_rechaza('fecha mal formada', dash.getTallerConjunto, { ...b, panel: 'dia-taller-nuevos', fecha: '2026-02-31' });
    await fn_rechaza('clave inventada', dash.getTallerConjunto, { ...b, panel: 'constructor' });

    if (bPermisos) {

        console.log('\n── Sin el menú tallerList (revocado de verdad y restaurado)');

        const aIds = (await dbConnection.query(
            `SELECT MP.idMenuPermiso
             FROM menupermisos AS MP
             INNER JOIN menus AS M ON M.idMenu = MP.idMenu
             WHERE M.linkList = 'tallerList' AND MP.active = 1
               AND ( ( MP.typeRelation = 'U' AND MP.idRelation = :idUser )
                  OR ( MP.typeRelation = 'R' AND MP.idRelation IN ( SELECT idRol FROM rolesconfig WHERE idUser = :idUser ) ) )`,
            { replacements: { idUser: ID_USER }, type: dbConnection.QueryTypes.SELECT }
        )).map((x) => x.idMenuPermiso);

        console.log(`permisos a revocar: ${ aIds.join(', ') }`);

        try {
            if (aIds.length) {
                await dbConnection.query(`UPDATE menupermisos SET active = 0 WHERE idMenuPermiso IN (:aIds)`, { replacements: { aIds } });
            }
            await fn_rechaza('sin menú tallerList, Taller se rechaza', dash.getTallerConjunto, { ...b, panel: 'dia-taller-nuevos' });
            const rV = await fn_llamar(dash.getVentasConjunto, { ...b, panel: 'dia-taller-viejos' });
            fn_check('sin menú tallerList, Ventas sigue respondiendo', rV.status === 0, rV.message);
        } finally {
            if (aIds.length) {
                await dbConnection.query(`UPDATE menupermisos SET active = 1 WHERE idMenuPermiso IN (:aIds)`, { replacements: { aIds } });
            }
            const [o] = await dbConnection.query(
                `SELECT COUNT(*) AS n FROM menupermisos WHERE idMenuPermiso IN (:aIds) AND active = 1`,
                { replacements: { aIds: aIds.length ? aIds : [0] }, type: dbConnection.QueryTypes.SELECT }
            );
            fn_check('permisos restaurados', Number(o.n) === aIds.length, `${ o.n } de ${ aIds.length }`);
        }
    }

    console.log(`\n${ iChecks } comprobaciones, ${ iFallas } fallas`);
    await dbConnection.close();
    process.exit(iFallas ? 1 : 0);

})();
