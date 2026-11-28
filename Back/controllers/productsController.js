const { response } = require('express');
const bcryptjs = require('bcryptjs');
const moment = require('moment');

const { createConexion, dbConnection, dbSPConnection } = require('../database/config');
const Product = require('../models/Product');
const { fn_ejecutarCombo } = require('../helpers/busquedaCombo');

const getProductsListWithPage = async(req, res = response) => {

    const {
        idUser
        , idSucursal
        , createDateStart = ''
        , createDateEnd = ''
        , barCode = ''
        , name = ''
        , idFamily = 0
        , idGroup = 0
        , idQuality = 0
        , idOrigin = 0

        , search = ''
        , limiter = 10
        , start = 0

    } = req.body;

    let responseData = {
        status: -1,
        message: '',
        data: null
    };

    //console.log(req.body)

    try{

        var OSQL = await dbConnection.query(
            `call getProductsListWithPage(
            :idUser, :idSucursal,
            :createDateStart, :createDateEnd,
            :barCode, :name,
            :idFamily, :idGroup, :idQuality, :idOrigin,
            :search, :start, :limiter
            )`,
            { replacements: { idUser, idSucursal, createDateStart: createDateStart.substring(0,10), createDateEnd: createDateEnd.substring(0,10), barCode, name, idFamily, idGroup, idQuality, idOrigin, search, start, limiter }, type: dbConnection.QueryTypes.RAW }
        )

        if(OSQL.length == 0){

            responseData = {
                status: 0,
                message: "Ejecutado correctamente.",
                data:
                {
                    count: 0,
                    rows: null
                }
            };

        }
        else{

            const iRows = ( OSQL.length > 0 ? OSQL[0].iRows: 0 );

            responseData = {
                status: 0,
                message: "Ejecutado correctamente.",
                data:{
                    count: iRows,
                    rows: OSQL
                }
            };

        }

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }

    res.json(responseData);

};

const getProductByID = async(req, res = response) => {

    const {
        idProduct
    } = req.body;

    //console.log(req.body)

    try{

        var OSQL = await dbConnection.query(`call getProductByID(${ idProduct })`)

        if(OSQL.length == 0){

            res.json({
                status: 0,
                message: "No se encontró el usuario.",
                data: null
            });

        }
        else{

            // `bSalable` no viene en el SP: se lee aparte.
            const [oSalable] = await dbConnection.query(
                `SELECT bSalable FROM products WHERE idProduct = :idProduct LIMIT 1`,
                { replacements: { idProduct }, type: dbConnection.QueryTypes.SELECT }
            );

            res.json({
                status: 0,
                message: "Ejecutado correctamente.",
                data: { ...OSQL[0], bSalable: oSalable ? Number(oSalable.bSalable) : 1 }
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

// "Se vende" del catálogo de productos. Un producto que no se vende
// (los de metal, que solo llevan el control del inventario) no sale en
// los combos de producto. Sin el dato, se vende.
const _fn_guardarSalable = async(idProduct, bSalable) => {

    if (!(Number(idProduct) > 0) || bSalable === undefined || bSalable === null) {
        return;
    }

    const bVende = !( bSalable === false || bSalable === 'false' || Number(bSalable) === 0 );

    await dbConnection.query(
        `UPDATE products SET bSalable = :bSalable WHERE idProduct = :idProduct`,
        { replacements: { bSalable: bVende ? 1 : 0, idProduct }, type: dbConnection.QueryTypes.UPDATE }
    );
};

const insertProduct = async(req, res) => {

    const {
        idUser,
        idSucursal,
        idFamily,
        idGroup,
        idQuality,
        idOrigin,
        idSupplier = 0,

        barCode,
        name,
        gramos,
        cost = 0,
        price = 0,
        active,
        addInv = 0,

        noEntrada = '',

        idUserLogON,
        idSucursalLogON
    } = req.body;

    //console.log(req.body)

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    var bOK = false;

    try{

        // analisis/036: familia, calidad y origen deben ser del grupo.
        const sNoCorresponde = await _fn_validarGrupoProducto({ idGroup, idFamily, idQuality, idOrigin });
        if( sNoCorresponde ){
            return res.json({ status: 1, message: sNoCorresponde });
        }

        var OSQL = await dbConnection.query(
            `call insertProduct(
            :idSucursal, :idFamily, :idGroup, :idQuality, :idOrigin, :idSupplier,
            :barCode, :name, :gramos, :cost, :price, :active,
            :addInv, :noEntrada, :oGetDateNow, :idUserLogON
            )`,
            { replacements: { idSucursal, idFamily, idGroup, idQuality, idOrigin, idSupplier, barCode, name, gramos, cost, price, active, addInv, noEntrada, oGetDateNow, idUserLogON }, type: dbConnection.QueryTypes.RAW }
        )

        if(OSQL.length == 0){

            res.json({
                status: 1,
                message: "No se registró el producto."
            });

        }else{

            if (OSQL[0].out_id > 0) {
                await _fn_guardarSalable(OSQL[0].out_id, req.body.bSalable);
            }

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

const updateProduct = async(req, res) => {

    const {
        idProduct,
        idSucursal,

        idFamily,
        idGroup,
        idQuality,
        idOrigin,
        idSupplier = 0,

        barCode,
        name,
        gramos,
        cost = 0,
        price = 0,
        active,

        idUser
    } = req.body;

    //console.log(req.body)

    try{

        // analisis/036: familia, calidad y origen deben ser del grupo.
        const sNoCorresponde = await _fn_validarGrupoProducto({ idGroup, idFamily, idQuality, idOrigin });
        if( sNoCorresponde ){
            return res.json({ status: 1, message: sNoCorresponde });
        }

        var OSQL = await dbConnection.query(
            `call updateProduct(
            :idProduct, :idSucursal, :idFamily, :idGroup, :idQuality, :idOrigin, :idSupplier,
            :barCode, :name, :gramos, :cost, :price, :active
            )`,
            { replacements: { idProduct, idSucursal, idFamily, idGroup, idQuality, idOrigin, idSupplier, barCode, name, gramos, cost, price, active }, type: dbConnection.QueryTypes.RAW }
        );

        if (OSQL[0].out_id > 0) {
            await _fn_guardarSalable(idProduct, req.body.bSalable);
        }

        res.json({
            status: OSQL[0].out_id > 0 ? 0 : 1,
            message: OSQL[0].message,
            insertID: OSQL[0].out_id
        });

    }catch(error){

        res.status(500).json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error
        });

    }
}

const cbxGetProductsCombo = async(req, res = response) => {

    const {
        iOption = 1
        , idUserLogON
    } = req.body;

    try{

        // Combo estándar (helpers/busquedaCombo.js), búsqueda por palabras
        // sobre el texto que ve el usuario (código - nombre). Mismos filtros
        // que el SP cbxGetProductsCombo: activo, vendible, de las sucursales
        // del usuario y, salvo iOption 2, con existencia. Antes la búsqueda
        // se pegaba directo en el SQL; ahora todo va como parámetro.
        // Sin start/limit, 5 como antes.
        const sTexto = `CONCAT( P.barCode, ' - ', P.name)`;

        // Existencia (analisis/047). Antes se sumaba TODO inventarylog en
        // cada búsqueda. Con iOption 2 (todas las pantallas de hoy) la
        // existencia solo se muestra: se suma por producto, y solo para los
        // de la página. Con otro iOption la existencia es parte del filtro
        // ("solo con existencia"), así que ahí sí se suma antes.
        const bSoloConExistencia = Number( iOption ) !== 2;
        const sExistenciaProducto = `IFNULL( (
                    SELECT ROUND( SUM( IL.cantidad ), 2)
                    FROM inventarylog AS IL
                    WHERE IL.idProduct = P.idProduct
                      AND IL.active = 1 AND IL.firmaVer = 1 AND IL.firmaMost = 1
                ), 0)`;

        const { aRows, iTotal } = await fn_ejecutarCombo({
            sSelect: `P.idProduct
                , P.barCode
                , ROUND( P.cost, 2) AS cost
                , ROUND( P.cost * 1.30, 2) AS costPlusPorcent
                , ROUND( P.price, 2) AS price
                , P.name
                , ${ sTexto } AS nameConcat
                , ${ bSoloConExistencia ? 'IFNULL( IIL.catInventary, 0)' : sExistenciaProducto } AS catInventary`,
            sFrom: `products AS P
                ${ bSoloConExistencia ? `LEFT JOIN (
                    SELECT IL.idProduct, ROUND( SUM( IL.cantidad ), 2) AS catInventary
                    FROM inventarylog AS IL
                    WHERE IL.active = 1 AND IL.firmaVer = 1 AND IL.firmaMost = 1
                    GROUP BY IL.idProduct
                ) AS IIL ON IIL.idProduct = P.idProduct` : '' }
                INNER JOIN sucursalesconfig AS SC ON P.idSucursal = SC.idSucursal`,
            sWhere: `P.active = 1
                AND P.bSalable = 1
                AND SC.idUser = :idUser
                ${ bSoloConExistencia ? 'AND IIL.catInventary > 0' : '' }`,
            replacements: { idUser: Number( idUserLogON ) || 0 },
            sTexto,
            sDesempate: `P.idProduct DESC`,
            body: req.body
        });

        if(aRows.length == 0){

                res.json({
                    status:3,
                    message:"No se encontró información.",
                    data: null,
                    total: iTotal
                });

            }
            else{

                res.json({
                    status:0,
                    message:"Ejecutado correctamente.",
                    data: aRows,
                    total: iTotal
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

const getProductByBarCode = async(req, res = response) => {

    const {
        idUser,
        barCode
    } = req.body;

    //console.log(req.body)

    try{

        var OSQL = await dbConnection.query(
            `call getProductByBarCode(:barCode, :idUser)`,
            { replacements: { barCode, idUser }, type: dbConnection.QueryTypes.RAW }
        )

        if(OSQL.length == 0){

            res.json({
                status: 1,
                message:"No se encontró el producto.",
                data: null
            });

        }
        else{

            // En la venta (bSoloVendibles) un producto que no se vende se
            // rechaza aunque se teclee o escanee su código. El catálogo y
            // las entradas de inventario lo siguen encontrando.
            const bSoloVendibles = req.body.bSoloVendibles === true || Number(req.body.bSoloVendibles) === 1;

            if (bSoloVendibles) {

                const [oSalable] = await dbConnection.query(
                    `SELECT bSalable FROM products WHERE idProduct = :idProduct LIMIT 1`,
                    { replacements: { idProduct: OSQL[0].idProduct }, type: dbConnection.QueryTypes.SELECT }
                );

                if (oSalable && Number(oSalable.bSalable) === 0) {
                    return res.json({
                        status: 1,
                        message: "Este producto no se vende.",
                        data: null
                    });
                }
            }

            res.json({
                status: 0,
                message:"Ejecutado correctamente.",
                data: OSQL[0]
            });

        }

    }catch(error){

        res.status(500).json({
            status: 2,
            message:"Sucedió un error inesperado",
            data: error.message
        });
    }

};

const getInventaryListWithPage = async(req, res = response) => {

    const {
        idUser
        , idSucursal
        , barCode = ''
        , name = ''
        , idFamily = 0
        , idGroup = 0
        , idQuality = 0
        , idOrigin = 0
        , iConInventario = 0
        , iInventarioNegativo = 0

        , search = ''
        , limiter = 10
        , start = 0


    } = req.body;

    //console.log(req.body)

    //const dbConnectionNEW = await createConexion();

    try{

        var OSQL = await dbConnection.query(
            `call getInventaryListWithPage(
            :idUser, :idSucursal,
            :barCode, :name,
            :idFamily, :idGroup, :idQuality, :idOrigin, :iConInventario, :iInventarioNegativo,
            :search, :start, :limiter
            )`,
            { replacements: { idUser, idSucursal, barCode, name, idFamily, idGroup, idQuality, idOrigin, iConInventario, iInventarioNegativo, search, start, limiter }, type: dbConnection.QueryTypes.RAW }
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
                status:0,
                message:"Ejecutado correctamente.",
                data:{
                count: iRows,
                rows: OSQL
                }
            });

        }

        //await dbConnectionNEW.close();

    }catch(error){

        //await dbConnectionNEW.close();

        res.status(500).json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }
};

const getInventaryBySucursal = async(req, res = response) => {

    const {
        idUser
        , idSucursal
        , barCode = ''
        , name = ''
        , idFamily = 0
        , idGroup = 0
        , idQuality = 0
        , idOrigin = 0
        , iConInventario = 0
        , iInventarioNegativo = 0

    } = req.body;

    //console.log(req.body)

    //const dbConnectionNEW = await createConexion();

    try{

        var OSQL = await dbConnection.query(
            `call getInventaryBySucursal(
            :idUser, :idSucursal,
            :barCode, :name,
            :idFamily, :idGroup, :idQuality, :idOrigin, :iConInventario, :iInventarioNegativo
            )`,
            { replacements: { idUser, idSucursal, barCode, name, idFamily, idGroup, idQuality, idOrigin, iConInventario, iInventarioNegativo }, type: dbConnection.QueryTypes.RAW }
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
                status:0,
                message:"Ejecutado correctamente.",
                data:{
                count: iRows,
                rows: OSQL
                }
            });

        }

        //await dbConnectionNEW.close();

    }catch(error){

        //await dbConnectionNEW.close();

        res.status(500).json({
            status:2,
            message:"Sucedió un error inesperado",
            data: error.message
        });
    }
};

const disableProduct = async(req, res) => {

    const {
        idProduct
    } = req.body;

    //console.log(req.body)

    try{

        var OSQL = await dbConnection.query(`call disableProduct(
            ${ idProduct }
            )`)

          var ODeleteSync_up = await dbConnection.query(`call deleteSync_up( 'Products', ${ idProduct } )`);

        res.json({
            status: 0,
            message: "Product deshabilitado con éxito.",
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

const getInventarylogByIdProductWithPage = async(req, res = response) => {

    const {
        idProduct

        , search = ''
        , limiter = 10
        , start = 0

    } = req.body;

    //console.log(req.body)

    try{

        var OSQL = await dbConnection.query(`call getInventarylogByIdProductWithPage(
            ${ idProduct }

            ,'${ search }'
            ,${ start }
            ,${ limiter }
            )`)

        if(OSQL.length == 0){

            res.json({
                status: 0,
                message: "Ejecutado correctamente.",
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

const insertInventaryLog = async(req, res) => {

    const {
        idProduct
        , cantidad
        , description
        , noEntrada = ''

        , idUserAutorizante = 0

        , newCost = 0
        , newPrice = 0

        , idUserLogON
        , idSucursalLogON
    } = req.body;

    //console.log(req.body)

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    try{

        var firmaVer = 0;
        var firmaMost = 0;

        if( cantidad < 0 ){
            firmaVer = 1;
            firmaMost = 1;
        }

        var OSQL = await dbConnection.query(`call insertInventaryLog(
            '${oGetDateNow}'
            , ${ idProduct }
            , '${ cantidad }'
            , '${ description.trim() }'
            , ${ firmaVer }
            , ${ firmaMost }
            , '${ noEntrada }'
            , 0
            , 0
            , ${ idUserAutorizante }
            , ${ newCost }
            , ${ newPrice }

            , ${ idUserLogON }
            )`)

          if(OSQL.length == 0){

              res.json({
                  status: 1,
                  message: "No se registró el Inventario."
              });

          }
          else{

              res.json({
                  status: 0,
                  message: "Inventario guardado con éxito.",
                  insertID: OSQL[0].out_id
              });

          }

    }catch(error){

        res.status(500).json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
        
    }
}

const startPhysicInventory = async(req, res) => {

    const {
        idSucursal
        , idFamily = 0
        , idGroup = 0

        , idUserLogON
        , idSucursalLogON
    } = req.body;

    //console.log(req.body)

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    try{

        var OSQL = await dbConnection.query(`call generatePhysicInventory(
            '${ oGetDateNow }'
            , ${ idSucursal }
            , ${ idFamily }
            , ${ idGroup }

            , ${ idUserLogON }
        )`)

        ////console.log( OSQL_GetProducts )

        if(OSQL.length == 0){

            res.json({
                status: 1,
                message:"No se inició el inventario físico."
            });

        }
        else{

            res.json({
                status: OSQL[0].out_id.length > 0 ? 0 : 1,
                message: OSQL[0].message,
                insertID: OSQL[0].out_id
            });

        }

    }
    catch(error)
    {

        res.status(500).json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
}

const getPhysicalInventoryListWithPage = async(req, res = response) => {

    const {
        startDate = ''
        , endDate = ''
        , idSucursal
        , idFamily = 0
        , idGroup = 0

        , search = ''
        , limiter = 10
        , start = 0

        , idUserLogON
        , idSucursalLogON
       
    } = req.body;

    //console.log(req.body)

    //const dbConnectionNEW = await createConexion();

    try{

        var OSQL = await dbConnection.query(`call getPhysicalInventoryListWithPage(
            '${ startDate.substring(0, 10) }'
            , '${ endDate.substring(0, 10) }'
            , ${ idSucursal }
            , ${ idFamily }
            , ${ idGroup }

            , '${ search }'
            , ${ start }
            , ${ limiter }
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

const getPhysicalInventoryDetailListWithPage = async(req, res = response) => {

    const {
        iOption = 1
        , idPhysicalInventory

        , search = ''
        , limiter = 10
        , start = 0

        , idUserLogON
        , idSucursalLogON
       
    } = req.body;

    //console.log(req.body)

    try{

        var OSQL = await dbConnection.query(`call getPhysicalInventoryDetail(
            ${ iOption }
            ,'${ idPhysicalInventory }'

            , '${ search }'
            , ${ start }
            , ${ limiter }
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

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

const verifyPhysicalInventoryDetail = async(req, res) => {

    const {
        idPhysicalInventory,
        barCode,
        cantidad = 1,

        idUserLogON,
        idSucursalLogON
    } = req.body;

    //console.log(req.body)

    try{

        var OSQL = await dbConnection.query(
            `call verifyPhysicalInventoryDetail(:idPhysicalInventory, :barCode, :cantidad, :idUserLogON)`,
            { replacements: { idPhysicalInventory, barCode, cantidad, idUserLogON }, type: dbConnection.QueryTypes.RAW }
        )

        if(OSQL.length == 0){

            res.json({
                status: -1,
                message: "No se pudo verificar el producto."
            });

        }
        else{

            res.json({
                status: OSQL[0].out_id,
                message: OSQL[0].message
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

const changeStatusPhysicalInventory = async(req, res) => {
   
    const {
        idPhysicalInventory,
        idStatus,

        auth_idUser = 0,

        idUserLogON,
        idSucursalLogON
    } = req.body;

    //console.log(req.body)

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    try{

        var OSQL = await dbConnection.query(`call changeStatusPhysicalInventory(
        '${ oGetDateNow }'
        ,'${ idPhysicalInventory }'
        ,${ idStatus }

        ,${ auth_idUser }
        ,${ idUserLogON }
        )`)

        res.json({
            status: OSQL[0].out_id.length > 0 ? 0 : 1,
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

const getPhysicalInventoryHeader = async(req, res = response) => {

    const {
        idPhysicalInventory
    } = req.body;

    //console.log(req.body)

    try{

        var OSQL = await dbConnection.query(`call getPhysicalInventoryHeader( '${ idPhysicalInventory }' )`)

        if(OSQL.length == 0){

            res.json({
                status: 1,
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

const updateMostradorPhysicalInventoryDetail = async(req, res) => {
   
    const {
        idPhysicalInventory,
        idPhysicalInventoryDetail,
        cantidad,

        idUserLogON,
        idSucursalLogON
    } = req.body;

    //console.log(req.body)

    try{

        var OSQL = await dbConnection.query(`call updateMostradorPhysicalInventoryDetail(
        '${ idPhysicalInventory }'
        , ${ idPhysicalInventoryDetail }
        , ${ cantidad }

        , ${ idUserLogON }
        )`)

        res.json({
            status: OSQL[0].out_id,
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

const getPhysicalInventoryHeaderBySucursal = async(req, res = response) => {

    const {
        startDate = ''
        , endDate = ''
        , idSucursal
        , idFamily = 0
        , idGroup = 0

        , idUserLogON
        , idSucursalLogON
    } = req.body;

    //console.log(req.body)

    //const dbConnectionNEW = await createConexion();

    try{

        var OSQL = await dbConnection.query(`call getPhysicalInventoryHeaderBySucursal(
            '${ startDate }'
            ,'${ endDate }'
            , ${ idSucursal }
            , ${ idFamily }
            , ${ idGroup }
            , ${ idUserLogON }
            )`)

        if(OSQL.length == 0){

            res.json({
                status: 1,
                message: "No se encontró información.",
                data: null
            });

        }
        else{

            const iRows = ( OSQL.length > 0 ? OSQL[0].iRows: 0 );

            res.json({
                status:0,
                message:"Ejecutado correctamente.",
                data:{
                count: iRows,
                rows: OSQL
                }
            });

        }

        //await dbConnectionNEW.close();

    }catch(error){

        //await dbConnectionNEW.close();

        res.status(500).json({
            status:2,
            message:"Sucedió un error inesperado",
            data: error.message
        });
    }
};

const getAuditPhysicalInventory = async(req, res = response) => {

    const {
        sOption = 'G'
        , idSucursal
        , startDate = ''
        , endDate = ''

        , idUserLogON
        , idSucursalLogON
    } = req.body;

    try{

        var OSQL = await dbConnection.query(
            `call getAuditPhysicalInventory(:sOption, :idSucursal, :startDate, :endDate)`,
            { replacements: { sOption, idSucursal, startDate: startDate.substring(0, 10), endDate: endDate.substring(0, 10) }, type: dbConnection.QueryTypes.RAW }
        )

        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: {
                rows: OSQL
            }
        });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
}

const deletePhysicalInventory = async(req, res = response) => {

    const {
        idPhysicalInventory,

        idUserLogON,
        idSucursalLogON
    } = req.body;

    try{

        var OSQL = await dbConnection.query(
            `call deletePhysicalInventory(:idPhysicalInventory, :idUserLogON)`,
            { replacements: { idPhysicalInventory, idUserLogON }, type: dbConnection.QueryTypes.RAW }
        )

        res.json({
            status: OSQL[0].out_id == 1 ? 0 : 1,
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

// analisis/036: catálogos que se relacionan a grupos (tabla relacionGrupo).
const _OTIPO_RELACION_GRUPO = { Families: 'F', Quality: 'C', Origin: 'O' };

// Ids de grupo válidos y sin repetir de lo que mande el Front.
const _fn_idsGrupo = ( idGroups ) =>
    [ ...new Set( ( Array.isArray( idGroups ) ? idGroups : [] ).map( Number ).filter( id => id > 0 ) ) ];

// analisis/036: la familia, la calidad y el origen deben estar
// relacionados con el grupo del producto. Devuelve el mensaje del primero
// que no corresponda, o '' si todo está bien.
const _fn_validarGrupoProducto = async ({ idGroup, idFamily, idQuality, idOrigin }) => {

    const iGrupo = Number( idGroup ) || 0;
    const aRevisar = [
        { sTipo: 'F', id: Number( idFamily ) || 0, sTabla: 'families', sId: 'idFamily', sEtiqueta: 'La familia' },
        { sTipo: 'C', id: Number( idQuality ) || 0, sTabla: 'quality', sId: 'idQuality', sEtiqueta: 'La calidad' },
        { sTipo: 'O', id: Number( idOrigin ) || 0, sTabla: 'origin', sId: 'idOrigin', sEtiqueta: 'El origen' }
    ];

    const aFilas = await dbConnection.query(
        aRevisar.map( (o, i) =>
            `SELECT ${ i } AS iPos, T.name,
                    EXISTS( SELECT 1 FROM relacionGrupo AS RG
                            WHERE RG.relationType = '${ o.sTipo }' AND RG.idRelation = T.${ o.sId }
                              AND RG.idGroup = :iGrupo ) AS bRelacion
             FROM ${ o.sTabla } AS T WHERE T.${ o.sId } = :id${ i }`
        ).join( ' UNION ALL ' )
        + ` UNION ALL SELECT 9 AS iPos, G.name, 1 AS bRelacion FROM \`groups\` AS G WHERE G.idGroup = :iGrupo`,
        {
            replacements: { iGrupo, id0: aRevisar[0].id, id1: aRevisar[1].id, id2: aRevisar[2].id },
            type: dbConnection.QueryTypes.SELECT
        }
    );

    const oGrupo = aFilas.find( f => Number( f.iPos ) === 9 );
    const sGrupo = oGrupo ? oGrupo.name : 'seleccionado';

    for( let i = 0; i < aRevisar.length; i++ ){
        const oFila = aFilas.find( f => Number( f.iPos ) === i );
        if( oFila && Number( oFila.bRelacion ) !== 1 ){
            return `${ aRevisar[i].sEtiqueta } ${ oFila.name } no pertenece al grupo ${ sGrupo }.`;
        }
    }
    return '';
};

const getCatListWithPage = async(req, res = response) => {

    const {
        sOption = ''

        , search = ''
        , limiter = 10
        , start = 0

        , idUserLogON
        , idSucursalLogON
       
    } = req.body;

    //console.log(req.body)

    //const dbConnectionNEW = await createConexion();

    try{

        var OSQL = await dbConnection.query(
            `call getCatListWithPage(:sOption, :search, :start, :limiter)`,
            {
                replacements: { sOption, search, start: Number(start) || 0, limiter: Number(limiter) || 10 },
                type: dbConnection.QueryTypes.RAW
            }
        )

        if(OSQL.length == 0){

            res.json({
                status: 1,
                message: "No se encontraron datos."
            });

        }
        else{

            const iRows = ( OSQL.length > 0 ? OSQL[0].iRows: 0 );

            // Grupos de cada registro (analisis/036): una sola consulta
            // para los ids de la página. Grupos no lleva relación.
            const sTipo = _OTIPO_RELACION_GRUPO[ sOption ];
            if( sTipo ){
                const aIds = OSQL.map( r => Number( r.idRelation ) ).filter( id => id > 0 );
                const aRel = aIds.length === 0 ? [] : await dbConnection.query(
                    `SELECT RG.idRelation, G.idGroup, G.name
                     FROM relacionGrupo AS RG
                     INNER JOIN \`groups\` AS G ON G.idGroup = RG.idGroup
                     WHERE RG.relationType = :sTipo AND RG.idRelation IN (:aIds)
                     ORDER BY G.name`,
                    { replacements: { sTipo, aIds }, type: dbConnection.QueryTypes.SELECT }
                );
                OSQL.forEach( r => {
                    const aSuyos = aRel.filter( x => Number( x.idRelation ) === Number( r.idRelation ) );
                    r.idGroups = aSuyos.map( x => x.idGroup );
                    r.groupsDesc = aSuyos.map( x => x.name ).join( ', ' );
                });
            }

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

        // await dbConnectionNEW.close();
      
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

const insertUpdateCat = async(req, res) => {

    const {
        sOption,
        idRelation = 0,
        name = '',
        description = '',
        valor = 0,
        active,

        idUserLogON,
        idSucursalLogON
    } = req.body;

    //console.log(req.body)

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    // analisis/036: familias, calidades y orígenes llevan al menos un grupo.
    const sTipo = _OTIPO_RELACION_GRUPO[ sOption ];
    const aGrupos = _fn_idsGrupo( req.body.idGroups );

    if( sTipo && aGrupos.length === 0 ){
        return res.json({
            status: 1,
            message: 'Selecciona al menos un grupo.'
        });
    }

    const tran = await dbConnection.transaction();

    try{

        var iActive = active ? 1 : 0;
        const iRelation = Number(idRelation) || 0;

        // Parámetros enlazados: un nombre con apóstrofe (p. ej. "D'Angelo") ya
        // no rompe el guardado.
        var OSQL = await dbConnection.query(
            `call insertUpdateCat(:sOption, :oGetDateNow, :idRelation, :name, :description, :valor, :iActive)`,
            {
                replacements: {
                    sOption, oGetDateNow, idRelation: iRelation
                    , name: String(name || '').trim(), description: String(description || '').trim()
                    , valor: Number(valor) || 0, iActive
                },
                type: dbConnection.QueryTypes.RAW,
                transaction: tran
            }
        )

        if( OSQL.length == 0 || !( OSQL[0].out_id > 0 ) ){

            await tran.rollback();

            return res.json({
                status: 1,
                message: OSQL.length == 0 ? "No se guardó." : OSQL[0].message
            });

        }

        if( sTipo ){

            // El SP no regresa el id nuevo: en un alta se toma de la misma
            // conexión (LAST_INSERT_ID sobrevive al CALL).
            let iRegistro = iRelation;
            if( !( iRegistro > 0 ) ){
                const [ oId ] = await dbConnection.query(
                    `SELECT LAST_INSERT_ID() AS idNuevo`,
                    { type: dbConnection.QueryTypes.SELECT, transaction: tran }
                );
                iRegistro = Number( oId?.idNuevo ) || 0;
            }

            if( !( iRegistro > 0 ) ){
                await tran.rollback();
                return res.json({ status: 1, message: "No se guardaron los grupos." });
            }

            await dbConnection.query(
                `DELETE FROM relacionGrupo WHERE relationType = :sTipo AND idRelation = :iRegistro`,
                { replacements: { sTipo, iRegistro }, type: dbConnection.QueryTypes.DELETE, transaction: tran }
            );

            await dbConnection.query(
                `INSERT INTO relacionGrupo ( relationType, idRelation, idGroup, createDate )
                 SELECT :sTipo, :iRegistro, G.idGroup, :oGetDateNow
                 FROM \`groups\` AS G
                 WHERE G.idGroup IN (:aGrupos)`,
                { replacements: { sTipo, iRegistro, aGrupos, oGetDateNow }, type: dbConnection.QueryTypes.INSERT, transaction: tran }
            );

            const [ oCuenta ] = await dbConnection.query(
                `SELECT COUNT(*) AS iTotal FROM relacionGrupo WHERE relationType = :sTipo AND idRelation = :iRegistro`,
                { replacements: { sTipo, iRegistro }, type: dbConnection.QueryTypes.SELECT, transaction: tran }
            );

            // Algún grupo que ya no existe: no se guarda nada.
            if( Number( oCuenta?.iTotal ) !== aGrupos.length ){
                await tran.rollback();
                return res.json({ status: 1, message: "Alguno de los grupos ya no existe. Vuelve a escogerlos." });
            }
        }

        await tran.commit();

        res.json({
            status: 0,
            message: OSQL[0].message
        });

    }catch(error){

        try { await tran.rollback(); } catch( e ) {}

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }

}

const getRepComprasProveedorListWithPage = async(req, res = response) => {

    const {
        idSupplier = 0

        , search = ''
        , limiter = 10
        , start = 0

    } = req.body;

    //console.log(req.body)

    //const dbConnectionNEW = await createConexion();

    try{

        var OSQL = await dbConnection.query(`call rep_getRepComprasProveedorListWithPage(
            ${ idSupplier }

            ,'${ search }'
            ,${ start }
            ,${ limiter }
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
                status:0,
                message:"Ejecutado correctamente.",
                data:{
                count: iRows,
                rows: OSQL
                }
            });

        }

        // await dbConnectionNEW.close();

    }catch(error){

        // await dbConnectionNEW.close();

        res.status(500).json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }
};

const getInventarylogParaFirmar = async(req, res = response) => {

    const {
        idProduct = 0
        , startDate = ''
        , endDate = ''
        , noEntrada = ''

        , bPending = false

        , search = ''
        , limiter = 10
        , start = 0

    } = req.body;

    let responseData = {
        status: -1,
        message: '',
        data: null
    };

    //console.log(req.body)

    try{

        var OSQL = await dbConnection.query(`call getInventarylogParaFirmar(
        ${ idProduct }
        ,'${ startDate.substring(0, 10) }'
        ,'${ endDate.substring(0, 10) }'
        ,'${ noEntrada.trim() }'

        , ${ bPending }
        
        ,'${ search }'
        ,${ start }
        ,${ limiter }
        )`)

        if(OSQL.length == 0){

            responseData = {
                status: 0,
                message: "Ejecutado correctamente.",
                data:
                {
                    count: 0,
                    rows: null
                }
            };

        }
        else{

            const iRows = ( OSQL.length > 0 ? OSQL[0].iRows: 0 );

            responseData = {
                status: 0,
                message: "Ejecutado correctamente.",
                data:{
                    count: iRows,
                    rows: OSQL
                }
            };

        }

    }catch(error){

        responseData = {
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        };

    }

    res.json(responseData);

};

const updateFirmaEntradaInventario = async(req, res) => {

    const {
        iOption
        , idProduct = 0
        , startDate = ''
        , endDate = ''
        , noEntrada = ''

        , auth_idUser = 0

        , invSelectList

        , idUserLogON
        , idSucursalLogON
    } = req.body;

    //console.log(req.body)

    const connection = await dbSPConnection.getConnection();
    await connection.beginTransaction();

    var bOK = true;

    try{

        if( invSelectList.length == 0 ){

            var oSQL = await connection.query(`call updateFirmaEntradaInventario(
                '${ iOption }'
                , ${ idProduct }
                ,'${ startDate.substring(0, 10) }'
                ,'${ endDate.substring(0, 10) }'
                ,'${ noEntrada.trim() }'
                , ${ auth_idUser }
                
                , ${ idUserLogON }
                )`)
            oSQL = oSQL[0][0][0];

            if (oSQL.out_id > 0) {
                await connection.commit();
                connection.release();
                res.json({
                    status: 0,
                    message: oSQL.message,
                });
            } else {
                await connection.rollback();
                connection.release();
                res.json({
                    status: 1,
                    message: oSQL.message,
                });
            }
        
        }else if( invSelectList.length > 0 ){

            var sMessage = '';

            for(var i = 0; i < invSelectList.length; i++){

                var oInvSelect = invSelectList[i];
        
                var OSQL2 = await connection.query(`call updateFirmaEntradaInventarioByidInventarylog(
                    '${ iOption }'
                      , ${ oInvSelect.idInventarylog }
                      , ${ auth_idUser }

                      , ${ idUserLogON }
                      )`)
                OSQL2 = OSQL2[0][0][0];
                console.log(OSQL2)

                  if(bOK && OSQL2.out_id > 0){
                      bOK = true;
                      sMessage = OSQL2.message;
                  }else{
                      bOK = false;
                      break;
                  }

            }

            if(bOK){
                await connection.commit();
                connection.release();
                res.json({
                    status: 0,
                    message: sMessage
                });
            }else{
                await connection.rollback();
                connection.release();
                res.json({
                    status: 1,
                    message: "No se pudo realizar la acción."
                });
            }
        }
    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }

}

const saveDevoluInventario = async(req, res) => {

    const {
        auth_idUser = 0,

        idProduct = 0,
        productDesc = '',
        cantidad = 1,
        justify = '',

        idUserLogON,
        idSucursalLogON

    } = req.body;

    //console.log(req.body)

    const tran = await dbConnection.transaction();

    var bOK = false;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    try{

        if(auth_idUser == 0){
            res.json({
                status: 1,
                message: "No se pudo hacer la devolución porque no fue autorizada la acción."
            });
            return;
        }

        var OSQL2 = await dbConnection.query(`call insertInventaryLog(
            '${oGetDateNow}'
            ,  ${ idProduct }
            , '${ cantidad * -1 }'
            , 'Devolución: ${ justify }'
            , 0
            , 1
            , ''
            , 0
            , ${ auth_idUser }
            , 0
            , 0
            , 0
            , ${ idUserLogON }
            )`,{ transaction: tran })

            if(OSQL2[0].out_id > 0){
                bOK = true;
            }else{
                bOK = false;
            }

            var OSQL_insertInventaryLogDevolution = await dbConnection.query(`call insertInventaryLogDevolution(
                '${oGetDateNow}'
                , ${ OSQL2[0].out_id }
    
                , ${ idUserLogON }
            )`,{ transaction: tran })
    
            if(bOK && OSQL_insertInventaryLogDevolution[0].out_id > 0){
                bOK = true;
            }else{
                bOK = false;
            }

        var OSQL_insertAutorizaciones = await dbConnection.query(`call insertAutorizaciones(
            '${oGetDateNow}'
            ,  '${ OSQL2[0].out_id }'
            , 'firmaMost'
            , 'inventaryLog'
            , ${ auth_idUser }
            , 1
            , 'SE AUTORIZA la debolución del producto: ${ productDesc }'

            , ${ idUserLogON }
        )`,{ transaction: tran })

        if(bOK && OSQL_insertAutorizaciones[0].out_id > 0){
            bOK = true;
        }else{
            bOK = false;
        }
    
        if(bOK){
            
            await tran.commit();

            res.json({
                status: 0,
                message: "Devolución registrada",
            });

        }else{
            
            await tran.rollback();

            res.json({
                status: 1,
                message: "No se pudo realizar la devolución",
            });

        }
      
    }catch(error){

        await tran.rollback();

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }

}

const getInventarylog_devolution = async(req, res = response) => {

    const {
        bPending = false

        , search = ''
        , limiter = 10
        , start = 0

    } = req.body;

    let responseData = {
        status: -1,
        message: '',
        data: null
    };

    //console.log(req.body)

    try{

        var OSQL = await dbConnection.query(`call getInventarylog_devolution(
        ${ bPending }
        
        ,'${ search }'
        ,${ start }
        ,${ limiter }
        )`)

        if(OSQL.length == 0){

            responseData = {
                status: 0,
                message: "Ejecutado correctamente.",
                data:
                {
                    count: 0,
                    rows: null
                }
            };

        }
        else{

            const iRows = ( OSQL.length > 0 ? OSQL[0].iRows: 0 );

            responseData = {
                status: 0,
                message: "Ejecutado correctamente.",
                data:{
                    count: iRows,
                    rows: OSQL
                }
            };

        }

    }catch(error){

        responseData = {
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        };

    }

    res.json(responseData);

};

const updateFirmaDevoluInventario = async(req, res) => {

    const {
        auth_idUser
        , invSelectList

        , idUserLogON
        , idSucursalLogON
    } = req.body;

    //console.log(req.body)

    const tran = await dbConnection.transaction();

    var bOK = true;

    try{

        if( invSelectList.length == 0 ){

            var OSQL = await dbConnection.query(`call updateFirmaDevoluInventario(
                ${ auth_idUser }
                
                , ${ idSucursalLogON }
                , ${ idUserLogON }
                )`)
        
            if(OSQL.length == 0){
    
                res.json({
                    status: 1,
                    message: "No se pudo realizar la acción."
                });
    
            }
            else{
    
                res.json({
                    status: OSQL[0].out_id > 0 ? 0 : 1,
                    message: OSQL[0].message
                });
    
            }

        }else if( invSelectList.length > 0 ){

            var sMessage = '';

            for(var i = 0; i < invSelectList.length; i++){

                var oInvSelect = invSelectList[i];
        
                var OSQL2 = await dbConnection.query(`call updateFirmaDevoluInventarioByidInventarylog(
                    ${ auth_idUser }
                      , ${ oInvSelect.idInventarylog }

                      , ${ idSucursalLogON }
                      , ${ idUserLogON }
                      )`,{ transaction: tran })

                  if(bOK && OSQL2[0].out_id > 0){
                      bOK = true;
                      sMessage = OSQL2[0].message;
                  }else{
                      bOK = false;
                      break;
                  }

            }

            if(bOK){
                await tran.commit();

                res.json({
                    status: 0,
                    message: sMessage
                });

            }else{

                await tran.rollback();

                res.json({
                    status: 1,
                    message: "No se pudo realizar la acción."
                });
                
            }

        }

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }

}

const cancelDevolution = async(req, res) => {

    const {
        auth_idUser
        , invSelectList

        , idUserLogON
        , idSucursalLogON
    } = req.body;

    try{

        if( invSelectList.length == 0 ){

            return res.json({
                status: 1,
                message: "Debe seleccionar las devoluciones que quiere cancelar"
            });

        }else if( invSelectList.length > 0 ){

            var sMessage = '';

            for(var i = 0; i < invSelectList.length; i++){

                var oInvSelect = invSelectList[i];
        
                await dbConnection.query(`call cancelDevolution(
                    ${ auth_idUser }
                      , ${ oInvSelect.idInventarylog }

                      , ${ idSucursalLogON }
                      , ${ idUserLogON }
                      )`)

            }

            return res.json({
                status: 0,
                message: 'Cancelada con éxito.'
            });

        }

    }catch(error){

        return res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }

}

const updateProductPrice = async(req, res) => {

    const {
        idProduct,
        price = 0,

        idUserLogON,
        idSucursalLogON
    } = req.body;

    try{

        var OSQL = await dbConnection.query(`call updateProductPrice(
        ${ idProduct }
        , '${ price }'
        )`)

        if(OSQL.length == 0){

            res.json({
                status: 1,
                message: "No se registró el producto."
            });

        }else{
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


const insertProductSequelize = async(req, res) => {

    const {
        idSucursal,
        idFamily,
        idGroup,
        idQuality,
        idOrigin,
        idSupplier = 0,
        barCode,
        name,
        gramos,
        cost = 0,
        price = 0,
        active,
        addInv = 0,
        noEntrada = '',
        idUserLogON,
        idSucursalLogON
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    const tran = await dbConnection.transaction();

    try {

        const newProduct = await Product.create({
            createDate:  oGetDateNow,
            idSucursal,
            idFamily,
            idGroup,
            idQuality,
            idOrigin,
            idSupplier,
            barCode,
            name,
            gramos,
            cost,
            price,
            active:      active ? 1 : 0,
            addInv,
            noEntrada,
            idUserLogON
        }, { transaction: tran });

        await tran.commit();

        res.json({
            status:   0,
            message:  'Producto registrado con éxito.',
            insertID: newProduct.idProduct
        });

    } catch (error) {

        await tran.rollback();

        res.json({
            status:  2,
            message: 'Sucedió un error inesperado',
            data:    error.message
        });

    }

};

module.exports = {
    getProductsListWithPage
    , getProductByID
    , insertProduct
    , updateProduct
    , cbxGetProductsCombo
    , getProductByBarCode
    , getInventaryListWithPage
    , getInventaryBySucursal
    , disableProduct
    , getInventarylogByIdProductWithPage
    , insertInventaryLog

    , startPhysicInventory
    , getPhysicalInventoryListWithPage
    , getPhysicalInventoryDetailListWithPage
    , verifyPhysicalInventoryDetail
    , changeStatusPhysicalInventory
    , getPhysicalInventoryHeader
    , updateMostradorPhysicalInventoryDetail
    , getPhysicalInventoryHeaderBySucursal
    , getAuditPhysicalInventory
    , deletePhysicalInventory
    , getCatListWithPage
    , insertUpdateCat
    , getRepComprasProveedorListWithPage
    , getInventarylogParaFirmar
    , updateFirmaEntradaInventario
    , saveDevoluInventario
    , getInventarylog_devolution
    , updateFirmaDevoluInventario
    , cancelDevolution
    , updateProductPrice
    , insertProductSequelize
  }