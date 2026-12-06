const { response } = require('express');
const bcryptjs = require('bcryptjs');

const { dbConnection } = require('../database/config');
const { fn_ejecutarCombo } = require('../helpers/busquedaCombo');
const { fn_paginaListado, fn_busquedaPalabras, fn_combinarBusquedas, fn_ordenListado } = require('../helpers/busquedaListado');

// analisis/061: filtro COMÚN de Clientes (listado y encabezado de dinero
// electrónico). Apellidos y Nombre siguen separados, cada uno por
// palabras; se suman sus relevancias. Antes SP getCustomersListWithPage y
// getSUMDineroElectHeader (se quedan sin uso).
const fn_clientesFiltro = ( body = {} ) => {

    const {
        createDateStart = ''
        , createDateEnd = ''
        , name = ''
        , lastName = ''
    } = body;

    const oApe = fn_busquedaPalabras( 'C.lastName', lastName, 'bqApe' );
    const oNom = fn_busquedaPalabras( 'C.name', name, 'bqNom' );
    const oBusq = fn_combinarBusquedas([ oApe, oNom ]);

    // Sin fecha de inicio no se filtra por fecha (como el SP). Se decide
    // aquí: MySQL no deja comparar un DATETIME contra '' aunque el OR ya
    // lo descarte.
    const sFecha = String( createDateStart || '' ) === ''
        ? '1 = 1'
        : 'C.createDate BETWEEN :createDateStart AND :createDateEnd';

    return {
        sWhere: `${ sFecha }
            AND ${ oBusq.sWhere }`,
        sOrderBy: fn_ordenListado( [ oApe, oNom ], 'C.idCustomer DESC' ),
        oReplacements: {
            createDateStart: createDateStart ?? '', createDateEnd: createDateEnd ?? '',
            ...oBusq.oReplacements
        }
    };
};

const getCustomersListWithPage = async(req, res = response) => {

    const {
        limiter = 10
        , start = 0
    } = req.body;

    ////console.log(req.body)

    try{

        const oFiltro = fn_clientesFiltro( req.body );
        const oPagina = fn_paginaListado( start, limiter );

        const [ oCuenta ] = await dbConnection.query(
            `SELECT COUNT(*) AS iRows FROM customers as C WHERE ${ oFiltro.sWhere }`,
            { replacements: oFiltro.oReplacements, type: dbConnection.QueryTypes.SELECT }
        );
        const iRows = Number( oCuenta?.iRows ) || 0;

        var OSQL = await dbConnection.query(
            `SELECT
            :iRows AS iRows
            , C.idCustomer
            , C.createDate
            , C.name
            , C.lastName
            , C.address
            , C.tel
            , C.eMail
            , IFNULL( EMM.electronicMoneySum ,0) AS electronicMoneySum
            , C.active
            FROM customers as C
            LEFT JOIN
            (
                SELECT EM.idCustomer, ROUND( SUM( EM.amount ) ,2) AS electronicMoneySum
                FROM electronic_money AS EM
                WHERE EM.active = 1
                GROUP BY EM.idCustomer
            ) AS EMM ON EMM.idCustomer = C.idCustomer
            WHERE ${ oFiltro.sWhere }
            ORDER BY ${ oFiltro.sOrderBy }
            LIMIT :start, :limiter`,
            { replacements: { ...oFiltro.oReplacements, ...oPagina, iRows }, type: dbConnection.QueryTypes.SELECT }
        )

        if(OSQL.length == 0){

            res.json({
                status: 0,
                message: "No se encontró información.",
                data:{
                    count: 0,
                    rows: null
                }
            });

        }
        else{

            // Encabezado con el MISMO filtro que la lista.
            var OSQL_getSUMDineroElectHeader = await dbConnection.query(
                `SELECT SUM( EM.amount ) AS sumDineroElectronico
                FROM customers AS C
                INNER JOIN electronic_money AS EM ON C.idCustomer = EM.idCustomer
                WHERE C.active = 1
                AND EM.active = 1
                AND ${ oFiltro.sWhere }`,
                { replacements: oFiltro.oReplacements, type: dbConnection.QueryTypes.SELECT }
            )

            res.json({
                status: 0,
                message: "Ejecutado correctamente.",
                data:{
                    count: iRows,
                    rows: OSQL,
                    header: OSQL_getSUMDineroElectHeader[0]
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

const getCustomerByID = async(req, res = response) => {

    const {
        idCustomer
    } = req.body;
  
    //////console.log(req.body)
    var OSQL = await dbConnection.query(
            `call getCustomerByID(:idCustomer)`,
            { replacements: { idCustomer: idCustomer }, type: dbConnection.QueryTypes.RAW }
        )
  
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
  
  };

const insertCustomer = async(req, res) => {
   
  const {
    idUser
    , name = ''
    , lastName = ''
    , address = ''
    , tel = ''
    , eMail = ''
    , active

    , idUserLogON
    , idSucursalLogON

  } = req.body;

  //////console.log(req.body)

  try{

      var OSQL = await dbConnection.query(
            `call insertCustomer(:name, :lastName, :address, :tel, :eMail, :active, :idUserLogON)`,
            { replacements: { name: name.trim(), lastName: lastName.trim(), address: address.trim(), tel: tel.trim(), eMail: eMail.trim(), active: active, idUserLogON: idUserLogON }, type: dbConnection.QueryTypes.RAW }
        )

        if(OSQL.length == 0){
  
            res.json({
                status: 1,
                message: "No se registró el cliente."
            });
    
        }
        else{

            res.json({
                status: 0,
                message: "Cliente guardado con éxito.",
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

const updateCustomer = async(req, res) => {
   
  const {
    idCustomer

    , name = ''
    , lastName = ''
    , address = ''
    , tel = ''
    , eMail = ''
    , active

    , idUser
  } = req.body;

  //////console.log(req.body)

  try{

        var OSQL = await dbConnection.query(
            `call updateCustomer(:idCustomer, :name, :lastName, :address, :tel, :eMail, :active)`,
            { replacements: { idCustomer: idCustomer, name: name.trim(), lastName: lastName.trim(), address: address.trim(), tel: tel.trim(), eMail: eMail.trim(), active: active }, type: dbConnection.QueryTypes.RAW }
        );

        var ODeleteSync_up = await dbConnection.query(
            `call deleteSync_up('Customers', :idCustomer)`,
            { replacements: { idCustomer: idCustomer }, type: dbConnection.QueryTypes.RAW }
        );

      res.json({
          status: 0,
          message: "Cliente actualizado con éxito.",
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

const deleteCustomer = async(req, res) => {
   
  const {
    idCustomer
  } = req.body;

  //////console.log(req.body)

  try{

      var OSQL = await dbConnection.query(
            `call deleteCustomer(:idCustomer)`,
            { replacements: { idCustomer: idCustomer }, type: dbConnection.QueryTypes.RAW }
        )

        var ODeleteSync_up = await dbConnection.query(
            `call deleteSync_up('Customers', :idCustomer)`,
            { replacements: { idCustomer: idCustomer }, type: dbConnection.QueryTypes.RAW }
        );

      res.json({
          status:0,
          message:"Cliente deshabilitado con éxito.",
          insertID: OSQL[0].out_id
      });
      
  }catch(error){
      
      res.json({
          status:2,
          message:"Sucedió un error inesperado",
          data: error.message
      });
  }
}

const cbxGetCustomersCombo = async(req, res = response) => {

    try{

        // Combo estándar (helpers/busquedaCombo.js): palabra por palabra,
        // primero el que coincide con más palabras; empate, el cliente más
        // nuevo. Paginado para el scroll infinito (con total en la primera
        // página); sin start/limit, 5 como antes.
        const sTexto = `CONCAT( C.lastName, ' ', C.name, ' - ', C.tel, ' - ', C.address)`;
        const { aRows, iTotal } = await fn_ejecutarCombo({
            sSelect: `C.idCustomer, ${ sTexto } AS name`,
            sFrom: `customers AS C`,
            sWhere: `C.active = 1`,
            sTexto,
            sDesempate: `C.idCustomer DESC`,
            body: req.body
        });

        if(aRows.length == 0){

                res.json({
                    status: 2,
                    message: "No se encontró información.",
                    data: null,
                    total: iTotal
                });

            }
            else{

                res.json({
                    status: 0,
                    message: "Ejecutado correctamente.",
                    data: aRows,
                    total: iTotal
                });

            }

    }catch(error){
        
        res.json({
            status: 3,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }
  
  };



module.exports = {
    getCustomersListWithPage
    , getCustomerByID
    , insertCustomer
    , updateCustomer
    , deleteCustomer
    , cbxGetCustomersCombo
    
  }