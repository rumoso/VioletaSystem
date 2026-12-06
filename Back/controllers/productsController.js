const { response } = require('express');
const bcryptjs = require('bcryptjs');
const moment = require('moment');

const { createConexion, dbConnection, dbSPConnection } = require('../database/config');
const Product = require('../models/Product');
const { fn_ejecutarCombo } = require('../helpers/busquedaCombo');
const {
    fn_paginaListado, fn_busquedaPalabras, fn_busquedaCodigo, fn_combinarBusquedas, fn_ordenListado
} = require('../helpers/busquedaListado');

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

        // analisis/061: consulta directa (antes SP getProductsListWithPage,
        // que se queda sin uso). Código por contenido y Nombre por palabras
        // sobre lo que ve el usuario (GRUPO-NOMBRE); orden por relevancia y
        // después P.idProduct DESC. Sin texto sale igual que el SP.
        const oCod = fn_busquedaCodigo( 'P.barCode', barCode, 'bqCod' );
        const oNom = fn_busquedaPalabras( "CONCAT( G.name, '-', P.name )", name, 'bqNom' );
        const oBusq = fn_combinarBusquedas([ oCod, oNom ]);
        const oPagina = fn_paginaListado( start, limiter );

        const sFrom = `
            FROM products as P
            INNER JOIN \`groups\` AS G ON G.idGroup = P.idGroup
            INNER JOIN \`families\` AS F ON F.idFamily = P.idFamily
            INNER JOIN sucursalesconfig AS SC ON P.idSucursal = SC.idSucursal
            WHERE SC.idUser = :idUser
            AND ( :idSucursal = 0 OR P.idSucursal = :idSucursal )
            AND ( :createDateStart = '' OR CAST( P.createDate AS DATE ) BETWEEN CAST( :createDateStart AS DATE ) AND CAST( :createDateEnd AS DATE ) )
            AND ( :idFamily = 0 OR P.idFamily = :idFamily )
            AND ( :idGroup = 0 OR P.idGroup = :idGroup )
            AND ( :idQuality = 0 OR P.idQuality = :idQuality )
            AND ( :idOrigin = 0 OR P.idOrigin = :idOrigin )
            AND ${ oBusq.sWhere }`;

        const oRepl = {
            idUser, idSucursal,
            createDateStart: String( createDateStart || '' ).substring(0,10),
            createDateEnd: String( createDateEnd || '' ).substring(0,10),
            idFamily, idGroup, idQuality, idOrigin,
            ...oBusq.oReplacements
        };

        // El total con el MISMO filtro, en todas las páginas.
        const [ oCuenta ] = await dbConnection.query(
            `SELECT COUNT(*) AS iRows ${ sFrom }`,
            { replacements: oRepl, type: dbConnection.QueryTypes.SELECT }
        );

        var OSQL = await dbConnection.query(
            `SELECT
            :iRows AS iRows
            , P.idProduct
            , P.createDate
            , P.barCode
            , CONCAT( UPPER( G.name ), '-', P.name ) AS name
            , ROUND( P.gramos ,2) AS gramos
            , ROUND( P.cost ,2) AS cost
            , ROUND( P.price ,2) AS price
            , P.active
            , IFNULL(
                ( SELECT ROUND( SUM( cantidad ) ,2)
                  FROM inventarylog AS IL
                  WHERE IL.active = 1
                  AND IL.idProduct = P.idProduct
                  AND ( firmaVer = 0 OR firmaMost = 0 ) )
            , 0) AS catInventaryVerify
            , IFNULL(
                ( SELECT ROUND( SUM( cantidad ) ,2)
                  FROM inventarylog AS IL
                  WHERE active = 1
                  AND IL.idProduct = P.idProduct
                  AND firmaVer = 1
                  AND firmaMost = 1 )
            , 0) AS catInventary
            ${ sFrom }
            ORDER BY ${ fn_ordenListado( [ oCod, oNom ], 'P.idProduct DESC' ) }
            LIMIT :start, :limiter`,
            { replacements: { ...oRepl, ...oPagina, iRows: Number( oCuenta?.iRows ) || 0 }, type: dbConnection.QueryTypes.SELECT }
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

        return res.json({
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

// analisis/061: filtro COMÚN de Inventario. Lo usan el listado y los
// totales por sucursal para que siempre cuadren. Reemplaza a los SP
// getInventaryListWithPage / getInventaryBySucursal (se quedan sin uso):
// mismas existencias (Mostrador firmado, Apartado con saldo, Consignación),
// "con inventario" e "inventario negativo". Código por contenido y Nombre
// por palabras sobre GRUPO-NOMBRE.
const fn_inventarioFiltro = ( body = {} ) => {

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
    } = body;

    const oCod = fn_busquedaCodigo( 'P.barCode', barCode, 'bqCod' );
    const oNom = fn_busquedaPalabras( "CONCAT( G.name, '-', P.name )", name, 'bqNom' );
    const oBusq = fn_combinarBusquedas([ oCod, oNom ]);

    const sFrom = `
        FROM products AS P
        INNER JOIN sucursales AS S ON P.idSucursal = S.idSucursal
        INNER JOIN families AS F ON P.idFamily = F.idFamily
        INNER JOIN \`groups\` AS G ON P.idGroup = G.idGroup
        INNER JOIN quality AS Q ON P.idQuality = Q.idQuality
        INNER JOIN origin AS O ON P.idOrigin = O.idOrigin
        LEFT JOIN
        (
            SELECT IL.idProduct, ROUND( SUM( IL.cantidad ) ,2) AS catInventary
            FROM inventarylog AS IL
            WHERE IL.active = 1 AND IL.firmaVer = 1 AND IL.firmaMost = 1
            GROUP BY IL.idProduct
        ) AS ILL ON P.idProduct = ILL.idProduct
        LEFT JOIN
        (
            SELECT saleDet.idProduct, ROUND( SUM( saleDet.cantidad ) ,2) AS catInventaryCons
            FROM sales AS sale
            INNER JOIN salesdetail AS saleDet ON sale.idSale = saleDet.idSale
            WHERE sale.active = 1 AND saleDet.active = 1 AND sale.idSaleType = 4
            GROUP BY saleDet.idProduct
        ) AS catInvCons ON catInvCons.idProduct = P.idProduct
        LEFT JOIN
        (
            SELECT saleDet.idProduct, ROUND( SUM( saleDet.cantidad ) ,2) AS catInventaryApart
            FROM sales AS sale
            INNER JOIN salesdetail AS saleDet ON sale.idSale = saleDet.idSale
            LEFT JOIN
            (
                SELECT SD.idSale, ROUND( SUM( SD.importe ) ,2) AS total
                FROM salesdetail AS SD
                WHERE SD.active = 1
                GROUP BY SD.idSale
            ) AS SDD ON sale.idSale = SDD.idSale
            LEFT JOIN
            (
                SELECT idRelation, ROUND( SUM( PP.pago ) ,2) AS abonado
                FROM payments AS PP
                WHERE PP.relationType IN('V','A') AND PP.active = 1
                GROUP BY PP.idRelation
            ) AS AAA ON AAA.idRelation = sale.idSale
            WHERE sale.active = 1
            AND sale.idSaleType = 3
            AND saleDet.active = 1
            AND IFNULL( AAA.abonado ,0) < IFNULL( SDD.total ,0)
            GROUP BY saleDet.idProduct
        ) AS catInvApart ON catInvApart.idProduct = P.idProduct
        WHERE P.active = 1
        AND P.idSucursal IN ( SELECT SC.idSucursal FROM sucursalesconfig AS SC WHERE SC.idUser = :idUser )
        AND ( :idSucursal = 0 OR P.idSucursal = :idSucursal )
        AND ( :idFamily = 0 OR P.idFamily = :idFamily )
        AND ( :idGroup = 0 OR P.idGroup = :idGroup )
        AND ( :idQuality = 0 OR P.idQuality = :idQuality )
        AND ( :idOrigin = 0 OR P.idOrigin = :idOrigin )
        AND
        (
            :iConInventario = 0
            OR
            (
                ROUND( IFNULL( ILL.catInventary, 0) ,2)
                + ROUND( IFNULL( catInvApart.catInventaryApart, 0) ,2)
                + ROUND( IFNULL( catInvCons.catInventaryCons, 0) ,2)
            ) > 0
        )
        AND
        (
            :iInventarioNegativo = 0
            OR ROUND( IFNULL( ILL.catInventary, 0) ,2) < 0
            OR ROUND( IFNULL( catInvApart.catInventaryApart, 0) ,2) < 0
            OR ROUND( IFNULL( catInvCons.catInventaryCons, 0) ,2) < 0
        )
        AND ${ oBusq.sWhere }`;

    return {
        sFrom,
        sOrderBy: fn_ordenListado( [ oCod, oNom ], 'P.idProduct DESC' ),
        oReplacements: {
            idUser, idSucursal, idFamily, idGroup, idQuality, idOrigin,
            iConInventario: iConInventario ? 1 : 0,
            iInventarioNegativo: iInventarioNegativo ? 1 : 0,
            ...oBusq.oReplacements
        }
    };
};

const getInventaryListWithPage = async(req, res = response) => {

    const { limiter = 10, start = 0 } = req.body;

    try{

        const oFiltro = fn_inventarioFiltro( req.body );
        // La exportación a Excel pide todo (limite-listados no la topa).
        const oPagina = fn_paginaListado( start, limiter );

        const [ oCuenta ] = await dbConnection.query(
            `SELECT COUNT(*) AS iRows ${ oFiltro.sFrom }`,
            { replacements: oFiltro.oReplacements, type: dbConnection.QueryTypes.SELECT }
        );
        const iRows = Number( oCuenta?.iRows ) || 0;

        var OSQL = await dbConnection.query(
            `SELECT
            :iRows AS iRows
            , P.idProduct
            , P.idSucursal
            , S.name AS sucursalDesc
            , P.idFamily
            , F.name AS familyDesc
            , P.idGroup
            , G.name AS groupDesc
            , P.idQuality
            , Q.name AS qualityDesc
            , P.idOrigin
            , O.name AS originDesc
            , P.barCode
            , P.name
            , ROUND( P.gramos ,2) AS gramos
            , ROUND( P.cost ,2) AS cost
            , ROUND( P.price ,2) AS price
            , IFNULL( ROUND( ILL.catInventary ,2) ,0) AS catInventary
            , ROUND( ( ROUND( IFNULL( ILL.catInventary, 0) ,2) + ROUND( IFNULL( catInvApart.catInventaryApart, 0) ,2) + ROUND( IFNULL( catInvCons.catInventaryCons, 0) ,2) ) * P.cost ,2) AS costoT
            , ROUND( ( ROUND( IFNULL( ILL.catInventary, 0) ,2) + ROUND( IFNULL( catInvApart.catInventaryApart, 0) ,2) + ROUND( IFNULL( catInvCons.catInventaryCons, 0) ,2) ) * P.price ,2) AS importeT
            , ROUND( IFNULL( catInvApart.catInventaryApart, 0) ,2) AS catInventaryApart
            , ROUND( IFNULL( catInvCons.catInventaryCons, 0) ,2) AS catInventaryCons
            ${ oFiltro.sFrom }
            ORDER BY ${ oFiltro.sOrderBy }
            LIMIT :start, :limiter`,
            { replacements: { ...oFiltro.oReplacements, ...oPagina, iRows }, type: dbConnection.QueryTypes.SELECT }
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

            res.json({
                status:0,
                message:"Ejecutado correctamente.",
                data:{
                count: iRows,
                rows: OSQL
                }
            });

        }

    }catch(error){

        res.status(500).json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }
};

const getInventaryBySucursal = async(req, res = response) => {

    try{

        const oFiltro = fn_inventarioFiltro( req.body );

        // Mismo filtro que el listado: la suma de cada sucursal es la de
        // los renglones que se ven.
        var OSQL = await dbConnection.query(
            `SELECT
            COUNT(*) OVER () AS iRows
            , T.idSucursal
            , T.sucursalDesc
            , ROUND( ( ROUND( IFNULL( SUM( T.catInventary ), 0) ,2) + ROUND( IFNULL( SUM( T.catInventaryApart ), 0) ,2) + ROUND( IFNULL( SUM( T.catInventaryCons ), 0) ,2) ) ,2) AS sumPiezas
            , ROUND( ( ROUND( IFNULL( SUM( T.catInventary * T.cost ), 0) ,2) + ROUND( IFNULL( SUM( T.catInventaryApart * T.cost ), 0) ,2) + ROUND( IFNULL( SUM( T.catInventaryCons * T.cost ), 0) ,2) ) ,2) AS sumCost
            , ROUND( ( ROUND( IFNULL( SUM( T.catInventary * T.price ), 0) ,2) + ROUND( IFNULL( SUM( T.catInventaryApart * T.price ), 0) ,2) + ROUND( IFNULL( SUM( T.catInventaryCons * T.price ), 0) ,2) ) ,2) AS sumPrice
            FROM
            (
                SELECT
                S.idSucursal
                , S.name AS sucursalDesc
                , P.cost
                , P.price
                , ROUND( IFNULL( ILL.catInventary, 0) ,2) AS catInventary
                , ROUND( IFNULL( catInvApart.catInventaryApart, 0) ,2) AS catInventaryApart
                , ROUND( IFNULL( catInvCons.catInventaryCons, 0) ,2) AS catInventaryCons
                ${ oFiltro.sFrom }
            ) AS T
            GROUP BY T.idSucursal, T.sucursalDesc`,
            { replacements: oFiltro.oReplacements, type: dbConnection.QueryTypes.SELECT }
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

    }catch(error){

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

// analisis/061: filtro COMÚN de Verificación de entradas (listado y firma
// en bloque). Antes SP getInventarylogParaFirmar armado pegando el texto
// (se queda sin uso). No. de entrada por contenido (helper de listados).
const fn_entradasFiltro = ( body = {} ) => {

    const {
        idProduct = 0
        , startDate = ''
        , endDate = ''
        , noEntrada = ''
        , bPending = false
    } = body;

    const oEntrada = fn_busquedaCodigo( 'IL.noEntrada', String( noEntrada || '' ).trim(), 'bqEnt' );
    const sDesde = String( startDate || '' ).substring(0, 10);

    const sFrom = `
        FROM inventarylog AS IL
        INNER JOIN products AS P ON P.active = 1 AND IL.idProduct = P.idProduct
        INNER JOIN \`groups\` AS G ON G.idGroup = P.idGroup
        INNER JOIN \`families\` AS F ON F.idFamily = P.idFamily
        INNER JOIN users AS U ON IL.idUser = U.idUser
        WHERE IL.active = 1
        AND ( :idProduct = 0 OR P.idProduct = :idProduct )
        ${ sDesde === '' ? '' : 'AND CAST( IL.createDate AS DATE ) BETWEEN CAST( :startDate AS DATE ) AND CAST( :endDate AS DATE )' }
        AND ${ oEntrada.sWhere }
        AND ( :bPending = 0 OR ( IL.firmaVer = 0 OR IL.firmaMost = 0 ) )
        AND IL.cantidad > 0`;

    const bPend = ( bPending === true || bPending === 'true' || Number( bPending ) === 1 ) ? 1 : 0;

    return {
        sFrom,
        sOrderBy: fn_ordenListado( [ oEntrada ], 'IL.idInventarylog DESC' ),
        oReplacements: {
            idProduct: Number( idProduct ) || 0,
            startDate: sDesde,
            endDate: String( endDate || '' ).substring(0, 10),
            bPending: bPend,
            ...oEntrada.oReplacements
        },
        // Lo que se manda a la firma en bloque (mismos filtros que el SP).
        oFirma: {
            idProduct: Number( idProduct ) || 0,
            startDate: sDesde,
            endDate: String( endDate || '' ).substring(0, 10)
        }
    };
};

// Cuántos números de entrada distintos cumplen el filtro y, si es uno,
// cuál. La firma en bloque solo se permite con UNO (Rubén, 2026-12-03).
const fn_entradasDelFiltro = async ( oFiltro ) => {
    const [ o ] = await dbConnection.query(
        `SELECT COUNT( DISTINCT IFNULL( IL.noEntrada, '' ) ) AS iEntradas
              , MIN( IFNULL( IL.noEntrada, '' ) ) AS sEntrada
         ${ oFiltro.sFrom }`,
        { replacements: oFiltro.oReplacements, type: dbConnection.QueryTypes.SELECT }
    );
    return { iEntradas: Number( o?.iEntradas ) || 0, sEntrada: o?.sEntrada ?? '' };
};

const getInventarylogParaFirmar = async(req, res = response) => {

    const {
        limiter = 10
        , start = 0
    } = req.body;

    let responseData = {
        status: -1,
        message: '',
        data: null
    };

    //console.log(req.body)

    try{

        const oFiltro = fn_entradasFiltro( req.body );

        const [ oCuenta ] = await dbConnection.query(
            `SELECT COUNT(*) AS iRows ${ oFiltro.sFrom }`,
            { replacements: oFiltro.oReplacements, type: dbConnection.QueryTypes.SELECT }
        );
        const iRows = Number( oCuenta?.iRows ) || 0;

        // La exportación a Excel pide todo (limite-listados no la topa).
        var OSQL = await dbConnection.query(
            `SELECT
            :iRows AS iRows
            , 0 AS 'select'
            , IL.idInventarylog
            , IL.createDate
            , DATE_FORMAT( IL.createDate, '%d-%m-%Y') AS createDateDate
            , DATE_FORMAT( IL.createDate, '%h:%i:%s %p') AS createDateHours
            , IL.idUser
            , U.name AS userName
            , IL.idProduct
            , P.barCode
            , CONCAT( UPPER( G.name ), '-', P.name ) AS productName
            , ROUND( IL.cantidad ,2) AS cantidad
            , IL.description
            , IL.active
            , IL.firmaVer
            , IL.firmaMost
            , IL.noEntrada
            , IF( IFNULL( IL.newPrice, 0 ) > 0 , IFNULL( IL.newPrice, 0 ), P.price ) AS newPrice
            , IF( IFNULL( IL.newCost, 0 ) > 0 , IFNULL( IL.newCost, 0 ), P.cost ) AS newCost
            , P.cost
            , P.price
            ${ oFiltro.sFrom }
            ORDER BY ${ oFiltro.sOrderBy }
            LIMIT :start, :limiter`,
            { replacements: { ...oFiltro.oReplacements, ...fn_paginaListado( start, limiter ), iRows }, type: dbConnection.QueryTypes.SELECT }
        )

        // Firma en bloque: solo con un número de entrada en todo el filtro.
        const oEntradas = iRows === 0 ? { iEntradas: 0, sEntrada: '' } : await fn_entradasDelFiltro( oFiltro );

        if(OSQL.length == 0){

            responseData = {
                status: 0,
                message: "Ejecutado correctamente.",
                data:
                {
                    count: 0,
                    rows: null,
                    iEntradas: oEntradas.iEntradas
                }
            };

        }
        else{

            responseData = {
                status: 0,
                message: "Ejecutado correctamente.",
                data:{
                    count: iRows,
                    rows: OSQL,
                    iEntradas: oEntradas.iEntradas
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

            // analisis/061 (regla aprobada por Rubén 2026-12-03): el listado
            // busca la entrada por contenido, así que la firma en bloque
            // solo procede si TODO lo que cumple el filtro es de UN mismo
            // número de entrada, y se firma ese número exacto. Con
            // parámetros (antes se pegaba el texto al SQL).
            const oFiltro = fn_entradasFiltro( req.body );
            const oEntradas = await fn_entradasDelFiltro( oFiltro );

            if( oEntradas.iEntradas !== 1 ){
                await connection.rollback();
                connection.release();
                return res.json({
                    status: 1,
                    message: oEntradas.iEntradas === 0
                        ? 'No hay entradas que firmar con estos filtros.'
                        : 'Escriba el número de entrada completo para firmar en bloque.'
                });
            }

            var [ oResultados ] = await connection.query(
                `call updateFirmaEntradaInventario( ?, ?, ?, ?, ?, ?, ? )`,
                [ Number( iOption ) || 0, oFiltro.oFirma.idProduct, oFiltro.oFirma.startDate, oFiltro.oFirma.endDate,
                  oEntradas.sEntrada, Number( auth_idUser ) || 0, Number( idUserLogON ) || 0 ]
            );
            var oSQL = oResultados[0][0];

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