const { response } = require('express');
const bcryptjs = require('bcryptjs');
const moment = require('moment');

const { createConexion, dbConnection, dbSPConnection } = require('../database/config');
const Product = require('../models/Product');
const { fn_ejecutarCombo } = require('../helpers/busquedaCombo');
const {
    fn_paginaListado, fn_busquedaPalabras, fn_busquedaCodigo, fn_combinarBusquedas, fn_ordenListado
} = require('../helpers/busquedaListado');
const { fn_tieneAccion } = require('../helpers/permisos');
const {
    fn_r2, SQL_IL_CUENTA, SQL_IL_PENDIENTE, SQL_EXISTENCIA_INVENTARIO, SQL_EXISTENCIA_ACTUAL, SQL_CON_MOVIMIENTOS,
    fn_sqlInconsistente, fn_existencia, fn_existenciaProductos, fn_pendienteAutorizar, fn_sugerencia,
    fn_recalcularBOKInventario, fn_tipoMovimiento
} = require('../helpers/inventarioFisico');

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

// ══════════════════════════════════════════════════════════════
// INVENTARIO FÍSICO (analisis/063): consultas directas. Los SP
// getPhysicalInventoryDetail, getPhysicalInventoryHeader,
// verifyPhysicalInventoryDetail, updateMostradorPhysicalInventoryDetail y
// changeStatusPhysicalInventory se quedan sin uso. La foto se conserva;
// el usuario decide emparejar, contar de nuevo o conservar la foto.
// ══════════════════════════════════════════════════════════════

const ACCION_MODIF_MOSTRADOR = 'inv_ModifMostradorInventarioFisico';

const _fn_bool = (v) => v === true || v === 1 || v === '1' || v === 'true';

// Encabezado mínimo del inventario (activo). Con bBloquear lo deja
// bloqueado hasta el COMMIT.
const _fn_leerInventario = async (idPhysicalInventory, transaction, bBloquear = false) => {

    const [ o ] = await dbConnection.query(
        `SELECT PII.idPhysicalInventory, PII.idSucursal, PII.idStatus, IFNULL( PII.bBlock, 0 ) AS bBlock, PII.createDate
         FROM physical_inventory AS PII
         WHERE PII.idPhysicalInventory = :idPhysicalInventory AND PII.active = 1
         LIMIT 1 ${ bBloquear ? 'FOR UPDATE' : '' }`,
        { replacements: { idPhysicalInventory: String(idPhysicalInventory || '') }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    return o || null;

};

// Lista de ids de detalle que manda la pantalla (números, sin repetir).
const _fn_idsDetalle = (aIds) =>
    [ ...new Set( (Array.isArray(aIds) ? aIds : []).map((n) => parseInt(n, 10)).filter((n) => n > 0) ) ];

const getPhysicalInventoryDetailListWithPage = async(req, res = response) => {

    const {
        iOption = 1
        , idPhysicalInventory
        , bSoloConMovimientos = false

        , search = ''
        , limiter = 10
        , start = 0

        , idUserLogON
        , idSucursalLogON

    } = req.body;

    try{

        const oInv = await _fn_leerInventario( idPhysicalInventory );
        // Un inventario terminado no calcula inventario actual ni marcas.
        const bAbierto = !!oInv && Number(oInv.idStatus) !== 4;
        const bSoloMov = bAbierto && _fn_bool( bSoloConMovimientos );
        const oPagina = fn_paginaListado( start, limiter );

        const sJoinEx = bAbierto
            ? `LEFT JOIN ${ SQL_EXISTENCIA_INVENTARIO } AS EX ON EX.idProduct = PID.idProduct`
            : '';

        const sWhere = `
            WHERE PID.idPhysicalInventory = :idPhysicalInventory
            AND P.active = 1
            AND ( :iOption = 1 OR ROUND( PID.cDiff, 2 ) <> 0 )
            ${ bSoloMov ? `AND ${ SQL_CON_MOVIMIENTOS }` : '' }`;

        const oRep = { idPhysicalInventory: String(idPhysicalInventory), iOption: Number(iOption) === 2 ? 2 : 1 };

        const [ oCount ] = await dbConnection.query(
            `SELECT COUNT(*) AS iRows
             FROM products AS P
             INNER JOIN physical_inventory_detail AS PID ON P.idProduct = PID.idProduct
             ${ sJoinEx }
             ${ sWhere }`,
            { replacements: oRep, type: dbConnection.QueryTypes.SELECT }
        );

        const iRows = Number(oCount.iRows) || 0;

        const aRows = await dbConnection.query(
            `SELECT
                ${ iRows } AS iRows
                , PII.idPhysicalInventory
                , PID.idPhysicalInventoryDetail
                , P.idProduct
                , P.barCode
                , P.name
                , ROUND( PID.cCantidad, 2 ) AS cCantidad
                , ROUND( PID.cMostrador, 2 ) AS cMostrador
                , ROUND( PID.cDiff, 2 ) AS cDiff
                , PID.comments
                , PID.bOK
                , PID.active
                , ROUND( PID.cCantidadOriginal, 2 ) AS cCantidadOriginal
                , ROUND( PID.cExistenciaAlContar, 2 ) AS cExistenciaAlContar
                , ROUND( PID.cExistenciaRevisada, 2 ) AS cExistenciaRevisada
                , PID.conteoDate
                , ROUND( IFNULL( PID.cPendiente, 0 ), 2 ) AS cPendiente
                , IFNULL( PID.bPendienteAutorizar, 0 ) AS bPendienteAutorizar
                , IFNULL( PID.bAgregado, 0 ) AS bAgregado
                ${ bAbierto
                    ? `, ${ SQL_EXISTENCIA_ACTUAL } AS cExistenciaActual
                       , CASE WHEN ${ fn_sqlInconsistente() } THEN 1 ELSE 0 END AS bInconsistente`
                    : `, NULL AS cExistenciaActual, 0 AS bInconsistente` }
             FROM products AS P
             INNER JOIN physical_inventory_detail AS PID ON P.idProduct = PID.idProduct
             INNER JOIN physical_inventory AS PII ON PID.idPhysicalInventory = PII.idPhysicalInventory
             ${ sJoinEx }
             ${ sWhere }
             ORDER BY PID.cDiff DESC, PID.idPhysicalInventoryDetail
             LIMIT :start, :limiter`,
            { replacements: { ...oRep, ...oPagina }, type: dbConnection.QueryTypes.SELECT }
        );

        // "Inventario actual" solo donde la existencia difiere de la foto;
        // sugerencia solo en los inconsistentes sin decidir.
        const rows = aRows.map((r) => {
            const bConMov = bAbierto && fn_r2(r.cExistenciaActual) !== fn_r2(r.cCantidad);
            const bInc = Number(r.bInconsistente) === 1;
            const o = {
                ...r,
                cInventarioActual: bConMov ? fn_r2(r.cExistenciaActual) : null,
                bConMovimientos: bConMov ? 1 : 0,
                bInconsistente: bInc ? 1 : 0,
                bConservada: bConMov && !bInc ? ( r.cExistenciaRevisada != null ? 1 : 0 ) : 0,
                sSugerencia: bInc ? fn_sugerencia(r, r.cExistenciaActual) : null
            };
            delete o.cExistenciaActual;
            if (!bAbierto) {
                o.bPendienteAutorizar = 0;
                o.cPendiente = 0;
            }
            return o;
        });

        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data:{
                count: iRows,
                rows: rows.length > 0 ? rows : null
            }
        });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

// Movimientos del producto desde la creación del inventario (para decidir).
const getMovimientosPhysicalInventoryDetail = async(req, res = response) => {

    const {
        idPhysicalInventory
        , idProduct
    } = req.body;

    try{

        const oInv = await _fn_leerInventario( idPhysicalInventory );

        if (!oInv) {
            return res.json({ status: 1, message: 'No se encontró el inventario físico.', data: { rows: [] } });
        }

        const aMov = await dbConnection.query(
            `SELECT IL.idInventarylog
                , IL.createDate
                , DATE_FORMAT( IL.createDate, '%d-%m-%Y %h:%i %p' ) AS fecha
                , ROUND( IL.cantidad, 2 ) AS cantidad
                , IL.description
                , IL.firmaVer
                , IL.firmaMost
                , CASE WHEN ${ SQL_IL_CUENTA } THEN 1 ELSE 0 END AS bCuenta
                , CASE WHEN ILD.idInventarylog IS NULL THEN 0 ELSE 1 END AS bDevolucion
                , U.name AS userName
             FROM inventarylog AS IL
             LEFT JOIN inventarylog_devolution AS ILD ON ILD.idInventarylog = IL.idInventarylog
             LEFT JOIN users AS U ON U.idUser = IL.idUser
             WHERE IL.idProduct = :idProduct
               AND IL.active = 1
               AND IL.createDate >= :createDate
             ORDER BY IL.createDate, IL.idInventarylog`,
            { replacements: { idProduct: Number(idProduct) || 0, createDate: oInv.createDate }, type: dbConnection.QueryTypes.SELECT }
        );

        const rows = aMov.map((m) => ({
            idInventarylog: m.idInventarylog,
            fecha: m.fecha,
            tipo: fn_tipoMovimiento(m.description, Number(m.bDevolucion) === 1),
            cantidad: fn_r2(m.cantidad),
            description: m.description,
            userName: m.userName,
            bCuenta: Number(m.bCuenta),
            sEstado: Number(m.bCuenta) === 1
                ? 'Cuenta para la existencia'
                : ( Number(m.firmaVer) !== 1 && Number(m.firmaMost) !== 1
                    ? 'Le faltan las dos firmas'
                    : ( Number(m.firmaVer) !== 1 ? 'Le falta la firma de verificación' : 'Le falta la firma de mostrador' ) )
        }));

        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: { rows }
        });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

// Suma `cantidad` al conteo de un renglón (escaneo o ±1) y guarda con qué
// existencia y pendiente se contó. Dentro de la transacción de quien llama,
// con el renglón ya bloqueado.
const _fn_contarRenglon = async (oRenglon, cantidad, oGetDateNow, transaction) => {

    const cExistencia = await fn_existencia( oRenglon.idProduct, transaction );
    const oPend = await fn_pendienteAutorizar( oRenglon.idProduct, transaction );
    const cMostrador = fn_r2( fn_r2(oRenglon.cMostrador) + fn_r2(cantidad) );
    const cDiff = fn_r2( fn_r2(oRenglon.cCantidad) - cMostrador );

    await dbConnection.query(
        `UPDATE physical_inventory_detail
         SET cMostrador = :cMostrador
           , cDiff = :cDiff
           , bOK = :bOK
           , conteoDate = :oGetDateNow
           , cExistenciaAlContar = :cExistencia
           , cPendiente = :cPendiente
           , bPendienteAutorizar = :bPendiente
         WHERE idPhysicalInventoryDetail = :idPhysicalInventoryDetail`,
        { replacements: {
            cMostrador, cDiff, bOK: cDiff === 0 ? 1 : 0, oGetDateNow, cExistencia,
            cPendiente: oPend.cPendiente, bPendiente: oPend.iMovimientos > 0 ? 1 : 0,
            idPhysicalInventoryDetail: oRenglon.idPhysicalInventoryDetail
        }, transaction }
    );

    await fn_recalcularBOKInventario( oRenglon.idPhysicalInventory, transaction );

    return { cExistencia, oPend };

};

const _fn_avisoPendiente = (oPend) =>
    oPend.iMovimientos > 0
        ? `Tiene ${ oPend.cPendiente } pieza(s) pendientes de autorizar (entradas o devoluciones sin firmar). El sistema no las cuenta hasta que se autoricen.`
        : '';

const verifyPhysicalInventoryDetail = async(req, res) => {

    const {
        idPhysicalInventory,
        barCode,
        cantidad = 1,

        idUserLogON,
        idSucursalLogON
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');
    const sBarCode = String(barCode || '').trim();
    const cCantidad = fn_r2(cantidad);

    let transaction;

    try{

        if (!(cCantidad > 0)) {
            return res.json({ status: -1, message: 'La cantidad debe ser mayor a cero.' });
        }

        transaction = await dbConnection.transaction();

        const oInv = await _fn_leerInventario( idPhysicalInventory, transaction, true );

        if (!oInv) {
            await transaction.rollback();
            return res.json({ status: -1, message: 'No se encontró el inventario físico.' });
        }

        if (Number(oInv.idStatus) !== 1) {
            await transaction.rollback();
            return res.json({ status: -1, message: 'El inventario físico ya no está En proceso: no se puede escanear.' });
        }

        // El lector compara EXACTO (analisis/061).
        const [ oRenglon ] = await dbConnection.query(
            `SELECT PID.idPhysicalInventoryDetail, PID.idPhysicalInventory, PID.idProduct, P.name
                , PID.cCantidad, PID.cMostrador
             FROM physical_inventory_detail AS PID
             INNER JOIN products AS P ON P.idProduct = PID.idProduct
             WHERE PID.idPhysicalInventory = :idPhysicalInventory
               AND PID.active = 1 AND P.active = 1
               AND P.barCode = :barCode
             ORDER BY PID.idPhysicalInventoryDetail
             LIMIT 1
             FOR UPDATE`,
            { replacements: { idPhysicalInventory: oInv.idPhysicalInventory, barCode: sBarCode }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!oRenglon) {

            // ¿Existe el producto? Primero el de la sucursal del inventario.
            const [ oProd ] = await dbConnection.query(
                `SELECT P.idProduct, P.name, P.idSucursal
                 FROM products AS P
                 WHERE P.active = 1 AND P.barCode = :barCode
                 ORDER BY CASE WHEN P.idSucursal = :idSucursal THEN 0 ELSE 1 END, P.idProduct
                 LIMIT 1`,
                { replacements: { barCode: sBarCode, idSucursal: oInv.idSucursal }, type: dbConnection.QueryTypes.SELECT, transaction }
            );

            await transaction.rollback();

            if (!oProd) {
                return res.json({ status: -1, message: 'Producto no encontrado.' });
            }

            if (Number(oProd.idSucursal) !== Number(oInv.idSucursal)) {
                return res.json({
                    status: -1,
                    message: `El producto no está en este inventario físico y es de otra sucursal. ( ${ oProd.name } )`
                });
            }

            // Estatus propio: la pantalla pregunta si se agrega (T6).
            return res.json({
                status: -2,
                message: `El producto no está en este inventario físico. ( ${ oProd.name } )`,
                data: { idProduct: oProd.idProduct, name: oProd.name, cantidad: cCantidad }
            });
        }

        const { oPend } = await _fn_contarRenglon( oRenglon, cCantidad, oGetDateNow, transaction );

        await transaction.commit();

        const sAviso = _fn_avisoPendiente( oPend );

        res.json({
            status: 1,
            message: `Producto verificado con éxito. ( ${ oRenglon.name } )${ sAviso ? ' ' + sAviso : '' }`,
            data: {
                idProduct: oRenglon.idProduct,
                bPendienteAutorizar: oPend.iMovimientos > 0 ? 1 : 0,
                cPendiente: oPend.cPendiente,
                sAviso
            }
        });

    }catch(error){

        if (transaction && !transaction.finished) { await transaction.rollback(); }

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }

}

// Agregar al inventario un producto que no estaba en la foto (al escanear).
const addProductPhysicalInventory = async(req, res) => {

    const {
        idPhysicalInventory,
        idProduct,
        cantidad = 1,

        idUserLogON,
        idSucursalLogON
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');
    const cCantidad = fn_r2(cantidad);

    let transaction;

    try{

        if (!(cCantidad > 0)) {
            return res.json({ status: 1, message: 'La cantidad debe ser mayor a cero.' });
        }

        transaction = await dbConnection.transaction();

        const oInv = await _fn_leerInventario( idPhysicalInventory, transaction, true );

        if (!oInv) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'No se encontró el inventario físico.' });
        }

        if (Number(oInv.idStatus) !== 1) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'El inventario físico ya no está En proceso: no se pueden agregar productos.' });
        }

        const [ oProd ] = await dbConnection.query(
            `SELECT P.idProduct, P.name, P.barCode, P.idSucursal, P.active, ROUND( P.cost, 2 ) AS cost, ROUND( P.price, 2 ) AS price
             FROM products AS P
             WHERE P.idProduct = :idProduct
             FOR UPDATE`,
            { replacements: { idProduct: Number(idProduct) || 0 }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!oProd || Number(oProd.active) !== 1) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'El producto no existe o no está activo.' });
        }

        if (Number(oProd.idSucursal) !== Number(oInv.idSucursal)) {
            await transaction.rollback();
            return res.json({ status: 1, message: `No se puede agregar: ${ oProd.name } es de otra sucursal.` });
        }

        const [ oYa ] = await dbConnection.query(
            `SELECT PID.idPhysicalInventoryDetail
             FROM physical_inventory_detail AS PID
             WHERE PID.idPhysicalInventory = :idPhysicalInventory AND PID.idProduct = :idProduct
             LIMIT 1`,
            { replacements: { idPhysicalInventory: oInv.idPhysicalInventory, idProduct: oProd.idProduct }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (oYa) {
            await transaction.rollback();
            return res.json({ status: 1, message: `${ oProd.name } ya está en este inventario físico.` });
        }

        // Misma regla que al generar: en un inventario "real" no puede estar
        // en otro inventario "real" abierto.
        if (Number(oInv.bBlock) === 1) {

            const [ oOtro ] = await dbConnection.query(
                `SELECT PII.idPhysicalInventory
                 FROM physical_inventory_detail AS PID
                 INNER JOIN physical_inventory AS PII ON PID.idPhysicalInventory = PII.idPhysicalInventory
                 WHERE PID.idProduct = :idProduct
                   AND PID.active = 1 AND PII.active = 1
                   AND PII.idStatus <> 4 AND PII.bBlock = 1
                   AND PII.idPhysicalInventory <> :idPhysicalInventory
                 LIMIT 1`,
                { replacements: { idPhysicalInventory: oInv.idPhysicalInventory, idProduct: oProd.idProduct }, type: dbConnection.QueryTypes.SELECT, transaction }
            );

            if (oOtro) {
                await transaction.rollback();
                return res.json({
                    status: 1,
                    message: `No se puede agregar: ${ oProd.name } ya está en el inventario físico real abierto #${ oOtro.idPhysicalInventory }.`
                });
            }
        }

        const cExistencia = await fn_existencia( oProd.idProduct, transaction );

        const [ idNuevo ] = await dbConnection.query(
            `INSERT INTO physical_inventory_detail
                ( idPhysicalInventory, idSucursal, idProduct, cost, price, cCantidad, cMostrador, cDiff, comments, bOK, active, bAgregado )
             VALUES
                ( :idPhysicalInventory, :idSucursal, :idProduct, :cost, :price, :cCantidad, 0, :cCantidad, '', :bOK, 1, 1 )`,
            { replacements: {
                idPhysicalInventory: oInv.idPhysicalInventory, idSucursal: oInv.idSucursal, idProduct: oProd.idProduct,
                cost: fn_r2(oProd.cost), price: fn_r2(oProd.price), cCantidad: cExistencia, bOK: cExistencia === 0 ? 1 : 0
            }, type: dbConnection.QueryTypes.INSERT, transaction }
        );

        const oRenglon = {
            idPhysicalInventoryDetail: idNuevo,
            idPhysicalInventory: oInv.idPhysicalInventory,
            idProduct: oProd.idProduct,
            cCantidad: cExistencia,
            cMostrador: 0
        };

        const { oPend } = await _fn_contarRenglon( oRenglon, cCantidad, oGetDateNow, transaction );

        await transaction.commit();

        const sAviso = _fn_avisoPendiente( oPend );

        res.json({
            status: 0,
            message: `Producto agregado y verificado con éxito. ( ${ oProd.name } )${ sAviso ? ' ' + sAviso : '' }`,
            insertID: idNuevo,
            data: { bPendienteAutorizar: oPend.iMovimientos > 0 ? 1 : 0, cPendiente: oPend.cPendiente, sAviso }
        });

    }catch(error){

        if (transaction && !transaction.finished) { await transaction.rollback(); }

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }

}

// Renglones a decidir, bloqueados, con su existencia de ESTE instante.
// bTodos = todos los inconsistentes sin decidir del inventario; si no, los
// ids indicados. bSoloInconsistentes deja solo los que lo siguen siendo.
const _fn_renglonesDecision = async (oInv, aIds, bTodos, bSoloInconsistentes, transaction) => {

    const ids = _fn_idsDetalle( aIds );

    if (!bTodos && ids.length === 0) {
        return [];
    }

    const aRenglones = await dbConnection.query(
        `SELECT PID.idPhysicalInventoryDetail, PID.idPhysicalInventory, PID.idProduct
            , PID.cCantidad, PID.cMostrador, PID.cCantidadOriginal, PID.cExistenciaRevisada
            , PID.cExistenciaAlContar, PID.conteoDate, PID.active, P.active AS productActive
         FROM physical_inventory_detail AS PID
         INNER JOIN products AS P ON P.idProduct = PID.idProduct
         WHERE PID.idPhysicalInventory = :idPhysicalInventory
           AND PID.active = 1 AND P.active = 1
           ${ bTodos ? '' : 'AND PID.idPhysicalInventoryDetail IN (:ids)' }
         ORDER BY PID.idPhysicalInventoryDetail
         FOR UPDATE`,
        { replacements: { idPhysicalInventory: oInv.idPhysicalInventory, ids: ids.length ? ids : [ 0 ] }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    const mapa = await fn_existenciaProductos( aRenglones.map((r) => r.idProduct), transaction );

    return aRenglones
        .map((r) => ({ ...r, cExistencia: mapa.get(Number(r.idProduct)) || 0 }))
        .filter((r) => {
            if (!bSoloInconsistentes && !bTodos) { return true; }
            const bConMov = fn_r2(r.cExistencia) !== fn_r2(r.cCantidad);
            const bDecidido = r.cExistenciaRevisada != null && fn_r2(r.cExistenciaRevisada) === fn_r2(r.cExistencia);
            return bConMov && !bDecidido;
        });

};

// Validaciones comunes de emparejar / conservar / contar de nuevo.
const _fn_validarDecision = async (oBody, aEstatus, transaction) => {

    const { idPhysicalInventory, auth_idUser = 0 } = oBody;

    if (!(Number(auth_idUser) > 0) || !(await fn_tieneAccion( auth_idUser, ACCION_MODIF_MOSTRADOR ))) {
        return { sError: 'No tiene autorización para modificar el inventario físico.' };
    }

    const oInv = await _fn_leerInventario( idPhysicalInventory, transaction, true );

    if (!oInv) {
        return { sError: 'No se encontró el inventario físico.' };
    }

    if (!aEstatus.includes(Number(oInv.idStatus))) {
        return { sError: aEstatus.length === 1
            ? 'Solo se puede contar de nuevo mientras el inventario está En proceso.'
            : 'El inventario físico ya está Terminado.' };
    }

    return { oInv };

};

const _fn_decision = (sTipo) => async(req, res) => {

    const {
        idPhysicalInventoryDetail = [],
        bTodos = false,
        auth_idUser = 0,

        idUserLogON
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');
    const bTodosOK = _fn_bool( bTodos );

    let transaction;

    try{

        transaction = await dbConnection.transaction();

        const { oInv, sError } = await _fn_validarDecision( req.body, sTipo === 'RECONTAR' ? [ 1 ] : [ 1, 2, 3 ], transaction );

        if (sError) {
            await transaction.rollback();
            return res.json({ status: 1, message: sError });
        }

        const aRenglones = await _fn_renglonesDecision(
            oInv, Array.isArray(idPhysicalInventoryDetail) ? idPhysicalInventoryDetail : [ idPhysicalInventoryDetail ],
            bTodosOK, sTipo !== 'RECONTAR', transaction );

        for (const r of aRenglones) {

            if (sTipo === 'EMPAREJAR') {

                const cCantidad = fn_r2(r.cExistencia);
                const cDiff = fn_r2( cCantidad - fn_r2(r.cMostrador) );

                await dbConnection.query(
                    `UPDATE physical_inventory_detail
                     SET cCantidadOriginal = IFNULL( cCantidadOriginal, cCantidad )
                       , cCantidad = :cCantidad
                       , cDiff = :cDiff
                       , bOK = :bOK
                       , cExistenciaRevisada = NULL
                       , emparejadoDate = :oGetDateNow
                       , idEmparejoUser = :auth_idUser
                     WHERE idPhysicalInventoryDetail = :id`,
                    { replacements: { cCantidad, cDiff, bOK: cDiff === 0 ? 1 : 0, oGetDateNow, auth_idUser, id: r.idPhysicalInventoryDetail }, transaction }
                );

            } else if (sTipo === 'CONSERVAR') {

                await dbConnection.query(
                    `UPDATE physical_inventory_detail
                     SET cExistenciaRevisada = :cExistencia
                       , revisadoDate = :oGetDateNow
                       , idRevisoUser = :auth_idUser
                     WHERE idPhysicalInventoryDetail = :id`,
                    { replacements: { cExistencia: fn_r2(r.cExistencia), oGetDateNow, auth_idUser, id: r.idPhysicalInventoryDetail }, transaction }
                );

            } else {

                // Contar de nuevo: el renglón queda como no contado.
                const cDiff = fn_r2(r.cCantidad);

                await dbConnection.query(
                    `UPDATE physical_inventory_detail
                     SET cMostrador = 0
                       , cDiff = :cDiff
                       , bOK = 0
                       , conteoDate = NULL
                       , cExistenciaAlContar = NULL
                     WHERE idPhysicalInventoryDetail = :id`,
                    { replacements: { cDiff, id: r.idPhysicalInventoryDetail }, transaction }
                );

            }
        }

        if (aRenglones.length > 0 && sTipo !== 'CONSERVAR') {
            await fn_recalcularBOKInventario( oInv.idPhysicalInventory, transaction );
        }

        await transaction.commit();

        const n = aRenglones.length;
        const oMensajes = {
            EMPAREJAR: `Se emparejó la foto de ${ n } producto(s).`,
            CONSERVAR: `Se conservó la foto de ${ n } producto(s).`,
            RECONTAR: `${ n } producto(s) quedaron para contarse de nuevo.`
        };

        res.json({
            status: n > 0 ? 0 : 1,
            message: n > 0 ? oMensajes[ sTipo ] : 'Ningún producto seleccionado tiene inconsistencias por decidir.',
            data: { iAfectados: n }
        });

    }catch(error){

        if (transaction && !transaction.finished) { await transaction.rollback(); }

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }

};

const emparejarPhysicalInventoryDetail = _fn_decision('EMPAREJAR');
const conservarFotoPhysicalInventoryDetail = _fn_decision('CONSERVAR');
const recontarPhysicalInventoryDetail = _fn_decision('RECONTAR');

const changeStatusPhysicalInventory = async(req, res) => {

    const {
        idPhysicalInventory,
        idStatus,

        auth_idUser = 0,

        idUserLogON,
        idSucursalLogON
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');
    const iNuevo = Number(idStatus);

    let transaction;

    try{

        // Verificar y Terminar piden autorización (la pantalla ya la pide).
        const oAccion = { 3: 'inv_VerificarInventarioFisico', 4: 'inv_TerminarinventarioFisico' };
        if (oAccion[ iNuevo ] && !(Number(auth_idUser) > 0 && await fn_tieneAccion( auth_idUser, oAccion[ iNuevo ] ))) {
            return res.json({ status: 1, message: 'No tiene autorización para cambiar el Estatus.' });
        }

        transaction = await dbConnection.transaction();

        const oInv = await _fn_leerInventario( idPhysicalInventory, transaction, true );
        const iActual = oInv ? Number(oInv.idStatus) : 0;

        const bOK = ( iActual === 1 && [ 2, 3, 4 ].includes(iNuevo) )
            || ( iActual === 2 && [ 3, 4 ].includes(iNuevo) )
            || ( iActual === 3 && iNuevo === 4 );

        if (!bOK) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'No se pudo cambiar el Estatus.' });
        }

        const oRep = { idPhysicalInventory: oInv.idPhysicalInventory };

        if (iNuevo === 4) {

            // Los renglones quedan bloqueados: un movimiento de último
            // segundo no se cuela entre la revisión y el ajuste.
            await dbConnection.query(
                `SELECT PID.idPhysicalInventoryDetail FROM physical_inventory_detail AS PID
                 WHERE PID.idPhysicalInventory = :idPhysicalInventory FOR UPDATE`,
                { replacements: oRep, type: dbConnection.QueryTypes.SELECT, transaction }
            );

            // 1. Inconsistencias sin decidir (reales y no reales).
            const [ oInc ] = await dbConnection.query(
                `SELECT COUNT(*) AS n
                 FROM physical_inventory_detail AS PID
                 INNER JOIN products AS P ON P.idProduct = PID.idProduct
                 LEFT JOIN ${ SQL_EXISTENCIA_INVENTARIO } AS EX ON EX.idProduct = PID.idProduct
                 WHERE PID.idPhysicalInventory = :idPhysicalInventory
                   AND ${ fn_sqlInconsistente() }`,
                { replacements: oRep, type: dbConnection.QueryTypes.SELECT, transaction }
            );

            const iInconsistentes = Number(oInc.n) || 0;

            if (iInconsistentes > 0) {
                await transaction.rollback();
                return res.json({
                    status: 1,
                    message: `Hay ${ iInconsistentes } producto(s) con inventario distinto a la foto. Decida si se empareja o se conserva la foto.`,
                    data: { iInconsistentes, aPendientes: [] }
                });
            }

            // 2. Inventario real: renglones marcados con pendiente que SIGUE
            //    sin autorizar (se calcula en este momento).
            if (Number(oInv.bBlock) === 1) {

                const aPendientes = await dbConnection.query(
                    `SELECT P.barCode, P.name, ROUND( SUM( ABS( IL.cantidad ) ), 2 ) AS cPendiente
                     FROM physical_inventory_detail AS PID
                     INNER JOIN products AS P ON P.idProduct = PID.idProduct
                     INNER JOIN inventarylog AS IL ON IL.idProduct = PID.idProduct AND ${ SQL_IL_PENDIENTE }
                     WHERE PID.idPhysicalInventory = :idPhysicalInventory
                       AND PID.active = 1 AND P.active = 1
                       AND PID.bPendienteAutorizar = 1
                     GROUP BY PID.idPhysicalInventoryDetail, P.barCode, P.name
                     ORDER BY P.barCode`,
                    { replacements: oRep, type: dbConnection.QueryTypes.SELECT, transaction }
                );

                if (aPendientes.length > 0) {
                    await transaction.rollback();
                    const sLista = aPendientes.slice(0, 10).map((p) => `${ p.barCode } - ${ p.name } (${ fn_r2(p.cPendiente) } pz)`).join(', ');
                    return res.json({
                        status: 1,
                        message: `No se puede terminar: ${ aPendientes.length } producto(s) tienen entradas o devoluciones pendientes de autorizar: ${ sLista }${ aPendientes.length > 10 ? '…' : '' }. Autorícelas o cancélelas.`,
                        data: { iInconsistentes: 0, aPendientes: aPendientes.map((p) => ({ ...p, cPendiente: fn_r2(p.cPendiente) })) }
                    });
                }
            }
        }

        await dbConnection.query(
            `UPDATE physical_inventory SET idStatus = :idStatus WHERE idPhysicalInventory = :idPhysicalInventory`,
            { replacements: { ...oRep, idStatus: iNuevo }, transaction }
        );

        await dbConnection.query(
            `DELETE FROM sync_up WHERE tabla = 'PhysicalInventory' AND idRelation = :idPhysicalInventory`,
            { replacements: oRep, transaction }
        );

        if (iNuevo === 4) {

            await dbConnection.query(
                `UPDATE physical_inventory_detail AS PID
                 INNER JOIN products AS P ON PID.idProduct = P.idProduct
                 SET PID.cost = ROUND( P.cost, 2 ), PID.price = ROUND( P.price, 2 )
                 WHERE PID.idPhysicalInventory = :idPhysicalInventory`,
                { replacements: oRep, transaction }
            );

            await dbConnection.query(
                `DELETE SU
                 FROM sync_up AS SU
                 INNER JOIN physical_inventory_detail AS PID ON SU.idRelation = PID.idPhysicalInventoryDetail
                 WHERE SU.tabla = 'PhysicalInventoryDetail'
                   AND PID.idPhysicalInventory = :idPhysicalInventory`,
                { replacements: oRep, transaction }
            );

            // Inventario "real": mismo ajuste de siempre con la diferencia
            // final de cada renglón.
            if (Number(oInv.bBlock) === 1) {

                await dbConnection.query(
                    `INSERT INTO inventarylog
                        ( createDate, idUser, idProduct, cantidad, description, active, firmaVer, firmaMost
                        , noEntrada, firmaVerNoUser, firmaMostNoUser, idUserAutorizante )
                     SELECT :oGetDateNow, :idUser, P.idProduct, PID.cDiff * -1
                        , CONCAT( 'Se afecta por cuadre de inventario físico #', :idPhysicalInventory )
                        , 1, 1, 1, '', 0, 0, :auth_idUser
                     FROM physical_inventory_detail AS PID
                     INNER JOIN products AS P ON PID.idProduct = P.idProduct
                     WHERE PID.active = 1 AND P.active = 1
                       AND PID.idPhysicalInventory = :idPhysicalInventory
                       AND PID.cDiff != 0`,
                    { replacements: { ...oRep, oGetDateNow, idUser: Number(idUserLogON) || 0, auth_idUser: Number(auth_idUser) || 0 }, transaction }
                );
            }
        }

        await transaction.commit();

        res.json({
            status: 0,
            message: 'Estatus actualizado con éxito.'
        });

    }catch(error){

        if (transaction && !transaction.finished) { await transaction.rollback(); }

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

    try{

        const oRep = { idPhysicalInventory: String(idPhysicalInventory || '') };

        const [ oHeader ] = await dbConnection.query(
            `SELECT
                PII.idPhysicalInventory
                , PII.createDate
                , DATE_FORMAT( PII.createDate, '%d-%m-%Y' ) AS createDateDate
                , DATE_FORMAT( PII.createDate, '%h:%i:%s %p' ) AS createDateHours
                , PII.idSucursal
                , PII.idStatus
                , PIS.name AS statusName
                , PII.idUser
                , U.name AS userName
                , PII.bOK
                , CASE WHEN IFNULL( S.iNoOK, 0 ) = 0 THEN 1 ELSE 0 END AS bOKNow
                , PII.active
                , ROUND( IFNULL( S.faltantePz, 0 ), 2 ) AS faltantePz
                , ROUND( IFNULL( S.faltanteCostMXN, 0 ), 2 ) AS faltanteCostMXN
                , ROUND( IFNULL( S.faltantePriceMXN, 0 ), 2 ) AS faltantePriceMXN
                , ROUND( IFNULL( S.sobrantePz, 0 ), 2 ) AS sobrantePz
                , ROUND( IFNULL( S.sobranteCostMXN, 0 ), 2 ) AS sobranteCostMXN
                , ROUND( IFNULL( S.sobrantePriceMXN, 0 ), 2 ) AS sobrantePriceMXN
                , PII.bBlock
             FROM physical_inventory AS PII
             INNER JOIN physical_inventory_status AS PIS ON PII.idStatus = PIS.idStatus
             INNER JOIN users AS U ON PII.idUser = U.idUser
             LEFT JOIN (
                SELECT PID.idPhysicalInventory
                    , SUM( CASE WHEN PID.bOK = 0 THEN 1 ELSE 0 END ) AS iNoOK
                    , SUM( CASE WHEN PID.cDiff > 0 THEN PID.cDiff ELSE 0 END ) AS faltantePz
                    , SUM( CASE WHEN PID.cDiff > 0 THEN PID.cost * PID.cDiff ELSE 0 END ) AS faltanteCostMXN
                    , SUM( CASE WHEN PID.cDiff > 0 THEN PID.price * PID.cDiff ELSE 0 END ) AS faltantePriceMXN
                    , SUM( CASE WHEN PID.cDiff < 0 THEN PID.cDiff ELSE 0 END ) AS sobrantePz
                    , SUM( CASE WHEN PID.cDiff < 0 THEN PID.cost * PID.cDiff ELSE 0 END ) AS sobranteCostMXN
                    , SUM( CASE WHEN PID.cDiff < 0 THEN PID.price * PID.cDiff ELSE 0 END ) AS sobrantePriceMXN
                FROM physical_inventory_detail AS PID
                WHERE PID.idPhysicalInventory = :idPhysicalInventory
                GROUP BY PID.idPhysicalInventory
             ) AS S ON S.idPhysicalInventory = PII.idPhysicalInventory
             WHERE PII.idPhysicalInventory = :idPhysicalInventory`,
            { replacements: oRep, type: dbConnection.QueryTypes.SELECT }
        );

        if (!oHeader) {

            return res.json({
                status: 1,
                message: "No se encontró información.",
                data: null
            });

        }

        // Contadores de 063 (solo inventarios abiertos).
        oHeader.iInconsistentes = 0;
        oHeader.iConMovimientos = 0;
        oHeader.iPendientesAutorizar = 0;

        if (Number(oHeader.idStatus) !== 4 && Number(oHeader.active) === 1) {

            const [ oC ] = await dbConnection.query(
                `SELECT
                    SUM( CASE WHEN ${ fn_sqlInconsistente() } THEN 1 ELSE 0 END ) AS iInconsistentes
                    , SUM( CASE WHEN PID.active = 1 AND ${ SQL_CON_MOVIMIENTOS } THEN 1 ELSE 0 END ) AS iConMovimientos
                 FROM physical_inventory_detail AS PID
                 INNER JOIN products AS P ON P.idProduct = PID.idProduct
                 LEFT JOIN ${ SQL_EXISTENCIA_INVENTARIO } AS EX ON EX.idProduct = PID.idProduct
                 WHERE PID.idPhysicalInventory = :idPhysicalInventory AND P.active = 1`,
                { replacements: oRep, type: dbConnection.QueryTypes.SELECT }
            );

            // Marcados al escanear cuyo pendiente sigue sin autorizar.
            const [ oP ] = await dbConnection.query(
                `SELECT COUNT(*) AS n
                 FROM physical_inventory_detail AS PID
                 INNER JOIN products AS P ON P.idProduct = PID.idProduct
                 WHERE PID.idPhysicalInventory = :idPhysicalInventory
                   AND PID.active = 1 AND P.active = 1 AND PID.bPendienteAutorizar = 1
                   AND EXISTS ( SELECT 1 FROM inventarylog AS IL WHERE IL.idProduct = PID.idProduct AND ${ SQL_IL_PENDIENTE } )`,
                { replacements: oRep, type: dbConnection.QueryTypes.SELECT }
            );

            oHeader.iInconsistentes = Number(oC.iInconsistentes) || 0;
            oHeader.iConMovimientos = Number(oC.iConMovimientos) || 0;
            oHeader.iPendientesAutorizar = Number(oP.n) || 0;
        }

        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: oHeader
        });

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

        auth_idUser = 0,

        idUserLogON,
        idSucursalLogON
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');
    const iCantidad = parseInt(cantidad, 10);

    let transaction;

    try{

        if (![ 1, -1 ].includes(iCantidad)) {
            return res.json({ status: 1, message: 'La cantidad debe ser 1 o -1.' });
        }

        if (!(Number(auth_idUser) > 0) || !(await fn_tieneAccion( auth_idUser, ACCION_MODIF_MOSTRADOR ))) {
            return res.json({ status: 1, message: 'No tiene autorización para modificar el mostrador.' });
        }

        transaction = await dbConnection.transaction();

        const oInv = await _fn_leerInventario( idPhysicalInventory, transaction, true );

        if (!oInv || Number(oInv.idStatus) === 4) {
            await transaction.rollback();
            return res.json({ status: 1, message: !oInv ? 'No se encontró el inventario físico.' : 'El inventario físico ya está Terminado.' });
        }

        const [ oRenglon ] = await dbConnection.query(
            `SELECT PID.idPhysicalInventoryDetail, PID.idPhysicalInventory, PID.idProduct, PID.cCantidad, PID.cMostrador
             FROM physical_inventory_detail AS PID
             WHERE PID.idPhysicalInventoryDetail = :idPhysicalInventoryDetail
               AND PID.idPhysicalInventory = :idPhysicalInventory
             FOR UPDATE`,
            { replacements: { idPhysicalInventoryDetail: Number(idPhysicalInventoryDetail) || 0, idPhysicalInventory: oInv.idPhysicalInventory }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!oRenglon) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'El renglón no pertenece a este inventario físico.' });
        }

        await _fn_contarRenglon( oRenglon, iCantidad, oGetDateNow, transaction );

        await transaction.commit();

        res.json({
            status: 0,
            message: 'Mostrador modificado con éxito.'
        });

    }catch(error){

        if (transaction && !transaction.finished) { await transaction.rollback(); }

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
    , getMovimientosPhysicalInventoryDetail
    , addProductPhysicalInventory
    , emparejarPhysicalInventoryDetail
    , conservarFotoPhysicalInventoryDetail
    , recontarPhysicalInventoryDetail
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