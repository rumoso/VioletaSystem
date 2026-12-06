const { response } = require('express');
const bcryptjs = require('bcryptjs');
const moment = require('moment');

const { dbConnection } = require('../database/config');
const { fn_responderCombo } = require('../helpers/busquedaCombo');
const { TIPO_ROL } = require('../helpers/constantes');
const { fn_paginaListado, fn_busquedaPalabras, fn_ordenListado } = require('../helpers/busquedaListado');


const getRolesForAddUser = async(req, res = response) => {

    // Combo estándar (helpers/busquedaCombo.js, analisis/046): búsqueda
    // simple (catálogo de una frase), paginada y con total. Antes
    // llamaba al SP getRolesForAddUser pegando la búsqueda en el SQL; mismo filtro
    // y orden. Sin start/limit, el mismo tope de antes (5).
    // Solo los puestos que el usuario todavía no tiene.
    const { idUser } = req.body;

    return fn_responderCombo( req, res, {
        sSelect: `R.idRol, R.name`,
        sFrom: `roles AS R LEFT JOIN rolesconfig AS RC ON RC.idUser = :idUser AND R.idRol = RC.idRol`,
        sWhere: `R.active = 1 AND RC.idRolConfig IS NULL`,
        replacements: { idUser: Number( idUser ) || 0 },
        sTexto: `R.name`,
        sDesempate: `R.idRol DESC`,
        bPorPalabras: false,
        iDefault: 5
    }, { iStatusVacio: 3, iStatusError: 2 });

};

const getRolesByIdUser = async(req, res = response) => {

    const {
      idUser
    } = req.body;
  
    //console.log(req.body)
    var OSQL = await dbConnection.query(`call getRolesByIdUser( ${ idUser } )`)
  
    if(OSQL.length == 0){
  
          res.json({
              status:0,
              message:"No se encontró información.",
              data: null
          });
  
      }
      else{
  
          res.json({
              status:0,
              message:"Ejecutado correctamente.",
              data: OSQL
          });
  
      }
  
};

const insertRolByIdUser = async(req, res = response) => {

    const {
        idUser
        , idRol
    } = req.body;

    try{

        //console.log(req.body)
        var OSQL = await dbConnection.query(`call insertRolByIdUser( ${ idUser }, ${ idRol } )`)
        
        if(OSQL.length == 0){
        
                res.json({
                    status:0,
                    message:"No se encontró información.",
                    data: null
                });
        
            }
            else{
        
                res.json({
                    status:0,
                    message: OSQL[0].message,
                    data: OSQL
                });
        
            }

    }catch(error){
            
        res.status(500).json({
            status:2,
            message:"Sucedió un error inesperado",
            data: error.message
        });
    }

};

const deleteRolByIdUser = async(req, res = response) => {

    const {
        idUser
        , idRol
    } = req.body;

    //console.log(req.body)
    var OSQL = await dbConnection.query(`call deleteRolByIdUser( ${ idUser }, ${ idRol } )`)

    if(OSQL.length == 0){

        res.json({
            status:0,
            message:"No se encontró información.",
            data: null
        });

    }
    else{

        res.json({
            status:0,
            message:"Eliminado correctamente.",
            data: OSQL
        });

    }

};

const getRolesListWithPage = async(req, res = response) => {

    const idUserLogON = req.header('idUserLogON')

    const {
        search = '', limiter = 10, start = 0
    } = req.body;

    //console.log(req.body)

    try{

        // analisis/061: consulta directa (antes SP getRolesListWithPage, se
        // queda sin uso). Nombre + descripción por palabras; relevancia y
        // después R.bSistema DESC, R.idRol DESC.
        const oBusq = fn_busquedaPalabras( "CONCAT_WS( ' ', R.name, R.description )", search, 'bqTxt' );
        const oPagina = fn_paginaListado( start, limiter );

        const [ oCuenta ] = await dbConnection.query(
            `SELECT COUNT(*) AS iRows FROM roles as R WHERE ${ oBusq.sWhere }`,
            { replacements: oBusq.oReplacements, type: dbConnection.QueryTypes.SELECT }
        );

        var OSQL = await dbConnection.query(
            `SELECT
            :iRows AS iRows
            , R.idRol
            , R.createDate
            , R.name
            , R.description
            , R.active
            , R.idTipoRol
            , IFNULL( RT.nombre, '' ) AS tipoRolDesc
            , R.bSistema
            FROM roles as R
            LEFT JOIN roles_tipo AS RT ON RT.idTipoRol = R.idTipoRol
            WHERE ${ oBusq.sWhere }
            ORDER BY ${ fn_ordenListado( [ oBusq ], 'R.bSistema DESC, R.idRol DESC' ) }
            LIMIT :start, :limiter`,
            { replacements: { ...oBusq.oReplacements, ...oPagina, iRows: Number( oCuenta?.iRows ) || 0 }, type: dbConnection.QueryTypes.SELECT }
        )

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
        
    }catch(error){
        
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }
};

const insertRol = async(req, res) => {
    
    const {
        name = '',
        description = '',
        idTipoRol = null,

        idUserLogON,
        idSucursalLogON

    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    try{

        // El SP rechaza el tipo 3: es exclusivo del puesto de sistema.
        var OSQL = await dbConnection.query(
            `call insertRol(:oGetDateNow, :name, :description, :idTipoRol, :idUserLogON)`,
            {
                replacements: { oGetDateNow, name, description, idTipoRol: Number(idTipoRol) > 0 ? Number(idTipoRol) : null, idUserLogON },
                type: dbConnection.QueryTypes.RAW
            }
        )

        res.json({
            status: OSQL[0].out_id > 0 ? 0 : 1,
            message: OSQL[0].message,
            insertID: OSQL[0].out_id
        });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
}

const updateRol = async(req, res) => {
   
    const {
        idRol,
        name = '',
        description = '',
        active,
        idTipoRol = null
    } = req.body;

    try{

        // El SP protege los puestos de sistema (bSistema = 1): no cambian
        // nombre, tipo ni estatus.
        var OSQL = await dbConnection.query(
            `call updateRol(:idRol, :name, :description, :active, :idTipoRol)`,
            {
                replacements: { idRol, name, description, active: active ? 1 : 0, idTipoRol: Number(idTipoRol) > 0 ? Number(idTipoRol) : null },
                type: dbConnection.QueryTypes.RAW
            }
        )

        res.json({
            status: OSQL[0].out_id > 0 ? 0 : 1,
            message: OSQL[0].message
        });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
}

const getRolByID = async(req, res = response) => {

    const {
        idRol
    } = req.body;

    //console.log(req.body)

    try{
        
        var OSQL = await dbConnection.query(`call getRolByID(:idRol)`, { replacements: { idRol }, type: dbConnection.QueryTypes.RAW })

        if(OSQL.length == 0){

            res.json({
                status: 0,
                message: "No se encontró el usuario.",
                data: null
            });

        }
        else{

            res.json({
                status: 0,
                message: "Ejecutado correctamente.",
                data: OSQL[0]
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


// Tipos de puesto asignables desde la pantalla de Puestos. El tipo 3
// (EMPLEADO) no se lista: es exclusivo del puesto de sistema "Empleado".
const cbxGetTiposRol = async(req, res = response) => {

    try {

        const rows = await dbConnection.query(
            `SELECT idTipoRol, clave, nombre
             FROM roles_tipo
             WHERE active = 1 AND idTipoRol <> :idTipoEmpleado
             ORDER BY idTipoRol`,
            { replacements: { idTipoEmpleado: TIPO_ROL.EMPLEADO }, type: dbConnection.QueryTypes.SELECT }
        );

        res.json({ status: 0, message: 'Ejecutado correctamente.', data: rows });

    } catch (error) {
        res.json({ status: 2, message: 'Sucedió un error inesperado', data: error.message });
    }
};

module.exports = {
    cbxGetTiposRol
    , getRolesForAddUser
    , getRolesByIdUser
    , insertRolByIdUser
    , deleteRolByIdUser

    , getRolesListWithPage
    , insertRol
    , updateRol
    , getRolByID
}