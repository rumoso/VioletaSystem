const { response } = require('express');
const bcryptjs = require('bcryptjs');

const { dbConnection } = require('../database/config');
const { fn_responderCombo } = require('../helpers/busquedaCombo');

const getCajasBySec = async(req, res = response) => {

    // Combo estándar (helpers/busquedaCombo.js, analisis/046): búsqueda
    // simple (catálogo de una frase), paginada y con total. Antes
    // llamaba al SP getCajasBySec pegando la búsqueda en el SQL; mismo filtro
    // y orden. Sin start/limit, el mismo tope de antes (5).
    const { idUser, idSucursalLogON } = req.body;

    return fn_responderCombo( req, res, {
        sSelect: `C.idCaja, C.createDate, C.idSucursal, C.name, C.idPrinter, P.printerName, C.active`,
        sFrom: `cajas AS C
            INNER JOIN printers AS P ON C.idPrinter = P.idPrinter
            INNER JOIN sucursalesconfig AS SC ON C.idSucursal = SC.idSucursal`,
        sWhere: `SC.idUser = :idUser AND ( :idSucursal = 0 OR C.idSucursal = :idSucursal )`,
        replacements: { idUser: Number( idUser ) || 0, idSucursal: Number( idSucursalLogON ) || 0 },
        sTexto: `C.name`,
        sDesempate: `C.idCaja ASC`,
        bPorPalabras: false,
        iDefault: 5
    }, { iStatusVacio: 1, iStatusError: 2 });

};

const getSelectCajaByIdUser = async(req, res = response) => {

    const {
        idUser
    } = req.body;

    //console.log(req.body)

    try
    {

        var OSQL = await dbConnection.query(`call getSelectCajaByIdUser( ${ idUser } )`)

        if(OSQL.length == 0)
        {

            res.json({
            status: 1,
            message:"No tiene caja seleccionada.",
            data: null
            });

        }
        else
        {

            res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: OSQL[0]
            });

        }

    
    }
    catch( error ){
        
        res.json({
            status: 2,
            message:"Sucedió un error inesperado",
            data: error.message
        });
    }

};

const insertSelectCaja = async(req, res) => {

    const {
      idUser
      , idCaja

      , idUserLogON
      , idSucursalLogON
    } = req.body;
  
    //console.log(req.body)
  
    try{
  
        var OSQL = await dbConnection.query(`call insertSelectCaja(
            ${ idUser }
            ,${ idCaja }
            , ${ idUserLogON }
            )`)
  
          if(OSQL.length == 0){
    
              res.json({
                  status: 1,
                  message:"No se registró la entrada a la caja."
              });
      
          }
          else{

            //console.log( OSQL )
  
              res.json({
                  status: OSQL[0].out_id > 0 ? 0 : 1,
                  message: OSQL[0].message,
                  insertID: OSQL[0].out_id
              });
      
          }
        
    }catch(error){
  
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }
  }
  
const deleteSelectCaja = async(req, res) => {
    
    const {
        idUser
        , idCaja
    } = req.body;

    //console.log(req.body)

    try{

        var OSQL = await dbConnection.query(`call deleteSelectCaja(
            ${ idUser }
            ,${ idCaja }
            )`)

        res.json({
            status: 0,
            message: "Se guardó con éxito.",
            insertID: OSQL[0].iRows
        });
        
    }catch( error ){
        
        res.status(500).json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
}

const getCajaByID = async(req, res = response) => {

    const {
        idCaja
    } = req.body;

    //console.log(req.body)

    try{

        var OSQL = await dbConnection.query(`call getCajaByID( ${ idCaja } )`)

        if(OSQL.length == 0){

            res.json({
                status: 0,
                message: "No se encontró información.",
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


module.exports = {
    getCajasBySec
    , getSelectCajaByIdUser
    , insertSelectCaja
    , deleteSelectCaja
    , getCajaByID
  }