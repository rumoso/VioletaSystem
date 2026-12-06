const { response } = require('express');
const bcryptjs = require('bcryptjs');

const { createConexion, dbConnection } = require('../database/config');
const { fn_validarComprobante } = require('../helpers/faceTicket');
const { fn_logVerificacion, fn_logExitoComprobante } = require('../helpers/faceBitacora');

// ¿Este usuario tiene vigente la acción actionName? Por su puesto (rol) o
// asignada directo a él. Regresa el idAction o 0.
//
// Las DOS banderas active cuentan: A.active (la acción sigue existiendo) y
// AC.active (la asignación sigue vigente). La pantalla de permisos quita un
// permiso poniendo actionsconf.active = 0; antes el código de autorización
// no lo revisaba (stored procedure authorizationAction) y un permiso quitado
// seguía autorizando con código, aunque con rostro ya no.
//
// Es el único criterio para autorizar: código, rostro y validaciones
// internas pasan por aquí.
const fn_idAccionDeUsuario = async(idUser, actionName) => {

    if (!(Number(idUser) > 0) || !actionName) {
        return 0;
    }

    const rows = await dbConnection.query(
        `SELECT AC.idAction
         FROM actions AS A
         INNER JOIN actionsconf AS AC ON AC.idAction = A.idAction
         INNER JOIN rolesconfig AS RC ON RC.idRol = AC.idRelation
         WHERE AC.relationType = 'R' AND RC.idUser = :idUser AND A.name = :actionName
           AND A.active = 1 AND AC.active = 1
         UNION
         SELECT AC.idAction
         FROM actions AS A
         INNER JOIN actionsconf AS AC ON AC.idAction = A.idAction
         WHERE AC.relationType = 'U' AND AC.idRelation = :idUser AND A.name = :actionName
           AND A.active = 1 AND AC.active = 1
         LIMIT 1`,
        { replacements: { idUser: Number(idUser), actionName: String(actionName) }, type: dbConnection.QueryTypes.SELECT }
    );

    return rows.length > 0 ? Number(rows[0].idAction) : 0;
};

// Autorizar una acción especial (código o rostro) NO exige users.bAcceso:
// autorizar no es iniciar sesión. Un empleado sin acceso al sistema puede
// autorizar si tiene la acción asignada (analisis/018-empleados-y-puestos.md).
// Sí exige que el usuario siga activo: uno dado de baja ya no autoriza.
//
// Consulta directa con parámetros (antes: stored procedure con el código
// pegado al SQL, abierto a inyección).
const authorizationActionAPI = async(req, res = response) => {

    const sCodigo = String(req.body.authorizationCode ?? '').trim();
    const actionName = String(req.body.actionName ?? '').trim();

    const fn_negar = () => res.json({
        status: 1,
        message: "No tiene permisos para autorizar esta acción.",
        insertID: 0
    });

    try{

        if (!sCodigo || !actionName) {
            return fn_negar();
        }

        const users = await dbConnection.query(
            `SELECT idUser FROM users
             WHERE authorizationCode = :sCodigo AND active = 1
             LIMIT 1`,
            { replacements: { sCodigo }, type: dbConnection.QueryTypes.SELECT }
        );

        const idUser = users.length > 0 ? Number(users[0].idUser) : 0;

        if (!idUser || !(await fn_idAccionDeUsuario(idUser, actionName))) {
            return fn_negar();
        }

        res.json({
            status: 0,
            message: "Acción autorizada con éxito.",
            insertID: idUser
        });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }
};

// Validación interna: ¿idUser tiene vigente actionName? (antes llamaba al
// stored procedure pasándole el idUser como si fuera el código).
const authorizationAction = async(idUser, actionName) => {

    try{
        return (await fn_idAccionDeUsuario(idUser, actionName)) > 0;
    }catch(error){
        return false;
    }
};

// Autorización por identificación facial (analisis/004): la cámara ya
// identificó QUIÉN es (idUser), aquí solo se valida si ESE usuario
// tiene permiso para actionName — mismo criterio que el código
// (fn_idAccionDeUsuario).
// Autorización de una acción especial con el rostro de quien autoriza
// (analisis/020). Exige el comprobante que entrega el servidor al
// identificar el rostro; quién autoriza sale del comprobante.
//
// Antes recibía solo idUser: cualquiera podía mandar el de un usuario con
// permiso y obtener la autorización sin mostrar ningún rostro.
const authorizationActionByFace = async(req, res = response) => {

    const {
        ticket
        , actionName
    } = req.body;

    try{

        const oComprobante = fn_validarComprobante(ticket, { proposito: 'AUTORIZACION', tipoPersona: 'USUARIO', bGastar: true });

        if (!oComprobante.ok) {
            return res.json({ status: 1, message: oComprobante.message, insertID: 0 });
        }

        const idUser = oComprobante.datos.idPersona;

        // Mismo criterio que el código: acción y asignación vigentes.
        const idAction = await fn_idAccionDeUsuario(idUser, actionName);

        if (idAction > 0) {

            await fn_logExitoComprobante(oComprobante.datos, `Autorización: ${ actionName }`);

            res.json({
                status: 0,
                message: "Acción autorizada con éxito.",
                insertID: idUser
            });

        } else {

            await fn_logVerificacion({
                ip: oComprobante.datos.ip || null,
                modo: oComprobante.datos.modo,
                tipoPersonaIdentificada: 'USUARIO',
                idPersonaIdentificada: idUser,
                resultado: 'FALLO',
                similitud: oComprobante.datos.similitud,
                referencia: `Autorización: ${ actionName } (sin permiso)`,
                idCreateUser: idUser
            });

            res.json({
                status: 1,
                message: "El usuario identificado no tiene permisos para autorizar esta acción.",
                insertID: 0
            });
        }

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }
};

const getAutorizacionesByRelation = async(req, res = response) => {

    var {
        idRelation = ''
        , idRelation2 = ''
        , relationType = ''

        , idUserLogON
        , idSucursalLogON
       
    } = req.body;

    //console.log(req.body)

    //const dbConnectionNEW = await createConexion();

    try{

        var OSQL = await dbConnection.query(`call getAutorizacionesByRelation(
            '${ idRelation }'
            , '${ idRelation2 }'
            , '${ relationType }'
            )`)

        if(OSQL.length == 0){

            res.json({
                status:0,
                message:"Ejecutado correctamente.",
                data:{
                    count: 0,
                    rows: null
                }
            });

        }
        else{

            const iRows = ( OSQL.length > 0 ? OSQL[0].iRows: 0 );
            
            res.json({
                status: 0,
                message: "Ejecutado correctamente.",
                data:{
                    count: iRows,
                    rows: OSQL
                }
            });
            
        }

        //await dbConnectionNEW.close();
        
    }catch(error){

        //await dbConnectionNEW.close();
      
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

// Firma de una persona (analisis/054): identifica QUIÉN es por su código
// de autorización o por el comprobante de rostro de un solo uso (020),
// sin exigir ninguna acción; quien llama revisa lo que corresponda. El
// código viaja al servidor y se compara aquí: nunca se acepta un idUser
// dicho por el navegador.
//
// oFirma: { authorizationCode } o { ticket }. Regresa { ok, idUser } o
// { ok: false, message }.
const fn_identificarFirma = async(oFirma, sReferencia = 'Firma') => {

    const sCodigo = String(oFirma?.authorizationCode ?? '').trim();
    const sTicket = String(oFirma?.ticket ?? '').trim();

    if (sCodigo) {

        const users = await dbConnection.query(
            `SELECT idUser FROM users
             WHERE authorizationCode = :sCodigo AND active = 1
             LIMIT 1`,
            { replacements: { sCodigo }, type: dbConnection.QueryTypes.SELECT }
        );

        if (users.length === 0) {
            return { ok: false, message: 'El código de autorización no corresponde a ningún usuario activo.' };
        }
        return { ok: true, idUser: Number(users[0].idUser) };
    }

    if (sTicket) {

        const oComprobante = fn_validarComprobante(sTicket, { proposito: 'AUTORIZACION', tipoPersona: 'USUARIO', bGastar: true });
        if (!oComprobante.ok) {
            return { ok: false, message: oComprobante.message };
        }

        const idUser = Number(oComprobante.datos.idPersona);
        const [user] = await dbConnection.query(
            `SELECT idUser FROM users WHERE idUser = :idUser AND active = 1 LIMIT 1`,
            { replacements: { idUser }, type: dbConnection.QueryTypes.SELECT }
        );
        if (!user) {
            return { ok: false, message: 'La persona identificada no es un usuario activo.' };
        }

        await fn_logExitoComprobante(oComprobante.datos, sReferencia);
        return { ok: true, idUser };
    }

    return { ok: false, message: 'Falta la firma (código de autorización o rostro).' };
};

module.exports = {
    fn_identificarFirma
    , authorizationActionAPI
    , authorizationAction
    , authorizationActionByFace
    , getAutorizacionesByRelation
  }