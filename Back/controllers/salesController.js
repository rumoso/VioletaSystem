const { response } = require('express');
const bcryptjs = require('bcryptjs');
const moment = require('moment');
const { Sequelize } = require('sequelize');
const fs = require('fs');
const path = require('path');

const { dbConnection } = require('../database/config');
const { fn_responderCombo } = require('../helpers/busquedaCombo');
const { fn_paginaListado, fn_busquedaPalabras, fn_busquedaCodigo, fn_combinarBusquedas, fn_ordenListado } = require('../helpers/busquedaListado');
const { Console } = require('console');
const { fn_registrarDestajoByTaller, fn_reversarComisionByOrigen, fn_reversarDestajoByTaller, fn_registrarComisionVentaSiPagada, fn_registrarComisionTallerSiPagado } = require('./comisionesTrackController');
const { fn_recalcularUtilidadTaller, fn_recalcularUtilidadTallerByIdSale } = require('../helpers/tallerUtilidad');
const { TIPO_ROL, ENCARGADO_TALLER_FOLIO, ENCARGADO_SUCURSAL_FOLIO, fn_encargadoDelFolio } = require('../helpers/constantes');
const { fn_getConstanteEntero } = require('../helpers/constantesSistema');
const {
    ESTATUS: EST_TALLER
    , PERMISO_POR_ESTATUS
    , fn_transicionValida
    , fn_estaBloqueado
    , fn_puedeRegresarEstatus
    , fn_destinoRegresoValido
    , fn_puedeReabrirGarantia
} = require('../helpers/tallerEstatus');
const {
    MSG_VUELTA_ANTERIOR
    , sqlDeVueltaActual
    , fn_esDeVueltaAnterior
    , fn_precioVueltasAnteriores
    , fn_getVentanaVuelta
} = require('../helpers/tallerVueltas');
const { fn_recalcularUtilidadVenta } = require('../helpers/ventaUtilidad');
const { fn_tieneAccion } = require('../helpers/permisos');
const { ACCION_QUITAR_RENGLON, ACCION_VENTA_CERRADA, fn_resumenQuitarRenglon } = require('../helpers/ventaCerrada');

// Redondeo a centavos para todo importe que sale al navegador.
const fn_r2 = ( n ) => Math.round( ( Number( n ) || 0 ) * 100 ) / 100;
const { _SQL_ABONADO_TALLER, _SQL_DIAS_VENCIDO_TALLER, fn_sqlTallerRenglones } = require('../helpers/tallerListaSql');
const { fn_ajustarInventarioRenglon, fn_aplicarRefaccionesPendientes, fn_regresarRefaccionesTaller } = require('../helpers/tallerRefaccionesInventario');

const insertSale = async(req, res) => {

    const {
        idSeller_idUser,
        idCustomer,
        idSaleType,
        fechaEntrega = '',

        saleDetail,

        idUserLogON,
        idSucursalLogON

    } = req.body;

    //console.log(req.body)

    const p_jsonString = JSON.stringify(req.body);

    var bOK = false;
    var idSale = '';

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    try{

        if( idSucursalLogON > 0 ){
        
            var OSQL = await dbConnection.query(`call insertSale(
            '${oGetDateNow}'
            , ${ idSucursalLogON }
            , ${ idSeller_idUser }
            , ${ idCustomer }
            , ${ idSaleType }
            ,'${ fechaEntrega ? fechaEntrega.substring(0, 10) : '0' }'
            , ${ idUserLogON }
            )`)
    
            if(OSQL.length == 0){
        
                res.json({
                    status: 1,
                    message: "No se registró la venta."
                });
    
            }
            else{
    
                idSale = OSQL[0].out_id;

                if( idSale.length > 0 ){

                    for(var i = 0; i < saleDetail.length; i++){
                        
                        var saleD = saleDetail[i];

                        var descriptionTaller = ( idSaleType == "5" || idSaleType == "6" ? saleD.productDesc : '' )
    
                        var OSQL2 = await dbConnection.query(`call insertSaleDetail(
                            '${oGetDateNow}'
                            ,'${ idSale }'
                            , ${ saleD.idProduct }
                            , '${ saleD.cantidad }'
                            , '${ saleD.cost }'
                            , '${ saleD.precioUnitario }'
                            , '${ saleD.descuento }'
                            , '${ saleD.precio }'
                            , '${ saleD.importe }'
                            , '${ descriptionTaller }'
                            , ${ idSaleType }

                            , ${ idUserLogON }
                            , ${ idSucursalLogON }
                        )`)
    
                        if(OSQL2[0].out_id > 0){
                            bOK = true;
                        }else{
                            bOK = false;
                            break;
                        }

                    }
    
                }
                
                if(bOK){

                    // La utilidad de la venta se guarda en `sales`
                    // (analisis/026). No debe tumbar la respuesta si falla.
                    try {
                        await fn_recalcularUtilidadVenta( idSale );
                    } catch (utilidadError) {
                        console.log('No se pudo calcular la utilidad de la venta:', utilidadError.message);
                    }

                    res.json({
                        status: 0,
                        message: "Venta guardada con éxito.",
                        insertID: idSale
                    });
    
                }else{
                    
                    var OSQL = await dbConnection.query(`call deleteSaleByError(
                        '${ idSale }'
                        , '${oGetDateNow}'
                        , ${ idSucursalLogON }
                        , 'Error en venta: ${ p_jsonString }'
                        )`)
    
                    res.json({
                        status: 1,
                        message: "No se guardó la Venta."
                    });
                }

            }

        }else{
            
            res.json({
                status: 1,
                message: "No se puede registrar la venta si no está en una sucursal."
            });

        }

    }catch(error){

        if( idSale.length > 0 ){
        
            var OSQL = await dbConnection.query(`call deleteSaleByError(
                '${ idSale }'
                , '${oGetDateNow}'
                , ${ idSucursalLogON }
                , '${ error }:  ${ p_jsonString }'
                )`)
                
        }

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
}

// Listado de Ventas (analisis/047). Antes llamaba al SP
// getVentasListWithPage, que para mostrar 10 notas sumaba TODOS los pagos y
// TODOS los renglones de venta y metía toda la historia a una tabla
// temporal sin índice (6-7 s con 59 mil ventas). Ahora:
//   - primero se filtra y se elige la página; el total y lo abonado se
//     suman solo para las notas de esa página;
//   - "Pendientes" y "Pagadas" dependen del saldo, así que ahí sí se suma
//     antes de paginar, pero solo para las notas que pasan los demás filtros;
//   - la fecha se filtra como rango sobre la columna (usa su índice);
//   - todo va como parámetro (antes la búsqueda se pegaba en el SQL).
// Mismos filtros, columnas, orden y conteo que el SP.
const getVentasListWithPage = async(req, res = response) => {

    var {
        createDateStart = ''
        , createDateEnd = ''
        , idCustomer = 0
        , idSaleType = 0

        , bCancel = false
        , bPending = false
        , bPagada = false

        , search = ''
        , limiter = 10
        , start = 0

        , idUserLogON
        , idSucursalLogON

    } = req.body;

    try{

        const fn_bool = ( v ) => ( v === true || v === 'true' || v == 1 );
        bCancel = fn_bool( bCancel );
        bPending = fn_bool( bPending );
        bPagada = fn_bool( bPagada );

        if (bPending && bPagada)
        {
            bPending = false;
            bPagada = false;
        }

        const sDesde = String( createDateStart || '' ).substring(0, 10);
        const sHasta = String( createDateEnd || '' ).substring(0, 10);
        // analisis/061: el folio busca por contenido (helper de listados):
        // idéntico → empieza → contiene, y después S.keyx DESC.
        const oFolio = fn_busquedaCodigo( 'S.idSale', search, 'bqFolio' );

        // Canceladas: notas, renglones y pagos inactivos; si no, los activos.
        const replacements = {
            ...oFolio.oReplacements,
            idUser: Number( idUserLogON ) || 0,
            activo: bCancel ? 0 : 1,
            idSucursal: Number( idSucursalLogON ) || 0,
            idCustomer: Number( idCustomer ) || 0,
            idSaleType: Number( idSaleType ) || 0,
            desde: sDesde,
            hasta: sHasta,
            start: Math.max( 0, parseInt( start, 10 ) || 0 ),
            limiter: Math.min( 200, Math.max( 1, parseInt( limiter, 10 ) || 10 ) )
        };

        // Total y abonado de UNA nota (por índice de idSale / idRelation).
        const sTotal = `ROUND( IFNULL( ( SELECT ROUND( SUM( SD.importe ), 2)
                                         FROM salesdetail AS SD
                                         WHERE SD.idSale = S.idSale AND SD.active = :activo ), 0), 2)`;
        const sAbonado = `ROUND( IFNULL( ( SELECT ROUND( SUM( PP.pago ), 2)
                                           FROM payments AS PP
                                           WHERE PP.idRelation = S.idSale
                                             AND PP.relationType IN ('V','A')
                                             AND PP.active = :activo ), 0), 2)`;

        const aWhere = [
            'SC.idUser = :idUser',
            // Talleres: aquí solo los ANTERIORES al módulo nuevo, los que NO
            // tienen renglón en taller (analisis/024).
            'NOT EXISTS ( SELECT 1 FROM taller AS TT WHERE TT.idSale = S.idSale )',
            'S.active = :activo'
        ];
        if( replacements.idSucursal > 0 ) aWhere.push( 'S.idSucursal = :idSucursal' );
        if( oFolio.bConBusqueda )         aWhere.push( oFolio.sWhere );
        // Mismo rango que antes (los dos días completos), sin envolver la
        // columna en una función.
        if( sDesde !== '' )               aWhere.push( 'S.createDate >= CAST( :desde AS DATE ) AND S.createDate < DATE_ADD( CAST( :hasta AS DATE ), INTERVAL 1 DAY )' );
        if( replacements.idCustomer > 0 ) aWhere.push( 'S.idCustomer = :idCustomer' );
        if( replacements.idSaleType > 0 ) aWhere.push( 'S.idSaleType = :idSaleType' );
        if( bPending )                    aWhere.push( `( ROUND( ${ sTotal } - ${ sAbonado }, 2) > 0 AND S.idSaleType <> 6 )` );
        if( bPagada )                     aWhere.push( `ROUND( ${ sTotal } - ${ sAbonado }, 2) = 0` );

        const sFiltro = `
            FROM sales AS S
            INNER JOIN sucursalesconfig AS SC ON S.idSucursal = SC.idSucursal`;
        const sWhere = 'WHERE ' + aWhere.join( ' AND ' );

        const [ oCuenta ] = await dbConnection.query(
            `SELECT COUNT(*) AS iRows ${ sFiltro } ${ sWhere }`,
            { replacements, type: dbConnection.QueryTypes.SELECT }
        );
        const iRows = Number( oCuenta?.iRows ) || 0;

        const OSQL = iRows === 0 ? [] : await dbConnection.query(`
            SELECT
                Q.*
                , CASE WHEN Q.idSaleType = 6 THEN 0
                       ELSE ROUND( Q.total - Q.abonado, 2) END AS pendingAmount
            FROM (
                SELECT
                    :iRows AS iRows
                    , S.keyx AS _keyx
                    , ${ oFolio.sScore } AS _score
                    , S.idSale
                    , S.createDate
                    , DATE_FORMAT( S.createDate, '%d-%m-%Y') AS createDateDate
                    , DATE_FORMAT( S.createDate, '%h:%i:%s %p') AS createDateHours

                    , S.idSucursal
                    , SS.name AS sucursalDesc

                    , S.idSeller_idUser
                    , U.name AS sellerName

                    , S.idCustomer
                    , CONCAT( C.lastName, ' ', C.name ) AS customerName

                    , S.idSaleType
                    , CASE
                        WHEN S.idSaleType = 5 AND STS.fechaEntrega IS NULL THEN CONCAT( ST.name, ' (', SSC.nombre, ')' )
                        WHEN S.idSaleType = 5 AND STS.fechaEntrega IS NOT NULL THEN CONCAT( ST.name, ' (', SSC.nombre, ')' , ' FE: ' , DATE_FORMAT( STS.fechaEntrega, '%d-%m-%Y') )
                        WHEN S.idSaleType = 3 AND S.fechaEntrega IS NOT NULL THEN CONCAT( ST.name, ' - Entregado ', DATE_FORMAT( S.fechaEntrega, '%d-%m-%Y') )
                        ELSE ST.name END AS saleTypeDesc

                    , ${ sTotal } AS total
                    , ${ sAbonado } AS abonado

                    , IFNULL(
                    (
                        SELECT
                        CASE WHEN S.idSaleType <> 5 THEN GROUP_CONCAT( P.name )
                                ELSE SD.descriptionTaller END
                        FROM salesdetail AS SD
                        INNER JOIN products AS P ON SD.idProduct = P.idProduct
                        WHERE SD.idSale = S.idSale
                        AND SD.active = :activo
                        GROUP BY SD.idSale, S.idSaleType, SD.descriptionTaller
                        LIMIT 1
                    ), 0) AS ventaDesc

                    , IFNULL(
                    (
                        SELECT
                        ROUND( SUM( PP.pago ) ,2)
                        FROM payments AS PP
                        INNER JOIN corte_caja_ingresos AS CCI ON PP.idPayment = CCI.idPayment
                        WHERE
                            PP.active = 1
                            AND PP.relationType IN('V','A')
                            AND PP.idRelation = S.idSale
                            AND PP.idFormaPago <> 5
                        GROUP BY PP.idRelation
                    )
                    ,0) AS pagosYaEnCorte

                    , S.active
                    , S.fechaEntrega
                    , S.idUserEntrega
                    , UE.name AS userEntregaName

                ${ sFiltro }
                INNER JOIN sucursales AS SS ON S.idSucursal = SS.idSucursal
                INNER JOIN users AS U ON S.idSeller_idUser = U.idUser
                LEFT JOIN users AS UE ON S.idUserEntrega = UE.idUser
                INNER JOIN customers AS C ON S.idCustomer = C.idCustomer
                INNER JOIN sales_type AS ST ON S.idSaleType = ST.idSaleType
                LEFT JOIN sobre_taller_status AS STS ON S.idSale = STS.idSale AND S.idSucursal = STS.idSucursal
                LEFT JOIN sobre_status_cat AS SSC ON STS.idStatusSobre = SSC.idStatusSobre
                ${ sWhere }
                ORDER BY ${ fn_ordenListado( [ oFolio ], 'S.keyx DESC' ) }
                LIMIT :start, :limiter
            ) AS Q
            ORDER BY Q._score DESC, Q._keyx DESC`,
            { replacements: { ...replacements, iRows }, type: dbConnection.QueryTypes.SELECT }
        );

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

            OSQL.forEach( ( o ) => { delete o._keyx; delete o._score; } );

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

const getSaleByID = async(req, res = response) => {

    const {
        idSale
    } = req.body;
  
    ////console.log(req.body)

    try{

        var OSQL = await dbConnection.query(`call getSaleByID( '${ idSale }' )`)
  
        if(OSQL.length == 0){
      
            res.json({
                status: 1,
                message: "No se encontró la venta.",
                data: null
            });
    
        }
        else{

            var OSQL2 = await dbConnection.query(`call getSalesDetail( '${ idSale }' )`)

            var OSQL3 = await dbConnection.query(`call getPaymentsByIdSaleListWithPage(
                '${idSale}'
    
                ,''
                ,0
                ,100000
                )`)
    
            res.json({
                status: 0,
                message: "Ejecutado correctamente.",
                data: OSQL[0],
                dataDetail: OSQL2,
                dataPayments: OSQL3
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

const insertPayments = async(req, res) => {

    const {

        idCaja,
        idCustomer,

        paymentList,

        idUserLogON,
        idSucursalLogON
      
    } = req.body;
  
    ////console.log(req.body)

    var bOK = false;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    var rollbackList = [];
    var idsSaleTocadas = new Set();

    try{

        // Un borrador de taller (analisis/041) no recibe abonos: todavía no
        // es cotización ni pedido.
        const aFolios = ( Array.isArray(paymentList) ? paymentList : [] )
            .map(p => p && p.idRelation)
            .filter(Boolean);

        if (aFolios.length > 0) {
            const [oBorrador] = await dbConnection.query(
                `SELECT 1 AS ok FROM taller WHERE idSale IN (:aFolios) AND bInterno = 1 LIMIT 1`,
                { replacements: { aFolios }, type: dbConnection.QueryTypes.SELECT }
            );
            if (oBorrador) {
                return res.json({ status: 1, message: 'Primero crea la cotización o el pedido; todavía no se puede abonar.' });
            }

            // Un trabajo interno (analisis/052) no se cobra.
            const [oTrabajoInterno] = await dbConnection.query(
                `SELECT 1 AS ok FROM taller WHERE idSale IN (:aFolios) AND bTrabajoInterno = 1 LIMIT 1`,
                { replacements: { aFolios }, type: dbConnection.QueryTypes.SELECT }
            );
            if (oTrabajoInterno) {
                return res.json({ status: 1, message: 'Un trabajo interno no se cobra.' });
            }
        }

        for( var i = 0; i < paymentList.length; i++){

            var OPayment = paymentList[i];

            var OSQL_getSaleByID = await dbConnection.query(`call getSaleByID( '${ OPayment.idRelation }' )`)
            OSQL_getSaleByID = OSQL_getSaleByID[0]

            if(OSQL_getSaleByID.idSaleType == 5){
                OSQL_getSaleByID = await dbConnection.query(`call getTallerByIdSale( '${ OPayment.idRelation }' )`)
                OSQL_getSaleByID = OSQL_getSaleByID[0]
            }

            if(OSQL_getSaleByID){

                if(OSQL_getSaleByID.pendingAmount >= OPayment.paga){

                    var OSQL = await dbConnection.query(`call insertPayments(
                        '${oGetDateNow}'
                        ,  ${ idCaja }
                        , '${ OPayment.idRelation }'
                        , '${ OPayment.relationType }'
                        ,  ${ OPayment.idSeller_idUser }
                        ,  ${ OPayment.idFormaPago }
                        , '${ OPayment.paga }'
                        , '${ OPayment.referencia }'
                        , '${ OPayment.description }'
                        , '${ OPayment.idFxRate }'
                        , '${ OPayment.fxRate }'
                        , '${ OPayment.pagaF }'
        
                        , ${ idUserLogON }
                        , ${ idSucursalLogON }
                        )`)
        
                    var idPayment = OSQL[0].out_id;
            
                    if(idPayment.length > 0){
                        bOK = true;
                        rollbackList.push( { type: 'Payment', idRelation: idPayment } );
                        idsSaleTocadas.add( OPayment.idRelation );
                    }else{
                        bOK = false;
                        break;
                    }
    
                    if(OPayment.idFormaPago == 5 && idPayment.length > 0){
                        
                        var OSQL2 = await dbConnection.query(`call insertElectronicMoney(
                            '${oGetDateNow}'
                            ,  ${ idCustomer }
                            , '-${ OPayment.paga }'
                            , 'Se utiliza en el pago #${ idPayment }'
                            , '${ OPayment.idRelation }'
                            , '${ OPayment.relationType }'
    
                            , ${ idUserLogON }
                            )`)
        
                        if(OSQL2[0].out_id > 0){
                            bOK = true;
                            rollbackList.push( { type: 'ElectronicMoney', idRelation: OSQL2[0].out_id } );
                        }else{
                            bOK = false;
                            break;
                        }
                        
                    }

                }

            }
            
        }
        
        if(bOK){

            // Comisión de venta automática (analisis/010) — se revisa
            // hasta que TODO el lote quedó guardado (si un pago
            // posterior fallara, el rollback compensatorio de abajo no
            // sabría deshacer una comisión ya generada por uno
            // anterior). Si con estos pagos alguna venta quedó saldada
            // al 100% (y, si es apartado, ya entregada), genera la
            // comisión del vendedor. No debe tumbar la respuesta del
            // pago si falla.
            for (const idSaleTocada of idsSaleTocadas) {
                try {
                    await fn_registrarComisionVentaSiPagada( idSaleTocada, idUserLogON );
                } catch (comisionError) {
                    console.log('No se pudo generar la comisión de venta:', comisionError.message);
                }

                // Una orden rápida queda entregada al liquidarse su saldo.
                // Va antes de la utilidad para que esta ya vea el destajo.
                try {
                    await _fn_entregarRapidaSiPagada( idSaleTocada, idUserLogON );
                } catch (rapidaError) {
                    console.log('No se pudo entregar la orden rápida al pagar:', rapidaError.message);
                }

                // Si la venta es un folio de taller, su utilidad cobrada
                // sube con este pago (analisis/023). Y si con este pago
                // quedó saldado, al vendedor se le carga su comisión
                // (analisis/028).
                try {
                    await fn_registrarComisionTallerSiPagado( idSaleTocada, idUserLogON );
                } catch (comisionError) {
                    console.log('No se pudo generar la comisión de taller:', comisionError.message);
                }

                try {
                    await fn_recalcularUtilidadTallerByIdSale( idSaleTocada );
                } catch (utilidadError) {
                    console.log('No se pudo recalcular la utilidad del taller:', utilidadError.message);
                }

                // Y si es una venta de mostrador, la suya (analisis/026).
                try {
                    await fn_recalcularUtilidadVenta( idSaleTocada );
                } catch (utilidadError) {
                    console.log('No se pudo recalcular la utilidad de la venta:', utilidadError.message);
                }
            }

            res.json({
                status: 0,
                message: "Pago guardado con éxito."
            });

        }else{
            
            for(var i = 0; i < rollbackList.length; i++){

                if(rollbackList[i].type == 'Payment'){

                    var OSQL = await dbConnection.query(`call deletePaymentByError(
                        '${ rollbackList[i].idRelation }'
                        , '${oGetDateNow}'
                        , ${ idSucursalLogON }
                        )`)

                }else if(rollbackList[i].type == 'ElectronicMoney'){

                    var OSQL = await dbConnection.query(`call deleteElectronicMoneyByError(
                        '${ rollbackList[i].idRelation }'
                        , '${oGetDateNow}'
                        , ${ idSucursalLogON }
                        )`)

                }
                    
            }

            res.json({
                status: 1,
                message: "No se guardó el pago."
            });

        }

    }catch(error){

        for(var i = 0; i < rollbackList.length; i++){

            if(rollbackList[i].type == 'Payment'){

                var OSQL = await dbConnection.query(`call deletePaymentByError(
                    '${ rollbackList[i].idRelation }'
                    , '${oGetDateNow}'
                    , ${ idSucursalLogON }
                    )`)

            }else if(rollbackList[i].type == 'ElectronicMoney'){

                var OSQL = await dbConnection.query(`call deleteElectronicMoneyByError(
                    '${ rollbackList[i].idRelation }'
                    , '${oGetDateNow}'
                    , ${ idSucursalLogON }
                    )`)

            }
                
        }
  
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
}

const getPaymentsByIdSaleListWithPage = async(req, res = response) => {

    const {
        idSale

        , search = ''
        , limiter = 10
        , start = 0
       
    } = req.body;

    //console.log(req.body)

    try{

        var OSQL = await dbConnection.query(`call getPaymentsByIdSaleListWithPage(
            '${idSale}'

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

const insertSaleByConsignation = async(req, res) => {
   
    const {
        idSaleOld,
        idSeller_idUser,
        idCustomer,
        idSaleType,
        fechaEntrega = '',

        saleDetail,

        idUserLogON,
        idSucursalLogON
    } = req.body;
  
    //console.log(req.body)
  
    var bOK = false;
    var idSale = '';
    var bBorro = 0;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');
  
    try{

        new Promise((resolve, reject) => {

            dbConnection.transaction( async (tran) => {
            
                var OSQL = await dbConnection.query(`call insertSale(
                    '${oGetDateNow}'
                    , ${ idSucursalLogON }
                    , ${ idSeller_idUser }
                    , ${ idCustomer }
                    , ${ idSaleType }
                    ,'${ fechaEntrega ? fechaEntrega.substring(0, 10) : '0' }'
                    , ${ idUserLogON }
                    )`,{ transaction: tran })
          
                if(OSQL.length == 0){
        
                    res.json({
                        status: 1,
                        message:"No se registró la venta."
                    });
            
                }
                else{
        
                    idSale = OSQL[0].out_id;
        
                    if( idSale.length > 0 ){
        
                        for(var i = 0; i < saleDetail.length; i++){
                            var saleD = saleDetail[i];
    
                            //VAMOS A RECALCULAR EN CASO DE QUE SE HAYA APLICADO UN NUEVO DESCUENTO
                            if( saleD.consDescuento > 0 ){
                            //SACO EL DESCUENTO
                            // CONVIERTO EN DECIMAL LE PORCENTAJE
                            var porcentajeDescuento = saleD.consDescuento / 100;
                            var precioDescuento = porcentajeDescuento * saleD.precioUnitario;
                            saleD.descuento = precioDescuento;
                
                            var precio = saleD.precioUnitario - precioDescuento;
                            saleD.precio = precio;
                            }
    
                            var OSQL2 = await dbConnection.query(`call insertSaleConsDetail(
                            '${oGetDateNow}'
                                , '${ idSaleOld }'
                                , '${ idSale }'
                                ,  ${ saleD.idProduct }
                                , '${ saleD.consCantidad }'
                                , '${ saleD.cost }'
                                , '${ saleD.precioUnitario }'
                                , '${ saleD.descuento }'
                                , '${ saleD.precio }'
                                , '${ saleD.consCantidad * saleD.precio }'
                                , ''
                                , ${ saleD.idSaleDetail }
                                , 'Se pasó a ${ ( idSaleType == 1 ? 'una venta de crédito' : idSaleType == 2 ? 'una venta de contado' : idSaleType == 3 ? 'un apartado' : '' ) + ': #' + idSale }'
    
                                , ${ idUserLogON }
                                , ${ idSucursalLogON }
                                )`,{ transaction: tran })
        
                            if(OSQL2[0].out_id > 0){
                                bOK = true;
                            }else{
                                bOK = false;
                                break;
                            }
    
                        }
        
                    }
    
                    if(bOK){
                        await tran.commit();
        
                        res.json({
                            status: 0,
                            message: "Venta guardada con éxito.",
                            idSaleNew: idSale
                        });
    
                    }else{
    
                        await tran.rollback();
        
                        res.json({
                            status: 1,
                            message: "No se guardó la Venta."
                        });
                        
                    }

                    resolve();
            
                }
            
            }).catch(reject);
        
        }).then(() => {
            console.log('Transacción completada');
        }).catch((error) => {
            console.error('Error en la transacción:', error);
        });
        
    }catch(error){
  
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
  
    }
}

const regresarProductoDeConsignacion = async(req, res) => {

    const {
        idSeller_idUser,

        saleDetail,

        idUserLogON,
        idSucursalLogON
    } = req.body;

    //console.log(req.body)

    const tran = await dbConnection.transaction();

    var bOK = false;
    var bBorro = 0;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    try{

        for(var i = 0; i < saleDetail.length; i++){
            var saleD = saleDetail[i];

            var OSQL = await dbConnection.query(`call restarSalesDetailByConsignacion(
                ${ saleD.idSaleDetail }
                ,'${ saleD.consCantidad }'
                )`,{ transaction: tran })

                if(OSQL[0].iRows > 0){
                    bOK = true;
                }else{
                    bOK = false;
                    break;
                }

            var OSQL1 = await dbConnection.query(`call insertInventaryLog(
                '${oGetDateNow}'
                , ${saleD.idProduct}
                , '${saleD.consCantidad}'
                , 'Regreso de consignación #${ saleD.idSale }'

                , 1
                , 1
                , ''
                , 0
                , 0
                , 0
                , 0
                , 0

                , ${ idUserLogON }
                )`,{ transaction: tran })

                if(OSQL1[0].out_id > 0){
                    bOK = true;
                }else{
                    bOK = false;
                    break;
                }

            var OSQL2 = await dbConnection.query(`call insertConsHistory(
                '${oGetDateNow}'
                , '${ saleD.idSale }'
                , ${ saleD.idSaleDetail }
                , 'Se regresó a tienda de la consignación #${ saleD.idSale }'
                , '${ saleD.consCantidad }'
                , ${ idUserLogON }
                , ${ idSucursalLogON }
                )`,{ transaction: tran })
    
                    if(OSQL2[0].idNew > 0){
                        bOK = true;
                    }else{
                        bOK = false;
                        break;
                    }

        }

        if(bOK){
            await tran.commit();

            res.json({
                status:0,
                message:"Guardada con éxito.",
                bBorro: bBorro
            });
        }else{
            await tran.rollback();

            res.json({
                status: 1,
                message:"No se guardó la Venta."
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

const getPreCorteCaja = async(req, res = response) => {

    const {
        idCaja
        ,selectedDate = ''

        ,idUserLogON
        ,idSucursalLogON
    } = req.body;

    //console.log(req.body)

    try{

        var OSQL = await dbConnection.query(`call getPreCorteCajaByCaja(
            ${ idCaja }
            , '${ selectedDate.substring(0, 10) }'
            )`)

            console.log(OSQL)

        if(OSQL.length == 0){

            res.json({
                status: 1,
                message:"Ejecutado correctamente.",
            });

        }
        else{

            res.json({
                status:0,
                message:"Ejecutado correctamente.",
                data:{
                    rows: OSQL[0]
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

const getPreEgresosCorteCaja = async(req, res = response) => {

    const {
        idCaja
        ,selectedDate = ''

        ,idUserLogON
        ,idSucursalLogON
    } = req.body;

    //console.log(req.body)

    try{

        var OSQL = await dbConnection.query(`call getPreEgresosCorteCaja(
            ${ idCaja }
            )`)

        if(OSQL.length == 0){

            res.json({
                status: 1,
                message:"Ejecutado correctamente.",
            });

        }
        else{

            res.json({
                status:0,
                message:"Ejecutado correctamente.",
                data:{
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

const insertCorteCaja = async(req, res) => {
   
    const {
        idCaja
        , selectedDate = ''
        , preCorteCaja

        , idUserLogON
        , idSucursalLogON
    } = req.body;
  
    //console.log(req.body)
  
    var idCorteCaja = '';

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');
  
    try{

        const {
            pesosCaja = 0
            ,dolaresF = 0
            ,fxRate = 0
            ,dolaresMNX = 0
            ,vouchersCaja = 0
            ,transferenciasCaja = 0
            ,totalCaja = 0
            ,diferencia = 0
            ,observaciones = ''
        } = preCorteCaja;

        var bCuadro = diferencia == 0 ? 1 : 2;
  
        var OSQL = await dbConnection.query(`call insertCorteCaja(
            '${oGetDateNow}'
            ,  ${ idCaja }
            , '${ selectedDate.substring(0, 10) }'

            , '${ pesosCaja }'
            , '${ dolaresF }'
            , '${ fxRate }'
            , '${ dolaresMNX }'
            , '${ vouchersCaja }'
            , '${ transferenciasCaja }'
            , '${ totalCaja }'
            ,  ${ bCuadro }
            , '${ diferencia }'
            , '${ observaciones }'

            ,  ${ idUserLogON }
            ,  ${ idSucursalLogON }
            )`)

            //console.log( OSQL )
  
          if(OSQL.length == 0){
    
              res.json({
                  status: 1,
                  message:"No se registró el corte de caja."
              });
      
          }
          else{
  
            idCorteCaja = OSQL[0].idCorteCaja;
            
            res.json({
                status: 0,
                message: "Corte de caja guardada con éxito.",
                insertID: idCorteCaja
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

const insertEgresos = async(req, res) => {

    const {

        idCaja,
        idFormaPago,
        description = '',

        amount,

        idUserLogON,
        idSucursalLogON
      
    } = req.body;
  
    //console.log(req.body)

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    try{

        var OSQL = await dbConnection.query(`call insertEgresos(
        '  ${oGetDateNow}'
        ,  ${ idCaja }
        ,  ${ idFormaPago }
        , '${ description }'
        , '${ amount }'

        , ${ idUserLogON }
        , ${ idSucursalLogON }
        )`);

        if(OSQL.length == 0){

            res.json({
                status: 1,
                message: "No se registró el egreso."
            });

        }
        else{

            res.json({
                status: 0,
                message: "Egreso guardado con éxito.",
                insertID: OSQL[0].idNew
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

const disabledEgresos = async(req, res) => {
   
    const {
        idEgreso
    } = req.body;

    //console.log(req.body)

    try{

        // El egreso de un pago de nómina se cancela desde la nómina
        // (analisis/054): así el recibo no queda pagado sin su egreso.
        const aNomina = await dbConnection.query(
            `SELECT idNominaRecibo FROM nomina_recibos WHERE idEgreso = :idEgreso LIMIT 1`,
            { replacements: { idEgreso: String(idEgreso ?? '') }, type: dbConnection.QueryTypes.SELECT }
        );
        if (aNomina.length > 0) {
            return res.json({
                status: 1,
                message: `Este egreso es el pago del recibo de nómina #${ aNomina[0].idNominaRecibo }: se cancela desde la nómina.`
            });
        }

        var OSQL = await dbConnection.query(`call disabledEgresos(
        '${ idEgreso }'
        )`)

        res.json({
            status: 0,
            message: "Egreso cancelado con éxito.",
            insertID: OSQL[0].idRelation
        });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
}

const getCorteCajaByID = async(req, res = response) => {

    const {
        idCorteCaja
    } = req.body;

    //console.log(req.body)

    try{

        var OSQL = await dbConnection.query(`call getCorteCajaByID( '${ idCorteCaja }' )`)

        ////console.log( OSQL )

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

const getEgresosByIDCorteCaja = async(req, res = response) => {

    const {
        idCorteCaja
    } = req.body;

    //console.log(req.body)

    try{

        var OSQL = await dbConnection.query(`call getEgresosByIDCorteCaja( '${ idCorteCaja }' )`)

        if(OSQL.length == 0){

            res.json({
                status: 0,
                message: "No se encontró información.",
                data: []
            });

        }
        else{

            res.json({
                status: 0,
                message: "Ejecutado correctamente.",
                data: OSQL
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

// Importes de los cortes (analisis/059). La tabla corte_caja no guarda
// importes: se calculan igual que el SP getCorteCajaByID (el detalle del
// corte), para que la lista y el detalle den lo mismo:
//   ingresoTotal     pagos ligados al corte, sin dinero electrónico (5) y
//                    SIN filtrar P.active (un pago cancelado después del
//                    corte sigue contando, como en el detalle).
//   egresos          egresos activos ligados al corte.
//   ingresosManuales ingresos activos ligados (tabla cortecaja_ingresos).
const _SQL_IMPORTES_CORTE = (sFiltroCortes) => `
    SELECT
        CC.idCorteCaja,
        CC.active,
        ROUND( IFNULL( PG.ingresoTotal, 0 ), 2 ) AS ingresoTotal,
        ROUND( IFNULL( EG.egresos, 0 ), 2 ) AS egresos,
        ROUND( IFNULL( IM.ingresosManuales, 0 ), 2 ) AS ingresosManuales
    FROM corte_caja AS CC
    INNER JOIN cajas AS C ON C.idCaja = CC.idCaja
    LEFT JOIN (
        SELECT CCI.idCorteCaja, SUM( P.pago ) AS ingresoTotal
        FROM corte_caja_ingresos AS CCI
        INNER JOIN payments AS P ON P.idPayment = CCI.idPayment
        INNER JOIN sales AS S ON S.idSale = P.idRelation
        WHERE P.idFormaPago <> 5
        GROUP BY CCI.idCorteCaja
    ) AS PG ON PG.idCorteCaja = CC.idCorteCaja
    LEFT JOIN (
        SELECT CCE.idCorteCaja, SUM( E.amount ) AS egresos
        FROM corte_caja_egresos AS CCE
        INNER JOIN egresos AS E ON E.idEgreso = CCE.idEgreso
        WHERE E.active = 1
        GROUP BY CCE.idCorteCaja
    ) AS EG ON EG.idCorteCaja = CC.idCorteCaja
    LEFT JOIN (
        SELECT CCM.idCorteCaja, SUM( I.amount ) AS ingresosManuales
        FROM cortecaja_ingresos AS CCM
        INNER JOIN ingresos AS I ON I.idIngreso = CCM.idIngreso
        WHERE I.active = 1
        GROUP BY CCM.idCorteCaja
    ) AS IM ON IM.idCorteCaja = CC.idCorteCaja
    WHERE ${ sFiltroCortes }`;

const getCorteCajaListWithPage = async(req, res = response) => {

    const {
        createDateStart = ''
        , createDateEnd = ''
        
        , idSucursal = 0
        , idCaja = 0

        , search = ''
        , limiter = 10
        , start = 0

        , idUserLogON
        , idSucursalLogON
       
    } = req.body;

    //console.log(req.body)

    //console.log( new Date() )

    //const dbConnectionNEW = await createConexion();

    try{

        var OSQL = await dbConnection.query(`call getCorteCajaListWithPage(
            '${ createDateStart }'
            , '${ createDateEnd }'
            , ${ idSucursal }
            , ${ idCaja }

            , '${ search }'
            , ${ start }
            , ${ limiter }

            , ${ idSucursalLogON }
            )`)

        const iRows = ( OSQL.length > 0 ? OSQL[0].iRows: 0 );

        // Importes solo con el permiso especial (analisis/059). Sin él no
        // viajan al navegador: la lista queda como siempre.
        const bVerIngresoReal = OSQL.length > 0
            && await fn_tieneAccion( Number( idUserLogON ) || 0, 'cortecaja_VerIngresoReal' );

        let oTotales = null;

        if( bVerIngresoReal ){

            const fn_ingresoReal = ( o ) => fn_r2( fn_r2( o.ingresoTotal ) - fn_r2( o.egresos ) + fn_r2( o.ingresosManuales ) );

            // Los de la página.
            const aIds = OSQL.map( ( r ) => r.idCorteCaja );
            const aPagina = await dbConnection.query(
                _SQL_IMPORTES_CORTE( 'CC.idCorteCaja IN ( :aIds )' ),
                { replacements: { aIds }, type: dbConnection.QueryTypes.SELECT }
            );
            const oPorCorte = {};
            for( const r of aPagina ){
                oPorCorte[ r.idCorteCaja ] = r;
            }
            for( const r of OSQL ){
                const o = oPorCorte[ r.idCorteCaja ] || {};
                r.ingresoTotal = fn_r2( o.ingresoTotal );
                r.egresos = fn_r2( o.egresos );
                r.ingresosManuales = fn_r2( o.ingresosManuales );
                r.ingresoReal = fn_ingresoReal( r );
            }

            // Totales de TODOS los cortes activos del filtro (no solo la
            // página), con los mismos filtros que el SP.
            const aFiltro = [ 'CC.active = 1' ];
            const oRepl = {};
            if( Number( idSucursalLogON ) > 0 ){ aFiltro.push( 'C.idSucursal = :idSucursal' ); oRepl.idSucursal = Number( idSucursalLogON ); }
            if( Number( idCaja ) > 0 ){ aFiltro.push( 'CC.idCaja = :idCaja' ); oRepl.idCaja = Number( idCaja ); }
            if( String( createDateStart || '' ) !== '' ){
                aFiltro.push( 'CC.createDate BETWEEN :desde AND :hasta' );
                oRepl.desde = String( createDateStart );
                oRepl.hasta = String( createDateEnd );
            }

            const [ oSuma ] = await dbConnection.query(
                `SELECT COUNT(*) AS cortes
                    , ROUND( SUM( X.ingresoTotal ), 2 ) AS ingresoTotal
                    , ROUND( SUM( X.egresos ), 2 ) AS egresos
                    , ROUND( SUM( X.ingresosManuales ), 2 ) AS ingresosManuales
                 FROM ( ${ _SQL_IMPORTES_CORTE( aFiltro.join( ' AND ' ) ) } ) AS X`,
                { replacements: oRepl, type: dbConnection.QueryTypes.SELECT }
            );

            oTotales = {
                cortes: Number( oSuma?.cortes ) || 0,
                ingresoTotal: fn_r2( oSuma?.ingresoTotal ),
                egresos: fn_r2( oSuma?.egresos ),
                ingresosManuales: fn_r2( oSuma?.ingresosManuales )
            };
            oTotales.ingresoReal = fn_ingresoReal( oTotales );

        }

        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data:{
            count: iRows,
            rows: OSQL.length == 0 ? null : OSQL,
            bVerIngresoReal: !!bVerIngresoReal,
            totales: oTotales
            }
        });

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

const disabledSale = async(req, res) => {

    const {
        sOption = '',
        idSale,
        auth_idUser = 0,

        idUserLogON,
        idSucursalLogON

    } = req.body;

    //console.log(req.body)

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    try{

        if(auth_idUser == 0){
            res.json({
                status: 1,
                message: "No se pudo cancelar la Venta porque no fue autorizada la acción."
            });
            return;
        }

        var OSQL = await dbConnection.query(`call cancelarVentaCompleta(
            '${ oGetDateNow }'
            , '${ sOption }'
            , '${ idSale }'
            , ${ auth_idUser }
            
            , ${ idUserLogON }
            , ${ idSucursalLogON }
            )`)

        if(OSQL.length == 0){

            res.json({
                status: 1,
                message: "No se puede cancelar el pago."
            });

        }else{

            // La venta ya se canceló (la SP no expone transacción JS
            // para anidar); si tenía comisión de venta ya generada,
            // se reversa aparte — cancela si seguía pendiente, o
            // genera una deducción en negativo si ya se había pagado
            // en una nómina (analisis/008). No bloquea la respuesta de
            // cancelación si esto falla: la venta ya quedó cancelada.
            if (OSQL[0].bOK > 0) {
                try {
                    await fn_reversarComisionByOrigen(idSale, idUserLogON, `Venta #${ idSale } cancelada`);
                } catch (comisionError) {
                    console.log('No se pudo reversar la comisión de la venta cancelada:', comisionError.message);
                }

                // Una venta cancelada no deja utilidad (analisis/026).
                try {
                    await fn_recalcularUtilidadVenta( idSale );
                } catch (utilidadError) {
                    console.log('No se pudo recalcular la utilidad de la venta cancelada:', utilidadError.message);
                }
            }

            res.json({
                status: OSQL[0].bOK > 0 ? 0 : 1,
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

// Entregar un apartado (idSaleType=3): registra fecha e idUserEntrega
// en `sales`. Permiso especial ventas_EntregarApartado — pide
// código/rostro cada vez, igual que cancelar una venta. Los folios de
// taller (idSaleType 5/7) NO se entregan aquí — ese flujo ya existe
// en updateTallerStatus (idTallerStatus=5), que llena estas mismas
// columnas de `sales` como efecto secundario.
const entregarApartado = async(req, res = response) => {

    const {
        idSale
        , auth_idUser = 0
    } = req.body;

    if (auth_idUser == 0) {
        return res.json({ status: 1, message: "No se pudo entregar el apartado porque no fue autorizada la acción." });
    }

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');
    const transaction = await dbConnection.transaction();

    try {

        const [sale] = await dbConnection.query(
            `SELECT idSaleType, active, fechaEntrega FROM sales WHERE idSale = :idSale LIMIT 1`,
            { replacements: { idSale }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!sale) {
            await transaction.rollback();
            return res.json({ status: 1, message: "La venta no existe." });
        }
        if (!sale.active) {
            await transaction.rollback();
            return res.json({ status: 1, message: "No se puede entregar: la venta está cancelada." });
        }
        if (sale.idSaleType != 3) {
            await transaction.rollback();
            return res.json({ status: 1, message: "Solo los apartados se entregan desde aquí." });
        }
        if (sale.fechaEntrega) {
            await transaction.rollback();
            return res.json({ status: 1, message: "Este apartado ya fue entregado." });
        }

        await dbConnection.query(
            `UPDATE sales SET fechaEntrega = :fechaEntrega, idUserEntrega = :idUserEntrega WHERE idSale = :idSale`,
            { replacements: { fechaEntrega: oGetDateNow, idUserEntrega: auth_idUser, idSale }, type: dbConnection.QueryTypes.UPDATE, transaction }
        );

        await transaction.commit();

        // Comisión de venta automática (analisis/010) — un apartado
        // solo genera comisión cuando está pagado al 100% Y entregado;
        // si ya estaba pagado, este evento (la entrega) es el que la
        // dispara. No debe tumbar la respuesta de entrega si falla.
        try {
            await fn_registrarComisionVentaSiPagada( idSale, auth_idUser );
        } catch (comisionError) {
            console.log('No se pudo generar la comisión de venta:', comisionError.message);
        }

        // Con la comisión ya definida, la utilidad de la venta se cierra
        // (analisis/026).
        try {
            await fn_recalcularUtilidadVenta( idSale );
        } catch (utilidadError) {
            console.log('No se pudo recalcular la utilidad de la venta:', utilidadError.message);
        }

        res.json({
            status: 0,
            message: "Apartado entregado con éxito.",
            data: { fechaEntrega: oGetDateNow }
        });

    } catch (error) {

        await transaction.rollback();

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

const getConsHistory = async(req, res = response) => {

    const {
        idSale
    } = req.body;
  
    //console.log(req.body)

    try{

        var OSQL = await dbConnection.query(`call getConsHistory( '${ idSale }' )`)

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

const getEgresoByID = async(req, res = response) => {

    const {
        idEgreso
    } = req.body;

    //console.log(req.body)

    try{

        var OSQL = await dbConnection.query(`call getEgresoByID( '${ idEgreso }' )`)

        if(OSQL.length == 0){
        
            res.json({
                status: 1,
                message: "No se encontró el egreso.",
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

const disabledPayment = async(req, res) => {
   
    const {
        idSale
        , idPayment
        , sOption
        , auth_idUser

        , idUserLogON
        , idSucursalLogON
    } = req.body;

    //console.log(req.body)

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    try{

        var OSQL = await dbConnection.query(`call cancelarPagoCortado(
            '${ oGetDateNow }'
            , '${ sOption }'
            , '${ idSale }'
            , '${ idPayment }'
            , ${ auth_idUser }
            
            , ${ idUserLogON }
            , ${ idSucursalLogON }
            )`)

        if(OSQL.length == 0){

            res.json({
                status: 1,
                message: "No se puede cancelar el pago."
            });

        }else{

            // Al cancelar un pago baja lo cobrado: si la venta es un folio
            // de taller, su utilidad cobrada baja en la misma proporcion
            // (analisis/023). No debe tumbar la respuesta si falla.
            if (OSQL[0].bOK > 0) {
                try {
                    await fn_recalcularUtilidadTallerByIdSale( idSale );
                } catch (utilidadError) {
                    console.log('No se pudo recalcular la utilidad del taller:', utilidadError.message);
                }
                try {
                    await fn_recalcularUtilidadVenta( idSale );
                } catch (utilidadError) {
                    console.log('No se pudo recalcular la utilidad de la venta:', utilidadError.message);
                }
            }

            res.json({
                status: OSQL[0].bOK > 0 ? 0 : 1,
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

// analisis/061: listado de Egresos / Ingresos (mismas columnas y filtros
// de fecha e importe que los SP getEgresosListWithPage /
// getIngresosListWithPage). Descripción por palabras con relevancia y
// después E.keyx DESC. El total usa el mismo filtro en todas las páginas.
const fn_movimientosListado = async ( sTabla, sId, { date = '', description = '', amount = 0, start = 0, limiter = 10 } = {} ) => {

    const oBusq = fn_busquedaPalabras( 'E.description', description, 'bqDesc' );
    const sFecha = String( date || '' ).substring( 0, 10 );
    const nImporte = Number( amount ) || 0;

    // amount es FLOAT: se compara contra un FLOAT, como hacía el SP.
    const sWhere = `E.active = 1
        AND ${ oBusq.sWhere }
        AND ( :amount = 0 OR E.amount = CAST( :amount AS FLOAT ) )
        AND ( :date = '' OR CAST( E.createDate AS DATE ) = CAST( :date AS DATE ) )`;
    const oRepl = { ...oBusq.oReplacements, amount: nImporte, date: sFecha };

    const [ oCuenta ] = await dbConnection.query(
        `SELECT COUNT(*) AS iRows FROM ${ sTabla } AS E WHERE ${ sWhere }`,
        { replacements: oRepl, type: dbConnection.QueryTypes.SELECT }
    );

    return dbConnection.query(
        `SELECT
            :iRows AS iRows
            , E.${ sId }
            , DATE_FORMAT( E.createDate, '%d-%m-%Y') AS createDateDate
            , DATE_FORMAT( E.createDate, '%h:%i:%s %p') AS createDateHours
            , E.description
            , ROUND( E.amount ,2) AS amount
            , E.active
        FROM ${ sTabla } AS E
        WHERE ${ sWhere }
        ORDER BY ${ fn_ordenListado( [ oBusq ], 'E.keyx DESC' ) }
        LIMIT :start, :limiter`,
        { replacements: { ...oRepl, ...fn_paginaListado( start, limiter ), iRows: Number( oCuenta?.iRows ) || 0 }, type: dbConnection.QueryTypes.SELECT }
    );
};

const getEgresosListWithPage = async(req, res = response) => {

    var {
        date = ''
        , description = ''
        , amount = 0

        , limiter = 10
        , start = 0

        , idUserLogON
        , idSucursalLogON
       
    } = req.body;

    //console.log(req.body)

    //const dbConnectionNEW = await createConexion();

    try{

        // analisis/061: consulta directa (antes SP getEgresosListWithPage, se queda
        // sin uso), parámetros enlazados. Descripción por palabras.
        var OSQL = await fn_movimientosListado( 'egresos', 'idEgreso', { date, description, amount, start, limiter } );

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

        // await dbConnectionNEW.close();
        
    }catch(error){

        // await dbConnectionNEW.close();
      
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

// Resumen de lo que pasaría al quitar un renglón (analisis/064): no
// modifica nada. La pantalla lo usa para advertir del saldo a favor y
// para saber qué permiso se va a pedir.
const getResumenQuitarRenglon = async(req, res) => {

    const { idSaleDetail } = req.body;

    try{

        const oResumen = await fn_resumenQuitarRenglon( idSaleDetail );

        if( !oResumen ){
            return res.json({ status: 1, message: "No se encontró el producto en la venta" });
        }

        res.json({ status: 0, message: "Ejecutado correctamente.", data: oResumen });

    }catch(error){

        res.json({ status: 2, message: "Sucedió un error inesperado", data: error.message });

    }
}

const disableSaleDetail = async(req, res) => {

    const {
        idSaleDetail,
        auth_idUser = 0,

        idUserLogON,
        idSucursalLogON

    } = req.body;

    //console.log(req.body)

    var bOK = false;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    var oResponse = {
        status: 0,
        message: ""
    };

    var tran = null;

    try{

        var oSaleDetail = await dbConnection.query(`call getSalesDetailByID( ${ idSaleDetail } )`)

        if(oSaleDetail.length == 0){
            return res.json({ status: 1, message: "No se encontraron datos" });
        }

        if(oSaleDetail[0].active == 0){
            return res.json({ status: 1, message: "No se realizó la acción" });
        }

        // Venta cerrada (analisis/064): con los datos de este instante se
        // decide qué permiso exige. No basta con lo que mostró la pantalla.
        const oResumen = await fn_resumenQuitarRenglon( idSaleDetail );

        if( !oResumen ){
            return res.json({ status: 1, message: "No se realizó la acción" });
        }

        const idAutorizo = Number( auth_idUser ) || 0;

        if( oResumen.bCerrada ){

            if( !( idAutorizo > 0 && await fn_tieneAccion( idAutorizo, ACCION_VENTA_CERRADA ) ) ){
                return res.json({
                    status: 1,
                    message: "La venta ya está cerrada (pagada completa). Quitar un producto requiere el permiso especial."
                });
            }

        }else{

            if( !( idAutorizo > 0 && await fn_tieneAccion( idAutorizo, ACCION_QUITAR_RENGLON ) ) ){
                return res.json({
                    status: 1,
                    message: "No tiene permisos para autorizar esta acción."
                });
            }

        }

        var OSQL_SaleByID = await dbConnection.query(`call getSaleByID( '${ oSaleDetail[0].idSale }' )`)

        tran = await dbConnection.transaction();

        var OSQL_disabledSaleDetail = await dbConnection.query(`call disabledSaleDetail(
            ${ idSaleDetail }
        )`,{ transaction: tran })

        if(OSQL_disabledSaleDetail[0].out_id > 0){
            bOK = true;
        }else{
            bOK = false;
        }

        if(bOK && OSQL_SaleByID[0].idSaleType != 6 && oSaleDetail[0].idProduct > 0){
            
            var OSQL_insertInventaryLog = await dbConnection.query(`call insertInventaryLog(
                '${oGetDateNow}'
                ,  ${ oSaleDetail[0].idProduct }
                , '${ oSaleDetail[0].cantidad }'
                , 'Se regresa por cancelación de venta #${ oSaleDetail[0].idSale }'
    
                , 1
                , 1
                , ''
                , 0
                , 0
                , 0
                , 0
                , 0
    
                , ${ idUserLogON }
            )`,{ transaction: tran })
    
            if(OSQL_insertInventaryLog[0].out_id > 0){
                bOK = true;
            }else{
                bOK = false;
            }

        }

        // Queda registrado quién autorizó modificar la venta cerrada.
        if( bOK && oResumen.bCerrada ){

            var OSQL_insertAutorizaciones = await dbConnection.query(
                `call insertAutorizaciones( :oGetDateNow, :idRelation, :idRelation2, 'salesdetail', :idUser, 1, :description, :idUserC )`,
                {
                    replacements: {
                        oGetDateNow,
                        idRelation: String( idSaleDetail ),
                        idRelation2: String( oResumen.idSale ),
                        idUser: idAutorizo,
                        description: `SE AUTORIZA quitar un producto de la venta cerrada #${ oResumen.idSale } (importe ${ oResumen.importeRenglon.toFixed(2) }, saldo a favor ${ oResumen.saldoAFavor.toFixed(2) })`,
                        idUserC: idUserLogON
                    },
                    transaction: tran
                }
            )

            if( !( OSQL_insertAutorizaciones[0].out_id > 0 ) ){
                bOK = false;
            }

        }
    
        if(bOK){
            
            await tran.commit();

            oResponse.status = 0;
            oResponse.message = "Producto eliminado de la venta";

            if( oResumen.saldoAFavor > 0 ){
                oResponse.saldoAFavor = oResumen.saldoAFavor;
            }

            // Cambió el detalle: cambia la utilidad guardada (analisis/026).
            try {
                await fn_recalcularUtilidadVenta( oSaleDetail[0].idSale );
            } catch (utilidadError) {
                console.log('No se pudo recalcular la utilidad de la venta:', utilidadError.message);
            }

        }else{
            
            await tran.rollback();

            oResponse.status = 1;
            oResponse.message = "No se pudo eliminar el producto de la venta";

        }
      
    }catch(error){

        if( tran && !tran.finished ){
            await tran.rollback();
        }

        oResponse.status = 2
        oResponse.message = "Sucedió un error inesperado"
        oResponse.data = error.message

    }

    res.json( oResponse );
}

const editSobreTaller = async(req, res) => {

    const {
        auth_idUser = 0,
        idSale = '',
        importe = 0,
        descriptionTaller = '',
        idStatusSobre,
        fechaEntrega,

        idUserLogON,
        idSucursalLogON

    } = req.body;

    //console.log(req.body)

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    try{

        if(auth_idUser == 0){
            res.json({
                status: 1,
                message: "No se pudo cancelar la Venta porque no fue autorizada la acción."
            });
            return;
        }

        var OSQL_editSobreTaller = await dbConnection.query(`call editSobreTaller(
            '${oGetDateNow}'
            ,'${ idSale }'
            ,'${ importe }'
            ,'${ descriptionTaller }'
            , ${ idStatusSobre }
            ,'${ fechaEntrega ? fechaEntrega.substring(0, 10) : '0' }'

            , ${ auth_idUser }

            , ${ idUserLogON }
            , ${ idSucursalLogON }
        )`)

        //console.log( OSQL_editSobreTaller )

       if(OSQL_editSobreTaller[0].bOK > 0){
            
            res.json({
                status: 0,
                message: "Sobre actualizado",
            });

        }else{
            
            res.json({
                status: 1,
                message: "No se pudo actualizar el sobre",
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

const getRepVentasDetailWithPage = async(req, res = response) => {

    var {
        createDateStart = ''
        , createDateEnd = ''
        , idCustomer = 0
        , idSaleType = 0

        , bCancel = false
        , bPending = false
        , bPagada = false

        , search = ''
        , limiter = 10
        , start = 0

        , idUserLogON
        , idSucursalLogON
       
    } = req.body;

    //console.log(req.body)

    //const dbConnectionNEW = await createConexion();

    try{

        if (bPending && bPagada)
        {
            bPending = false;
            bPagada = false;
        }

        var OSQL_Sum = await dbConnection.query(`call getRepVentasSumByIdSaleType(
            ${idUserLogON}
            , '${createDateStart.substring(0, 10)}'
            , '${createDateEnd.substring(0, 10)}'
            , ${idCustomer}
            , ${idSaleType}

            , ${bCancel}
            , ${bPending}
            , ${bPagada}

            , '${ search }'
            , ${ start }
            , ${ limiter }

            , ${ idSucursalLogON }
            )`)

        //console.log( OSQL_Sum )



        var OSQL = await dbConnection.query(`call getRepVentasDetailWithPage(
            ${idUserLogON}
            , '${createDateStart.substring(0, 10)}'
            , '${createDateEnd.substring(0, 10)}'
            , ${idCustomer}
            , ${idSaleType}

            , ${bCancel}
            , ${bPending}
            , ${bPagada}

            , '${ search }'
            , ${ start }
            , ${ limiter }

            , ${ idSucursalLogON }
            )`)

        //console.log(OSQL)

        if(OSQL.length == 0){

            res.json({
                status: 1,
                message:"No se encontró información.",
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
                    rows: OSQL,
                    repVentasSumByIdSaleType: OSQL_Sum
                }
            });
            
        }

        // await dbConnectionNEW.close();
        
    }catch(error){

        // await dbConnectionNEW.close();
      
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

const cbxGetSobreTellerStatusCombo = async(req, res = response) => {

    // Combo estándar (helpers/busquedaCombo.js, analisis/046): búsqueda
    // simple (catálogo de una frase), paginada y con total. Antes
    // llamaba al SP cbxGetSobreTellerStatusCombo pegando la búsqueda en el SQL; mismo filtro
    // y orden. Sin start/limit, el mismo tope de antes (5).
    return fn_responderCombo( req, res, {
        sSelect: `SSC.idStatusSobre AS id, SSC.nombre AS name`,
        sFrom: `sobre_status_cat AS SSC`,
        sWhere: `SSC.active = 1`,
        sTexto: `SSC.nombre`,
        sDesempate: `SSC.idStatusSobre ASC`,
        bPorPalabras: false,
        iDefault: 5
    }, { iStatusVacio: 2, iStatusError: 3 });

};

const insertIngresos = async(req, res) => {

    const {

        idCaja,
        idFormaPago,
        description = '',

        amount,

        idUserLogON,
        idSucursalLogON
        
    } = req.body;

    //console.log(req.body)

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    try{

        var OSQL = await dbConnection.query(`call insertIngresos(
        '  ${oGetDateNow}'
        ,  ${ idCaja }
        ,  ${ idFormaPago }
        , '${ description }'
        , '${ amount }'

        , ${ idUserLogON }
        , ${ idSucursalLogON }
        )`);

        if(OSQL.length == 0){

            res.json({
                status: 1,
                message: "No se registró el Ingreso."
            });

        }
        else{

            res.json({
                status: 0,
                message: "Ingreso guardado con éxito.",
                insertID: OSQL[0].idNew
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

const disabledIngresos = async(req, res) => {
   
    const {
        idIngreso
    } = req.body;

    //console.log(req.body)

    try{

        var OSQL = await dbConnection.query(`call disabledIngresos(
        '${ idIngreso }'
        )`)

        res.json({
            status: 0,
            message: "Ingreso cancelado con éxito.",
            insertID: OSQL[0].idRelation
        });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
}

const getPreIngresosCorteCaja = async(req, res = response) => {

    const {
        idCaja

        ,idUserLogON
        ,idSucursalLogON
    } = req.body;

    //console.log(req.body)

    try{

        var OSQL = await dbConnection.query(`call getPreIngresosCorteCaja(
            ${ idCaja }
            )`)

        if(OSQL.length == 0){

            res.json({
                status: 1,
                message:"Ejecutado correctamente.",
            });

        }
        else{

            res.json({
                status:0,
                message:"Ejecutado correctamente.",
                data:{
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

const getIngresoByID = async(req, res = response) => {

    const {
        idIngreso
    } = req.body;

    //console.log(req.body)

    try{

        var OSQL = await dbConnection.query(`call getIngresoByID( '${ idIngreso }' )`)

        if(OSQL.length == 0){
        
            res.json({
                status: 1,
                message: "No se encontró el ingreso.",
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

const getIngresosByIDCorteCaja = async(req, res = response) => {

    const {
        idCorteCaja
    } = req.body;

    //console.log(req.body)

    try{

        var OSQL = await dbConnection.query(`call getIngresosByIDCorteCaja( '${ idCorteCaja }' )`)

        if(OSQL.length == 0){

            res.json({
                status: 0,
                message: "No se encontró información.",
                data: []
            });

        }
        else{

            res.json({
                status: 0,
                message: "Ejecutado correctamente.",
                data: OSQL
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

const getIngresosListWithPage = async(req, res = response) => {

    var {
        date = ''
        , description = ''
        , amount = 0

        , limiter = 10
        , start = 0

        , idUserLogON
        , idSucursalLogON
       
    } = req.body;

    //console.log(req.body)

    //const dbConnectionNEW = await createConexion();

    try{

        // analisis/061: consulta directa (antes SP getIngresosListWithPage, se queda
        // sin uso), parámetros enlazados. Descripción por palabras.
        var OSQL = await fn_movimientosListado( 'ingresos', 'idIngreso', { date, description, amount, start, limiter } );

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

        // await dbConnectionNEW.close();
        
    }catch(error){

        // await dbConnectionNEW.close();
      
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

const getDatosRelacionadosByIDCorteCaja = async(req, res = response) => {

    const {
        idCorteCaja
    } = req.body;

    //console.log(req.body)

    try{

        var egresosList = await dbConnection.query(`call getEgresosByIDCorteCaja( '${ idCorteCaja }' )`)
        var ingresosList = await dbConnection.query(`call getIngresosByIDCorteCaja( '${ idCorteCaja }' )`)
        var pagosCanList = await dbConnection.query(`call getPagosCanceladosByIDCorteCaja( '${ idCorteCaja }' )`)

        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            egresosList: egresosList,
            ingresosList: ingresosList,
            pagosCanList: pagosCanList
        });


    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }

};

const getRepPagosCanceladosWithPage = async(req, res = response) => {

    var {
        createDateStart = ''
        , createDateEnd = ''
        , idCustomer = 0
        , idSale = ''
        , idPayment = ''

        , limiter = 10
        , start = 0

        , idUserLogON
        , idSucursalLogON

    } = req.body;

    try{

        // analisis/061: consulta directa CON PARÁMETROS (antes SP
        // getRepPagosCanceladosWithPage armado pegando el texto al SQL; se
        // queda sin uso). Folio y pago por contenido; relevancia y después
        // PC.createDate DESC.
        const oFolio = fn_busquedaCodigo( 'S.idSale', idSale || '', 'bqFolio' );
        const oPago = fn_busquedaCodigo( 'P.idPayment', idPayment || '', 'bqPago' );
        const oBusq = fn_combinarBusquedas([ oFolio, oPago ]);

        const sDesde = String( createDateStart || '' ).substring(0, 10);
        const sFiltro = `
            FROM payments_canceled AS PC
            INNER JOIN payments AS P ON PC.idPayment = P.idPayment
            INNER JOIN sales AS S ON P.idRelation = S.idSale
            INNER JOIN sucursalesconfig AS SC ON S.idSucursal = SC.idSucursal
            WHERE SC.idUser = :idUser
            AND ( :idSucursal = 0 OR S.idSucursal = :idSucursal )
            ${ sDesde === '' ? '' : 'AND PC.createDate >= CAST( :desde AS DATE ) AND PC.createDate < CAST( :hasta AS DATE ) + INTERVAL 1 DAY' }
            AND ( :idCustomer = 0 OR S.idCustomer = :idCustomer )
            AND ${ oBusq.sWhere }`;

        const replacements = {
            idUser: Number( idUserLogON ) || 0,
            idSucursal: Number( idSucursalLogON ) || 0,
            desde: sDesde,
            hasta: String( createDateEnd || '' ).substring(0, 10),
            idCustomer: Number( idCustomer ) || 0,
            ...oBusq.oReplacements
        };

        const [ oCuenta ] = await dbConnection.query(
            `SELECT COUNT(*) AS iRows ${ sFiltro }`,
            { replacements, type: dbConnection.QueryTypes.SELECT }
        );

        var OSQL = await dbConnection.query(
            `SELECT
            :iRows AS iRows
            , PC.idPayment
            , S.idSale
            , PC.createDate
            , DATE_FORMAT( PC.createDate, '%d-%m-%Y') AS createDateDate
            , DATE_FORMAT( PC.createDate, '%h:%i:%s %p') AS createDateHours
            , S.idSucursal
            , SS.name AS sucursalDesc
            , S.idSeller_idUser
            , U.name AS sellerName
            , S.idCustomer
            , CONCAT( C.lastName, ' ',C.name ) AS customerName
            , ROUND( IFNULL( P.pago ,0) ,2) AS totalPago
            , IFNULL( CCI.idCorteCaja ,'') AS idCorteCaja
            ${ sFiltro.replace( 'INNER JOIN sucursalesconfig AS SC', `INNER JOIN sucursales AS SS ON S.idSucursal = SS.idSucursal
            INNER JOIN users AS U ON S.idSeller_idUser = U.idUser
            INNER JOIN customers AS C ON S.idCustomer = C.idCustomer
            LEFT JOIN corte_caja_ingresos AS CCI ON CCI.idPayment = PC.idPayment
            INNER JOIN sucursalesconfig AS SC` ) }
            ORDER BY ${ fn_ordenListado( [ oFolio, oPago ], 'PC.createDate DESC' ) }
            LIMIT :start, :limiter`,
            { replacements: { ...replacements, ...fn_paginaListado( start, limiter ), iRows: Number( oCuenta?.iRows ) || 0 }, type: dbConnection.QueryTypes.SELECT }
        )

        if(OSQL.length == 0){

            res.json({
                status: 1,
                message:"No se encontró información.",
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

// Filtros del Reporte de Pagos / Ingresos (analisis/057), compartidos por
// la lista y el resumen para que tarjetas, pestañas y tabla salgan de los
// MISMOS pagos.
//   - Solo pagos activos: los cancelados tienen su propio reporte.
//   - `bSoloIngreso` (por defecto) deja fuera el dinero electrónico
//     (forma de pago 5): es saldo a favor del cliente, no dinero que entra.
//     Es la misma regla del corte de caja.
//   - `bAplicarSoloIngreso = false` ignora el switch: las tarjetas de
//     totales siempre separan ingreso y dinero electrónico.
const fn_repPagosFiltro = ( body, { bAplicarSoloIngreso = true } = {} ) => {

    const {
        createDateStart = ''
        , createDateEnd = ''
        , idCustomer = 0
        , idSale = ''
        , idPayment = ''
        , idCorteCaja = ''
        , idSeller = 0
        , idFormaPago = 0
        , idSaleType = 0
        , bSoloIngreso = true
        , idUserLogON
        , idSucursalLogON
    } = body;

    const replacements = {
        idUser: Number( idUserLogON ) || 0,
        idSucursal: Number( idSucursalLogON ) || 0,
        desde: String( createDateStart || '' ).substring(0, 10),
        hasta: String( createDateEnd || createDateStart || '' ).substring(0, 10),
        idCustomer: Number( idCustomer ) || 0,
        idSale: String( idSale || '' ),
        idPayment: String( idPayment || '' ),
        idCorteCaja: String( idCorteCaja || '' ),
        idSeller: Number( idSeller ) > 0 ? Number( idSeller ) : 0,
        idFormaPago: Number( idFormaPago ) > 0 ? Number( idFormaPago ) : 0,
        idSaleType: Number( idSaleType ) > 0 ? Number( idSaleType ) : 0
    };

    const bSolo = bAplicarSoloIngreso && !( bSoloIngreso === false || bSoloIngreso === 'false' || bSoloIngreso === 0 );

    const aWhere = [ 'SC.idUser = :idUser', 'P.active = 1' ];
    if( bSolo )                                aWhere.push( 'P.idFormaPago <> 5' );
    if( replacements.idSucursal > 0 )          aWhere.push( 'S.idSucursal = :idSucursal' );
    if( replacements.desde !== '' )            aWhere.push( 'P.createDate >= CAST( :desde AS DATE ) AND P.createDate < CAST( :hasta AS DATE ) + INTERVAL 1 DAY' );
    if( replacements.idCustomer > 0 )          aWhere.push( 'S.idCustomer = :idCustomer' );
    // analisis/061: folio, pago y corte por contenido (helper de listados):
    // idéntico → empieza → contiene. Lista, resumen y exportación usan
    // este mismo filtro.
    const oFolio = fn_busquedaCodigo( 'S.idSale', replacements.idSale, 'bqFolio' );
    const oPago = fn_busquedaCodigo( 'P.idPayment', replacements.idPayment, 'bqPago' );
    const oCorteCod = fn_busquedaCodigo( 'CCF.idCorteCaja', replacements.idCorteCaja, 'bqCorte' );
    const oCorte = {
        ...oCorteCod,
        sWhere: `EXISTS ( SELECT 1 FROM corte_caja_ingresos AS CCF WHERE CCF.idPayment = P.idPayment AND ${ oCorteCod.sWhere } )`,
        sScore: `IFNULL( ( SELECT MAX( ${ oCorteCod.sScore } ) FROM corte_caja_ingresos AS CCF WHERE CCF.idPayment = P.idPayment ), 0 )`
    };
    const aBusquedas = [ oFolio, oPago, oCorte ];
    Object.assign( replacements, oFolio.oReplacements, oPago.oReplacements, oCorteCod.oReplacements );

    if( oFolio.bConBusqueda )                  aWhere.push( oFolio.sWhere );
    if( oPago.bConBusqueda )                   aWhere.push( oPago.sWhere );
    if( oCorte.bConBusqueda )                  aWhere.push( oCorte.sWhere );
    if( replacements.idSeller > 0 )            aWhere.push( 'S.idSeller_idUser = :idSeller' );
    if( replacements.idFormaPago > 0 )         aWhere.push( 'P.idFormaPago = :idFormaPago' );
    if( replacements.idSaleType > 0 )          aWhere.push( 'S.idSaleType = :idSaleType' );

    const sDesde = `
            FROM payments AS P
            INNER JOIN sales AS S ON P.idRelation = S.idSale
            INNER JOIN sucursalesconfig AS SC ON S.idSucursal = SC.idSucursal
            WHERE ${ aWhere.join( ' AND ' ) }`;

    // ¿Hay algún filtro que no sea fecha? El balance (manuales) no aplica.
    const bFiltroPorPago = replacements.idCustomer > 0 || replacements.idSale !== '' || replacements.idPayment !== ''
        || replacements.idCorteCaja !== '' || replacements.idSeller > 0 || replacements.idFormaPago > 0 || replacements.idSaleType > 0;

    // Relevancia de los códigos (0 sin texto): para ordenar la lista.
    const sScore = aBusquedas.some( o => o.bConBusqueda )
        ? `( ${ aBusquedas.filter( o => o.bConBusqueda ).map( o => o.sScore ).join( ' + ' ) } )`
        : '0';

    return { replacements, sDesde, bSolo, bFiltroPorPago, sScore };

};

// Reporte de pagos (analisis/047). Antes llamaba a los SP getRepPagosSUM y
// getRepPagosWithPage. El segundo metía TODOS los pagos visibles a una
// tabla temporal sin índice y la unía contra payments (2-3 s sin fechas).
// Ahora son consultas directas con los mismos filtros: el total, el conteo
// y después solo los pagos de la página. La fecha va como rango sobre la
// columna y todo va como parámetro (antes se pegaba en el SQL).
//
// analisis/057: switch "Solo ingreso", filtros de forma de pago y tipo de
// venta, y `bExportar` para el Excel (hasta 20,000 renglones).
const iTOPE_EXPORTAR_PAGOS = 20000;

const getRepPagosWithPage = async(req, res = response) => {

    const { start = 0, limiter = 10, bExportar = false } = req.body;

    try{

        const { replacements: oFiltro, sDesde, sScore } = fn_repPagosFiltro( req.body );

        const replacements = {
            ...oFiltro,
            start: Math.max( 0, parseInt( start, 10 ) || 0 ),
            limiter: bExportar
                ? iTOPE_EXPORTAR_PAGOS
                : Math.min( 200, Math.max( 1, parseInt( limiter, 10 ) || 10 ) )
        };

        const [ OSQL_Sum, [ oCuenta ] ] = await Promise.all([
            dbConnection.query( `SELECT ROUND( SUM( P.pago ), 2) AS sumPagos ${ sDesde }`,
                { replacements, type: dbConnection.QueryTypes.SELECT } ),
            dbConnection.query( `SELECT COUNT(*) AS iRows ${ sDesde }`,
                { replacements, type: dbConnection.QueryTypes.SELECT } )
        ]);
        const iRows = Number( oCuenta?.iRows ) || 0;

        if( bExportar && iRows > iTOPE_EXPORTAR_PAGOS ){
            return res.json({
                status: 1,
                message: `Son ${ iRows.toLocaleString('es-MX') } pagos; el Excel admite hasta ${ iTOPE_EXPORTAR_PAGOS.toLocaleString('es-MX') }. Acorta el rango de fechas.`,
                data: { count: iRows, rows: null }
            });
        }

        const OSQL = iRows === 0 ? [] : await dbConnection.query(`
            SELECT
                :iRows AS iRows

                , P.idPayment

                , S.idSale
                , P.createDate
                , DATE_FORMAT( P.createDate, '%d-%m-%Y') AS createDateDate
                , DATE_FORMAT( P.createDate, '%h:%i:%s %p') AS createDateHours

                , S.idSucursal
                , SS.name AS sucursalDesc

                , S.idSeller_idUser
                , U.name AS sellerName

                , S.idCustomer
                , CONCAT( C.lastName, ' ',C.name ) AS customerName

                , ROUND( IFNULL( P.pago ,0) ,2) AS totalPago

                , P.idFormaPago
                , IFNULL( FP.name, 'Sin forma de pago' ) AS formaPagoDesc

                , S.idSaleType
                , IFNULL( ST.name, '' ) AS saleTypeDesc

                , IFNULL( CCI.idCorteCaja ,'') AS idCorteCaja

            FROM (
                SELECT P.idPayment, P.keyx, ${ sScore } AS _score
                ${ sDesde }
                ORDER BY ${ sScore === '0' ? '' : '_score DESC, ' }P.keyx DESC
                LIMIT :start, :limiter
            ) AS PAG
            INNER JOIN payments AS P ON P.idPayment = PAG.idPayment
            INNER JOIN sales AS S ON P.idRelation = S.idSale
            INNER JOIN sucursales AS SS ON S.idSucursal = SS.idSucursal
            INNER JOIN users AS U ON S.idSeller_idUser = U.idUser
            INNER JOIN customers AS C ON S.idCustomer = C.idCustomer
            LEFT JOIN forma_pago AS FP ON FP.idFormaPago = P.idFormaPago
            LEFT JOIN sales_type AS ST ON ST.idSaleType = S.idSaleType
            LEFT JOIN corte_caja_ingresos AS CCI ON CCI.idPayment = P.idPayment
            ORDER BY PAG._score DESC, PAG.keyx DESC`,
            { replacements: { ...replacements, iRows }, type: dbConnection.QueryTypes.SELECT }
        );

        if(OSQL.length == 0){

            res.json({
                status: 1,
                message:"No se encontró información.",
                data:{
                    count: 0,
                    rows: null
                }
            });

        }
        else{

            res.json({
                status: 0,
                message: "Ejecutado correctamente.",
                data:{
                    count: iRows,
                    rows: OSQL,
                    OSQL_Sum: OSQL_Sum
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

// ── Resumen del Reporte de Pagos / Ingresos (analisis/057) ──

const _MESES_CORTOS = [ 'ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic' ];
const _DIAS_CORTOS = [ 'dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb' ];

// Fechas 'YYYY-MM-DD' a mediodía local, para que la zona no mueva el día.
const _fn_dia = ( s ) => new Date( `${ s }T12:00:00` );
const _fn_ymd = ( d ) => `${ d.getFullYear() }-${ String( d.getMonth() + 1 ).padStart( 2, '0' ) }-${ String( d.getDate() ).padStart( 2, '0' ) }`;
const _fn_sumarDias = ( s, n ) => { const d = _fn_dia( s ); d.setDate( d.getDate() + n ); return _fn_ymd( d ); };
const _fn_diasEntre = ( a, b ) => Math.round( ( _fn_dia( b ) - _fn_dia( a ) ) / 86400000 ) + 1;
const _fn_diaDesc = ( s ) => { const d = _fn_dia( s ); return `${ d.getDate() } ${ _MESES_CORTOS[ d.getMonth() ] }`; };

const _fn_variacionPct = ( actual, antes ) => ( antes > 0 ? fn_r2( ( actual - antes ) / antes * 100 ) : null );

// Ingreso en el tiempo. La agrupación sale del largo del rango:
// 1 día → hora; 2 a 31 → día; 32 a 92 → semana (domingo a sábado,
// recortada al rango); más → mes (recortado al rango). Los huecos van en
// cero: por hora, de la primera a la última hora con movimiento.
const _fn_enElTiempo = async ( sDesde, replacements ) => {

    if( !replacements.desde ){
        return { sAgrupacion: '', puntos: [] };
    }

    const iDias = _fn_diasEntre( replacements.desde, replacements.hasta );

    if( iDias <= 1 ){

        const aHoras = await dbConnection.query(
            `SELECT HOUR( P.createDate ) AS h, COUNT(*) AS pagos, ROUND( SUM( P.pago ), 2 ) AS monto
             ${ sDesde }
             GROUP BY HOUR( P.createDate )`,
            { replacements, type: dbConnection.QueryTypes.SELECT }
        );

        if( aHoras.length === 0 ){
            return { sAgrupacion: 'hora', puntos: [] };
        }

        const oPorHora = {};
        aHoras.forEach( ( r ) => { oPorHora[ r.h ] = r; } );
        const iMin = Math.min( ...aHoras.map( ( r ) => Number( r.h ) ) );
        const iMax = Math.max( ...aHoras.map( ( r ) => Number( r.h ) ) );

        const fn_hora = ( h ) => {
            const h12 = h % 12 === 0 ? 12 : h % 12;
            return `${ h12 } ${ h < 12 ? 'am' : 'pm' }`;
        };

        const puntos = [];
        for( let h = iMin; h <= iMax; h++ ){
            const r = oPorHora[ h ] || {};
            puntos.push({
                etiqueta: fn_hora( h ),
                desde: replacements.desde,
                hasta: replacements.desde,
                monto: fn_r2( r.monto ),
                pagos: Number( r.pagos ) || 0
            });
        }

        return { sAgrupacion: 'hora', puntos };

    }

    const aDias = await dbConnection.query(
        `SELECT DATE_FORMAT( P.createDate, '%Y-%m-%d' ) AS dia, COUNT(*) AS pagos, ROUND( SUM( P.pago ), 2 ) AS monto
         ${ sDesde }
         GROUP BY DATE_FORMAT( P.createDate, '%Y-%m-%d' )`,
        { replacements, type: dbConnection.QueryTypes.SELECT }
    );

    const oPorDia = {};
    aDias.forEach( ( r ) => { oPorDia[ r.dia ] = r; } );

    const sAgrupacion = iDias <= 31 ? 'dia' : ( iDias <= 92 ? 'semana' : 'mes' );

    // Cubetas: cada una con su rango [desde, hasta] dentro del filtro.
    const aCubetas = [];
    let sDia = replacements.desde;

    while( sDia <= replacements.hasta ){

        const d = _fn_dia( sDia );
        let sFin = sDia;

        if( sAgrupacion === 'semana' ){
            sFin = _fn_sumarDias( sDia, 6 - d.getDay() );
        } else if( sAgrupacion === 'mes' ){
            sFin = _fn_ymd( new Date( d.getFullYear(), d.getMonth() + 1, 0, 12 ) );
        }
        if( sFin > replacements.hasta ){
            sFin = replacements.hasta;
        }

        let etiqueta = '';
        if( sAgrupacion === 'dia' ){
            etiqueta = `${ _DIAS_CORTOS[ d.getDay() ] } ${ d.getDate() }`;
        } else if( sAgrupacion === 'semana' ){
            etiqueta = sDia === sFin ? _fn_diaDesc( sDia ) : `${ _fn_diaDesc( sDia ) } al ${ _fn_diaDesc( sFin ) }`;
        } else {
            etiqueta = `${ _MESES_CORTOS[ d.getMonth() ] } ${ String( d.getFullYear() ).substring( 2 ) }`;
        }

        aCubetas.push({ etiqueta, desde: sDia, hasta: sFin, monto: 0, pagos: 0 });
        sDia = _fn_sumarDias( sFin, 1 );

    }

    for( const c of aCubetas ){
        let nMonto = 0;
        for( let s = c.desde; s <= c.hasta; s = _fn_sumarDias( s, 1 ) ){
            const r = oPorDia[ s ];
            if( r ){
                nMonto += Number( r.monto ) || 0;
                c.pagos += Number( r.pagos ) || 0;
            }
        }
        c.monto = fn_r2( nMonto );
    }

    return { sAgrupacion, puntos: aCubetas };

};

// Resumen por una columna: [{ id, desc, pagos, monto, porcentaje }].
// Se agrupa por id adentro y el nombre se cruza afuera (ONLY_FULL_GROUP_BY).
const _fn_resumenPor = async ( sDesde, replacements, sColumna, oNombre ) => {

    const filas = await dbConnection.query(
        `SELECT T.id, T.pagos, T.monto, ${ oNombre.sNombre } AS descr
         FROM (
            SELECT ${ sColumna } AS id, COUNT(*) AS pagos, ROUND( SUM( P.pago ), 2 ) AS monto
            ${ sDesde }
            GROUP BY ${ sColumna }
         ) AS T
         ${ oNombre.sJoin }
         ORDER BY T.monto DESC`,
        { replacements, type: dbConnection.QueryTypes.SELECT }
    );

    const nTotal = fn_r2( filas.reduce( ( s, r ) => s + ( Number( r.monto ) || 0 ), 0 ) );

    return filas.map( ( r ) => ({
        id: r.id,
        desc: r.descr || 'Sin dato',
        pagos: Number( r.pagos ) || 0,
        monto: fn_r2( r.monto ),
        porcentaje: nTotal > 0 ? Math.round( ( Number( r.monto ) || 0 ) / nTotal * 1000 ) / 10 : 0
    }) );

};

// Balance del periodo: ingreso + ingresos manuales − egresos manuales =
// ingreso real. Los manuales cuentan por su fecha de registro y solo
// responden a fecha y sucursal (no tienen vendedor, folio ni tipo).
const _fn_balance = async ( replacements, nIngreso ) => {

    const sFiltro = `
        INNER JOIN cajas AS CJ ON CJ.idCaja = M.idCaja
        INNER JOIN sucursalesconfig AS SC ON SC.idSucursal = CJ.idSucursal AND SC.idUser = :idUser
        WHERE M.active = 1
          AND M.createDate >= CAST( :desde AS DATE ) AND M.createDate < CAST( :hasta AS DATE ) + INTERVAL 1 DAY
          ${ replacements.idSucursal > 0 ? 'AND CJ.idSucursal = :idSucursal' : '' }`;

    const sMovimientos = ( sTabla, sTipo, sId ) => `
        SELECT '${ sTipo }' AS tipo, M.${ sId } AS id, M.createDate AS fecha
            , DATE_FORMAT( M.createDate, '%d-%m-%Y %h:%i %p' ) AS fechaDesc
            , M.description AS descripcion, CJ.name AS cajaDesc, IFNULL( U.name, '' ) AS usuarioDesc
            , ROUND( M.amount, 2 ) AS monto
        FROM ${ sTabla } AS M
        LEFT JOIN users AS U ON U.idUser = M.idUser
        ${ sFiltro }`;

    const aMov = await dbConnection.query(
        `${ sMovimientos( 'ingresos', 'I', 'idIngreso' ) }
         UNION ALL
         ${ sMovimientos( 'egresos', 'E', 'idEgreso' ) }
         ORDER BY fecha DESC`,
        { replacements, type: dbConnection.QueryTypes.SELECT }
    );

    const movimientos = aMov.map( ( m ) => ({ ...m, monto: fn_r2( m.monto ) }) );
    const ingresosManuales = fn_r2( movimientos.filter( ( m ) => m.tipo === 'I' ).reduce( ( s, m ) => s + m.monto, 0 ) );
    const egresos = fn_r2( movimientos.filter( ( m ) => m.tipo === 'E' ).reduce( ( s, m ) => s + m.monto, 0 ) );

    return {
        ingreso: fn_r2( nIngreso ),
        ingresosManuales,
        egresos,
        ingresoReal: fn_r2( fn_r2( nIngreso ) + ingresosManuales - egresos ),
        movimientos
    };

};

const getRepPagosResumen = async(req, res = response) => {

    try{

        const oSinSwitch = fn_repPagosFiltro( req.body, { bAplicarSoloIngreso: false } );
        const oConSwitch = fn_repPagosFiltro( req.body );
        const oRepl = oSinSwitch.replacements;

        // Periodo anterior: mismo número de días, justo antes.
        let oReplAnterior = null;
        if( oRepl.desde ){
            const iDias = _fn_diasEntre( oRepl.desde, oRepl.hasta );
            oReplAnterior = { ...oRepl, desde: _fn_sumarDias( oRepl.desde, -iDias ), hasta: _fn_sumarDias( oRepl.desde, -1 ) };
        }

        const sTotales = `
            SELECT
                COUNT(*) AS pagos
                , ROUND( IFNULL( SUM( P.pago ), 0 ), 2 ) AS totalPagos
                , ROUND( IFNULL( SUM( CASE WHEN P.idFormaPago <> 5 THEN P.pago ELSE 0 END ), 0 ), 2 ) AS ingreso
                , IFNULL( SUM( CASE WHEN P.idFormaPago <> 5 THEN 1 ELSE 0 END ), 0 ) AS pagosIngreso
                , ROUND( IFNULL( SUM( CASE WHEN P.idFormaPago = 5 THEN P.pago ELSE 0 END ), 0 ), 2 ) AS dineroElectronico
                , IFNULL( SUM( CASE WHEN P.idFormaPago = 5 THEN 1 ELSE 0 END ), 0 ) AS pagosDineroElectronico
                , ROUND( IFNULL( SUM( CASE WHEN P.idFormaPago <> 5 AND DATE( P.createDate ) = DATE( S.createDate ) THEN P.pago ELSE 0 END ), 0 ), 2 ) AS deVentasDelDia
                , ROUND( IFNULL( SUM( CASE WHEN P.idFormaPago <> 5 AND DATE( P.createDate ) > DATE( S.createDate ) THEN P.pago ELSE 0 END ), 0 ), 2 ) AS abonos
            ${ oSinSwitch.sDesde }`;

        const sD = oConSwitch.sDesde;
        const oReplSw = oConSwitch.replacements;

        const [ [ oTot ], aAnterior, porFormaPago, porVendedor, porTipoVenta, enElTiempo, bVerIngresoReal ] = await Promise.all([
            dbConnection.query( sTotales, { replacements: oRepl, type: dbConnection.QueryTypes.SELECT } ),
            oReplAnterior
                ? dbConnection.query( sTotales, { replacements: oReplAnterior, type: dbConnection.QueryTypes.SELECT } )
                : Promise.resolve( [ null ] ),
            _fn_resumenPor( sD, oReplSw, 'P.idFormaPago',
                { sJoin: 'LEFT JOIN forma_pago AS F ON F.idFormaPago = T.id', sNombre: "IFNULL( F.name, 'Sin forma de pago' )" } ),
            _fn_resumenPor( sD, oReplSw, 'S.idSeller_idUser',
                { sJoin: 'LEFT JOIN users AS U ON U.idUser = T.id', sNombre: "IFNULL( U.name, 'Sin vendedor' )" } ),
            _fn_resumenPor( sD, oReplSw, 'S.idSaleType',
                { sJoin: 'LEFT JOIN sales_type AS ST ON ST.idSaleType = T.id', sNombre: "IFNULL( ST.name, 'Sin tipo' )" } ),
            _fn_enElTiempo( sD, oReplSw ),
            fn_tieneAccion( oRepl.idUser, 'cortecaja_VerIngresoReal' )
        ]);

        const oAnt = aAnterior[ 0 ];

        const totales = {
            pagos: Number( oTot?.pagos ) || 0,
            totalPagos: fn_r2( oTot?.totalPagos ),
            ingreso: fn_r2( oTot?.ingreso ),
            pagosIngreso: Number( oTot?.pagosIngreso ) || 0,
            dineroElectronico: fn_r2( oTot?.dineroElectronico ),
            pagosDineroElectronico: Number( oTot?.pagosDineroElectronico ) || 0,
            deVentasDelDia: fn_r2( oTot?.deVentasDelDia ),
            abonos: fn_r2( oTot?.abonos ),
            ingresoAnterior: oAnt ? fn_r2( oAnt.ingreso ) : null,
            desdeAnterior: oReplAnterior ? oReplAnterior.desde : null,
            hastaAnterior: oReplAnterior ? oReplAnterior.hasta : null
        };
        totales.variacionIngreso = oAnt ? _fn_variacionPct( totales.ingreso, totales.ingresoAnterior ) : null;

        // Balance: solo con el permiso especial (analisis/059), con rango
        // de fechas y sin filtros por pago. Sin permiso no viaja.
        let balance = null;
        let sSinBalance = '';

        if( bVerIngresoReal ){
            if( !oRepl.desde ){
                sSinBalance = 'El balance necesita un rango de fechas.';
            } else if( oSinSwitch.bFiltroPorPago ){
                sSinBalance = 'El balance solo se calcula sin filtros de vendedor, cliente, folio, # de pago, corte, forma de pago o tipo de venta: los movimientos de caja no tienen esos datos.';
            } else {
                balance = await _fn_balance( oRepl, totales.ingreso );
            }
        }

        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: {
                bSoloIngreso: oConSwitch.bSolo,
                totales,
                porFormaPago,
                porVendedor,
                porTipoVenta,
                enElTiempo,
                bVerIngresoReal,
                balance,
                sSinBalance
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

// ── Recalcula precioTotal en `taller` y total en `sales` tras cada operación ─
const _fn_recalcularTotalSaleTaller = async (idSale, idTaller, transaction = null) => {
    try {
        // Solo los renglones de la vuelta actual, más lo que ya valen las
        // vueltas cerradas de una garantía reabierta (analisis/034):
        // precioTotal es lo que vale la venta del folio completo.
        //
        // GARANTÍA (analisis/067): se cobra todo lo demás (refacciones,
        // servicios externos, metal), pero la mano de obra no lleva
        // importe ni suma: va por cuenta de la casa.
        const [totalResult] = await dbConnection.query(`
            SELECT ROUND(
                  IFNULL((SELECT SUM(R.precio  * R.cantidad)  FROM taller_refacciones       R  WHERE R.idTaller  = :idTaller AND ${ sqlDeVueltaActual('R') }), 0)
                + IFNULL((SELECT SUM(SE.precio * SE.cantidad) FROM taller_servicios_externos SE WHERE SE.idTaller = :idTaller AND ${ sqlDeVueltaActual('SE') }), 0)
                + IFNULL((SELECT SUM(MA.valorMetal)           FROM taller_metal_agranel      MA WHERE MA.idTaller = :idTaller AND ${ sqlDeVueltaActual('MA') }), 0)
                + CASE
                    WHEN (SELECT TG.idTallerOrigen FROM taller TG WHERE TG.idTaller = :idTaller) IS NOT NULL
                    THEN 0
                    WHEN (SELECT COUNT(*) FROM taller_mano_obra TMO WHERE TMO.idTaller = :idTaller AND ${ sqlDeVueltaActual('TMO') }) > 0
                    THEN IFNULL((SELECT SUM(TMO2.precio) FROM taller_mano_obra TMO2 WHERE TMO2.idTaller = :idTaller AND ${ sqlDeVueltaActual('TMO2') }), 0)
                    ELSE IFNULL((SELECT manoObraPrecio FROM taller WHERE idTaller = :idTaller), 0)
                  END
                + IFNULL((SELECT SUM(TV.precioTotal) FROM taller_vueltas TV WHERE TV.idTaller = :idTaller), 0)
            , 2) AS nuevoTotal
        `, { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction });

        const nuevoTotal = totalResult?.nuevoTotal ?? 0;

        await dbConnection.query(
            `UPDATE taller SET precioTotal = :nuevoTotal WHERE idTaller = :idTaller`,
            { replacements: { nuevoTotal, idTaller }, type: dbConnection.QueryTypes.UPDATE, transaction }
        );

        // La utilidad se guarda en el folio (analisis/023): se recalcula
        // aqui, que es por donde pasan TODOS los cambios de captura.
        await fn_recalcularUtilidadTaller(idTaller, transaction);

        return nuevoTotal;
    } catch (err) {
        console.error('_fn_recalcularTotalSaleTaller error:', err.message);
    }
};

// Refacciones con inventario (analisis/033): el renglón y su movimiento
// de inventario van en la misma transacción. Antes esto eran dos SPs
// (`insertUpdateTallerRefacciones` / `deleteRefaccionTaller`) que no
// tocaban el inventario; ya no se usan.
const _COLUMNAS_LOG_REFACCION = `idRefaccion, createDate, idTaller, idSale, idProduct, descripcion,
                cantidad, costo, precio, bAfectoInventario, idCreateUser`;

const _fn_logRefaccion = async(idRefaccion, sTipoLog, oGetDateNow, idUserLogON, transaction) => {
    await dbConnection.query(
        `INSERT INTO taller_refacciones_log ( ${ _COLUMNAS_LOG_REFACCION }, tipoLog, logDate, idCreateUserLog )
         SELECT ${ _COLUMNAS_LOG_REFACCION }, :sTipoLog, :oGetDateNow, :idUserLogON
         FROM taller_refacciones
         WHERE idRefaccion = :idRefaccion`,
        { replacements: { idRefaccion, sTipoLog, oGetDateNow, idUserLogON }, type: dbConnection.QueryTypes.INSERT, transaction }
    );
};

const addRefaccionTaller = async(req, res) => {

    const {
        idTaller,
        idSale,
        refaccion = {},
        idUserLogON
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    if (!( ( idSale && String(idSale).length > 0 ) && Number(idTaller) > 0 )) {
        return res.json({ status: 1, message: 'Faltan los datos del taller.' });
    }

    const idRefaccion = Number(refaccion.idRefaccion) || 0;
    const idProduct = Number(refaccion.idProduct) || 0;
    const descripcion = String(refaccion.productDesc || '').substring(0, 500);
    const cantidad = Math.round((parseFloat(refaccion.cantidad) || 0) * 100) / 100;
    const costo = parseFloat(refaccion.costo) || 0;
    let precio = parseFloat(refaccion.precio) || 0;

    if (cantidad <= 0) {
        return res.json({ status: 1, message: 'La cantidad debe ser mayor a 0.' });
    }

    const transaction = await dbConnection.transaction();

    try {

        const [oTaller] = await dbConnection.query(
            `SELECT idTaller, idSale, idTallerStatus, IFNULL(bTrabajoInterno, 0) AS bTrabajoInterno FROM taller WHERE idTaller = :idTaller FOR UPDATE`,
            { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!oTaller) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'No se encontró el taller.' });
        }

        // Trabajo interno (analisis/052): todo es costo, el precio es el costo.
        if (Number(oTaller.bTrabajoInterno) === 1) {
            precio = costo;
        }

        // El renglón que se modifica: el que mandan, o el del mismo
        // producto si ya está en el folio (agregarlo otra vez sustituye
        // la cantidad, como siempre). Una "Por definir" no sustituye a
        // otra: antes el SP borraba todas las del folio al agregar una.
        let oAntes = null;

        if (idRefaccion > 0) {
            [oAntes] = await dbConnection.query(
                `SELECT idRefaccion, idProduct, cantidad, bAfectoInventario
                 FROM taller_refacciones WHERE idRefaccion = :idRefaccion AND idTaller = :idTaller FOR UPDATE`,
                { replacements: { idRefaccion, idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
            );

            if (!oAntes) {
                await transaction.rollback();
                return res.json({ status: 1, message: 'La refacción ya no existe en el folio.' });
            }

            if (await fn_esDeVueltaAnterior('taller_refacciones', idRefaccion, transaction)) {
                await transaction.rollback();
                return res.json({ status: 1, message: MSG_VUELTA_ANTERIOR });
            }
        } else if (idProduct > 0) {
            // Solo un renglón de esta vuelta (analisis/034): el mismo
            // producto en una vuelta anterior ya está en la pieza.
            [oAntes] = await dbConnection.query(
                `SELECT R.idRefaccion, R.idProduct, R.cantidad, R.bAfectoInventario
                 FROM taller_refacciones AS R
                 WHERE R.idTaller = :idTaller AND R.idProduct = :idProduct AND ${ sqlDeVueltaActual('R') }
                 ORDER BY R.idRefaccion LIMIT 1 FOR UPDATE`,
                { replacements: { idTaller, idProduct }, type: dbConnection.QueryTypes.SELECT, transaction }
            );
        }

        // En Cotización solo se valida: las piezas salen al pasar a Pedido.
        const oAjuste = await fn_ajustarInventarioRenglon({
            oAntes: oAntes || null,
            oDespues: { idProduct, cantidad },
            bMueveInventario: Number(oTaller.idTallerStatus) !== EST_TALLER.COTIZACION,
            idSale: oTaller.idSale,
            sMotivoRegreso: 'se cambió la refacción',
            oGetDateNow,
            idUser: idUserLogON,
            transaction
        });

        if (!oAjuste.bOK) {
            await transaction.rollback();
            return res.json({ status: 1, message: oAjuste.message });
        }

        if (oAntes) {

            await _fn_logRefaccion(oAntes.idRefaccion, 'UPDATE', oGetDateNow, idUserLogON, transaction);

            await dbConnection.query(
                `UPDATE taller_refacciones
                 SET idProduct = :idProduct, descripcion = :descripcion, cantidad = :cantidad,
                     costo = :costo, precio = :precio, bAfectoInventario = :bAfectoInventario
                 WHERE idRefaccion = :idRefaccion`,
                {
                    replacements: { idProduct, descripcion, cantidad, costo, precio, bAfectoInventario: oAjuste.bAfectoInventario, idRefaccion: oAntes.idRefaccion },
                    type: dbConnection.QueryTypes.UPDATE, transaction
                }
            );

        } else {

            await dbConnection.query(
                `INSERT INTO taller_refacciones
                    ( createDate, idTaller, idSale, idProduct, descripcion, cantidad, costo, precio, bAfectoInventario, idCreateUser )
                 VALUES ( :oGetDateNow, :idTaller, :idSale, :idProduct, :descripcion, :cantidad, :costo, :precio, :bAfectoInventario, :idUserLogON )`,
                {
                    replacements: { oGetDateNow, idTaller, idSale: oTaller.idSale, idProduct, descripcion, cantidad, costo, precio, bAfectoInventario: oAjuste.bAfectoInventario, idUserLogON },
                    type: dbConnection.QueryTypes.INSERT, transaction
                }
            );

        }

        await transaction.commit();

        await _fn_recalcularTotalSaleTaller(oTaller.idSale, idTaller);

        res.json({ status: 0, message: 'Refacción guardada.' });

    } catch (error) {

        await transaction.rollback();

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

const deleteRefaccionTaller = async(req, res = response) => {

    const {
        idRefaccion,
        idUserLogON
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    const transaction = await dbConnection.transaction();

    try {

        const [oRef] = await dbConnection.query(
            `SELECT R.idRefaccion, R.idTaller, R.idProduct, R.cantidad, R.bAfectoInventario, T.idSale
             FROM taller_refacciones AS R
             INNER JOIN taller AS T ON T.idTaller = R.idTaller
             WHERE R.idRefaccion = :idRefaccion
             FOR UPDATE`,
            { replacements: { idRefaccion }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!oRef) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'No se pudo eliminar' });
        }

        if (await fn_esDeVueltaAnterior('taller_refacciones', oRef.idRefaccion, transaction)) {
            await transaction.rollback();
            return res.json({ status: 1, message: MSG_VUELTA_ANTERIOR });
        }

        // Regresa sus piezas solo si las había sacado.
        await fn_ajustarInventarioRenglon({
            oAntes: oRef,
            oDespues: null,
            bMueveInventario: true,
            idSale: oRef.idSale,
            sMotivoRegreso: 'se quitó la refacción',
            oGetDateNow,
            idUser: idUserLogON,
            transaction
        });

        await _fn_logRefaccion(oRef.idRefaccion, 'DELETE', oGetDateNow, idUserLogON, transaction);

        await dbConnection.query(
            `DELETE FROM taller_refacciones WHERE idRefaccion = :idRefaccion`,
            { replacements: { idRefaccion: oRef.idRefaccion }, type: dbConnection.QueryTypes.DELETE, transaction }
        );

        await transaction.commit();

        await _fn_recalcularTotalSaleTaller(oRef.idSale, oRef.idTaller);

        res.json({
            status: 0,
            message: Number(oRef.bAfectoInventario) === 1
                ? 'Eliminado correctamente: las piezas regresaron al inventario.'
                : 'Eliminado correctamente'
        });

    } catch (error) {

        await transaction.rollback();

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

const addServicioExternoTaller = async(req, res) => {

    var {
        idTaller,
        idSale,
        servicioExterno,
        idUserLogON,
        idSucursalLogON
    } = req.body;
    console.log(req.body)

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    var bOK = false;

    try {

        // Ahora insertar el servicio externo como detalle de la venta
        if ( ( idSale.length > 0 || idSale > 0 ) && idTaller > 0) {

            var idServicioExternoDetalle = servicioExterno.idServicioExternoDetalle || 0;
            var idServicioExterno = servicioExterno.idServicioExterno || 0;
            var nombre = servicioExterno.nombre || '';
            var cantidad = servicioExterno.cantidad || 1;
            var precio = servicioExterno.precio || 0;
            var costo = servicioExterno.costo || 0;

            if (await fn_esDeVueltaAnterior('taller_servicios_externos', idServicioExternoDetalle)) {
                return res.json({ status: 1, message: MSG_VUELTA_ANTERIOR });
            }

            // Trabajo interno (analisis/052): el precio es el costo.
            if (await _fn_esTrabajoInterno(idTaller)) {
                precio = costo;
            }

            var OSQL_InsertServicioExterno = await dbConnection.query(`call insertUpdateTallerServiciosExternos(
                ${ idServicioExternoDetalle }
                , '${ oGetDateNow }'
                , ${ idTaller }
                , '${ idSale }'
                , ${ idServicioExterno }
                , '${ cantidad }'
                , '${ costo }'
                , '${ precio }'
                , ${ idUserLogON }
            )`);

            if (OSQL_InsertServicioExterno[0].out_id > 0) {
                await _fn_recalcularTotalSaleTaller(idSale, idTaller);
                res.json({ status: 0, message: OSQL_InsertServicioExterno[0].message });
            } else {
                res.json({ status: 1, message: OSQL_InsertServicioExterno[0].message });
            }
        }
    } catch (error) {
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

const deleteServicioExternoTaller = async(req, res = response) => {

    const {
        idServicioExternoDetalle,
        idUserLogON,
        idSucursalLogON
    } = req.body;

    try {

        const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

        if (await fn_esDeVueltaAnterior('taller_servicios_externos', idServicioExternoDetalle)) {
            return res.json({ status: 1, message: MSG_VUELTA_ANTERIOR });
        }

        const oServInfo = await dbConnection.query(
            `SELECT idTaller, idSale FROM taller_servicios_externos WHERE idServicioExternoDetalle = :idServicioExternoDetalle LIMIT 1`,
            { replacements: { idServicioExternoDetalle }, type: dbConnection.QueryTypes.SELECT }
        );

        var OSQL = await dbConnection.query(`call deleteServicioExternoTaller(
            ${ idServicioExternoDetalle }
            , '${ oGetDateNow }'
            , ${ idUserLogON }
        )`);
        console.log(OSQL)

        if (OSQL[0].out_id > 0 && oServInfo.length > 0) {
            await _fn_recalcularTotalSaleTaller(oServInfo[0].idSale, oServInfo[0].idTaller);
        }

        res.json({
            status: OSQL[0].out_id > 0 ? 0 : 1,
            message: OSQL[0].message
        });

    } catch (error) {
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

const saveTallerHeader = async(req, res) => {

    var {
        idTaller = 0,
        idSale = '',
        idSeller_idUser = 0,
        idCustomer = 0,
        descripcion = '',
        fechaIngreso = '',
        fechaPrometidaEntrega = '',
        bRapida = 0,
        // GARANTIAS (analisis/016): el precio de una garantia se captura
        // a mano, asi que se guarda desde aqui -- desde el mismo boton
        // "Actualizar" del encabezado. Llega null/undefined en cualquier
        // otro caso y entonces NO se toca la columna.
        precioTotal = null,
        // Autorización especial para corregir cliente, vendedor o fecha de
        // ingreso de un folio que ya no es cotización (analisis/029 p.7).
        auth_idUser = 0,
        idUserLogON,
        idSucursalLogON
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');
    const fIngreso   = fechaIngreso          ? fechaIngreso.substring(0, 10)          : null;
    const fPrometida = fechaPrometidaEntrega ? fechaPrometidaEntrega.substring(0, 10) : null;

    const transaction = await dbConnection.transaction();

    try {

        // Un taller ya no nace por aquí (analisis/041): nace como borrador
        // con `crearTallerInterno` y se vuelve folio real con
        // `convertirTallerInterno`. Este endpoint solo actualiza el
        // encabezado de un folio que ya existe.
        if (!idSale || idSale.toString().trim().length === 0 || !(Number(idTaller) > 0)) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'No se encontró el taller.' });
        }

        {

            // ── UPDATE: modificar encabezado existente ──────────────────────────

            // Cliente, vendedor y fecha de ingreso se congelan al dejar de
            // ser cotización: identifican el folio y el compromiso con el
            // cliente (analisis/029 punto 7). La descripción y la fecha
            // prometida siguen libres hasta el bloqueo general.
            const [oActual] = await dbConnection.query(
                `SELECT T.idTallerStatus, T.idCustomer, DATE_FORMAT(T.fechaIngreso, '%Y-%m-%d') AS fechaIngreso,
                        S.idSeller_idUser
                 FROM taller AS T
                 INNER JOIN sales AS S ON S.idSale = T.idSale
                 WHERE T.idTaller = :idTaller LIMIT 1`,
                { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
            );

            if (oActual && Number(oActual.idTallerStatus) !== EST_TALLER.COTIZACION) {

                const aCambios = [];

                if (Number(oActual.idCustomer) !== Number(idCustomer)) {
                    aCambios.push('el cliente');
                }
                if (Number(oActual.idSeller_idUser) !== Number(idSeller_idUser)) {
                    aCambios.push('el vendedor');
                }
                if (fIngreso && oActual.fechaIngreso && fIngreso !== oActual.fechaIngreso) {
                    aCambios.push('la fecha de ingreso');
                }

                if (aCambios.length > 0) {

                    const bAutorizado = auth_idUser > 0
                        && await _fn_tieneAccion(auth_idUser, 'tall_EditEncabezadoBloqueado', transaction);

                    if (!bAutorizado) {
                        await transaction.rollback();
                        return res.json({
                            status: 1,
                            message: `El folio ya es pedido de taller: cambiar ${ aCambios.join(', ') } necesita autorización especial.`
                        });
                    }

                }

            }

            await dbConnection.query(
                `UPDATE sales SET idSeller_idUser = :idSeller_idUser, idCustomer = :idCustomer WHERE idSale = :idSale`,
                { replacements: { idSeller_idUser, idCustomer, idSale }, type: dbConnection.QueryTypes.UPDATE, transaction }
            );

            // El encabezado nunca toca precioTotal: lo calcula
            // `_fn_recalcularTotalSaleTaller` desde los renglones, también
            // en una garantía (analisis/067: ya no se captura a mano).
            const sPrecio = '';

            await dbConnection.query(
                `UPDATE taller
                 SET descripcion     = :descripcion,
                     fechaIngreso    = :fechaIngreso,
                     fechaPrometida  = :fechaPrometida,
                     idCustomer      = :idCustomer,
                     idSeller_idUser = :idSeller_idUser,
                     idSucursal      = :idSucursal
                     ${ sPrecio }
                 WHERE idSale = :idSale AND idTaller = :idTaller`,
                {
                    replacements: {
                        descripcion,
                        fechaIngreso:   fIngreso,
                        fechaPrometida: fPrometida,
                        idCustomer,
                        idSeller_idUser,
                        idSucursal:     idSucursalLogON,
                        idSale,
                        idTaller
                    },
                    type: dbConnection.QueryTypes.UPDATE,
                    transaction
                }
            );

        }

        await transaction.commit();
        res.json({
            status: 0,
            message: "Taller guardado con éxito.",
            data: { idSale, idTaller }
        });

    } catch (error) {
        await transaction.rollback();
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

const updateTallerStatus = async(req, res) => {

    var {
        idTaller = 0,
        idTallerStatus = 0,
        precioTotal = 0,
        auth_idUser = 0,
        idUserLogON,
        idSucursalLogON
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    const transaction = await dbConnection.transaction();

    try {

        let newIdSale = null;

        const [tallerInfo] = await dbConnection.query(
            `SELECT idSale, idSucursal, idTallerStatus, idTallerOrigen, IFNULL(bRapida, 0) AS bRapida, IFNULL(bTrabajoInterno, 0) AS bTrabajoInterno FROM taller WHERE idTaller = :idTaller LIMIT 1`,
            { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!tallerInfo) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'No se encontró el taller.' });
        }

        // Flujo del taller (analisis/029): el folio avanza de uno en uno.
        // Antes este endpoint escribía cualquier estatus que le mandaran,
        // sin mirar en cuál estaba ni quién lo pedía.
        idTallerStatus = Number(idTallerStatus);

        if (idTallerStatus === EST_TALLER.MOSTRADOR) {
            await transaction.rollback();
            return res.json({
                status: 1,
                message: 'El folio pasa a mostrador cuando el encargado de taller lo acepta.'
            });
        }

        const bEsRapida = Number( tallerInfo.bRapida ) === 1;

        // Una rápida ya no se entrega a mano: queda entregada cuando el
        // cajero cobra todo su saldo (insertPayments).
        if (bEsRapida && idTallerStatus === EST_TALLER.ENTREGADO) {
            await transaction.rollback();
            return res.json({
                status: 1,
                message: 'La orden rápida se marca como entregada al liquidar su saldo en caja.'
            });
        }

        // Un trabajo interno termina en mostrador (analisis/052).
        const bEsTrabajoInterno = Number( tallerInfo.bTrabajoInterno ) === 1;

        if (bEsTrabajoInterno && ( idTallerStatus === EST_TALLER.ENTREGADO || idTallerStatus === EST_TALLER.DEVOLUCION )) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'Un trabajo interno termina en mostrador: no se entrega.' });
        }

        if (!fn_transicionValida(tallerInfo.idTallerStatus, idTallerStatus, bEsRapida, bEsTrabajoInterno)) {
            await transaction.rollback();
            return res.json({
                status: 1,
                message: 'Ese cambio de estatus no sigue el flujo del taller.'
            });
        }

        // El permiso también se valida aquí: hasta ahora solo lo revisaba
        // la pantalla, así que una llamada directa se lo saltaba.
        const sPermisoEstatus = PERMISO_POR_ESTATUS[ idTallerStatus ];
        if (sPermisoEstatus) {
            const idUserPermiso = auth_idUser > 0 ? auth_idUser : idUserLogON;
            if (!(await _fn_tieneAccion(idUserPermiso, sPermisoEstatus, transaction))) {
                await transaction.rollback();
                return res.json({ status: 1, message: 'No tienes permiso para este cambio de estatus.' });
            }
        }

        // Status 2 (Pedido): generar el folio real y actualizar idSale.
        // La SERIE la decide la bandera del folio: una rápida saca su
        // folio TALLR del tipo 7 y un taller normal el TALL del 5
        // (analisis/031).
        if (idTallerStatus === 2) {

            // El camino a Pedido es el mismo que usa el borrador interno
            // al crear el pedido directo (analisis/041).
            const oPedido = await _fn_pasarAPedido({
                idTaller,
                oldIdSale: tallerInfo.idSale,
                idSucursal: tallerInfo.idSucursal,
                bEsRapida,
                oGetDateNow,
                idUserLogON,
                transaction
            });

            if (!oPedido.bOK) {
                await transaction.rollback();
                return res.json({ status: 1, message: oPedido.message });
            }

            newIdSale = oPedido.newIdSale;
        }

        // Status 3 (Asignado): validar que el taller tenga al menos un técnico
        if (idTallerStatus === 3) {
            // De esta vuelta: en una garantía reabierta los técnicos de la
            // vuelta anterior ya no cuentan (analisis/034).
            const [tecnico] = await dbConnection.query(`
                SELECT 1 AS ok
                FROM taller_mano_obra AS TMO
                WHERE TMO.idTaller = :idTaller
                  AND ${ sqlDeVueltaActual('TMO') }
                LIMIT 1
            `, {
                replacements: { idTaller },
                type: dbConnection.QueryTypes.SELECT,
                transaction
            });

            if (!tecnico) {
                await transaction.rollback();
                return res.json({
                    status: 1,
                    message: 'No se puede asignar el taller: no tiene técnicos registrados en la lista de mano de obra.'
                });
            }

            // Asignar ya no mueve metal ni se frena por el fino de la
            // sucursal (analisis/044): la pantalla solo lo advierte.
        }

        // Status 4 (Finalizado/Mostrador): descontar el metal final del inventario del técnico
        // y registrar la comisión destajo de cada técnico con mano de obra en el folio
        // (analisis/008) — mismo evento, misma transacción: o pasan juntos, o no pasa ninguno.
        if (idTallerStatus === 4) {
            const OSQL_Entregar = await dbConnection.query(
                `CALL entregarMetalFinalByTaller(:oGetDateNow, :idTaller, :idUserLogON)`,
                { replacements: { oGetDateNow, idTaller, idUserLogON }, type: dbConnection.QueryTypes.RAW, transaction }
            );
            if (OSQL_Entregar[0].out_id == 0) {
                await transaction.rollback();
                return res.json({
                    status: 1,
                    message: OSQL_Entregar[0].message
                });
            }

            await fn_registrarDestajoByTaller(idTaller, oGetDateNow, idUserLogON, transaction);
        }

        // Construir la consulta dinámicamente (con parámetros enlazados)
        const oUpdateRepl = { idTaller, idTallerStatus };
        let updateQuery = `
            UPDATE taller 
            SET idTallerStatus = :idTallerStatus`;
        
        // Solo actualizar precioTotal cuando se pasa a status 2
        //
        // GARANTÍAS (analisis/067): su precio no viene de la pantalla; se
        // calcula aquí mismo desde sus renglones (todo menos mano de
        // obra), más abajo, dentro de la misma transacción.
        const bEsGarantiaFolio = !!( tallerInfo && tallerInfo.idTallerOrigen );

        if (idTallerStatus === 2 && !bEsGarantiaFolio) {
            updateQuery += `, precioTotal = :precioTotal`;
            oUpdateRepl.precioTotal = Math.round( ( Number(precioTotal) || 0 ) * 100 ) / 100;
        }
        
        // Actualizar fechaEntrega cuando se pasa a status 5 — y, ya que
        // el taller vive en `sales` (analisis de entrega de apartados),
        // reflejar ahí también quién y cuándo se entregó. Una rápida no
        // pasa por aquí: se entrega sola al liquidarse su saldo
        // (_fn_entregarRapidaSiPagada).
        if (idTallerStatus === 5) {
            updateQuery += `, fechaEntrega = :fechaEntrega`;
            oUpdateRepl.fechaEntrega = oGetDateNow;

            const idSaleParaEntrega = newIdSale || tallerInfo.idSale;
            const idUserEntrega = auth_idUser > 0 ? auth_idUser : idUserLogON;

            await dbConnection.query(
                `UPDATE sales SET fechaEntrega = :fechaEntrega, idUserEntrega = :idUserEntrega WHERE idSale = :idSale`,
                { replacements: { fechaEntrega: oGetDateNow, idUserEntrega, idSale: idSaleParaEntrega }, type: dbConnection.QueryTypes.UPDATE, transaction }
            );
        }

        updateQuery += ` WHERE idTaller = :idTaller`;

        const oSQLUpdate = await dbConnection.query(updateQuery, { replacements: oUpdateRepl, transaction });

        if (bEsGarantiaFolio) {
            await _fn_recalcularTotalSaleTaller(newIdSale || tallerInfo.idSale, idTaller, transaction);
        }

        // La cotización se vuelve pedido: su metal del cliente entra a la
        // sucursal, en el mismo commit que el folio (analisis/044).
        if (idTallerStatus === EST_TALLER.PEDIDO) {
            const oMetalCliente = await _fn_aplicarMetalClienteTaller(idTaller, oGetDateNow, idUserLogON, transaction);
            if (!oMetalCliente.bOK) {
                await transaction.rollback();
                return res.json({ status: 1, message: oMetalCliente.message });
            }
        }

        await transaction.commit();

        if (oSQLUpdate[0].affectedRows > 0) {
            res.json({
                status: 0,
                message: "Estado del taller actualizado correctamente.",
                data: {
                    idTaller: idTaller,
                    idTallerStatus: idTallerStatus,
                    precioTotal: precioTotal,
                    fechaEntrega: idTallerStatus === 5 ? oGetDateNow : null,
                    idSale: newIdSale
                }
            });
        } else {
            res.json({
                status: 1,
                message: "No se pudo actualizar el estado del taller."
            });
        }
    } catch (error) {
        await dbConnection.query(`SET FOREIGN_KEY_CHECKS = 1`).catch(() => {});
        await transaction.rollback();
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

// Deja solo los renglones de una vuelta del folio (analisis/034). Los
// SPs de consulta regresan todo el folio; la ventana se aplica aquí, por
// id, para no comparar fechas en JS. Un folio sin reaperturas tiene una
// sola vuelta y no se filtra nada.
const _fn_filtrarPorVuelta = async (aFilas, sTabla, sColId, idTaller, oVentana) => {

    if (!Array.isArray(aFilas) || aFilas.length === 0 || oVentana.iVueltaActual === 1) {
        return aFilas;
    }

    const aIds = await dbConnection.query(
        `SELECT ${ sColId } AS id FROM ${ sTabla }
         WHERE idTaller = :idTaller AND createDate >= :dInicio AND createDate < :dFin`,
        { replacements: { idTaller, dInicio: oVentana.dInicio, dFin: oVentana.dFin }, type: dbConnection.QueryTypes.SELECT }
    );

    const oIds = new Set(aIds.map(r => String(r.id)));

    return aFilas.filter(f => oIds.has(String(f[ sColId ])));
};

const getTallerByID = async(req, res = response) => {

    const {
        idTaller,
        // Vuelta que se quiere ver de una garantía reabierta
        // (analisis/034). Sin ella, la actual.
        iVuelta = 0
    } = req.body;

    ////console.log(req.body)

    try{

        const oVentana = await fn_getVentanaVuelta( idTaller, iVuelta );

        const oTaller = await dbConnection.query(`
            SELECT
                T.idTaller
                , T.idSale
                , T.createDate
                , DATE_FORMAT( DATE_SUB( T.createDate, INTERVAL IFNULL(@iHours, 0) HOUR ), '%d-%m-%Y %h:%i:%s %p') AS createDateString
                , DATE_FORMAT( T.createDate, '%d-%m-%Y') AS createDateDate
                , DATE_FORMAT( T.createDate, '%h:%i:%s %p') AS createDateHours
                , IFNULL( T.descripcion, '') AS descripcion
                , IFNULL( DATE_FORMAT( T.fechaIngreso, '%Y-%m-%d'), '') AS fechaIngreso
                , IFNULL( DATE_FORMAT( T.fechaPrometida, '%Y-%m-%d'), '') AS fechaPrometida
                , IFNULL( DATE_FORMAT( T.fechaEntrega, '%Y-%m-%d %h:%i:%s %p'), '') AS fechaEntrega
                , T.idCustomer
                , CONCAT( C.lastName, ' ', C.name, ' - ', C.tel, ' - ', C.address) AS customerDesc
                , T.idSucursal
                , SS.name AS sucursalDesc
                , T.idSeller_idUser
                , CONCAT( '#', U.idUser, ' - ', U.name) AS sellerDesc
                , T.active
                , T.idTallerStatus
                , IFNULL( T.manoObraPrecio, 0) AS manoObraPrecio
                , IFNULL( T.bRapida, 0) AS bRapida
                , IFNULL( T.bInterno, 0) AS bInterno
                , IFNULL( T.bTrabajoInterno, 0) AS bTrabajoInterno
                -- Garantias (analisis/016): el folio NO lleva dentro el
                -- taller de origen, asi que esta columna es la UNICA
                -- fuente de la relacion. bEsGarantia se deriva de ella
                -- --no hay un campo aparte-- para que no se puedan
                -- desincronizar.
                , T.idTallerOrigen
                , CASE WHEN T.idTallerOrigen IS NULL THEN 0 ELSE 1 END AS bEsGarantia
                , TO_.idTaller AS idTallerOrigenID
                , IFNULL( DATE_FORMAT( TO_.fechaEntrega, '%d-%m-%Y'), '') AS origenFechaEntrega
                , IFNULL( CONCAT( CO.lastName, ' ', CO.name), '') AS origenClienteDesc
                , ROUND( IFNULL( AAA.pagado, 0), 2) AS pagado
                , ROUND( IFNULL( T.precioTotal, 0) - IFNULL( AAA.pagado, 0), 2) AS pendingAmount
                , ROUND( IFNULL( T.precioTotal, 0), 2) AS saleTotal
                -- Utilidad guardada del folio (analisis/023): el Front solo
                -- la muestra a quien tiene el permiso de ver costos.
                , ROUND( IFNULL( T.utilidad, 0), 2) AS utilidad
                , ROUND( IFNULL( T.utilidadCobrada, 0), 2) AS utilidadCobrada
                , IFNULL( DATE_FORMAT( T.cancelDate, '%d-%m-%Y %h:%i %p'), '') AS cancelDateDesc
                , IFNULL( T.motivoCancelacion, '') AS motivoCancelacion
                , IFNULL( UC.name, '') AS cancelUserDesc
            FROM taller AS T
            INNER JOIN sucursales AS SS ON T.idSucursal = SS.idSucursal
            INNER JOIN users AS U ON T.idSeller_idUser = U.idUser
            INNER JOIN customers AS C ON T.idCustomer = C.idCustomer
            LEFT JOIN users AS UC ON UC.idUser = T.idCancelUser
            -- Taller de origen, solo cuando este folio es una garantia.
            -- LEFT JOIN porque la enorme mayoria de los folios NO son
            -- garantia y no deben desaparecer del resultado.
            LEFT JOIN taller AS TO_ ON TO_.idSale = T.idTallerOrigen
            LEFT JOIN customers AS CO ON CO.idCustomer = TO_.idCustomer
            LEFT JOIN (
                SELECT
                    PP.idRelation
                    , ROUND( SUM( PP.pago), 2) AS pagado
                FROM payments AS PP
                WHERE PP.relationType IN ('V','A')
                AND PP.idRelation = ( SELECT idSale FROM taller WHERE idTaller = :idTaller )
                AND PP.active = 1
                GROUP BY PP.idRelation
            ) AS AAA ON AAA.idRelation = T.idSale
            WHERE T.idTaller = :idTaller
        `, {
            replacements: { idTaller },
            type: dbConnection.QueryTypes.SELECT
        });

        if (!oTaller || oTaller.length === 0) {
            return res.json({
                status: 1,
                message: "No se encontró el taller.",
                data: null
            });
        }
        else{

            // Todo el detalle es de la vuelta que se ve (analisis/034).
            const { dInicio, dFin } = oVentana;

            var oRefacciones = await _fn_filtrarPorVuelta(
                await dbConnection.query(`call getTallerRefaccciones( '${ idTaller }' )`),
                'taller_refacciones', 'idRefaccion', idTaller, oVentana );
            var oServiciosExternos = await _fn_filtrarPorVuelta(
                await dbConnection.query(`call getTallerServiciosExternos( '${ idTaller }' )`),
                'taller_servicios_externos', 'idServicioExternoDetalle', idTaller, oVentana );
            var oMetalesAgranel = await _fn_filtrarPorVuelta(
                await dbConnection.query(`call getTallerMetalesAgranel( '${ idTaller }' )`),
                'taller_metal_agranel', 'idMetalAgranel', idTaller, oVentana );
            var oMetalesCliente = await _fn_filtrarPorVuelta(
                await dbConnection.query(`call getTallerMetalesCliente( '${ idTaller }' )`),
                'taller_metal_cliente', 'idMetalCliente', idTaller, oVentana );
            var oMetalesFinal = await _fn_filtrarPorVuelta(
                await dbConnection.query(`call getTallerMetalesFinal( '${ idTaller }' )`),
                'taller_metal_final', 'idMetalFinal', idTaller, oVentana );

            var oManoObra = await dbConnection.query(`
            SELECT
                tmo.idManoObra,
                tmo.createDate,
                tmo.idTaller,
                tmo.idSale,
                tmo.idUserTecnico,
                u.name as tecnicoDesc,
                u.userName,
                tmo.precio,
                tmo.idCreateUser
            FROM taller_mano_obra tmo
            LEFT JOIN users u ON tmo.idUserTecnico = u.idUser
            WHERE tmo.idTaller = :idTaller
              AND tmo.createDate >= :dInicio AND tmo.createDate < :dFin
            ORDER BY tmo.createDate DESC
        `, {
            replacements: { idTaller: idTaller, dInicio, dFin },
            type: dbConnection.QueryTypes.SELECT
        });

            // Una vuelta cerrada se entregó: se ve como Entregado, en
            // consulta, con el encabezado que tenía al reabrirse.
            let oVueltaCerrada = null;

            if (!oVentana.bActual) {

                [oVueltaCerrada] = await dbConnection.query(`
                    SELECT
                        TV.iVuelta
                        , IFNULL( TV.descripcion, '') AS descripcion
                        , IFNULL( DATE_FORMAT( TV.fechaIngreso, '%Y-%m-%d'), '') AS fechaIngreso
                        , IFNULL( DATE_FORMAT( TV.fechaPrometida, '%Y-%m-%d'), '') AS fechaPrometida
                        , IFNULL( DATE_FORMAT( TV.fechaEntrega, '%Y-%m-%d %h:%i:%s %p'), '') AS fechaEntrega
                        , IFNULL( TV.manoObraPrecio, 0) AS manoObraPrecio
                        , ROUND( IFNULL( TV.precioTotal, 0), 2) AS precioTotal
                        , DATE_FORMAT( TV.fechaReapertura, '%d-%m-%Y %h:%i %p') AS fechaReaperturaDesc
                        , TV.motivoReapertura
                        , IFNULL( UA.name, '') AS autorizaDesc
                        , IFNULL( UE.name, '') AS entregaDesc
                    FROM taller_vueltas AS TV
                    LEFT JOIN users AS UA ON UA.idUser = TV.idUserAutoriza
                    LEFT JOIN users AS UE ON UE.idUser = TV.idUserEntrega
                    WHERE TV.idTaller = :idTaller AND TV.iVuelta = :iVuelta
                    LIMIT 1
                `, {
                    replacements: { idTaller, iVuelta: oVentana.iVuelta },
                    type: dbConnection.QueryTypes.SELECT
                });
            }

            const idTallerStatusVista = oVueltaCerrada ? EST_TALLER.ENTREGADO : oTaller[0].idTallerStatus;

            var oFirmaStatus = await dbConnection.query(`
                SELECT
                    TFS.idFirma
                    , TFS.createDate
                    , TFS.firmaDate
                    , TFS.idTaller
                    , TFS.idTallerStatus
                    , TFS.idUserCreate
                    , IFNULL( TFS.firma, 0) AS firma
                    , TFS.idUserFirma
                    , IFNULL( TFS.comentario, '') AS comentario
                    , IFNULL( UF.name, '') AS userFirmaDesc
                    , CASE WHEN TFS.firma = 1 THEN 'Aprobado'
                           WHEN TFS.firma = 2 THEN 'Rechazado'
                           ELSE 'Sin Revisar'
                      END AS firmaDesc
                FROM taller_firmas_status AS TFS
                LEFT JOIN users AS UF ON TFS.idUserFirma = UF.idUser
                WHERE TFS.idTaller = :idTaller
                AND TFS.idTallerStatus = :idTallerStatusVista
                AND TFS.createDate >= :dInicio AND TFS.createDate < :dFin
                ORDER BY TFS.idFirma DESC
                LIMIT 1
            `, {
                replacements: { idTaller, idTallerStatusVista, dInicio, dFin },
                type: dbConnection.QueryTypes.SELECT
            });

            const idSaleForPayments = oTaller[0].idSale;

            const oPagos = await dbConnection.query(`
                SELECT
                    P.idPayment
                    , P.createDate
                    -- Fecha y hora juntas, con el mismo ajuste de zona
                    -- horaria que el resto del folio: es lo que imprime
                    -- el ticket del pago, que salía "undefined" porque
                    -- este renglón no existía.
                    , DATE_FORMAT( DATE_SUB( P.createDate, INTERVAL IFNULL(@iHours, 0) HOUR ), '%d-%m-%Y %h:%i:%s %p') AS createDateString
                    , DATE_FORMAT( P.createDate, '%d-%m-%Y') AS createDateDate
                    , DATE_FORMAT( P.createDate, '%h:%i:%s %p') AS createDateHours
                    , P.idRelation AS idSale
                    , P.idFormaPago
                    , FP.name AS formaPagoDesc
                    , ROUND( P.pago, 2) AS pago
                    , P.referencia
                    , P.description
                    , CONCAT( '#', U.idUser, ' - ', U.name) AS sellerName
                    , ROUND( P.fxRate, 2) AS fxRate
                    , ROUND( P.pagoF, 2) AS pagoF
                    , P.active
                    , IFNULL((
                        SELECT COUNT(*)
                        FROM corte_caja_ingresos AS CCI
                        INNER JOIN corte_caja AS CC ON CCI.idCorteCaja = CC.idCorteCaja
                        WHERE CC.active = 1
                          AND CCI.idPayment = P.idPayment
                    ), 0) AS iPagoCortado
                    , P.idCaja
                FROM payments AS P
                INNER JOIN forma_pago AS FP ON P.idFormaPago = FP.idFormaPago
                INNER JOIN users AS U ON P.idSeller_idUser = U.idUser
                WHERE P.active = 1
                  AND P.idRelation = :idSale
                  AND P.createDate >= :dInicio AND P.createDate < :dFin
                ORDER BY P.keyx DESC
            `, {
                replacements: { idSale: idSaleForPayments, dInicio, dFin },
                type: dbConnection.QueryTypes.SELECT
            });

            // ── Dinero de la vuelta (analisis/034) ──
            // Cada vuelta muestra su precio, sus pagos y su saldo. Lo que
            // quedó pendiente de las anteriores llega como saldo anterior.
            // Por dentro la venta del folio suma todas las vueltas
            // (taller.precioTotal), así que el saldo de la vuelta actual es
            // siempre el saldo del folio: los pagos se validan igual que
            // siempre y caen en la vuelta actual.
            const [oPrecios] = await dbConnection.query(`
                SELECT
                    ROUND( IFNULL( SUM( CASE WHEN iVuelta < :iVuelta THEN precioTotal ELSE 0 END ), 0), 2) AS precioAntes
                    , ROUND( IFNULL( SUM( precioTotal ), 0), 2) AS precioCerradas
                FROM taller_vueltas WHERE idTaller = :idTaller
            `, {
                replacements: { idTaller, iVuelta: oVentana.iVuelta },
                type: dbConnection.QueryTypes.SELECT
            });

            const [oPagado] = await dbConnection.query(`
                SELECT
                    ROUND( IFNULL( SUM( CASE WHEN P.createDate < :dInicio THEN P.pago ELSE 0 END ), 0), 2) AS pagadoAntes
                    , ROUND( IFNULL( SUM( CASE WHEN P.createDate >= :dInicio AND P.createDate < :dFin THEN P.pago ELSE 0 END ), 0), 2) AS pagadoVuelta
                FROM payments AS P
                WHERE P.active = 1 AND P.relationType IN ('V','A') AND P.idRelation = :idSale
            `, {
                replacements: { idSale: idSaleForPayments, dInicio, dFin },
                type: dbConnection.QueryTypes.SELECT
            });

            const _fn_r2 = (n) => Math.round( ( Number(n) || 0 ) * 100 ) / 100;

            const nPrecioVuelta = oVueltaCerrada
                ? _fn_r2( oVueltaCerrada.precioTotal )
                : _fn_r2( oTaller[0].saleTotal - oPrecios.precioCerradas );
            const nSaldoAnterior = _fn_r2( oPrecios.precioAntes - oPagado.pagadoAntes );
            const nPagadoVuelta = _fn_r2( oPagado.pagadoVuelta );

            const oVista = {
                ...oTaller[0],
                iVuelta: oVentana.iVuelta,
                iVueltaActual: oVentana.iVueltaActual,
                bVueltaAnterior: oVueltaCerrada ? 1 : 0,
                idTallerStatus: idTallerStatusVista,
                saleTotal: nPrecioVuelta,
                pagado: nPagadoVuelta,
                saldoAnterior: nSaldoAnterior,
                pendingAmount: _fn_r2( nSaldoAnterior + nPrecioVuelta - nPagadoVuelta )
            };

            if (oVueltaCerrada) {
                Object.assign(oVista, {
                    descripcion: oVueltaCerrada.descripcion,
                    fechaIngreso: oVueltaCerrada.fechaIngreso,
                    fechaPrometida: oVueltaCerrada.fechaPrometida,
                    fechaEntrega: oVueltaCerrada.fechaEntrega,
                    manoObraPrecio: oVueltaCerrada.manoObraPrecio,
                    // Cómo se cerró: la reapertura y quién la autorizó.
                    fechaReaperturaDesc: oVueltaCerrada.fechaReaperturaDesc,
                    motivoReapertura: oVueltaCerrada.motivoReapertura,
                    autorizaReaperturaDesc: oVueltaCerrada.autorizaDesc,
                    entregaDesc: oVueltaCerrada.entregaDesc
                });
            }

            // Botones de vuelta: solo hay más de uno si el folio se reabrió.
            const aVueltas = oVentana.iVueltaActual > 1
                ? [
                    ...( await dbConnection.query(`
                        SELECT iVuelta, IFNULL( DATE_FORMAT( fechaEntrega, '%d-%m-%Y'), '') AS fechaEntregaDesc, 0 AS bActual
                        FROM taller_vueltas WHERE idTaller = :idTaller ORDER BY iVuelta
                    `, { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT }) ),
                    { iVuelta: oVentana.iVueltaActual, fechaEntregaDesc: '', bActual: 1 }
                  ]
                : [];

            // Garantías levantadas sobre ESTE folio (analisis/016).
            // Es el otro lado de la relación: desde la garantía se ve su
            // taller (columnas idTallerOrigen* de arriba), y desde el
            // taller se ven sus garantías. Un mismo taller puede tener
            // varias a lo largo del tiempo.
            const oGarantias = await dbConnection.query(`
                SELECT
                    G.idTaller
                    , G.idSale
                    , G.createDate
                    , DATE_FORMAT( G.createDate, '%d-%m-%Y') AS createDateDate
                    , IFNULL( G.descripcion, '') AS descripcion
                    , G.idTallerStatus
                    , TSC.nombre AS estatusDesc
                    , ROUND( IFNULL( G.precioTotal, 0), 2) AS precioTotal
                FROM taller AS G
                LEFT JOIN taller_status_cat AS TSC ON TSC.idTallerStatus = G.idTallerStatus
                WHERE G.idTallerOrigen = :idSaleActual
                  AND G.active = 1
                ORDER BY G.createDate DESC
            `, {
                replacements: { idSaleActual: idSaleForPayments },
                type: dbConnection.QueryTypes.SELECT
            });

            res.json({
                status: 0,
                message: "Ejecutado correctamente.",
                data: {
                    oTaller: oVista,
                    refaccionesDetail: oRefacciones,
                    serviciosExternos: oServiciosExternos,
                    metalesAgranel: oMetalesAgranel,
                    metalesCliente: oMetalesCliente,
                    metalesFinal: oMetalesFinal,
                    oManoObra: oManoObra,
                    oFirmaStatus: oFirmaStatus.length > 0 ? oFirmaStatus[0] : null,
                    oPagos: oPagos,
                    oGarantias,
                    aVueltas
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

const getTallerStatusCat = async(req, res = response) => {
    try {
        const rows = await dbConnection.query(
            // El id NO dice el orden del flujo (el estatus 8 va entre el 3
            // y el 4, analisis/029): el catálogo se entrega ordenado por
            // la columna `orden` para que el filtro de la lista lo muestre
            // en la secuencia real.
            `SELECT idTallerStatus, nombre, orden FROM taller_status_cat WHERE active = 1 ORDER BY IFNULL( orden, idTallerStatus ) ASC, idTallerStatus ASC`,
            { type: dbConnection.QueryTypes.SELECT }
        );
        res.json({ status: 0, message: 'Ejecutado correctamente.', data: rows });
    } catch(error) {
        res.json({ status: 2, message: 'Sucedió un error inesperado', data: error });
    }
};

const getTallerPaginado = async(req, res = response) => {

    var {
        createDateStart = ''
        , createDateEnd = ''
        , idCustomer = 0
        , idSale = ''
        , idTallerStatus = 0
        , idTecnico = 0
        // Tipo de folio (analisis/052): 0 todos, 1 taller, 2 rapida, 3 trabajo interno.
        , iTipoFolio = 0

        , bCancel = false
        , bPending = false
        , bPagada = false
        , bVencidos = false

        , limiter = 10
        , start = 0

        , idUserLogON
        , idSucursalLogON

    } = req.body;

    try{

        if (bCancel  === true  || bCancel  === 'true'  || bCancel  == 1) bCancel  = 1; else bCancel  = 0;
        if (bPending === true  || bPending === 'true'  || bPending == 1) bPending = 1; else bPending = 0;
        if (bPagada  === true  || bPagada  === 'true'  || bPagada  == 1) bPagada  = 1; else bPagada  = 0;
        if (bVencidos === true || bVencidos === 'true' || bVencidos == 1) bVencidos = 1; else bVencidos = 0;

        if (bPending && bPagada) {
            bPending = 0;
            bPagada  = 0;
        }

        const activeFilter    = bCancel === 1 ? 0 : 1;
        const payActive       = bCancel === 1 ? 0 : 1;
        const dateStart       = createDateStart ? createDateStart.substring(0, 10) : '';
        const dateEnd         = createDateEnd   ? createDateEnd.substring(0, 10)   : '';
        // analisis/061: el folio busca por contenido (helper de listados):
        // idéntico → empieza → contiene, y después T.idTaller DESC.
        const oFolio          = fn_busquedaCodigo( 'T.idSale', idSale || '', 'bqFolio' );

        // Abonado de un folio y días de vencido: los mismos que pinta la lista
        // y que usa la consulta del panel (helpers/tallerListaSql.js).
        const sqlAbonado = _SQL_ABONADO_TALLER;
        const sqlDiasVencido = _SQL_DIAS_VENCIDO_TALLER;

        // ── Cláusulas WHERE compartidas ──────────────────────────────────────────
        const whereBase = `
            INNER JOIN sucursalesconfig AS SC ON T.idSucursal = SC.idSucursal
            WHERE SC.idUser    = :idUserLogON
              -- Los borradores internos no existen para el negocio (analisis/041).
              AND T.bInterno = 0
              AND ( :idTallerStatus = 7 OR T.active = :activeFilter )
              AND ${ oFolio.sWhere }
              ${ dateStart === '' ? '' : `-- Mismo rango (los dos días completos), sin función sobre la columna.
              AND T.createDate >= CAST(:dateStart AS DATE) AND T.createDate < DATE_ADD( CAST(:dateEnd AS DATE), INTERVAL 1 DAY )` }
              AND ( :idCustomer = 0  OR T.idCustomer = :idCustomer )
              ${ bPending ? `AND T.bTrabajoInterno = 0 AND ( ROUND( IFNULL(T.precioTotal, 0), 2) - IFNULL(${sqlAbonado}, 0) ) > 0` : '' }
              ${ bPagada  ? `AND ( ROUND( IFNULL(T.precioTotal, 0), 2) - IFNULL(${sqlAbonado}, 0) ) = 0` : '' }
              AND ( :idTallerStatus  = 0  OR T.idTallerStatus = :idTallerStatus )
              AND ( :bVencidos       = 0  OR ( ${sqlDiasVencido} ) > 0 )
              AND ( :iTipoFolio = 0
                    OR ( :iTipoFolio = 1 AND IFNULL(T.bRapida, 0) = 0 AND T.bTrabajoInterno = 0 )
                    OR ( :iTipoFolio = 2 AND IFNULL(T.bRapida, 0) = 1 )
                    OR ( :iTipoFolio = 3 AND T.bTrabajoInterno = 1 ) )
              AND ( :idTecnico       = 0  OR EXISTS (
                    SELECT 1 FROM taller_mano_obra TMO
                    WHERE TMO.idTaller = T.idTaller AND TMO.idUserTecnico = :idTecnico
              ))
        `;

        const replacements = {
            idUserLogON,
            activeFilter,
            payActive,
            dateStart,
            dateEnd,
            ...oFolio.oReplacements,
            idCustomer: idCustomer || 0,
            idTallerStatus: idTallerStatus || 0,
            idTecnico: idTecnico || 0,
            iTipoFolio: [0, 1, 2, 3].includes(Number(iTipoFolio)) ? Number(iTipoFolio) : 0,
            bVencidos,
            hoy:     moment().format('YYYY-MM-DD'),
            start:   Math.max( 0, parseInt( start, 10 ) || 0 ),
            limiter: Math.min( 200, Math.max( 1, parseInt( limiter, 10 ) || 10 ) )
        };

        // ── COUNT ────────────────────────────────────────────────────────────────
        const countResult = await dbConnection.query(`
            SELECT COUNT(*) AS iRows
            FROM taller AS T
            ${whereBase}
        `, { replacements, type: dbConnection.QueryTypes.SELECT });

        const iRows = countResult[0]?.iRows || 0;

        if (iRows === 0) {
            return res.json({
                status: 0,
                message: "Ejecutado correctamente.",
                data: { count: 0, rows: [] }
            });
        }

        // ── DATOS PAGINADOS ──────────────────────────────────────────────────────
        const rows = await dbConnection.query(`
            ${ fn_sqlTallerRenglones( whereBase ) }
            ORDER BY ${ fn_ordenListado( [ oFolio ], 'T.idTaller DESC' ) }
            LIMIT :start, :limiter
        `, { replacements, type: dbConnection.QueryTypes.SELECT });

        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: { count: iRows, rows }
        });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

const getTallerRefaccciones = async(req, res = response) => {

    const {
        idTaller
    } = req.body;
  
    try{
        var oRefacciones = await dbConnection.query(`call getTallerRefaccciones( '${ idTaller }' )`)

        // Solo la vuelta actual (analisis/034)
        oRefacciones = await _fn_filtrarPorVuelta( oRefacciones, 'taller_refacciones', 'idRefaccion', idTaller, await fn_getVentanaVuelta( idTaller ) );
        
        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: {
                refaccionesDetail: oRefacciones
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

const getTallerServiciosExternos = async(req, res = response) => {

    const {
        idTaller
    } = req.body;
  
    try{
        var oServiciosExternos = await dbConnection.query(`call getTallerServiciosExternos( '${ idTaller }' )`)

        // Solo la vuelta actual (analisis/034)
        oServiciosExternos = await _fn_filtrarPorVuelta( oServiciosExternos, 'taller_servicios_externos', 'idServicioExternoDetalle', idTaller, await fn_getVentanaVuelta( idTaller ) );
        
        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: {
                serviciosExternosDetail: oServiciosExternos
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

const cbxGetServiciosExternosCombo = async(req, res = response) => {

    // Combo estándar (helpers/busquedaCombo.js, analisis/046): búsqueda
    // simple (catálogo de una frase), paginada y con total. Antes
    // llamaba al SP cbxGetServiciosExternosCombo pegando la búsqueda en el SQL; mismo filtro
    // y orden. Sin start/limit, el mismo tope de antes (10).
    return fn_responderCombo( req, res, {
        sSelect: `SSC.idServicioExterno AS id, SSC.name`,
        sFrom: `cat_taller_servicios_externos AS SSC`,
        sWhere: `SSC.active = 1`,
        sTexto: `SSC.name`,
        sDesempate: `SSC.idServicioExterno ASC`,
        bPorPalabras: false,
        iDefault: 10
    }, { iStatusVacio: 2, iStatusError: 3 });

};

// ══════════════════════════════════════════════════════════════
// METAL DE TALLER (analisis/044-metal-de-taller-sucursal-y-tecnico.md)
//
// - El metal del CLIENTE entra a la SUCURSAL, en fino, en cuanto el folio
//   es taller o rápida (`METAL_CLIENTE`, cliente -> sucursal). Corregir o
//   quitar un renglón saca lo anterior completo (`REVERSA_CLIENTE`,
//   sucursal -> cliente) y mete lo nuevo: nunca la diferencia.
// - El folio ya NO le da metal al técnico: asignar no mueve nada y "Poner
//   metal" solo guarda el renglón. El técnico recibe metal por traspaso
//   manual en Inventario de Metal.
// - Lo que el técnico entrega en la pieza se captura en
//   `taller_metal_final` y se le descuenta al aceptar el encargado (o al
//   entregarse la rápida) con `entregarMetalFinalByTaller`.
// ══════════════════════════════════════════════════════════════

// Folio y dueños del metal. `bFolioReal`: ya es taller o rápida — ni
// borrador, ni cotización, ni cancelado —, que es cuando su metal del
// cliente vive en el inventario de la sucursal.
const _fn_metalClienteContext = async (idTaller, transaction) => {
    const [row] = await dbConnection.query(
        `SELECT T.idTaller, T.idSale, T.idSucursal, T.idCustomer, T.idTallerStatus,
                IFNULL( T.bInterno, 0) AS bInterno
         FROM taller AS T WHERE T.idTaller = :idTaller LIMIT 1`,
        { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    if (!row) {
        return null;
    }

    const iEstatus = Number(row.idTallerStatus);

    row.bFolioReal = Number(row.bInterno) !== 1
        && iEstatus !== EST_TALLER.COTIZACION
        && iEstatus !== EST_TALLER.CANCELADO;

    return row;
};

// "5 g de 14K" / "20 g de plata ley 925": el kilataje o la ley original
// vive en la referencia del movimiento, porque el saldo de la sucursal
// solo guarda fino.
const _fn_descMetal = (tipo, gramos, kilates) =>
    `${ Number(gramos) } g de ${ tipo === 'plata' ? `plata ley ${ Number(kilates) }` : `${ Number(kilates) }K` }`;

// Metal del cliente que el folio tiene VIGENTE en la sucursal, por
// producto y en centésimas de gramo: lo que entró menos lo que ya salió.
// Solo la vuelta actual (analisis/034).
const _fn_metalClienteVigente = async (idTaller, transaction) => {
    const rows = await dbConnection.query(
        `SELECT MT.idProduct,
                ROUND( SUM( CASE WHEN MT.tipoDestino = 'SUCURSAL' THEN MT.gramos ELSE -MT.gramos END ) * 100 ) AS iCentesimas
         FROM metal_inventario_track AS MT
         WHERE MT.idTaller = :idTaller
           AND MT.tipoMovimiento IN ('METAL_CLIENTE', 'REVERSA_CLIENTE')
           AND ${ sqlDeVueltaActual('MT') }
         GROUP BY MT.idProduct`,
        { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    const oVigente = new Map();

    for (const r of rows) {
        oVigente.set(String(r.idProduct), Number(r.iCentesimas) || 0);
    }

    return oVigente;
};

// Entrada de UN renglón de metal del cliente a la sucursal.
const _fn_entrarMetalCliente = async (ctx, oRenglon, oGetDateNow, idUserLogON, transaction) => {

    const idProduct = await _fn_resolveMetalProduct(oRenglon.tipo, oRenglon.kilates, transaction);

    if (!idProduct) {
        return { bOK: false, message: 'No existe el producto de metal para ese kilataje/ley (ejecutar insert_productos_metal.sql).' };
    }

    await _fn_metalInventarioApply(oGetDateNow, 'METAL_CLIENTE',
        'CLIENTE', ctx.idCustomer, 'SUCURSAL', ctx.idSucursal,
        idProduct, oRenglon.gramos, ctx.idTaller, ctx.idSale,
        `${ ctx.idSale }: ${ _fn_descMetal(oRenglon.tipo, oRenglon.gramos, oRenglon.kilates) } del cliente`,
        idUserLogON, transaction);

    return { bOK: true, message: '' };
};

// Salida de UN renglón (corrección o baja): el renglón completo, nunca
// la diferencia. No se frena por el saldo de la sucursal: si ya le dio
// ese oro a un técnico queda en negativo y se resuelve en Inventario de
// Metal. Solo saca lo que el folio tiene vigente de ese metal: un renglón
// que nunca entró (folio anterior a esta regla) no genera salida.
const _fn_sacarMetalCliente = async (ctx, oRenglon, sMotivo, oGetDateNow, idUserLogON, transaction) => {

    const idProduct = await _fn_resolveMetalProduct(oRenglon.tipo, oRenglon.kilates, transaction);

    if (!idProduct) {
        return;
    }

    const oVigente = await _fn_metalClienteVigente(ctx.idTaller, transaction);
    const iRenglon = Math.round(parseFloat(oRenglon.gramos) * 100);

    if (!(iRenglon > 0) || (oVigente.get(String(idProduct)) || 0) < iRenglon) {
        return;
    }

    await _fn_metalInventarioApply(oGetDateNow, 'REVERSA_CLIENTE',
        'SUCURSAL', ctx.idSucursal, 'CLIENTE', ctx.idCustomer,
        idProduct, oRenglon.gramos, ctx.idTaller, ctx.idSale,
        `${ ctx.idSale }: ${ sMotivo }, salen ${ _fn_descMetal(oRenglon.tipo, oRenglon.gramos, oRenglon.kilates) } del cliente`,
        idUserLogON, transaction);
};

// El folio se vuelve taller o rápida: todo su metal del cliente entra a
// la sucursal. Idempotente: si el folio ya tiene metal del cliente
// vigente en esta vuelta no hace nada, y en borrador o cotización
// tampoco. No hace COMMIT ni ROLLBACK: eso lo decide quien llama.
// Devuelve { bOK, message, iMovimientos }.
const _fn_aplicarMetalClienteTaller = async (idTaller, oGetDateNow, idUserLogON, transaction) => {

    const ctx = await _fn_metalClienteContext(idTaller, transaction);

    if (!ctx || !ctx.bFolioReal) {
        return { bOK: true, message: '', iMovimientos: 0 };
    }

    const oVigente = await _fn_metalClienteVigente(idTaller, transaction);

    if ([ ...oVigente.values() ].some(i => i > 0)) {
        return { bOK: true, message: '', iMovimientos: 0 };
    }

    const aRenglones = await dbConnection.query(
        `SELECT MC.tipo, MC.gramos, MC.kilates
         FROM taller_metal_cliente AS MC
         WHERE MC.idTaller = :idTaller AND ${ sqlDeVueltaActual('MC') }
         ORDER BY MC.idMetalCliente`,
        { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    let iMovimientos = 0;

    for (const oRenglon of aRenglones) {

        if (!(parseFloat(oRenglon.gramos) > 0)) {
            continue;
        }

        const oEntrada = await _fn_entrarMetalCliente(ctx, oRenglon, oGetDateNow, idUserLogON, transaction);

        if (!oEntrada.bOK) {
            return { bOK: false, message: oEntrada.message, iMovimientos };
        }

        iMovimientos++;
    }

    return { bOK: true, message: '', iMovimientos };
};

// Fino que el folio necesita por "Poner metal" (metal de la empresa, de
// la vuelta actual) contra el fino de su sucursal. Solo informa: asignar
// ya no mueve metal ni se bloquea por esto.
const _fn_getFinoPonerMetal = async (idTaller, transaction) => {

    const [oTaller] = await dbConnection.query(
        `SELECT idTaller, idSucursal, idTallerStatus FROM taller WHERE idTaller = :idTaller LIMIT 1`,
        { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    if (!oTaller) {
        return null;
    }

    const [oNecesario] = await dbConnection.query(
        `SELECT
            IFNULL( SUM( CASE WHEN MA.tipo = 'plata' THEN 0 ELSE ROUND( MA.gramos * MA.kilates / 24, 2 ) END ), 0 ) AS finoOro,
            IFNULL( SUM( CASE WHEN MA.tipo = 'plata' THEN ROUND( MA.gramos * MA.kilates / 1000, 2 ) ELSE 0 END ), 0 ) AS finoPlata
         FROM taller_metal_agranel AS MA
         WHERE MA.idTaller = :idTaller AND ${ sqlDeVueltaActual('MA') }`,
        { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    const fn_r2 = (n) => Math.round(( parseFloat(n) || 0 ) * 100) / 100;

    const fn_metal = async (tipo, nNecesario) => {
        const necesario = fn_r2(nNecesario);
        const disponible = fn_r2(await _fn_getSaldoFinoSucursal(tipo, oTaller.idSucursal, transaction));
        const faltante = necesario > disponible ? fn_r2(necesario - disponible) : 0;
        return { necesario, disponible, faltante };
    };

    const oro = await fn_metal('oro', oNecesario.finoOro);
    const plata = await fn_metal('plata', oNecesario.finoPlata);

    const aFaltas = [];

    if (oro.faltante > 0) {
        aFaltas.push(`Oro fino: el folio necesita ${ oro.necesario } g y la sucursal tiene ${ oro.disponible } g (faltan ${ oro.faltante } g).`);
    }
    if (plata.faltante > 0) {
        aFaltas.push(`Plata fina: el folio necesita ${ plata.necesario } g y la sucursal tiene ${ plata.disponible } g (faltan ${ plata.faltante } g).`);
    }

    return {
        idTaller: oTaller.idTaller,
        idSucursal: oTaller.idSucursal,
        bAlcanza: aFaltas.length === 0,
        oro,
        plata,
        mensaje: aFaltas.join(' ')
    };
};

const _fn_resolveMetalProduct = async (tipo, kilates, transaction) => {
    const [p] = await dbConnection.query(
        `SELECT idProduct FROM products WHERE barCode = CONCAT( 'METAL-', UPPER(:tipo), '-', CAST(:kilates AS UNSIGNED) ) LIMIT 1`,
        { replacements: { tipo, kilates }, type: dbConnection.QueryTypes.SELECT, transaction }
    );
    return p ? p.idProduct : null;
};

const _fn_getSaldoFinoSucursal = async (tipo, idSucursal, transaction) => {
    const finoBarCode = tipo === 'plata' ? 'METAL-PLATA-1000' : 'METAL-ORO-24';
    const [s] = await dbConnection.query(`
        SELECT MI.gramos FROM metal_inventario AS MI
        INNER JOIN products AS P ON P.idProduct = MI.idProduct AND P.barCode = :finoBarCode
        WHERE MI.tipoPropietario = 'SUCURSAL' AND MI.idPropietario = :idSucursal LIMIT 1`,
        { replacements: { finoBarCode, idSucursal }, type: dbConnection.QueryTypes.SELECT, transaction }
    );
    return s ? parseFloat(s.gramos) : 0;
};

const _fn_metalInventarioApply = async (oGetDateNow, tipoMovimiento, tipoOrigen, idOrigen, tipoDestino, idDestino, idProduct, gramos, idTaller, idSale, referencia, idUserLogON, transaction) => {
    // Misma regla que valida metalInventario_apply: al inventario de metal
    // solo entra producto de metal. Se revisa antes de llamar al SP para
    // fallar con un mensaje claro sin depender del error de la BD.
    const [oProducto] = await dbConnection.query(
        `SELECT barCode FROM products WHERE idProduct = :idProduct LIMIT 1`,
        { replacements: { idProduct }, type: dbConnection.QueryTypes.SELECT, transaction }
    );
    const sBarCode = oProducto ? String(oProducto.barCode || '') : '';
    if (!sBarCode.startsWith('METAL-ORO-') && !sBarCode.startsWith('METAL-PLATA-')) {
        throw new Error(`El producto ${ idProduct } no es de metal: no se puede mover al inventario de metal.`);
    }

    await dbConnection.query(
        `CALL metalInventario_apply(:oGetDateNow, :tipoMovimiento, :tipoOrigen, :idOrigen, :tipoDestino, :idDestino, :idProduct, :gramos, :idTaller, :idSale, :referencia, :idUserLogON)`,
        { replacements: { oGetDateNow, tipoMovimiento, tipoOrigen, idOrigen, tipoDestino, idDestino, idProduct, gramos, idTaller, idSale, referencia, idUserLogON }, type: dbConnection.QueryTypes.RAW, transaction }
    );
};

// Advertencia de "Poner metal" (analisis/044): solo lectura. Dice si a la
// sucursal del folio le alcanza el fino para lo que va a poner y cuánto
// le falta. No bloquea nada: quien asigna decide si sigue.
const getTallerAlertaMetalSucursal = async(req, res = response) => {

    const { idTaller = 0 } = req.body;

    try {

        const oAlerta = await _fn_getFinoPonerMetal(Number(idTaller) || 0);

        if (!oAlerta) {
            return res.json({ status: 1, message: 'No se encontró el taller.' });
        }

        res.json({
            status: 0,
            message: 'Ejecutado correctamente.',
            data: oAlerta
        });

    } catch (error) {
        res.json({
            status: 2,
            message: 'Sucedió un error inesperado',
            data: error.message
        });
    }
};

const addMetalAgranel = async(req, res) => {

    var {
        idTaller,
        idSale,
        metalAgranel,
        idUserLogON,
        idSucursalLogON
    } = req.body;
    console.log(req.body)

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    const transaction = await dbConnection.transaction();

    try {

        // Ahora insertar el metal agranel como detalle de la venta
        if ( ( idSale.length > 0 || idSale > 0 ) && idTaller > 0) {

            var idMetalAgranel = metalAgranel.idMetalAgranel || 0;
            var tipo = metalAgranel.tipo || 'oro';
            var gramos = metalAgranel.gramos || 0;
            var kilates = metalAgranel.kilates || 8;
            var valorMetal = Math.round(( Number(metalAgranel.valorMetal) || 0 ) * 100) / 100;

            if (await fn_esDeVueltaAnterior('taller_metal_agranel', idMetalAgranel, transaction)) {
                await transaction.rollback();
                return res.json({ status: 1, message: MSG_VUELTA_ANTERIOR });
            }

            // El costo del metal NO se recibe del navegador (analisis/023):
            // sale de la cotizacion del dia del kilataje o ley, aqui.
            const [oCotizacion] = await dbConnection.query(
                `SELECT fxRateCost FROM fxrate
                 WHERE active = 1 AND referencia IN (:refOro, :refPlata)
                 ORDER BY createDate DESC LIMIT 1`,
                {
                    replacements: { refOro: `${ kilates } Kilates`, refPlata: `${ kilates } Ley` },
                    type: dbConnection.QueryTypes.SELECT,
                    transaction
                }
            );

            if (!oCotizacion) {
                await transaction.rollback();
                return res.json({ status: 1, message: `No hay cotizacion del dia para ${ tipo === 'plata' ? 'la ley' : 'el kilataje' } ${ kilates }. Capturela en Tipos de cambio.` });
            }

            var costoMetal = Math.round(( Number(gramos) || 0 ) * ( parseFloat(oCotizacion.fxRateCost) || 0 ) * 100) / 100;

            // Trabajo interno (analisis/052): no se vende, el valor es el
            // costo y no aplica el piso de venta.
            const bTrabajoInterno = await _fn_esTrabajoInterno(idTaller, transaction);

            if (bTrabajoInterno) {
                valorMetal = costoMetal;
            }

            // Mismo piso que el punto de venta: no se puede vender abajo
            // del costo + 30%.
            const nPisoMetal = Math.round(costoMetal * 1.3 * 100) / 100;

            if (!bTrabajoInterno && valorMetal + 0.01 < nPisoMetal) {
                await transaction.rollback();
                return res.json({ status: 1, message: `El valor del metal no puede ser menor al costo + 30% ($${ nPisoMetal.toFixed(2) }).` });
            }

            // "Poner metal" es lo que se le cobra al cliente: ya no mueve
            // inventario de metal (analisis/044). Solo se guarda el renglón.
            var OSQL_InsertMetalAgranel = await dbConnection.query(`call insertUpdateTallerMetalAgranel(
                ${ idMetalAgranel }
                , '${ oGetDateNow }'
                , ${ idTaller }
                , '${ idSale }'
                , '${ tipo }'
                , ${ gramos }
                , ${ kilates }
                , ${ valorMetal }
                , ${ costoMetal }
                , ${ idUserLogON }
            )`, { transaction });

            if (OSQL_InsertMetalAgranel[0].out_id > 0) {

                await transaction.commit();
                await _fn_recalcularTotalSaleTaller(idSale, idTaller);
                res.json({ status: 0, message: OSQL_InsertMetalAgranel[0].message });
            } else {
                await transaction.rollback();
                res.json({ status: 1, message: OSQL_InsertMetalAgranel[0].message });
            }
        }
        else {
            await transaction.rollback();
            res.json({ status: 1, message: 'Folio inválido.' });
        }

    } catch (error) {
        await transaction.rollback();
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

const deleteMetalAgranel = async(req, res = response) => {

    const {
        idMetalAgranel,
        idUserLogON,
        idSucursalLogON
    } = req.body;

    const transaction = await dbConnection.transaction();

    try {

        const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

        if (await fn_esDeVueltaAnterior('taller_metal_agranel', idMetalAgranel, transaction)) {
            await transaction.rollback();
            return res.json({ status: 1, message: MSG_VUELTA_ANTERIOR });
        }

        const oMetalInfo = await dbConnection.query(
            `SELECT idTaller, idSale, tipo, gramos, kilates FROM taller_metal_agranel WHERE idMetalAgranel = :idMetalAgranel LIMIT 1`,
            { replacements: { idMetalAgranel }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        // Quitar "Poner metal" tampoco mueve inventario (analisis/044).
        var OSQL = await dbConnection.query(`call deleteMetalAgranel(
            ${ idMetalAgranel }
            , '${ oGetDateNow }'
            , ${ idUserLogON }
        )`, { transaction });

        if (OSQL[0].out_id > 0) {
            await transaction.commit();
        } else {
            await transaction.rollback();
        }

        if (OSQL[0].out_id > 0 && oMetalInfo.length > 0) {
            await _fn_recalcularTotalSaleTaller(oMetalInfo[0].idSale, oMetalInfo[0].idTaller);
        }

        res.json({
            status: OSQL[0].out_id > 0 ? 0 : 1,
            message: OSQL[0].message
        });

    } catch (error) {
        await transaction.rollback();
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

const getTallerMetalesAgranel = async(req, res = response) => {

    const {
        idTaller
    } = req.body;
  
    try{
        var oMetalesAgranel = await dbConnection.query(`call getTallerMetalesAgranel( '${ idTaller }' )`)

        // Solo la vuelta actual (analisis/034)
        oMetalesAgranel = await _fn_filtrarPorVuelta( oMetalesAgranel, 'taller_metal_agranel', 'idMetalAgranel', idTaller, await fn_getVentanaVuelta( idTaller ) );
        
        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: {
                metalesAgranelDetail: oMetalesAgranel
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

// ── METAL ENTREGADO POR EL TÉCNICO (analisis/044) ──────────────────────
// Lo que cada técnico entregó en la pieza. Vive en `taller_metal_final`
// (costo y precio en 0: lo que se cobra por metal está en "Poner metal")
// y se le descuenta al aceptar el encargado, o al entregarse la rápida.

// ¿Se puede capturar ahora? Con el folio en Encargado de taller (quién
// puede ya lo revisó `validarTallerEditable`: el encargado o quien traiga
// la autorización) o, en una rápida, en Pedido: ahí no hay encargado.
const _fn_puedeCapturarMetalEntregado = (oTaller) => {

    const iEstatus = Number(oTaller.idTallerStatus);

    if (Number(oTaller.bInterno) === 1) {
        return false;
    }

    return iEstatus === EST_TALLER.ENCARGADO
        || ( Number(oTaller.bRapida) === 1 && iEstatus === EST_TALLER.PEDIDO );
};

const MSG_METAL_ENTREGADO_ESTATUS = 'El metal entregado por el técnico se captura con el folio en Encargado de taller (en una orden rápida, en Pedido).';

// Una rápida ya pagada que no se entregó porque a un técnico no le
// alcanzaba el metal: al corregir la captura se vuelve a intentar.
const _fn_reintentarEntregaRapida = async (oTaller, idUserLogON) => {

    if (Number(oTaller.bRapida) !== 1) {
        return;
    }

    try {
        await _fn_entregarRapidaSiPagada(oTaller.idSale, idUserLogON);
    } catch (rapidaError) {
        console.log('No se pudo entregar la orden rápida al corregir su metal:', rapidaError.message);
    }
};

const addMetalFinal = async(req, res) => {

    var {
        idTaller,
        metalFinal,
        idUserLogON
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    const transaction = await dbConnection.transaction();

    try {

        const oMetal = metalFinal || {};
        const idMetalFinal = Number(oMetal.idMetalFinal) || 0;
        const idUserTecnico = Number(oMetal.idUserTecnico) || 0;
        const tipo = String(oMetal.tipo || 'oro').toLowerCase() === 'plata' ? 'plata' : 'oro';
        // Gramos con 1 decimal, como el metal del cliente.
        const gramos = Math.round(( parseFloat(oMetal.gramos) || 0 ) * 10) / 10;
        const kilates = Number(oMetal.kilates) || 0;

        const [oTaller] = await dbConnection.query(
            `SELECT idTaller, idSale, idTallerStatus, IFNULL( bRapida, 0) AS bRapida, IFNULL( bInterno, 0) AS bInterno
             FROM taller WHERE idTaller = :idTaller LIMIT 1 FOR UPDATE`,
            { replacements: { idTaller: Number(idTaller) || 0 }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!oTaller) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'Folio inválido.' });
        }

        if (!_fn_puedeCapturarMetalEntregado(oTaller)) {
            await transaction.rollback();
            return res.json({ status: 1, message: MSG_METAL_ENTREGADO_ESTATUS });
        }

        if (idMetalFinal > 0) {

            if (await fn_esDeVueltaAnterior('taller_metal_final', idMetalFinal, transaction)) {
                await transaction.rollback();
                return res.json({ status: 1, message: MSG_VUELTA_ANTERIOR });
            }

            const [oActual] = await dbConnection.query(
                `SELECT idMetalFinal FROM taller_metal_final WHERE idMetalFinal = :idMetalFinal AND idTaller = :idTaller LIMIT 1`,
                { replacements: { idMetalFinal, idTaller: oTaller.idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
            );

            if (!oActual) {
                await transaction.rollback();
                return res.json({ status: 1, message: 'El renglón de metal entregado no es de este folio.' });
            }
        }

        if (!(gramos > 0)) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'Los gramos deben ser mayores a 0.' });
        }

        // Sin mano de obra en el folio (de esta vuelta, analisis/034) no
        // hay a quién descontarle: primero se le agrega su mano de obra.
        const [oManoObra] = await dbConnection.query(
            `SELECT 1 AS ok FROM taller_mano_obra AS MO
             WHERE MO.idTaller = :idTaller AND MO.idUserTecnico = :idUserTecnico AND ${ sqlDeVueltaActual('MO') }
             LIMIT 1`,
            { replacements: { idTaller: oTaller.idTaller, idUserTecnico }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!oManoObra) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'Ese técnico no tiene mano de obra en el folio: primero agrégale su mano de obra.' });
        }

        if (!(await _fn_resolveMetalProduct(tipo, kilates, transaction))) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'No existe el producto de metal para ese kilataje/ley (ejecutar insert_productos_metal.sql).' });
        }

        var OSQL = await dbConnection.query(
            `call insertUpdateTallerMetalFinal(:idMetalFinal, :oGetDateNow, :idTaller, :idSale, :idUserTecnico, :descripcion, :tipo, :gramos, :kilates, 0, 0, :idUserLogON)`,
            { replacements: {
                idMetalFinal,
                oGetDateNow,
                idTaller: oTaller.idTaller,
                idSale: oTaller.idSale,
                idUserTecnico,
                descripcion: String(oMetal.descripcion || '').substring(0, 1000),
                tipo,
                gramos,
                kilates,
                idUserLogON
            }, type: dbConnection.QueryTypes.RAW, transaction }
        );

        if (!(OSQL[0].out_id > 0)) {
            await transaction.rollback();
            return res.json({ status: 1, message: OSQL[0].message });
        }

        await transaction.commit();

        await _fn_reintentarEntregaRapida(oTaller, idUserLogON);

        res.json({
            status: 0,
            message: idMetalFinal > 0 ? 'Metal entregado actualizado con éxito.' : 'Metal entregado agregado con éxito.'
        });

    } catch (error) {
        if (!transaction.finished) {
            await transaction.rollback();
        }
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

const deleteMetalFinal = async(req, res = response) => {

    const {
        idMetalFinal,
        idUserLogON
    } = req.body;

    const transaction = await dbConnection.transaction();

    try {

        const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

        if (await fn_esDeVueltaAnterior('taller_metal_final', idMetalFinal, transaction)) {
            await transaction.rollback();
            return res.json({ status: 1, message: MSG_VUELTA_ANTERIOR });
        }

        const [oTaller] = await dbConnection.query(
            `SELECT T.idTaller, T.idSale, T.idTallerStatus, IFNULL( T.bRapida, 0) AS bRapida, IFNULL( T.bInterno, 0) AS bInterno
             FROM taller_metal_final AS MF
             INNER JOIN taller AS T ON T.idTaller = MF.idTaller
             WHERE MF.idMetalFinal = :idMetalFinal LIMIT 1 FOR UPDATE`,
            { replacements: { idMetalFinal }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!oTaller) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'No se encontró el renglón de metal entregado.' });
        }

        if (!_fn_puedeCapturarMetalEntregado(oTaller)) {
            await transaction.rollback();
            return res.json({ status: 1, message: MSG_METAL_ENTREGADO_ESTATUS });
        }

        var OSQL = await dbConnection.query(
            `call deleteMetalFinal(:idMetalFinal, :oGetDateNow, :idUserLogON)`,
            { replacements: { idMetalFinal, oGetDateNow, idUserLogON }, type: dbConnection.QueryTypes.RAW, transaction }
        );

        if (!(OSQL[0].out_id > 0)) {
            await transaction.rollback();
            return res.json({ status: 1, message: OSQL[0].message });
        }

        await transaction.commit();

        await _fn_reintentarEntregaRapida(oTaller, idUserLogON);

        res.json({ status: 0, message: OSQL[0].message });

    } catch (error) {
        if (!transaction.finished) {
            await transaction.rollback();
        }
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

// Renglones de metal entregado de la vuelta actual, cada uno con el saldo
// de su técnico en ese kilataje/ley, más los saldos de metal de todos los
// técnicos con mano de obra en el folio (para verlos antes de capturar).
const getTallerMetalesFinal = async(req, res = response) => {

    const {
        idTaller
    } = req.body;

    try{
        var oMetalesFinal = await dbConnection.query(
            `call getTallerMetalesFinal(:idTaller)`,
            { replacements: { idTaller }, type: dbConnection.QueryTypes.RAW }
        );

        // Solo la vuelta actual (analisis/034)
        oMetalesFinal = await _fn_filtrarPorVuelta( oMetalesFinal, 'taller_metal_final', 'idMetalFinal', idTaller, await fn_getVentanaVuelta( idTaller ) );

        const aSaldos = await dbConnection.query(
            `SELECT MI.idPropietario AS idUserTecnico,
                    CASE WHEN P.barCode LIKE 'METAL-ORO-%' THEN 'oro' ELSE 'plata' END AS tipo,
                    CAST( SUBSTRING_INDEX( P.barCode, '-', -1 ) AS DECIMAL(18,2) ) AS kilates,
                    P.name AS productName,
                    MI.gramos
             FROM metal_inventario AS MI
             INNER JOIN products AS P ON P.idProduct = MI.idProduct
             WHERE MI.tipoPropietario = 'TECNICO'
               AND MI.idPropietario IN (
                    SELECT MO.idUserTecnico FROM taller_mano_obra AS MO
                    WHERE MO.idTaller = :idTaller AND ${ sqlDeVueltaActual('MO') }
                    UNION
                    SELECT MF.idUserTecnico FROM taller_metal_final AS MF
                    WHERE MF.idTaller = :idTaller AND ${ sqlDeVueltaActual('MF') } )
             ORDER BY MI.idPropietario, tipo, kilates DESC`,
            { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT }
        );

        const oSaldos = new Map();

        for (const s of aSaldos) {
            oSaldos.set(`${ s.idUserTecnico }|${ s.tipo }|${ Number(s.kilates) }`, Math.round(( parseFloat(s.gramos) || 0 ) * 100) / 100);
        }

        oMetalesFinal = ( oMetalesFinal || [] ).map(m => ({
            ...m,
            saldoTecnico: oSaldos.get(`${ m.idUserTecnico }|${ m.tipo }|${ Number(m.kilates) }`) || 0
        }));

        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: {
                metalesFinalDetail: oMetalesFinal,
                saldosTecnicos: aSaldos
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

const addMetalCliente = async(req, res) => {

    var {
        idTaller,
        idSale,
        metalCliente,
        idUserLogON,
        idSucursalLogON
    } = req.body;
    console.log(req.body)

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    var bOK = false;

    const transaction = await dbConnection.transaction();

    try {

        // Ahora insertar el metal cliente como detalle de la venta
        if ( ( idSale.length > 0 || idSale > 0 ) && idTaller > 0) {

            var idMetalCliente = metalCliente.idMetalCliente || 0;
            var tipo = metalCliente.tipo || 'oro';
            var gramos = metalCliente.gramos || 0;
            var kilates = metalCliente.kilates || 8;
            var valorMetal = metalCliente.valorMetal || 0;
            var costoMetal = metalCliente.costoMetal || 0;

            if (await fn_esDeVueltaAnterior('taller_metal_cliente', idMetalCliente, transaction)) {
                await transaction.rollback();
                return res.json({ status: 1, message: MSG_VUELTA_ANTERIOR });
            }

            // En borrador o cotización no se mueve nada. Ya como taller o
            // rápida el metal del cliente vive en la sucursal
            // (analisis/044): corregir un renglón saca lo anterior
            // completo y mete lo nuevo, nunca la diferencia.
            const ctx = await _fn_metalClienteContext(idTaller, transaction);
            const bMueveMetal = !!ctx && ctx.bFolioReal;

            if (bMueveMetal && idMetalCliente > 0) {
                const [oldRow] = await dbConnection.query(
                    `SELECT tipo, gramos, kilates FROM taller_metal_cliente
                     WHERE idMetalCliente = :idMetalCliente AND idTaller = :idTaller LIMIT 1`,
                    { replacements: { idMetalCliente, idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
                );
                if (oldRow) {
                    await _fn_sacarMetalCliente(ctx, oldRow, 'corrección', oGetDateNow, idUserLogON, transaction);
                }
            }

            var OSQL_InsertMetalCliente = await dbConnection.query(`call insertUpdateTallerMetalCliente(
                ${ idMetalCliente }
                , '${ oGetDateNow }'
                , ${ idTaller }
                , '${ idSale }'
                , '${ tipo }'
                , ${ gramos }
                , ${ kilates }
                , ${ valorMetal }
                , ${ costoMetal }
                , ${ idUserLogON }
            )`, { transaction });

            if (OSQL_InsertMetalCliente[0].out_id > 0) {
                bOK = true;
            } else {
                bOK = false;
            }

            if (bOK && bMueveMetal && parseFloat(gramos) > 0) {
                const oEntrada = await _fn_entrarMetalCliente(ctx, { tipo, gramos, kilates }, oGetDateNow, idUserLogON, transaction);
                if (!oEntrada.bOK) {
                    await transaction.rollback();
                    return res.json({ status: 1, message: oEntrada.message });
                }
            }

            if (bOK) {
                await transaction.commit();
                res.json({
                    status: 0,
                    message: "Activo Cliente agregado con éxito.",
                    data: {
                        idSale: idSale,
                        idTaller: idTaller
                    }
                });
            } else {
                await transaction.rollback();
                res.json({
                    status: 1,
                    message: "No se registró el activo cliente."
                });
            }
        }
        else {
            await transaction.rollback();
            res.json({ status: 1, message: 'Folio inválido.' });
        }

    } catch (error) {
        await transaction.rollback();
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

const deleteMetalCliente = async(req, res = response) => {

    const {
        idMetalCliente,
        idUserLogON,
        idSucursalLogON
    } = req.body;

    // Todo en una transacción: la salida del metal de la sucursal, las
    // fotos y el renglón pasan juntos o no pasa ninguno. Los archivos se
    // borran del disco hasta después del COMMIT.
    const transaction = await dbConnection.transaction();

    try {

        // Antes de borrar fotos: lo de una vuelta anterior no se toca.
        if (await fn_esDeVueltaAnterior('taller_metal_cliente', idMetalCliente, transaction)) {
            await transaction.rollback();
            return res.json({ status: 1, message: MSG_VUELTA_ANTERIOR });
        }

        const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

        const oImagesCliente = await dbConnection.query(
            `call getMetalClienteImgs(:idMetalCliente)`,
            { replacements: { idMetalCliente }, type: dbConnection.QueryTypes.RAW, transaction }
        );

        const oMetalInfo = await dbConnection.query(
            `SELECT idTaller, idSale, tipo, gramos, kilates FROM taller_metal_cliente WHERE idMetalCliente = :idMetalCliente LIMIT 1`,
            { replacements: { idMetalCliente }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        // Folio que ya es taller o rápida: el metal sale de la sucursal
        // de regreso al cliente (analisis/044). Quitar el renglón deja
        // solo esa línea negativa, y no se frena por saldo.
        if (oMetalInfo.length > 0) {
            const ctx = await _fn_metalClienteContext(oMetalInfo[0].idTaller, transaction);
            if (ctx && ctx.bFolioReal) {
                await _fn_sacarMetalCliente(ctx, oMetalInfo[0], 'se quitó el renglón', oGetDateNow, idUserLogON, transaction);
            }
        }

        if (oImagesCliente && oImagesCliente.length > 0) {
            for (const img of oImagesCliente) {
                await dbConnection.query(
                    `call deleteMetalClienteImg(:keyX)`,
                    { replacements: { keyX: img.keyX }, type: dbConnection.QueryTypes.RAW, transaction }
                );
            }
        }

        var OSQL = await dbConnection.query(
            `call deleteMetalCliente(:idMetalCliente, :oGetDateNow, :idUserLogON)`,
            { replacements: { idMetalCliente, oGetDateNow, idUserLogON }, type: dbConnection.QueryTypes.RAW, transaction }
        );

        if (!(OSQL[0].out_id > 0)) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'No se pudo eliminar el activo cliente' });
        }

        await transaction.commit();

        if (oImagesCliente && oImagesCliente.length > 0) {
            oImagesCliente.forEach((img) => {
                try {
                    const filePath = path.join(__dirname, '../uploads/taller/metales', img.nombreImgNew);
                    if (fs.existsSync(filePath)) {
                        fs.unlinkSync(filePath);
                    }
                } catch (archivoError) {
                    console.error('No se pudo borrar la foto del metal del cliente:', archivoError.message);
                }
            });
        }

        res.json({
            status: 0,
            message: 'Activo Cliente y sus imágenes eliminados con éxito'
        });

    } catch (error) {
        if (!transaction.finished) {
            await transaction.rollback();
        }
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

const getTallerMetalesCliente = async(req, res = response) => {

    const {
        idTaller
    } = req.body;
  
    try{
        var oMetalesCliente = await dbConnection.query(`call getTallerMetalesCliente( '${ idTaller }' )`)

        // Solo la vuelta actual (analisis/034)
        oMetalesCliente = await _fn_filtrarPorVuelta( oMetalesCliente, 'taller_metal_cliente', 'idMetalCliente', idTaller, await fn_getVentanaVuelta( idTaller ) );
        
        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: {
                metalesClienteDetail: oMetalesCliente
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

const uploadMetalClienteImage = async(req, res = response) => {

    const {
        idMetalCliente = 0,
        idTaller = 0,
        idUserLogON,
        idSucursalLogON
    } = req.body;

    try {

        if (!req.file) {
            return res.json({
                status: 2,
                message: "No se seleccionó archivo"
            });
        }

        // Validar que al menos uno esté presente
        if (idMetalCliente === 0 && idTaller === 0) {
            return res.json({
                status: 2,
                message: "Debe proporcionar idMetalCliente o idTaller"
            });
        }

        const nombreImagenOriginal = req.file.originalname;
        const nombreImagenNew = req.file.filename;
        
        // Determinar ruta según el tipo de imagen
        let urlImg = '';
        if (idMetalCliente > 0) {
            // Imagen de metal cliente
            urlImg = `/uploads/taller/metales/${nombreImagenNew}`;
        } else if (idTaller > 0) {
            // Imagen de header del taller
            urlImg = `/uploads/taller/header/${nombreImagenNew}`;
        }

        const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

        // Guardar registro en BD - adaptado para ambos casos
        const OSQL = await dbConnection.query(`
            INSERT INTO taller_metal_cliente_img 
            (idMetalCliente, idTaller, createDate, nombreImgOriginal, nombreImgNew, urlImg)
            VALUES (:idMetalCliente, :idTaller, :createDate, :nombreImgOriginal, :nombreImgNew, :urlImg)
        `, {
            replacements: {
                idMetalCliente: idMetalCliente > 0 ? idMetalCliente : 0,
                idTaller: idTaller > 0 ? idTaller : 0,
                createDate: oGetDateNow,
                nombreImgOriginal: nombreImagenOriginal,
                nombreImgNew: nombreImagenNew,
                urlImg: urlImg
            },
            type: dbConnection.QueryTypes.INSERT
        });

        // Obtener el ID insertado
        const lastIdResult = await dbConnection.query(`SELECT LAST_INSERT_ID() as lastId`);
        const newId = lastIdResult[0][0].lastId;

        if (newId && newId > 0) {
            res.json({
                status: 0,
                message: "Imagen subida con éxito",
                data: {
                    keyX: newId,
                    urlImg: urlImg,
                    nombreImgNew: nombreImagenNew
                }
            });
        } else {
            res.json({
                status: 1,
                message: "No se pudo guardar la imagen en la base de datos"
            });
        }

    } catch (error) {
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

const getMetalClienteImages = async(req, res = response) => {

    const {
        idMetalCliente = 0,
        idTaller = 0
    } = req.body;
  
    try{
        let query = '';
        let replacements = {};

        // Determinar qué imágenes recuperar
        if (idMetalCliente > 0) {
            // Imágenes del metal cliente
            query = `
                SELECT * FROM taller_metal_cliente_img
                WHERE idMetalCliente = :idMetalCliente AND idTaller = 0
                ORDER BY createDate DESC
            `;
            replacements = { idMetalCliente: idMetalCliente };
        } else if (idTaller > 0) {
            // Imágenes del header del taller
            query = `
                SELECT * FROM taller_metal_cliente_img
                WHERE idTaller = :idTaller AND idMetalCliente = 0
                ORDER BY createDate DESC
            `;
            replacements = { idTaller: idTaller };
        } else {
            return res.json({
                status: 2,
                message: "Debe proporcionar idMetalCliente o idTaller"
            });
        }

        const oImagesCliente = await dbConnection.query(query, {
            replacements: replacements,
            type: dbConnection.QueryTypes.SELECT
        });
        
        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: {
                imagesDetail: oImagesCliente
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

const deleteMetalClienteImage = async(req, res = response) => {

    const {
        keyX,
        idUserLogON,
        idSucursalLogON
    } = req.body;

    try {

        // Primero obtener info de la imagen para saber qué archivo eliminar
        const imgInfo = await dbConnection.query(`
            SELECT keyX, nombreImgNew, idMetalCliente, idTaller 
            FROM taller_metal_cliente_img
            WHERE keyX = :keyX
        `, {
            replacements: { keyX: keyX },
            type: dbConnection.QueryTypes.SELECT
        });

        if (!imgInfo || imgInfo.length === 0) {
            return res.json({
                status: 1,
                message: "La imagen no existe"
            });
        }

        const { nombreImgNew, idMetalCliente, idTaller } = imgInfo[0];

        // Determinar la ruta del archivo según el tipo
        let filePath = '';
        if (idMetalCliente > 0) {
            filePath = path.join(__dirname, '../uploads/taller/metales', nombreImgNew);
        } else if (idTaller > 0) {
            filePath = path.join(__dirname, '../uploads/taller/header', nombreImgNew);
        }

        // Eliminar archivo físico del servidor
        if (filePath && fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }

        // Eliminar registro de la base de datos
        await dbConnection.query(`
            DELETE FROM taller_metal_cliente_img
            WHERE keyX = :keyX
        `, {
            replacements: { keyX: keyX },
            type: dbConnection.QueryTypes.DELETE
        });

        res.json({
            status: 0,
            message: "Imagen eliminada con éxito"
        });

    } catch (error) {
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

// FUNCIONES DE MANO DE OBRA

// ¿El folio es una garantía? (tiene taller de origen, analisis/016)
const _fn_esGarantia = async (idTaller, transaction = null) => {

    const [oFolio] = await dbConnection.query(
        `SELECT idTallerOrigen FROM taller WHERE idTaller = :idTaller LIMIT 1`,
        { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    return !!( oFolio && oFolio.idTallerOrigen );
};

const addManoObraTaller = async(req, res) => {

    var {
        idTaller,
        idSale,
        manoObra,
        idUserLogON,
        idSucursalLogON
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');
    const transaction = await dbConnection.transaction();

    try {

        if ( ( idSale.length > 0 || idSale > 0 ) && idTaller > 0) {

            var idManoObra = manoObra.idManoObra || 0;
            var idTecnico = manoObra.idTecnico || 0;
            var precio = manoObra.precio || 0;

            // En una garantía la mano de obra no lleva importe
            // (analisis/067): se registra quién la trabaja, en $0.
            if (await _fn_esGarantia(idTaller, transaction)) {
                precio = 0;
            }

            if (await fn_esDeVueltaAnterior('taller_mano_obra', idManoObra, transaction)) {
                await transaction.rollback();
                return res.json({ status: 1, message: MSG_VUELTA_ANTERIOR });
            }

            if (idManoObra > 0) {
                // UPDATE: Primero guarda el registro actual en el log
                await dbConnection.query(`
                    INSERT INTO taller_mano_obra_log 
                    (idManoObra, createDate, idTaller, idSale, idUserTecnico, precio, idCreateUser, tipoLog, logDate, idCreateUserLog)
                    SELECT idManoObra, createDate, idTaller, idSale, idUserTecnico, precio, idCreateUser, 'UPDATE', :logDate, :idCreateUserLog
                    FROM taller_mano_obra
                    WHERE idManoObra = :idManoObra
                `, {
                    replacements: { 
                        idManoObra: idManoObra,
                        logDate: oGetDateNow,
                        idCreateUserLog: idUserLogON
                    },
                    type: dbConnection.QueryTypes.INSERT,
                    transaction: transaction
                });

                // UPDATE el registro
                const resultUpdate = await dbConnection.query(`
                    UPDATE taller_mano_obra 
                    SET idUserTecnico = :idTecnico, precio = :precio
                    WHERE idManoObra = :idManoObra
                `, {
                    replacements: { 
                        idTecnico: idTecnico,
                        precio: precio,
                        idManoObra: idManoObra
                    },
                    type: dbConnection.QueryTypes.UPDATE,
                    transaction: transaction
                });

                await transaction.commit();
                await _fn_recalcularTotalSaleTaller(idSale, idTaller);

                res.json({
                    status: 0,
                    message: "Mano de obra actualizada con éxito",
                    insertID: idManoObra
                });

            } else {
                // INSERT nuevo registro
                // Validar que el técnico no esté ya agregado en este taller
                // (en esta vuelta: en una garantía reabierta puede volver a
                // trabajarla el mismo técnico, analisis/034)
                const tecnicoExistente = await dbConnection.query(`
                    SELECT TMO.idManoObra FROM taller_mano_obra AS TMO
                    WHERE TMO.idTaller = :idTaller AND TMO.idUserTecnico = :idTecnico
                      AND ${ sqlDeVueltaActual('TMO') }
                    LIMIT 1
                `, {
                    replacements: { 
                        idTaller: idTaller,
                        idTecnico: idTecnico
                    },
                    type: dbConnection.QueryTypes.SELECT,
                    transaction: transaction
                });

                if (tecnicoExistente && tecnicoExistente.length > 0) {
                    await transaction.rollback();
                    res.json({
                        status: 1,
                        message: "Este técnico ya está agregado en el taller"
                    });
                    return;
                }

                // Insertar nuevo registro
                await dbConnection.query(`
                    INSERT INTO taller_mano_obra 
                    (createDate, idTaller, idSale, idUserTecnico, precio, idCreateUser)
                    VALUES (:createDate, :idTaller, :idSale, :idTecnico, :precio, :idCreateUser)
                `, {
                    replacements: { 
                        createDate: oGetDateNow,
                        idTaller: idTaller,
                        idSale: idSale,
                        idTecnico: idTecnico,
                        precio: precio,
                        idCreateUser: idUserLogON
                    },
                    type: dbConnection.QueryTypes.INSERT,
                    transaction: transaction
                });

                // Obtener el último ID insertado
                const lastIdResult = await dbConnection.query(`SELECT LAST_INSERT_ID() as lastId`, {
                    transaction: transaction
                });
                const newId = lastIdResult[0][0].lastId;

                // Validar que se obtuvo un ID válido
                if (!newId || newId <= 0) {
                    await transaction.rollback();
                    res.json({
                        status: 1,
                        message: "No se pudo obtener el ID del registro insertado"
                    });
                    return;
                }

                await transaction.commit();
                await _fn_recalcularTotalSaleTaller(idSale, idTaller);

                res.json({
                    status: 0,
                    message: "Mano de obra agregada con éxito",
                    insertID: newId
                });
            }
        } else {
            res.json({
                status: 1,
                message: "Parámetros inválidos"
            });
        }
    } catch (error) {
        await transaction.rollback();
        console.log(error)
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

const deleteManoObraTaller = async(req, res = response) => {

    const {
        idManoObra,
        idUserLogON,
        idSucursalLogON
    } = req.body;

    const transaction = await dbConnection.transaction();

    try {

        const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

        // Inicialmente, verificar que el registro existe
        const recordExists = await dbConnection.query(`
            SELECT idManoObra, idTaller, idSale FROM taller_mano_obra
            WHERE idManoObra = :idManoObra
            LIMIT 1
        `, {
            replacements: { idManoObra: idManoObra },
            type: dbConnection.QueryTypes.SELECT,
            transaction: transaction
        });

        if (!recordExists || recordExists.length === 0) {
            await transaction.rollback();
            res.json({
                status: 1,
                message: "El registro de mano de obra no existe"
            });
            return;
        }

        if (await fn_esDeVueltaAnterior('taller_mano_obra', idManoObra, transaction)) {
            await transaction.rollback();
            return res.json({ status: 1, message: MSG_VUELTA_ANTERIOR });
        }

        // Guarda el registro en el log con tipo 'DELETE'
        await dbConnection.query(`
            INSERT INTO taller_mano_obra_log 
            (idManoObra, createDate, idTaller, idSale, idUserTecnico, precio, idCreateUser, tipoLog, logDate, idCreateUserLog)
            SELECT idManoObra, createDate, idTaller, idSale, idUserTecnico, precio, idCreateUser, 'DELETE', :logDate, :idCreateUserLog
            FROM taller_mano_obra
            WHERE idManoObra = :idManoObra
        `, {
            replacements: { 
                idManoObra: idManoObra,
                logDate: oGetDateNow,
                idCreateUserLog: idUserLogON
            },
            type: dbConnection.QueryTypes.INSERT,
            transaction: transaction
        });

        // Elimina el registro
        await dbConnection.query(`
            DELETE FROM taller_mano_obra
            WHERE idManoObra = :idManoObra
        `, {
            replacements: { idManoObra: idManoObra },
            type: dbConnection.QueryTypes.DELETE,
            transaction: transaction
        });

        // Verifica que se eliminó correctamente
        const recordAfterDelete = await dbConnection.query(`
            SELECT idManoObra FROM taller_mano_obra
            WHERE idManoObra = :idManoObra
            LIMIT 1
        `, {
            replacements: { idManoObra: idManoObra },
            type: dbConnection.QueryTypes.SELECT,
            transaction: transaction
        });

        if (recordAfterDelete && recordAfterDelete.length > 0) {
            await transaction.rollback();
            res.json({
                status: 1,
                message: "No se pudo eliminar completamente la mano de obra"
            });
            return;
        }

        await transaction.commit();

        if (recordExists.length > 0) {
            await _fn_recalcularTotalSaleTaller(recordExists[0].idSale, recordExists[0].idTaller);
        }

        res.json({
            status: 0,
            message: "Mano de obra eliminada con éxito",
            out_id: idManoObra
        });

    } catch (error) {
        await transaction.rollback();
        console.log("Error en deleteManoObraTaller:", error);
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

const getTallerManoObra = async(req, res = response) => {

    const {
        idTaller
    } = req.body;
  
    try{
        const oManoObra = await dbConnection.query(`
            SELECT 
                tmo.idManoObra,
                tmo.createDate,
                tmo.idTaller,
                tmo.idSale,
                tmo.idUserTecnico,
                u.name as tecnicoDesc,
                u.userName,
                tmo.precio,
                tmo.idCreateUser
            FROM taller_mano_obra tmo
            LEFT JOIN users u ON tmo.idUserTecnico = u.idUser
            WHERE tmo.idTaller = :idTaller
              AND ${ sqlDeVueltaActual('tmo') }
            ORDER BY tmo.createDate DESC
        `, {
            replacements: { idTaller: idTaller },
            type: dbConnection.QueryTypes.SELECT
        });
        
        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: oManoObra
        });
    }catch(error){
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }
};

const updateManoObraPrecio = async(req, res) => {

    const {
        idTaller,
        manoObraPrecio,
        idUserLogON,
        idSucursalLogON
    } = req.body;

    try {
        if (idTaller <= 0) {
            res.json({
                status: 1,
                message: "ID de taller inválido"
            });
            return;
        }

        const oTallerSaleInfo = await dbConnection.query(
            `SELECT idSale FROM taller WHERE idTaller = :idTaller LIMIT 1`,
            { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT }
        );

        // Usar SQL directo para actualizar el campo manoObraPrecio en la tabla sale_taller
        const result = await dbConnection.query(`
            UPDATE taller 
            SET manoObraPrecio = :manoObraPrecio 
            WHERE idTaller = :idTaller
        `, {
            // Garantía: la mano de obra no lleva importe (analisis/067).
            replacements: { manoObraPrecio: ( await _fn_esGarantia(idTaller) ) ? 0 : ( manoObraPrecio || 0 ), idTaller: idTaller },
            type: dbConnection.QueryTypes.UPDATE
        });

        if (oTallerSaleInfo.length > 0) {
            await _fn_recalcularTotalSaleTaller(oTallerSaleInfo[0].idSale, idTaller);
        }

        // result retorna un array [undefined, rowsAffected]
        if (result && result[1] > 0) {
            res.json({
                status: 0,
                message: "Mano de obra actualizada correctamente"
            });
        } else {
            res.json({
                status: 0,
                message: "Mano de obra actualizada correctamente"
            });
        }
    } catch (error) {
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }
};

const getTallerByIDSeq = async(req, res = response) => {

    const { idTaller } = req.body;

    try {

        const oTaller = await dbConnection.query(`
            SELECT
                T.idTaller
                , T.idSale
                , T.createDate
                , DATE_FORMAT( DATE_SUB( T.createDate, INTERVAL IFNULL(@iHours, 0) HOUR ), '%d-%m-%Y %h:%i:%s %p') AS createDateString
                , DATE_FORMAT( T.createDate, '%d-%m-%Y') AS createDateDate
                , DATE_FORMAT( T.createDate, '%h:%i:%s %p') AS createDateHours
                , IFNULL( T.descripcion, '') AS descripcion
                , IFNULL( DATE_FORMAT( T.fechaIngreso, '%Y-%m-%d'), '') AS fechaIngreso
                , IFNULL( DATE_FORMAT( T.fechaPrometida, '%Y-%m-%d'), '') AS fechaPrometida
                , IFNULL( DATE_FORMAT( T.fechaEntrega, '%Y-%m-%d %h:%i:%s %p'), '') AS fechaEntrega
                , T.idCustomer
                , CONCAT( C.lastName, ' ', C.name, ' - ', C.tel, ' - ', C.address) AS customerDesc
                , T.idSucursal
                , SS.name AS sucursalDesc
                , T.idSeller_idUser
                , CONCAT( '#', U.idUser, ' - ', U.name) AS sellerDesc
                , T.active
                , T.idTallerStatus
                , IFNULL( T.manoObraPrecio, 0) AS manoObraPrecio
                , IFNULL( T.bRapida, 0) AS bRapida
                , ROUND( IFNULL( AAA.pagado, 0), 2) AS pagado
                , ROUND( IFNULL( T.precioTotal, 0) - IFNULL( AAA.pagado, 0), 2) AS pendingAmount
                , ROUND( IFNULL( T.precioTotal, 0), 2) AS saleTotal
                -- Utilidad guardada del folio (analisis/023): el Front solo
                -- la muestra a quien tiene el permiso de ver costos.
                , ROUND( IFNULL( T.utilidad, 0), 2) AS utilidad
                , ROUND( IFNULL( T.utilidadCobrada, 0), 2) AS utilidadCobrada
            FROM taller AS T
            INNER JOIN sucursales AS SS ON T.idSucursal = SS.idSucursal
            INNER JOIN users AS U ON T.idSeller_idUser = U.idUser
            INNER JOIN customers AS C ON T.idCustomer = C.idCustomer
            LEFT JOIN (
                SELECT
                    PP.idRelation
                    , ROUND( SUM( PP.pago), 2) AS pagado
                FROM payments AS PP
                WHERE PP.relationType IN ('V','A')
                AND PP.idRelation = ( SELECT idSale FROM taller WHERE idTaller = :idTaller )
                AND PP.active = 1
                GROUP BY PP.idRelation
            ) AS AAA ON AAA.idRelation = T.idSale
            WHERE T.idTaller = :idTaller
        `, {
            replacements: { idTaller },
            type: dbConnection.QueryTypes.SELECT
        });

        if (!oTaller || oTaller.length === 0) {
            return res.json({
                status: 1,
                message: "No se encontró el taller.",
                data: null
            });
        }

        const [oRefacciones, oServiciosExternos, oMetalesAgranel, oMetalesCliente, oMetalesFinal, oManoObra, oFirmaStatusArr] = await Promise.all([
            dbConnection.query(`call getTallerRefaccciones( '${ idTaller }' )`),
            dbConnection.query(`call getTallerServiciosExternos( '${ idTaller }' )`),
            dbConnection.query(`call getTallerMetalesAgranel( '${ idTaller }' )`),
            dbConnection.query(`call getTallerMetalesCliente( '${ idTaller }' )`),
            dbConnection.query(`call getTallerMetalesFinal( '${ idTaller }' )`),
            dbConnection.query(`
                SELECT
                    tmo.idManoObra,
                    tmo.createDate,
                    tmo.idTaller,
                    tmo.idSale,
                    tmo.idUserTecnico,
                    u.name AS tecnicoDesc,
                    u.userName,
                    tmo.precio,
                    tmo.idCreateUser
                FROM taller_mano_obra tmo
                LEFT JOIN users u ON tmo.idUserTecnico = u.idUser
                WHERE tmo.idTaller = :idTaller
                ORDER BY tmo.createDate DESC
            `, {
                replacements: { idTaller },
                type: dbConnection.QueryTypes.SELECT
            }),
            dbConnection.query(`
                SELECT
                    TFS.idFirma
                    , TFS.createDate
                    , TFS.firmaDate
                    , TFS.idTaller
                    , TFS.idTallerStatus
                    , TFS.idUserCreate
                    , IFNULL( TFS.firma, 0) AS firma
                    , TFS.idUserFirma
                    , IFNULL( TFS.comentario, '') AS comentario
                    , IFNULL( UF.name, '') AS userFirmaDesc
                    , CASE WHEN TFS.firma = 1 THEN 'Aprobado'
                           WHEN TFS.firma = 2 THEN 'Rechazado'
                           ELSE 'Sin Revisar'
                      END AS firmaDesc
                FROM taller_firmas_status AS TFS
                LEFT JOIN users AS UF ON TFS.idUserFirma = UF.idUser
                WHERE TFS.idTaller = :idTaller
                AND TFS.idTallerStatus = ( SELECT idTallerStatus FROM taller WHERE idTaller = :idTaller )
                ORDER BY TFS.idFirma DESC
                LIMIT 1
            `, {
                replacements: { idTaller },
                type: dbConnection.QueryTypes.SELECT
            })
        ]);

        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: {
                oTaller: oTaller[0],
                refaccionesDetail: oRefacciones,
                serviciosExternos: oServiciosExternos,
                metalesAgranel: oMetalesAgranel,
                metalesCliente: oMetalesCliente,
                metalesFinal: oMetalesFinal,
                oManoObra: oManoObra,
                oFirmaStatus: oFirmaStatusArr.length > 0 ? oFirmaStatusArr[0] : null
            }
        });

    } catch (error) {
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

const insertUpdateTallerFirmasMasivo = async(req, res = response) => {

    const {
        firmas = [],      // array de { idTaller, idTallerStatus }
        idUserFirma = 0,
        comentario = ''
    } = req.body;

    if (!Array.isArray(firmas) || firmas.length === 0) {
        return res.json({ status: 1, message: 'No se recibieron registros para aprobar.' });
    }

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    try {

        let aprobados  = 0;
        const rechazados = []; // talleres donde el firmante NO es técnico asignado

        for (const f of firmas) {
            if (!f.idTaller) continue;

            // Status 3 (Asignado): validar que idUserFirma sea técnico del taller
            // (de la vuelta actual, analisis/034)
            if (f.idTallerStatus === 3) {
                const [esTecnico] = await dbConnection.query(`
                    SELECT 1 AS ok
                    FROM taller_mano_obra AS TMO
                    WHERE TMO.idTaller       = :idTaller
                      AND TMO.idUserTecnico  = :idUserFirma
                      AND ${ sqlDeVueltaActual('TMO') }
                    LIMIT 1
                `, {
                    replacements: { idTaller: f.idTaller, idUserFirma },
                    type: dbConnection.QueryTypes.SELECT
                });

                if (!esTecnico) {
                    rechazados.push(`#${f.idSale}`);
                    continue;
                }

                // Firmar la asignación ya no mueve metal (analisis/044):
                // el técnico lo recibe por traspaso en Inventario de Metal.
            }

            await dbConnection.query(`
                UPDATE taller_firmas_status
                SET firma       = 1,
                    idUserFirma = :idUserFirma,
                    comentario  = :comentario,
                    firmaDate   = :firmaDate
                WHERE idTaller       = :idTaller
                  AND idTallerStatus = :idTallerStatus
                  AND firma          = 0
            `, {
                replacements: {
                    idUserFirma,
                    comentario,
                    firmaDate: oGetDateNow,
                    idTaller: f.idTaller,
                    idTallerStatus: f.idTallerStatus
                },
                type: dbConnection.QueryTypes.UPDATE
            });

            aprobados++;
        }

        if (rechazados.length > 0 && aprobados === 0) {
            return res.json({
                status: 1,
                message: `El usuario no es técnico asignado en ninguna de las órdenes seleccionadas (folios: ${rechazados.join(', ')}).`
            });
        }

        let message = `Se aprobaron ${aprobados} firma(s) correctamente.`;
        if (rechazados.length > 0) {
            message += ` Se omitieron ${rechazados.length} orden(es) porque el usuario no es técnico asignado (folios: ${rechazados.join(', ')}).`;
        }

        res.json({
            status: 0,
            message
        });

    } catch (error) {
        res.json({
            status: 2,
            message: 'Sucedió un error inesperado',
            data: error.message
        });
    }

};

const insertUpdateTallerFirma = async(req, res = response) => {

    const {
        idFirma = 0,
        idTaller,
        idTallerStatus,
        idUserCreate = 0,
        firma = 0,
        idUserFirma = 0,
        comentario = ''
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    try {

        if (!idFirma || idFirma == 0) {

            // INSERT — se llama al cambiar de status (>= 3)
            // Los campos firma/idUserFirma/comentario permiten insertar ya aprobado
            // (usado por el flujo de Devolución del cliente, status 6)
            const result = await dbConnection.query(`
                INSERT INTO taller_firmas_status
                    (createDate, firmaDate, idTaller, idTallerStatus, idUserCreate, firma, idUserFirma, comentario)
                VALUES
                    (:createDate, :firmaDate, :idTaller, :idTallerStatus, :idUserCreate, :firma, :idUserFirma, :comentario)
            `, {
                replacements: {
                    createDate: oGetDateNow,
                    firmaDate: firma > 0 ? oGetDateNow : null,
                    idTaller, idTallerStatus, idUserCreate,
                    firma, idUserFirma, comentario
                },
                type: dbConnection.QueryTypes.INSERT
            });

            res.json({
                status: 0,
                message: "Registro de firma creado correctamente.",
                insertID: result[0]
            });

        } else {

            // UPDATE — cuando el responsable firma (aprueba o rechaza)
            const transaction = await dbConnection.transaction();

            try {

                // Firmar la asignación ya no mueve metal (analisis/044).
                await dbConnection.query(`
                    UPDATE taller_firmas_status
                    SET firma       = :firma,
                        idUserFirma = :idUserFirma,
                        comentario  = :comentario,
                        firmaDate   = :firmaDate
                    WHERE idFirma = :idFirma
                `, {
                    replacements: { firma, idUserFirma, comentario, firmaDate: oGetDateNow, idFirma },
                    type: dbConnection.QueryTypes.UPDATE,
                    transaction
                });

                await transaction.commit();

                res.json({
                    status: 0,
                    message: firma == 1 ? "Aprobación registrada correctamente." : "Rechazo registrado correctamente."
                });

            } catch (error) {
                await transaction.rollback();
                throw error;
            }

        }

    } catch (error) {
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

const getTallerFirmasHistorial = async(req, res = response) => {

    const { idTaller } = req.body;

    try {

        const rows = await dbConnection.query(`
            SELECT
                tfs.idFirma,
                tfs.idTallerStatus,
                CASE tfs.idTallerStatus
                    WHEN 3 THEN 'Asignado'
                    WHEN 4 THEN 'Finalizado / Mostrador'
                    WHEN 5 THEN 'Entregado'
                    ELSE CONCAT('Status ', tfs.idTallerStatus)
                END AS statusDesc,
                tfs.createDate,
                tfs.firmaDate,
                tfs.firma,
                CASE tfs.firma
                    WHEN 0 THEN 'Pendiente'
                    WHEN 1 THEN 'Aprobado'
                    WHEN 2 THEN 'Rechazado'
                END AS firmaDesc,
                CONCAT(UC.name, ' - ', UC.userName) AS userCreateDesc,
                CASE WHEN tfs.idUserFirma > 0
                    THEN CONCAT(UF.name, ' - ', UF.userName)
                    ELSE NULL
                END AS userFirmaDesc,
                tfs.comentario
            FROM taller_firmas_status tfs
            LEFT JOIN users AS UC ON UC.idUser = tfs.idUserCreate
            LEFT JOIN users AS UF ON UF.idUser = tfs.idUserFirma
            WHERE tfs.idTaller = :idTaller
            ORDER BY tfs.idFirma ASC
        `, {
            replacements: { idTaller },
            type: dbConnection.QueryTypes.SELECT
        });

        res.json({
            status: 0,
            message: "Historial de firmas obtenido correctamente.",
            data: rows
        });

    } catch (error) {
        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });
    }

};

// =====================================================================
// RESPONSABLES DE DEVOLUCIÓN
// =====================================================================

const getTallerResponsablesDevolucion = async(req, res = response) => {

    const { idTaller } = req.body;

    try {
        const OSQL = await dbConnection.query(`
            SELECT
                rd.idResponsablesDevolucion,
                rd.createDate,
                rd.idTaller,
                rd.idUser,
                u.name   AS userName,
                rd.monto
            FROM taller_responsables_devolucion rd
            INNER JOIN users u ON rd.idUser = u.idUser
            WHERE rd.idTaller = :idTaller
            ORDER BY rd.createDate ASC
        `, { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT });

        res.json({ status: 0, message: 'OK', data: OSQL });

    } catch (error) {
        res.json({ status: 2, message: 'Sucedió un error inesperado', data: error.message });
    }
};

const insertResponsableDevolucion = async(req, res = response) => {

    const { idTaller, idUser, monto, idUserLogON } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    try {
        await dbConnection.query(`
            INSERT INTO taller_responsables_devolucion (createDate, idTaller, idUser, monto)
            VALUES (:createDate, :idTaller, :idUser, :monto)
        `, {
            replacements: { createDate: oGetDateNow, idTaller, idUser, monto },
            type: dbConnection.QueryTypes.INSERT
        });

        const lastId = await dbConnection.query(`SELECT LAST_INSERT_ID() AS lastId`);
        const newId = lastId[0][0].lastId;

        res.json({ status: 0, message: 'Responsable agregado correctamente', insertID: newId });

    } catch (error) {
        res.json({ status: 2, message: 'Sucedió un error inesperado', data: error.message });
    }
};

const updateResponsableDevolucion = async(req, res = response) => {

    const { idResponsablesDevolucion, idUser, monto, idUserLogON } = req.body;

    try {
        const result = await dbConnection.query(`
            UPDATE taller_responsables_devolucion
            SET idUser = :idUser, monto = :monto
            WHERE idResponsablesDevolucion = :idResponsablesDevolucion
        `, {
            replacements: { idResponsablesDevolucion, idUser, monto },
            type: dbConnection.QueryTypes.UPDATE
        });

        if (!result || result[1] === 0) {
            res.json({ status: 1, message: 'No se encontró el registro' });
            return;
        }

        res.json({ status: 0, message: 'Responsable actualizado correctamente' });

    } catch (error) {
        res.json({ status: 2, message: 'Sucedió un error inesperado', data: error.message });
    }
};

const deleteResponsableDevolucion = async(req, res = response) => {

    const { idResponsablesDevolucion, idUserLogON } = req.body;

    try {
        await dbConnection.query(`
            DELETE FROM taller_responsables_devolucion
            WHERE idResponsablesDevolucion = :idResponsablesDevolucion
        `, {
            replacements: { idResponsablesDevolucion },
            type: dbConnection.QueryTypes.DELETE
        });

        res.json({ status: 0, message: 'Responsable eliminado correctamente' });

    } catch (error) {
        res.json({ status: 2, message: 'Sucedió un error inesperado', data: error.message });
    }
};


//////////////////////////////////////////////////////////////////////////////////////////////////
// GARANTÍAS DE TALLER (analisis/016-garantias-taller.md)
//
// Una garantía es un folio de taller que nace de uno ya ENTREGADO,
// hereda su cliente y vendedor, lleva precio capturado a mano y no
// paga comisión (la excepción vive en fn_registrarDestajoByTaller).
//
// El folio es `GAR<sucursal>-<consecutivo>` y NO lleva dentro el taller
// de origen: la relación vive en `taller.idTallerOrigen`. Meterlo en el
// texto rompería el consecutivo, porque todo el sistema lo lee con
// SUBSTRING_INDEX(idSale, '-', -1).
//////////////////////////////////////////////////////////////////////////////////////////////////

// Talleres que pueden recibir una garantía: entregados (estatus 5),
// activos, y que no sean ellos mismos una garantía (regla del análisis:
// una garantía no genera otra garantía en cadena — la nueva se liga al
// taller original).
const getTalleresParaGarantia = async(req, res = response) => {

    const {
        search = ''
        , start = 0
        , limiter = 10
    } = req.body;

    try {

        const sTexto = String(search || '').trim();
        const sBusqueda = `%${ sTexto }%`;
        const iSinFiltro = sTexto.length === 0 ? 1 : 0;

        const [oCount] = await dbConnection.query(
            `SELECT COUNT(*) AS iRows
             FROM taller AS T
             INNER JOIN customers AS C ON C.idCustomer = T.idCustomer
             WHERE T.active = 1
               AND T.idTallerStatus = 5
               AND T.idTallerOrigen IS NULL
               AND ( :iSinFiltro = 1
                     OR T.idSale LIKE :sBusqueda
                     OR CONCAT( C.lastName, ' ', C.name ) LIKE :sBusqueda )`,
            { replacements: { sBusqueda, iSinFiltro }, type: dbConnection.QueryTypes.SELECT }
        );

        const rows = await dbConnection.query(
            `SELECT
                T.idTaller
                , T.idSale
                , IFNULL( T.descripcion, '') AS descripcion
                , IFNULL( DATE_FORMAT( T.fechaEntrega, '%d-%m-%Y'), '') AS fechaEntregaDesc
                , T.idCustomer
                , CONCAT( C.lastName, ' ', C.name ) AS customerDesc
                , T.idSeller_idUser
                , U.name AS sellerDesc
                , ROUND( IFNULL( T.precioTotal, 0), 2) AS precioTotal
                , ( SELECT COUNT(*) FROM taller AS G
                    WHERE G.idTallerOrigen = T.idSale AND G.active = 1 ) AS iGarantias
             FROM taller AS T
             INNER JOIN customers AS C ON C.idCustomer = T.idCustomer
             INNER JOIN users AS U ON U.idUser = T.idSeller_idUser
             WHERE T.active = 1
               AND T.idTallerStatus = 5
               AND T.idTallerOrigen IS NULL
               AND ( :iSinFiltro = 1
                     OR T.idSale LIKE :sBusqueda
                     OR CONCAT( C.lastName, ' ', C.name ) LIKE :sBusqueda )
             ORDER BY T.fechaEntrega DESC, T.idTaller DESC
             LIMIT :start, :limiter`,
            {
                replacements: {
                    sBusqueda,
                    iSinFiltro,
                    start: Number(start) || 0,
                    limiter: Number(limiter) || 10
                },
                type: dbConnection.QueryTypes.SELECT
            }
        );

        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: { count: oCount ? Number(oCount.iRows) : 0, rows }
        });

    } catch (error) {

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

// Crea el folio de garantía a partir de un taller entregado, en una
// sola transacción.
const insertGarantiaByTaller = async(req, res = response) => {

    const {
        idTallerOrigen = 0
        , descripcion = ''
        , idUserLogON
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    const transaction = await dbConnection.transaction();

    try {

        // ── 1. Validaciones de la regla de negocio ──
        const [oOrigen] = await dbConnection.query(
            `SELECT idTaller, idSale, idCustomer, idSucursal, idSeller_idUser, idTallerStatus, active, idTallerOrigen
             FROM taller WHERE idTaller = :idTallerOrigen LIMIT 1`,
            { replacements: { idTallerOrigen }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!oOrigen || Number(oOrigen.active) !== 1) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'No se encontró el taller de origen.' });
        }

        // "Ya es una garantía" se revisa ANTES que el estatus: si no,
        // una garantía en curso se rechazaría con el mensaje de estatus
        // ("todavía no se le entrega al cliente"), que es cierto pero
        // manda a la persona a esperar la entrega para volver a
        // intentar algo que nunca va a poder hacer. El motivo real
        // primero.
        if (oOrigen.idTallerOrigen) {
            await transaction.rollback();
            return res.json({
                status: 1,
                message: 'Ese folio ya es una garantía. Una garantía nueva se levanta sobre el taller original, no sobre otra garantía.'
            });
        }

        if (Number(oOrigen.idTallerStatus) !== 5) {
            await transaction.rollback();
            return res.json({
                status: 1,
                message: 'Solo se puede levantar una garantía sobre un taller ENTREGADO. Este folio todavía no se le entrega al cliente.'
            });
        }

        if (!String(descripcion || '').trim()) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'Describe el problema que motiva la garantía.' });
        }

        // ── 2. Folio: mismo generador que cualquier otro tipo ──
        // El tipo de la garantía se resuelve por `sig` y no por su
        // número, para no depender de qué id le tocó al insertarse en
        // el catálogo.
        const [oTipoGar] = await dbConnection.query(
            `SELECT idSaleType, CONCAT(sig, :idSucursal, '-') AS sig FROM sales_type WHERE sig = 'GAR' LIMIT 1`,
            { replacements: { idSucursal: oOrigen.idSucursal }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!oTipoGar) {
            await transaction.rollback();
            return res.json({
                status: 1,
                message: 'Falta el tipo de folio "Garantía" en el catálogo (correr SQL/insert_sales_type_garantia.sql).'
            });
        }

        // El CALL y el SELECT de la variable van en la MISMA transacción
        // a propósito: @idGarNew es una variable de sesión y el pool
        // puede dar conexiones distintas a dos consultas sueltas — la
        // transacción fija una sola conexión y evita leer NULL.
        await dbConnection.query(
            `CALL getIDs_BySucursal(:idUserC, :idSucursal, :idSaleTypeID, @idGarNew)`,
            {
                replacements: { idUserC: idUserLogON, idSucursal: oOrigen.idSucursal, idSaleTypeID: oTipoGar.idSaleType },
                type: dbConnection.QueryTypes.RAW,
                transaction
            }
        );
        const [oSeq] = await dbConnection.query(
            `SELECT @idGarNew AS idGarNew`,
            { type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!oSeq || oSeq.idGarNew === null || oSeq.idGarNew === undefined) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'No se pudo generar el folio de la garantía.' });
        }

        // Folio SIN el taller de origen dentro (ver encabezado).
        const idSaleGarantia = `${ oTipoGar.sig }${ oSeq.idGarNew }`;

        // ── 3. Alta del folio ──
        // `sales.idSaleType` va como 5 (Taller), NO como el tipo de la
        // garantía: es exactamente lo que ya hace TallerRápidas con su
        // 7 (verificado: cero renglones con idSaleType 7 en toda la
        // base). Así la garantía no se cae de ningún filtro
        // `idSaleType IN (5,7)` que ya exista — panel del director,
        // consulta de ventas, reportes de taller. Lo que la distingue
        // es `taller.idTallerOrigen`, no el tipo de venta.
        await dbConnection.query(
            `INSERT INTO sales (idSale, createDate, idSucursal, idSeller_idUser, idCustomer, idSaleType, active)
             VALUES (:idSale, :createDate, :idSucursal, :idSeller_idUser, :idCustomer, 5, 1)`,
            {
                replacements: {
                    idSale: idSaleGarantia,
                    createDate: oGetDateNow,
                    idSucursal: oOrigen.idSucursal,
                    idSeller_idUser: oOrigen.idSeller_idUser,
                    idCustomer: oOrigen.idCustomer
                },
                type: dbConnection.QueryTypes.INSERT,
                transaction
            }
        );

        // Cliente y vendedor se toman del taller ORIGEN, nunca del body:
        // así no se pueden alterar al crear la garantía.
        // Arranca en estatus 2 (Pedido de taller), no en 1: una garantía
        // no pasa por cotización, ya se decidió que se va a hacer.
        // precioTotal en 0 — el precio real se captura a mano después.
        await dbConnection.query(
            `INSERT INTO taller
                (idSale, createDate, descripcion, fechaIngreso, fechaPrometida, fechaEntrega,
                 idCustomer, idSucursal, idSeller_idUser, active, idTallerStatus,
                 idCotizacion, idTallerOrigen, bRapida, precioTotal)
             VALUES
                (:idSale, :createDate, :descripcion, :fechaIngreso, NULL, NULL,
                 :idCustomer, :idSucursal, :idSeller_idUser, 1, 2,
                 :idSale, :idTallerOrigenFolio, 0, 0)`,
            {
                replacements: {
                    idSale: idSaleGarantia,
                    createDate: oGetDateNow,
                    descripcion: String(descripcion).trim(),
                    fechaIngreso: oGetDateNow.substring(0, 10),
                    idCustomer: oOrigen.idCustomer,
                    idSucursal: oOrigen.idSucursal,
                    idSeller_idUser: oOrigen.idSeller_idUser,
                    idTallerOrigenFolio: oOrigen.idSale
                },
                type: dbConnection.QueryTypes.INSERT,
                transaction
            }
        );

        const [oNuevo] = await dbConnection.query(
            `SELECT LAST_INSERT_ID() AS idTaller`,
            { type: dbConnection.QueryTypes.SELECT, transaction }
        );

        // ── 4. Guarda de integridad ──
        // Confirmar que `sales` y `taller` quedaron con el MISMO folio
        // antes de confirmar. Es barato y evita dejar un folio a medias
        // si algo raro pasó en medio.
        const [oCheck] = await dbConnection.query(
            `SELECT
                ( SELECT COUNT(*) FROM sales WHERE idSale = :idSale ) AS enSales
                , ( SELECT COUNT(*) FROM taller WHERE idSale = :idSale ) AS enTaller`,
            { replacements: { idSale: idSaleGarantia }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!oCheck || Number(oCheck.enSales) !== 1 || Number(oCheck.enTaller) !== 1) {
            await transaction.rollback();
            return res.json({
                status: 1,
                message: 'No se pudo crear la garantía de forma consistente. No se guardó nada.'
            });
        }

        await transaction.commit();

        res.json({
            status: 0,
            message: `Garantía ${ idSaleGarantia } creada con éxito.`,
            data: {
                idTaller: oNuevo.idTaller,
                idSale: idSaleGarantia,
                idTallerOrigen: oOrigen.idSale
            }
        });

    } catch (error) {

        await transaction.rollback();

        // El folio es PRIMARY KEY en `sales`. Si el contador de
        // `ids_BySucursal` viene atrás de los datos (pasa al restaurar
        // un respaldo sobre otro ambiente sin correr
        // SQL/fix_ids_bysucursal_realinear.sql), el choque sale como
        // ER_DUP_ENTRY y sin este mensaje se vería como un error crudo
        // de MySQL que no dice qué hacer.
        const bDuplicado = ( error && error.original && error.original.code === 'ER_DUP_ENTRY' )
            || /Duplicate entry/i.test( ( error && error.message ) || '' );

        res.json({
            status: bDuplicado ? 1 : 2,
            message: bDuplicado
                ? 'El folio generado ya existe. Los contadores de folio están atrasados: correr SQL/fix_ids_bysucursal_realinear.sql.'
                : 'Sucedió un error inesperado',
            data: error.message
        });

    }
};

// ══════════════════════════════════════════════════════════════════════════
// ELIMINAR O CANCELAR TALLER (analisis/022-eliminar-o-cancelar-taller.md)
//
// Un taller que solo tiene encabezado (con o sin descripción) se elimina
// físicamente; con cualquier otro dato se cancela: estatus 7, dinero con
// cancelarVentaCompleta, reversa de metal y de comisiones, y solo lectura
// (middlewares/validar-taller-editable.js).
// ══════════════════════════════════════════════════════════════════════════

const ID_TALLER_STATUS_CANCELADO = 7;

// Tipos de venta que SON un folio de taller: taller (5), rápida (7) y
// garantía (8). La consulta de taller los muestra todos como "5", así
// que el Front manda a cancelar/eliminar cualquiera de los tres por el
// mismo camino; mirar solo el 5 hacía que una rápida respondiera "El
// taller no existe".
const TIPOS_TALLER = [5, 7, 8];

// ¿El usuario tiene la acción? Por puesto ('R') o directa ('U'), con las
// DOS banderas active (mismo criterio que sucursalesController).
const _fn_tieneAccion = async(idUser, actionName, transaction) => {

    const filas = await dbConnection.query(
        `SELECT 1 AS ok
         FROM actions AS A
         INNER JOIN actionsconf AS AC ON AC.idAction = A.idAction AND AC.relationType = 'R' AND AC.active = 1
         INNER JOIN rolesconfig AS RC ON RC.idRol = AC.idRelation
         WHERE A.name = :actionName AND A.active = 1 AND RC.idUser = :idUser
         UNION
         SELECT 1 AS ok
         FROM actions AS A
         INNER JOIN actionsconf AS AC ON AC.idAction = A.idAction AND AC.relationType = 'U' AND AC.active = 1
         WHERE A.name = :actionName AND A.active = 1 AND AC.idRelation = :idUser
         LIMIT 1`,
        { replacements: { idUser, actionName }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    return filas.length > 0;

};

// Qué tiene capturado un taller además del encabezado. Una sola consulta
// con un conteo por sección. Los *_log cuentan (algo se capturó y se
// quitó: hay historial, y además sus FK impedirían el borrado físico).
// El `FOR UPDATE` sobre el taller serializa contra quien esté agregando
// algo en ese momento: se vuelve a llamar dentro de la transacción que
// elimina o cancela, no solo al armar el aviso.
const _fn_getDatosTaller = async(idSale, transaction, bBloquear = false) => {

    const [oTaller] = await dbConnection.query(
        `SELECT T.idTaller, T.idSale, T.idTallerStatus, T.active, S.idSaleType, S.active AS saleActive,
                IFNULL(T.bTrabajoInterno, 0) AS bTrabajoInterno
         FROM taller AS T
         INNER JOIN sales AS S ON S.idSale = T.idSale
         WHERE T.idSale = :idSale
         LIMIT 1
         ${ bBloquear ? 'FOR UPDATE' : '' }`,
        { replacements: { idSale }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    if (!oTaller) {
        return null;
    }

    const [c] = await dbConnection.query(
        `SELECT
            ( SELECT COUNT(*) FROM taller WHERE idTaller = :idTaller AND ( idTallerStatus > 1 OR fechaEntrega IS NOT NULL ) ) AS iAvanceEstatus
            , ( SELECT COUNT(*) FROM taller_metal_cliente_img WHERE idTaller = :idTaller ) AS iFotos
            , ( SELECT COUNT(*) FROM taller_firmas_status WHERE idTaller = :idTaller ) AS iFirmas
            , ( SELECT COUNT(*) FROM taller_refacciones WHERE idTaller = :idTaller )
              + ( SELECT COUNT(*) FROM taller_refacciones_log WHERE idTaller = :idTaller ) AS iRefacciones
            , ( SELECT COUNT(*) FROM taller_servicios_externos WHERE idTaller = :idTaller )
              + ( SELECT COUNT(*) FROM taller_servicios_externos_log WHERE idTaller = :idTaller ) AS iServiciosExternos
            , ( SELECT COUNT(*) FROM taller_mano_obra WHERE idTaller = :idTaller )
              + ( SELECT COUNT(*) FROM taller_mano_obra_log WHERE idTaller = :idTaller ) AS iManoObra
            , ( SELECT COUNT(*) FROM taller_metal_agranel WHERE idTaller = :idTaller )
              + ( SELECT COUNT(*) FROM taller_metal_agranel_log WHERE idTaller = :idTaller ) AS iMetalAgranel
            , ( SELECT COUNT(*) FROM taller_metal_cliente WHERE idTaller = :idTaller )
              + ( SELECT COUNT(*) FROM taller_metal_cliente_log WHERE idTaller = :idTaller ) AS iMetalCliente
            , ( SELECT COUNT(*) FROM taller_metal_final WHERE idTaller = :idTaller )
              + ( SELECT COUNT(*) FROM taller_metal_final_log WHERE idTaller = :idTaller ) AS iMetalFinal
            , ( SELECT COUNT(*) FROM metal_inventario_track WHERE idTaller = :idTaller ) AS iMovimientosMetal
            , ( SELECT COUNT(*) FROM payments WHERE idRelation = :idSale ) AS iAbonos
            , ( SELECT COUNT(*) FROM electronic_money WHERE idRelation = :idSale ) AS iDineroElectronico
            , ( SELECT COUNT(*) FROM comisiones_track WHERE idTaller = :idTaller OR idSale = :idSale ) AS iComisiones
            , ( SELECT COUNT(*) FROM taller_responsables_devolucion WHERE idTaller = :idTaller ) AS iResponsables
            , ( SELECT COUNT(*) FROM taller WHERE idTallerOrigen = :idSale ) AS iGarantias
            , ( SELECT COUNT(*) FROM sobre_taller_status WHERE idSale = :idSale )
              + ( SELECT COUNT(*) FROM sobre_taller_status_log WHERE idSale = :idSale ) AS iSobre
            , ( SELECT COUNT(*) FROM salesdetail WHERE idSale = :idSale )
              + ( SELECT COUNT(*) FROM cons_history WHERE idSale = :idSale ) AS iDetalleVenta
            , ( SELECT COUNT(*) FROM autorizaciones2 WHERE idRelation = :idSale ) AS iAutorizaciones`,
        { replacements: { idTaller: oTaller.idTaller, idSale }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    const aSecciones = [
        { key: 'iAvanceEstatus',     desc: 'avance de estatus o entrega' },
        { key: 'iFotos',             desc: 'fotos' },
        { key: 'iFirmas',            desc: 'firmas de estatus' },
        { key: 'iRefacciones',       desc: 'refacciones' },
        { key: 'iServiciosExternos', desc: 'servicios externos' },
        { key: 'iManoObra',          desc: 'mano de obra' },
        { key: 'iMetalAgranel',      desc: 'metal de la empresa' },
        { key: 'iMetalCliente',      desc: 'metal del cliente' },
        { key: 'iMetalFinal',        desc: 'metal entregado por técnicos' },
        { key: 'iMovimientosMetal',  desc: 'movimientos de inventario de metal' },
        { key: 'iAbonos',            desc: 'abonos' },
        { key: 'iDineroElectronico', desc: 'dinero electrónico' },
        { key: 'iComisiones',        desc: 'comisiones' },
        { key: 'iResponsables',      desc: 'responsables de devolución' },
        { key: 'iGarantias',         desc: 'garantías' },
        { key: 'iSobre',             desc: 'estatus de sobre' },
        { key: 'iDetalleVenta',      desc: 'detalle de venta' },
        { key: 'iAutorizaciones',    desc: 'autorizaciones' }
    ];

    const aDatos = aSecciones
        .map(s => ({ desc: s.desc, n: Number(c[s.key]) || 0 }))
        .filter(s => s.n > 0);

    return {
        idTaller: oTaller.idTaller,
        idSale: oTaller.idSale,
        idTallerStatus: Number(oTaller.idTallerStatus),
        bCancelado: Number(oTaller.idTallerStatus) === ID_TALLER_STATUS_CANCELADO || Number(oTaller.saleActive) !== 1,
        // Un trabajo interno conserva su tipo TALLI en `sales` (analisis/052).
        bEsTaller: TIPOS_TALLER.includes(Number(oTaller.idSaleType)) || Number(oTaller.bTrabajoInterno) === 1,
        idSaleType: Number(oTaller.idSaleType),
        bTieneDatos: aDatos.length > 0,
        aDatos
    };
};

// Regresa todo el metal que movió el taller. Se calcula el NETO por par
// origen/destino/producto en el kardex (un movimiento en sentido inverso
// resta) y se aplica una REVERSA por cada neto distinto de cero. Cubre
// asignación, metal final, modificaciones y reversas previas sin saber en
// qué estatus estaba el taller; tras aplicarse, el neto queda en cero.
// No bloquea si el inventario queda negativo (analisis/022).
// aTipos: qué movimientos reversar. Vacío = todos (cancelación). Al
// desbloquear un folio (analisis/029) se reversa solo lo que aplicó el
// estatus del que se regresa, y la reversa se marca con su propio tipo
// (`REVERSA_METAL_FINAL` / `REVERSA_ASIGNACION`) para que los SPs de metal
// sepan que ese movimiento ya no está vigente y dejen volver a aplicarlo.
// Firma de una ORDEN RÁPIDA: queda APROBADA de entrada, con quien hizo el
// movimiento. Una rápida no pide autorización de nadie (analisis/031),
// pero sí tiene que dejar rastro de quién generó el folio y quién lo
// entregó. Pendiente (firma = 0) no sirve: además de que nadie la va a
// firmar, un estatus sin firmar deja el folio en solo lectura.
const _fn_firmarRapida = async(idTaller, idTallerStatus, idUserLogON, oGetDateNow, sComentario, transaction) => {

    await dbConnection.query(
        `INSERT INTO taller_firmas_status
            (createDate, firmaDate, idTaller, idTallerStatus, idUserCreate, firma, idUserFirma, comentario)
         VALUES
            (:oGetDateNow, :oGetDateNow, :idTaller, :idTallerStatus, :idUserLogON, 1, :idUserLogON, :sComentario)`,
        {
            replacements: { oGetDateNow, idTaller, idTallerStatus, idUserLogON, sComentario },
            type: dbConnection.QueryTypes.INSERT, transaction
        }
    );

};

// bSoloVueltaActual: en una garantía reabierta (analisis/034) el
// desbloqueo deshace solo lo de la vuelta actual; el metal de las
// anteriores ya está en la pieza del cliente.
const _fn_reversarMetalTaller = async(idTaller, idSale, oGetDateNow, idUserLogON, transaction, aTipos = [], sTipoReversa = 'REVERSA', sReferencia = null, bSoloVueltaActual = false) => {

    const movimientos = await dbConnection.query(
        `SELECT MT.tipoOrigen, MT.idOrigen, MT.tipoDestino, MT.idDestino, MT.idProduct, MT.gramos
         FROM metal_inventario_track AS MT
         WHERE MT.idTaller = :idTaller
           AND ( :bTodos = 1 OR MT.tipoMovimiento IN (:aTipos) )
           AND ( :bSoloVuelta = 0 OR ${ sqlDeVueltaActual('MT') } )`,
        {
            replacements: { idTaller, bTodos: aTipos.length === 0 ? 1 : 0, aTipos: aTipos.length ? aTipos : [''], bSoloVuelta: bSoloVueltaActual ? 1 : 0 },
            type: dbConnection.QueryTypes.SELECT, transaction
        }
    );

    // Centésimas enteras para no arrastrar error de punto flotante.
    const netos = new Map();

    for (const m of movimientos) {
        const sDe = `${ m.tipoOrigen }:${ m.idOrigen }`;
        const sA = `${ m.tipoDestino }:${ m.idDestino }`;
        const [sMenor, sMayor] = sDe < sA ? [sDe, sA] : [sA, sDe];
        const key = `${ m.idProduct }|${ sMenor }|${ sMayor }`;
        const iCentesimas = Math.round(parseFloat(m.gramos) * 100);
        netos.set(key, (netos.get(key) || 0) + (sDe === sMenor ? iCentesimas : -iCentesimas));
    }

    for (const [key, iNeto] of netos) {

        if (iNeto === 0) {
            continue;
        }

        const [sProduct, sMenor, sMayor] = key.split('|');
        // Neto > 0 = salió de "menor" hacia "mayor": la reversa va al revés.
        const [sDe, sA] = iNeto > 0 ? [sMayor, sMenor] : [sMenor, sMayor];
        const [tipoOrigen, idOrigen] = sDe.split(':');
        const [tipoDestino, idDestino] = sA.split(':');

        await _fn_metalInventarioApply(oGetDateNow, sTipoReversa,
            tipoOrigen, Number(idOrigen), tipoDestino, Number(idDestino),
            Number(sProduct), Math.abs(iNeto) / 100, idTaller, idSale,
            sReferencia || `Reversa por cancelación de taller #${ idTaller }`, idUserLogON, transaction);
    }
};

const getTallerDatosCancelacion = async(req, res = response) => {

    const { idSale } = req.body;

    try {

        const oDatos = await _fn_getDatosTaller(idSale);

        if (!oDatos) {
            return res.json({ status: 1, message: 'El taller no existe.' });
        }

        res.json({
            status: 0,
            message: 'Ejecutado correctamente.',
            data: oDatos
        });

    } catch (error) {

        res.json({
            status: 2,
            message: 'Sucedió un error inesperado',
            data: error.message
        });

    }
};

const deleteTallerVacio = async(req, res = response) => {

    const {
        idSale,
        idUserLogON
    } = req.body;

    const transaction = await dbConnection.transaction();

    try {

        if (!(await _fn_tieneAccion(idUserLogON, 'tall_DeleteVacio', transaction))) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'Este taller no tiene datos y se elimina; requiere el permiso de eliminar talleres sin datos.' });
        }

        const oDatos = await _fn_getDatosTaller(idSale, transaction, true);

        if (!oDatos || !oDatos.bEsTaller) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'El taller no existe.' });
        }

        if (oDatos.bCancelado) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'El taller ya está cancelado.' });
        }

        if (oDatos.bTieneDatos) {
            await transaction.rollback();
            return res.json({
                status: 1,
                message: `El taller ya tiene información capturada (${ oDatos.aDatos.map(d => d.desc).join(', ') }): debe cancelarse.`
            });
        }

        await dbConnection.query(
            `DELETE FROM taller WHERE idTaller = :idTaller`,
            { replacements: { idTaller: oDatos.idTaller }, type: dbConnection.QueryTypes.DELETE, transaction }
        );

        await dbConnection.query(
            `DELETE FROM sales WHERE idSale = :idSale AND idSaleType IN (:tiposTaller)`,
            { replacements: { idSale, tiposTaller: [ ...TIPOS_TALLER, oDatos.idSaleType ] }, type: dbConnection.QueryTypes.DELETE, transaction }
        );

        await transaction.commit();

        res.json({ status: 0, message: `Taller #${ idSale } eliminado definitivamente.` });

    } catch (error) {

        await transaction.rollback();

        res.json({
            status: 2,
            message: 'Sucedió un error inesperado',
            data: error.message
        });

    }
};

// Reemplaza a disabledSale SOLO para talleres (las ventas normales siguen
// con disabledSale). Todo en UNA transacción: dinero (la SP de siempre,
// que no hace COMMIT propio), metal, destajo, comisión de venta y el
// estatus del taller. Si algo falla, no queda nada a medias.
const cancelarTaller = async(req, res = response) => {

    const {
        idSale,
        sOption = '',
        auth_idUser = 0,
        motivo = '',

        idUserLogON,
        idSucursalLogON
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');
    const sMotivo = String(motivo || '').trim();

    if (!auth_idUser || Number(auth_idUser) === 0) {
        return res.json({ status: 1, message: 'No se pudo cancelar el taller porque no fue autorizada la acción.' });
    }

    if (!sMotivo) {
        return res.json({ status: 1, message: 'El motivo de cancelación es obligatorio.' });
    }

    const transaction = await dbConnection.transaction();

    try {

        const oDatos = await _fn_getDatosTaller(idSale, transaction, true);

        if (!oDatos || !oDatos.bEsTaller) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'El taller no existe.' });
        }

        if (oDatos.bCancelado) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'El taller ya está cancelado.' });
        }

        // Un taller vacío no se cancela: se elimina (no dejar basura).
        if (!oDatos.bTieneDatos) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'Este taller no tiene datos: debe eliminarse, no cancelarse.' });
        }

        // Una garantía reabierta no se cancela completa (analisis/034):
        // cancelar el folio anularía también los pagos y regresaría el
        // metal de las vueltas que el cliente ya se llevó.
        const [oVueltaFolio] = await dbConnection.query(
            `SELECT IFNULL( iVuelta, 1) AS iVuelta FROM taller WHERE idTaller = :idTaller LIMIT 1`,
            { replacements: { idTaller: oDatos.idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (Number(oVueltaFolio?.iVuelta) > 1) {
            await transaction.rollback();
            return res.json({
                status: 1,
                message: 'Esta garantía ya se reabrió: no se puede cancelar completa, porque anularía lo de las vueltas que el cliente ya se llevó.'
            });
        }

        const OSQL = await dbConnection.query(
            `call cancelarVentaCompleta( :oGetDateNow, :sOption, :idSale, :auth_idUser, :idUserLogON, :idSucursalLogON )`,
            { replacements: { oGetDateNow, sOption, idSale, auth_idUser, idUserLogON, idSucursalLogON }, transaction }
        );

        if (!OSQL || OSQL.length === 0 || !(OSQL[0].bOK > 0)) {
            await transaction.rollback();
            return res.json({ status: 1, message: (OSQL && OSQL[0] && OSQL[0].message) || 'No se pudo cancelar el taller.' });
        }

        const sReferencia = `Taller #${ idSale } cancelado: ${ sMotivo }`;

        // Por neto vigente del kardex, todos los tipos (analisis/044): saca
        // de la sucursal el metal del cliente que había entrado y le regresa
        // al técnico solo lo que se le descontó. Sin movimientos, nada.
        await _fn_reversarMetalTaller(oDatos.idTaller, idSale, oGetDateNow, idUserLogON, transaction,
            [], 'REVERSA', sReferencia.substring(0, 1000));
        await fn_regresarRefaccionesTaller({
            idTaller: oDatos.idTaller, idSale, sMotivo: `taller cancelado (${ sMotivo })`.substring(0, 300),
            oGetDateNow, idUser: idUserLogON, idUserAutorizante: auth_idUser, transaction
        });
        await fn_reversarDestajoByTaller(oDatos.idTaller, idUserLogON, sReferencia, transaction);
        await fn_reversarComisionByOrigen(idSale, idUserLogON, sReferencia, transaction);

        await dbConnection.query(
            `UPDATE taller
             SET idTallerStatus = :idTallerStatus, active = 0,
                 cancelDate = :cancelDate, idCancelUser = :idCancelUser, motivoCancelacion = :motivo
             WHERE idTaller = :idTaller`,
            {
                replacements: {
                    idTallerStatus: ID_TALLER_STATUS_CANCELADO,
                    cancelDate: oGetDateNow,
                    idCancelUser: auth_idUser,
                    motivo: sMotivo.substring(0, 500),
                    idTaller: oDatos.idTaller
                },
                type: dbConnection.QueryTypes.UPDATE,
                transaction
            }
        );

        await transaction.commit();

        // Un taller cancelado no deja utilidad (analisis/023).
        try {
            await fn_recalcularUtilidadTaller( oDatos.idTaller );
        } catch (utilidadError) {
            console.log('No se pudo recalcular la utilidad del taller cancelado:', utilidadError.message);
        }

        res.json({ status: 0, message: `Taller #${ idSale } cancelado con éxito.` });

    } catch (error) {

        await transaction.rollback();

        res.json({
            status: 2,
            message: 'Sucedió un error inesperado',
            data: error.message
        });

    }
};


//////////////////////////////////////////////////////////////////////////////////////////////////
// ENCARGADO DE TALLER (analisis/029-encargado-de-taller-y-bloqueo.md)
//////////////////////////////////////////////////////////////////////////////////////////////////

// Encargados de una sucursal: puesto ACTIVO de tipo "Encargado de taller"
// más esa sucursal asignada. Es la única definición; si algún día cambia,
// cambia aquí.
// idTipoRol: encargado de taller (default) o de sucursal (analisis/052).
const _fn_getEncargadosSucursal = async(idSucursal, transaction, idTipoRol = TIPO_ROL.ENCARGADO_TALLER) => {

    return await dbConnection.query(
        `SELECT U.idUser, U.name
         FROM users AS U
         WHERE U.active = 1
           AND EXISTS ( SELECT 1 FROM rolesconfig AS RC
                        INNER JOIN roles AS R ON R.idRol = RC.idRol
                        WHERE RC.idUser = U.idUser AND R.active = 1 AND R.idTipoRol = :idTipoRol )
           AND EXISTS ( SELECT 1 FROM sucursalesconfig AS SC
                        WHERE SC.idUser = U.idUser AND SC.idSucursal = :idSucursal )
         ORDER BY U.name`,
        {
            replacements: { idTipoRol, idSucursal },
            type: dbConnection.QueryTypes.SELECT, transaction
        }
    );

};

// ¿Este usuario puede actuar como encargado de este folio? Lo es si está
// en la lista de la sucursal, o si viene con la autorización especial
// `tall_AceptarComoEncargado` (para no quedarse atorados si el encargado
// no está). Regresa quién quedó como responsable del movimiento.
//
// oEncargado: qué encargado (ENCARGADO_TALLER_FOLIO o
// ENCARGADO_SUCURSAL_FOLIO). Sin él se deduce del folio: en un trabajo
// interno es el de sucursal (analisis/052).
//
// idUserSoloAuth: solo vale la autorización (auth_idUser), no el usuario
// de la sesión. Lo usan las dos firmas al crear un trabajo interno, donde
// cada firma la da una persona con su código o rostro.
const _fn_resolverEncargado = async(oTaller, idUserLogON, auth_idUser, transaction, oEncargado = null, bSoloAuth = false) => {

    const oEnc = oEncargado || fn_encargadoDelFolio(oTaller.bTrabajoInterno);
    const encargados = await _fn_getEncargadosSucursal(oTaller.idSucursal, transaction, oEnc.idTipoRol);
    const aIds = encargados.map(e => Number(e.idUser));

    if (!bSoloAuth && aIds.includes(Number(idUserLogON))) {
        return { bOK: true, idUserResponsable: Number(idUserLogON) };
    }

    // En un trabajo interno (y en sus firmas al crear) el encargado de
    // sucursal casi nunca es quien tiene la sesión abierta: firma con su
    // código o rostro, sin necesitar la autorización especial. El taller
    // normal no cambia.
    if ((bSoloAuth || Number(oTaller.bTrabajoInterno) === 1)
        && auth_idUser > 0 && aIds.includes(Number(auth_idUser))) {
        return { bOK: true, idUserResponsable: Number(auth_idUser) };
    }

    if (auth_idUser > 0
        && await _fn_tieneAccion(auth_idUser, oEnc.sAccion, transaction)) {
        return { bOK: true, idUserResponsable: Number(auth_idUser) };
    }

    return {
        bOK: false,
        idUserResponsable: 0,
        message: encargados.length === 0
            ? `Esta sucursal no tiene ${ oEnc.sNombre } capturado: se necesita autorización especial.`
            : `Solo el ${ oEnc.sNombre } de esta sucursal puede hacerlo, o alguien con autorización especial.`
    };

};

const getEncargadosByTaller = async(req, res = response) => {

    const { idTaller = 0, idUserLogON } = req.body;

    try {

        const [oTaller] = await dbConnection.query(
            `SELECT idTaller, idSucursal, idTallerStatus, IFNULL(bTrabajoInterno, 0) AS bTrabajoInterno FROM taller WHERE idTaller = :idTaller LIMIT 1`,
            { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT }
        );

        if (!oTaller) {
            return res.json({ status: 1, message: 'No se encontró el taller.' });
        }

        // En un trabajo interno el encargado es el de sucursal (analisis/052).
        const oEnc = fn_encargadoDelFolio(oTaller.bTrabajoInterno);
        const rows = await _fn_getEncargadosSucursal(oTaller.idSucursal, null, oEnc.idTipoRol);

        res.json({
            status: 0,
            message: 'Ejecutado correctamente.',
            data: {
                sEncargado: oEnc.sNombre,
                sAccionEncargado: oEnc.sAccion,
                rows,
                bSinEncargado: rows.length === 0,
                bSoyEncargado: rows.some(e => Number(e.idUser) === Number(idUserLogON))
            }
        });

    } catch (error) {
        res.json({ status: 2, message: 'Sucedió un error inesperado', data: error.message });
    }

};

// El encargado acepta: el folio pasa a Finalizado/Mostrador con los
// efectos de ese estatus (metal final + destajo) y queda BLOQUEADO.
const aceptarTallerComoEncargado = async(req, res = response) => {

    const {
        idTaller = 0,
        precioTotal = 0,
        auth_idUser = 0,
        idUserLogON
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');
    const transaction = await dbConnection.transaction();

    try {

        const [oTaller] = await dbConnection.query(
            `SELECT idTaller, idSale, idSucursal, idTallerStatus, idTallerOrigen, IFNULL(bTrabajoInterno, 0) AS bTrabajoInterno
             FROM taller WHERE idTaller = :idTaller LIMIT 1`,
            { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!oTaller) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'No se encontró el taller.' });
        }

        if (Number(oTaller.idTallerStatus) !== EST_TALLER.ENCARGADO) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'El folio no está esperando la revisión del encargado.' });
        }

        const oQuien = await _fn_resolverEncargado(oTaller, idUserLogON, auth_idUser, transaction);
        if (!oQuien.bOK) {
            await transaction.rollback();
            return res.json({ status: 1, message: oQuien.message });
        }

        // Mismos efectos que tenía el paso a mostrador: o pasan juntos, o
        // no pasa ninguno.
        const OSQL_Entregar = await dbConnection.query(
            `CALL entregarMetalFinalByTaller(:oGetDateNow, :idTaller, :idUserLogON)`,
            { replacements: { oGetDateNow, idTaller, idUserLogON: oQuien.idUserResponsable }, type: dbConnection.QueryTypes.RAW, transaction }
        );

        if (OSQL_Entregar[0].out_id == 0) {
            await transaction.rollback();
            return res.json({ status: 1, message: OSQL_Entregar[0].message });
        }

        await fn_registrarDestajoByTaller(idTaller, oGetDateNow, oQuien.idUserResponsable, transaction);

        // Una garantía guarda aquí su precio (analisis/016).
        let sPrecio = '';
        const oRepl = { idTaller, idTallerStatus: EST_TALLER.MOSTRADOR };

        // Un trabajo interno termina aquí (analisis/052): la fecha en que
        // llega a mostrador es su fecha de terminado.
        if (Number(oTaller.bTrabajoInterno) === 1) {
            sPrecio += ', fechaEntrega = :fechaTerminado';
            oRepl.fechaTerminado = oGetDateNow;
        }

        await dbConnection.query(
            `UPDATE taller SET idTallerStatus = :idTallerStatus${ sPrecio } WHERE idTaller = :idTaller`,
            { replacements: oRepl, type: dbConnection.QueryTypes.UPDATE, transaction }
        );

        // El precio de una garantía se calcula desde sus renglones, sin
        // mano de obra (analisis/067); ya no llega de la pantalla.
        if (oTaller.idTallerOrigen) {
            await _fn_recalcularTotalSaleTaller(oTaller.idSale, idTaller, transaction);
        }

        // La firma del estatus del encargado queda aprobada por quien
        // aceptó; si no existía (folio anterior al cambio), se crea.
        const oFirmaRepl = {
            idTaller, idTallerStatus: EST_TALLER.ENCARGADO,
            idUserFirma: oQuien.idUserResponsable, firmaDate: oGetDateNow
        };

        const [oUpd] = await dbConnection.query(
            `UPDATE taller_firmas_status
             SET firma = 1, idUserFirma = :idUserFirma, firmaDate = :firmaDate
             WHERE idTaller = :idTaller AND idTallerStatus = :idTallerStatus AND firma = 0`,
            { replacements: oFirmaRepl, type: dbConnection.QueryTypes.UPDATE, transaction }
        );

        if (!oUpd || oUpd.affectedRows === 0) {
            await dbConnection.query(
                `INSERT INTO taller_firmas_status (createDate, firmaDate, idTaller, idTallerStatus, idUserCreate, firma, idUserFirma, comentario)
                 VALUES (:firmaDate, :firmaDate, :idTaller, :idTallerStatus, :idUserFirma, 1, :idUserFirma, 'Aceptado por el encargado de taller')`,
                { replacements: oFirmaRepl, type: dbConnection.QueryTypes.INSERT, transaction }
            );
        }

        await fn_recalcularUtilidadTaller(idTaller, transaction);

        await transaction.commit();

        res.json({
            status: 0,
            message: 'Folio aceptado: pasa a mostrador y queda bloqueado.',
            data: { idTaller, idTallerStatus: EST_TALLER.MOSTRADOR }
        });

    } catch (error) {
        await transaction.rollback();
        res.json({ status: 2, message: 'Sucedió un error inesperado', data: error.message });
    }

};

// El encargado rechaza: el folio regresa con el técnico (Asignado) con el
// motivo. No se reversa nada porque a esa altura no se ha aplicado.
const rechazarTallerComoEncargado = async(req, res = response) => {

    const {
        idTaller = 0,
        motivo = '',
        auth_idUser = 0,
        idUserLogON
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');
    const transaction = await dbConnection.transaction();

    try {

        if (String(motivo).trim().length === 0) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'El motivo del rechazo es obligatorio.' });
        }

        const [oTaller] = await dbConnection.query(
            `SELECT idTaller, idSucursal, idTallerStatus, IFNULL(bTrabajoInterno, 0) AS bTrabajoInterno FROM taller WHERE idTaller = :idTaller LIMIT 1`,
            { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!oTaller || Number(oTaller.idTallerStatus) !== EST_TALLER.ENCARGADO) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'El folio no está esperando la revisión del encargado.' });
        }

        const oQuien = await _fn_resolverEncargado(oTaller, idUserLogON, auth_idUser, transaction);
        if (!oQuien.bOK) {
            await transaction.rollback();
            return res.json({ status: 1, message: oQuien.message });
        }

        await dbConnection.query(
            `UPDATE taller SET idTallerStatus = :idTallerStatus WHERE idTaller = :idTaller`,
            { replacements: { idTaller, idTallerStatus: EST_TALLER.ASIGNADO }, type: dbConnection.QueryTypes.UPDATE, transaction }
        );

        const oFirmaRepl = {
            idTaller, idTallerStatus: EST_TALLER.ENCARGADO,
            idUserFirma: oQuien.idUserResponsable, firmaDate: oGetDateNow,
            comentario: String(motivo).trim()
        };

        const [oUpd] = await dbConnection.query(
            `UPDATE taller_firmas_status
             SET firma = 2, idUserFirma = :idUserFirma, firmaDate = :firmaDate, comentario = :comentario
             WHERE idTaller = :idTaller AND idTallerStatus = :idTallerStatus AND firma = 0`,
            { replacements: oFirmaRepl, type: dbConnection.QueryTypes.UPDATE, transaction }
        );

        if (!oUpd || oUpd.affectedRows === 0) {
            await dbConnection.query(
                `INSERT INTO taller_firmas_status (createDate, firmaDate, idTaller, idTallerStatus, idUserCreate, firma, idUserFirma, comentario)
                 VALUES (:firmaDate, :firmaDate, :idTaller, :idTallerStatus, :idUserFirma, 2, :idUserFirma, :comentario)`,
                { replacements: oFirmaRepl, type: dbConnection.QueryTypes.INSERT, transaction }
            );
        }

        await transaction.commit();

        res.json({
            status: 0,
            message: 'Folio regresado al técnico.',
            data: { idTaller, idTallerStatus: EST_TALLER.ASIGNADO }
        });

    } catch (error) {
        await transaction.rollback();
        res.json({ status: 2, message: 'Sucedió un error inesperado', data: error.message });
    }

};

// Desbloquear: regresa un folio de Finalizado/Mostrador hasta Pedido de
// taller como máximo, reversando lo que ese estatus había aplicado.
// Entregado no regresa: solo admite devolución o cancelación.
const regresarEstatusTaller = async(req, res = response) => {

    const {
        idTaller = 0,
        idTallerStatus = 0,
        motivo = '',
        auth_idUser = 0,
        idUserLogON
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');
    const transaction = await dbConnection.transaction();

    try {

        const idDestino = Number(idTallerStatus);

        if (String(motivo).trim().length === 0) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'El motivo es obligatorio para regresar el estatus.' });
        }

        if (!fn_destinoRegresoValido(idDestino)) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'Solo se puede regresar hasta Pedido de taller.' });
        }

        if (!(auth_idUser > 0 && await _fn_tieneAccion(auth_idUser, 'tall_DesbloquearTaller', transaction))) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'Se necesita autorización especial para desbloquear el folio.' });
        }

        const [oTaller] = await dbConnection.query(
            `SELECT idTaller, idSale, idTallerStatus FROM taller WHERE idTaller = :idTaller LIMIT 1`,
            { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!oTaller) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'No se encontró el taller.' });
        }

        if (!fn_puedeRegresarEstatus(oTaller.idTallerStatus)) {
            await transaction.rollback();
            return res.json({
                status: 1,
                message: 'Solo se puede regresar un folio que está en Finalizado/Mostrador. Un folio entregado solo admite devolución o cancelación.'
            });
        }

        const sReferencia = `Desbloqueo de taller #${ idTaller }: ${ String(motivo).trim() }`;

        // Se deshace lo que aplicó Finalizado/Mostrador: el metal que se le
        // descontó a cada técnico y su destajo. Solo de la vuelta actual
        // (analisis/034).
        // Neto VIGENTE: el descuento menos sus reversas anteriores, para
        // que un folio desbloqueado más de una vez no regrese de más.
        await _fn_reversarMetalTaller(idTaller, oTaller.idSale, oGetDateNow, auth_idUser, transaction,
            ['METAL_FINAL', 'REVERSA_METAL_FINAL'], 'REVERSA_METAL_FINAL', sReferencia, true);

        await fn_reversarDestajoByTaller(idTaller, auth_idUser, sReferencia, transaction);

        // El folio ya no le da metal al técnico al asignarse (analisis/044),
        // así que regresar hasta Pedido no deshace nada más. El metal del
        // cliente que entró a la sucursal no se toca por desbloquear.

        await dbConnection.query(
            `UPDATE taller SET idTallerStatus = :idTallerStatus, fechaEntrega = NULL WHERE idTaller = :idTaller`,
            { replacements: { idTaller, idTallerStatus: idDestino }, type: dbConnection.QueryTypes.UPDATE, transaction }
        );

        // Queda en la bitácora de firmas quién autorizó y por qué. Va como
        // aprobada: no dispara nada y deja el folio editable otra vez.
        await dbConnection.query(
            `INSERT INTO taller_firmas_status (createDate, firmaDate, idTaller, idTallerStatus, idUserCreate, firma, idUserFirma, comentario)
             VALUES (:fecha, :fecha, :idTaller, :idTallerStatus, :idUserCreate, 1, :idUserFirma, :comentario)`,
            {
                replacements: {
                    fecha: oGetDateNow, idTaller, idTallerStatus: idDestino,
                    idUserCreate: idUserLogON, idUserFirma: auth_idUser,
                    comentario: `Regresado de Finalizado/Mostrador: ${ String(motivo).trim() }`
                },
                type: dbConnection.QueryTypes.INSERT, transaction
            }
        );

        await fn_recalcularUtilidadTaller(idTaller, transaction);

        await transaction.commit();

        res.json({
            status: 0,
            message: 'Folio desbloqueado.',
            data: { idTaller, idTallerStatus: idDestino }
        });

    } catch (error) {
        await transaction.rollback();
        res.json({ status: 2, message: 'Sucedió un error inesperado', data: error.message });
    }

};

// Reabrir una garantía entregada (analisis/034): la pieza regresó otra
// vez. El folio vuelve a Pedido de taller en una VUELTA nueva, en blanco.
// El encabezado de la vuelta que se cierra se guarda en `taller_vueltas`;
// sus renglones, pagos y firmas se quedan donde están y se reconocen por
// su fecha. No se reversa nada: el metal, las refacciones y los pagos de
// esa vuelta ya son del cliente.
//
// El precio del folio no se toca: `precioTotal` ya vale lo de la vuelta
// que se cierra, y como ese mismo monto queda en `taller_vueltas`, la
// vuelta nueva arranca en $0. Lo que no se pagó sigue siendo saldo del
// folio, y la vuelta nueva lo muestra como saldo anterior.
const reabrirGarantiaTaller = async(req, res = response) => {

    const {
        idTaller = 0,
        motivo = '',
        auth_idUser = 0,
        idUserLogON
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');
    const sMotivo = String(motivo || '').trim();

    if (sMotivo.length === 0) {
        return res.json({ status: 1, message: 'El motivo es obligatorio para reabrir la garantía.' });
    }

    const transaction = await dbConnection.transaction();

    try {

        if (!(auth_idUser > 0 && await _fn_tieneAccion(auth_idUser, 'tall_ReabrirGarantia', transaction))) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'Se necesita autorización especial para reabrir la garantía.' });
        }

        const [oTaller] = await dbConnection.query(
            `SELECT idTaller, idSale, idTallerStatus, idTallerOrigen, IFNULL( iVuelta, 1) AS iVuelta
             FROM taller WHERE idTaller = :idTaller LIMIT 1 FOR UPDATE`,
            { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!oTaller) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'No se encontró el taller.' });
        }

        if (!fn_puedeReabrirGarantia(oTaller)) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'Solo se puede reabrir una garantía que ya se entregó.' });
        }

        const iVueltaNueva = Number(oTaller.iVuelta) + 1;

        // La vuelta nueva hereda al o los técnicos de la que se cierra
        // (analisis/067), sin importe: en garantía la mano de obra no se
        // cobra. Se leen ANTES de cerrar la vuelta, mientras todavía son
        // "la vuelta actual"; se insertan al final, ya con la fecha de la
        // reapertura, para que caigan en la vuelta nueva.
        const aTecnicosHeredados = await dbConnection.query(
            `SELECT DISTINCT TMO.idUserTecnico
             FROM taller_mano_obra AS TMO
             WHERE TMO.idTaller = :idTaller AND TMO.idUserTecnico > 0
               AND ${ sqlDeVueltaActual('TMO') }
             ORDER BY TMO.idUserTecnico`,
            { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        // La vuelta que se cierra, con su encabezado tal como quedó. Su
        // precio es el del folio menos lo que ya valían las anteriores.
        // Se copia con INSERT ... SELECT para que las fechas no pasen por
        // JS (zona horaria).
        await dbConnection.query(
            `INSERT INTO taller_vueltas
                ( createDate, idTaller, iVuelta, descripcion, fechaIngreso, fechaPrometida, fechaEntrega,
                  idUserEntrega, precioTotal, manoObraPrecio,
                  fechaReapertura, motivoReapertura, idUserCreate, idUserAutoriza )
             SELECT
                :oGetDateNow, T.idTaller, IFNULL( T.iVuelta, 1), T.descripcion, T.fechaIngreso, T.fechaPrometida, T.fechaEntrega,
                S.idUserEntrega,
                ROUND( IFNULL( T.precioTotal, 0) - IFNULL( ( SELECT SUM( TV.precioTotal ) FROM taller_vueltas AS TV WHERE TV.idTaller = T.idTaller ), 0), 2),
                IFNULL( T.manoObraPrecio, 0),
                :oGetDateNow, :sMotivo, :idUserLogON, :auth_idUser
             FROM taller AS T
             INNER JOIN sales AS S ON S.idSale = T.idSale
             WHERE T.idTaller = :idTaller`,
            {
                replacements: { oGetDateNow, sMotivo: sMotivo.substring(0, 500), idUserLogON, auth_idUser, idTaller },
                type: dbConnection.QueryTypes.INSERT, transaction
            }
        );

        // La vuelta nueva arranca en blanco, como un pedido recién hecho.
        // Cliente, vendedor, sucursal y taller de origen no cambian.
        await dbConnection.query(
            `UPDATE taller
             SET iVuelta = :iVueltaNueva, idTallerStatus = :idTallerStatus,
                 descripcion = '', fechaIngreso = :fechaIngreso, fechaPrometida = NULL,
                 fechaEntrega = NULL, manoObraPrecio = 0
             WHERE idTaller = :idTaller`,
            {
                replacements: { iVueltaNueva, idTallerStatus: EST_TALLER.PEDIDO, fechaIngreso: oGetDateNow.substring(0, 10), idTaller },
                type: dbConnection.QueryTypes.UPDATE, transaction
            }
        );

        await dbConnection.query(
            `UPDATE sales SET fechaEntrega = NULL, idUserEntrega = NULL WHERE idSale = :idSale`,
            { replacements: { idSale: oTaller.idSale }, type: dbConnection.QueryTypes.UPDATE, transaction }
        );

        // Firma aprobada del Pedido de la vuelta nueva: deja el folio
        // editable y el rastro de quién autorizó en la bitácora de firmas.
        await dbConnection.query(
            `INSERT INTO taller_firmas_status (createDate, firmaDate, idTaller, idTallerStatus, idUserCreate, firma, idUserFirma, comentario)
             VALUES (:fecha, :fecha, :idTaller, :idTallerStatus, :idUserCreate, 1, :idUserFirma, :comentario)`,
            {
                replacements: {
                    fecha: oGetDateNow, idTaller, idTallerStatus: EST_TALLER.PEDIDO,
                    idUserCreate: idUserLogON, idUserFirma: auth_idUser,
                    comentario: `Garantía reabierta (vuelta ${ iVueltaNueva }): ${ sMotivo }`.substring(0, 500)
                },
                type: dbConnection.QueryTypes.INSERT, transaction
            }
        );

        for (const oTecnico of aTecnicosHeredados) {
            await dbConnection.query(
                `INSERT INTO taller_mano_obra (createDate, idTaller, idSale, idUserTecnico, precio, idCreateUser)
                 VALUES (:createDate, :idTaller, :idSale, :idUserTecnico, 0, :idCreateUser)`,
                {
                    replacements: {
                        createDate: oGetDateNow, idTaller, idSale: oTaller.idSale,
                        idUserTecnico: oTecnico.idUserTecnico, idCreateUser: idUserLogON
                    },
                    type: dbConnection.QueryTypes.INSERT, transaction
                }
            );
        }

        await fn_recalcularUtilidadTaller(idTaller, transaction);

        await transaction.commit();

        res.json({
            status: 0,
            message: `Garantía reabierta: vuelta ${ iVueltaNueva }.`,
            data: { idTaller, iVuelta: iVueltaNueva, idTallerStatus: EST_TALLER.PEDIDO }
        });

    } catch (error) {
        await transaction.rollback();
        res.json({ status: 2, message: 'Sucedió un error inesperado', data: error.message });
    }

};

// ══════════════════════════════════════════════════════════════════════════
// BORRADOR INTERNO DE TALLER (analisis/041-folio-interno-taller-y-rapida.md)
//
// Al abrir "Nuevo taller" / "Nueva rápida" se crea solo un borrador: un
// renglón normal de `taller` en estatus 1 con `bInterno = 1`, cuyo folio
// sale de su propio tipo (`sales_type.sig = 'INT'`). Así hereda todo lo de
// una cotización (editable, sin inventario, sin firmas, sin comisiones) y
// no gasta COTI, TALL ni TALLR. El folio real nace solo con
// `convertirTallerInterno`. El usuario nunca ve el folio del borrador:
// ningún mensaje de aquí lo menciona.
// ══════════════════════════════════════════════════════════════════════════

const MSG_CAPTURA_EXPIRADA = 'La captura expiró, vuelve a abrirla.';

// Tablas *_log de las secciones: tienen su propio `idSale`.
const _TABLAS_LOG_TALLER = [
    'taller_refacciones_log',
    'taller_servicios_externos_log',
    'taller_mano_obra_log',
    'taller_metal_agranel_log',
    'taller_metal_cliente_log',
    'taller_metal_final_log'
];

// Tablas de secciones del folio, por `idTaller`.
const _TABLAS_SECCION_TALLER = [
    'taller_refacciones',
    'taller_servicios_externos',
    'taller_mano_obra',
    'taller_metal_agranel',
    'taller_metal_cliente',
    'taller_metal_final'
];

// Una ORDEN RÁPIDA queda ENTREGADA cuando el cajero cobra todo su saldo:
// ya no hay botón "Entregar". Se llama después de guardar un pago. Solo
// actúa sobre una rápida en Pedido (pendiente de entrega), con importe y
// ya liquidada; cualquier otro folio se ignora.
// Al entregar pasa lo mismo que antes hacía el botón: firma aprobada de
// quien cobró, salida del metal final y destajo de los técnicos, todo en
// una transacción. La comisión del vendedor la carga aparte
// fn_registrarComisionTallerSiPagado.
const _fn_entregarRapidaSiPagada = async(idSale, idUserLogON) => {

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    const transaction = await dbConnection.transaction();

    try {

        const [oFolio] = await dbConnection.query(
            `SELECT T.idTaller, T.idSale, T.precioTotal
             FROM taller AS T
             INNER JOIN sales AS S ON S.idSale = T.idSale AND S.active = 1
             WHERE T.idSale = :idSale
               AND T.active = 1
               AND IFNULL(T.bRapida, 0) = 1
               AND T.bInterno = 0
               AND T.idTallerStatus = :idPedido
             LIMIT 1 FOR UPDATE`,
            { replacements: { idSale, idPedido: EST_TALLER.PEDIDO }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!oFolio) {
            await transaction.rollback();
            return false;
        }

        const nPrecioTotal = Math.round((parseFloat(oFolio.precioTotal) || 0) * 100) / 100;

        if (nPrecioTotal <= 0) {
            await transaction.rollback();
            return false;
        }

        const [oPagos] = await dbConnection.query(
            `SELECT ROUND( IFNULL( SUM( P.pago ), 0), 2) AS cobrado FROM payments AS P
             WHERE P.idRelation = :idSale AND P.relationType IN ('V','A') AND P.active = 1`,
            { replacements: { idSale: oFolio.idSale }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        // Tolerancia de un centavo por redondeos, igual que en la comisión.
        const nCobrado = Math.round((parseFloat(oPagos.cobrado) || 0) * 100) / 100;

        if (Math.round((nCobrado + 0.01) * 100) / 100 < nPrecioTotal) {
            await transaction.rollback();
            return false;
        }

        const idTaller = oFolio.idTaller;

        await _fn_firmarRapida(idTaller, EST_TALLER.ENTREGADO, idUserLogON, oGetDateNow, 'Orden rápida: entregada al liquidar su saldo', transaction);

        const OSQL_Metal = await dbConnection.query(
            `CALL entregarMetalFinalByTaller(:oGetDateNow, :idTaller, :idUserLogON)`,
            { replacements: { oGetDateNow, idTaller, idUserLogON }, type: dbConnection.QueryTypes.RAW, transaction }
        );

        // out_id 0 con "no tiene metal final" no es un error: la mayoría
        // de las rápidas no llevan metal.
        if (OSQL_Metal[0].out_id == 0 && !/no tiene metal final/i.test(OSQL_Metal[0].message || '')) {
            await transaction.rollback();
            console.log(`Rápida ${ idSale } pagada pero no entregada:`, OSQL_Metal[0].message);
            return false;
        }

        await fn_registrarDestajoByTaller(idTaller, oGetDateNow, idUserLogON, transaction);

        await dbConnection.query(
            `UPDATE taller SET idTallerStatus = :idEntregado, fechaEntrega = :oGetDateNow WHERE idTaller = :idTaller`,
            { replacements: { idEntregado: EST_TALLER.ENTREGADO, oGetDateNow, idTaller }, type: dbConnection.QueryTypes.UPDATE, transaction }
        );

        await dbConnection.query(
            `UPDATE sales SET fechaEntrega = :oGetDateNow, idUserEntrega = :idUserLogON WHERE idSale = :idSale`,
            { replacements: { oGetDateNow, idUserLogON, idSale: oFolio.idSale }, type: dbConnection.QueryTypes.UPDATE, transaction }
        );

        await transaction.commit();

        return true;

    } catch (error) {

        if (!transaction.finished) {
            await transaction.rollback();
        }

        throw error;
    }
};

// El tipo del borrador se resuelve por `sig`, nunca por su número.
const _fn_getTipoInterno = async (transaction) => {

    const [oTipo] = await dbConnection.query(
        `SELECT idSaleType FROM sales_type WHERE sig = 'INT' LIMIT 1`,
        { type: dbConnection.QueryTypes.SELECT, transaction }
    );

    return oTipo || null;
};

// Tipo de folio de los trabajos internos (analisis/052), por `sig`. Su
// folio real CONSERVA este tipo en `sales.idSaleType` (no pasa a 5): así
// cobro, ventas, panel y reportes, que reconocen un taller por el 5, lo
// dejan fuera solos.
const SIG_TRABAJO_INTERNO = 'TALLI';

const _fn_getTipoTallerInterno = async (transaction) => {

    const [oTipo] = await dbConnection.query(
        `SELECT idSaleType FROM sales_type WHERE sig = :sig LIMIT 1`,
        { replacements: { sig: SIG_TRABAJO_INTERNO }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    return oTipo || null;
};

// Cliente de los trabajos internos: constante `conf_VioletaInterno`
// (su ID no es el mismo en Local que en producción). Null si falta la
// constante o el cliente ya no existe.
const MSG_SIN_CLIENTE_INTERNO = 'Falta configurar el cliente de trabajos internos (constante conf_VioletaInterno).';

const _fn_getClienteInterno = async (transaction) => {

    const idCustomer = await fn_getConstanteEntero('conf_VioletaInterno', 0, 1);

    if (!(idCustomer > 0)) {
        return null;
    }

    const [oCliente] = await dbConnection.query(
        `SELECT idCustomer, TRIM(CONCAT(IFNULL(name, ''), ' ', IFNULL(lastName, ''))) AS sNombre
         FROM customers WHERE idCustomer = :idCustomer LIMIT 1`,
        { replacements: { idCustomer }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    return oCliente || null;
};

// ¿El taller es un trabajo interno (analisis/052)? También en borrador.
const _fn_esTrabajoInterno = async (idTaller, transaction = null) => {

    const [oFila] = await dbConnection.query(
        `SELECT IFNULL(bTrabajoInterno, 0) AS bTrabajoInterno FROM taller WHERE idTaller = :idTaller LIMIT 1`,
        { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    return !!oFila && Number(oFila.bTrabajoInterno) === 1;
};

// Siguiente folio de un tipo de `sales_type` ('TALL1-24790', ...). El
// CALL y el SELECT de la variable van en la MISMA transacción (ver
// insertGarantiaByTaller): la variable es de sesión y la transacción fija
// una sola conexión. Si la transacción se revierte, el contador también.
const _fn_siguienteFolio = async (idSaleType, idSucursal, idUserLogON, transaction) => {

    await dbConnection.query(
        `CALL getIDs_BySucursal(:idUserC, :idSucursal, :idSaleType, @idFolioNew)`,
        {
            replacements: { idUserC: idUserLogON, idSucursal, idSaleType },
            type: dbConnection.QueryTypes.RAW,
            transaction
        }
    );

    const [oSeq] = await dbConnection.query(
        `SELECT @idFolioNew AS idFolioNew`,
        { type: dbConnection.QueryTypes.SELECT, transaction }
    );

    if (!oSeq || oSeq.idFolioNew === null || oSeq.idFolioNew === undefined) {
        return null;
    }

    const [oSig] = await dbConnection.query(
        `SELECT CONCAT(sig, :idSucursal, '-') AS sig FROM sales_type WHERE idSaleType = :idSaleType LIMIT 1`,
        { replacements: { idSucursal, idSaleType }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    if (!oSig) {
        return null;
    }

    return `${ oSig.sig }${ oSeq.idFolioNew }`;
};

// Cambia el folio de un taller en todas las tablas que lo llevan. Era el
// bloque del destino 2 de updateTallerStatus; ahora lo comparten el paso
// a Pedido y la conversión del borrador. bIncluirLogs: los *_log también
// (solo el borrador, para que su folio no quede en ningún lado).
// idSaleTypeFinal: el tipo que queda en `sales`. 5 para todo taller,
// rápida y cotización; un trabajo interno conserva el suyo (analisis/052).
const _fn_renombrarFolioTaller = async (idTaller, oldIdSale, newIdSale, transaction, bIncluirLogs = false, idSaleTypeFinal = 5) => {

    await dbConnection.query(`SET FOREIGN_KEY_CHECKS = 0`, { transaction, type: dbConnection.QueryTypes.RAW });

    try {

        await dbConnection.query(
            // La nota venía como cotización y al generar el folio pasa a
            // ser taller. Se guarda **5 siempre**, también en las rápidas:
            // el 7 solo da la serie TALLR. Todo el sistema reconoce un
            // folio de taller por `idSaleType = 5` — el cobro, la consulta
            // de ventas, el panel del director y los reportes — y las
            // garantías hacen exactamente lo mismo con su 8. Lo que
            // distingue a una rápida es `taller.bRapida`, no el tipo de
            // venta. El borrador (tipo INT) también queda en 5.
            `UPDATE sales SET idSale = :newIdSale, idSaleType = :idSaleTypeFinal WHERE idSale = :oldIdSale`,
            { replacements: { newIdSale, oldIdSale, idSaleTypeFinal }, type: dbConnection.QueryTypes.UPDATE, transaction }
        );
        await dbConnection.query(
            `UPDATE taller SET idSale = :newIdSale WHERE idTaller = :idTaller`,
            { replacements: { newIdSale, idTaller }, type: dbConnection.QueryTypes.UPDATE, transaction }
        );

        for (const sTabla of _TABLAS_SECCION_TALLER) {
            await dbConnection.query(
                `UPDATE ${ sTabla } SET idSale = :newIdSale WHERE idSale = :oldIdSale`,
                { replacements: { newIdSale, oldIdSale }, type: dbConnection.QueryTypes.UPDATE, transaction }
            );
        }

        await dbConnection.query(
            `UPDATE payments SET idRelation = :newIdSale WHERE idRelation = :oldIdSale`,
            { replacements: { newIdSale, oldIdSale }, type: dbConnection.QueryTypes.UPDATE, transaction }
        );

        if (bIncluirLogs) {
            for (const sTabla of _TABLAS_LOG_TALLER) {
                await dbConnection.query(
                    `UPDATE ${ sTabla } SET idSale = :newIdSale WHERE idTaller = :idTaller AND idSale = :oldIdSale`,
                    { replacements: { newIdSale, oldIdSale, idTaller }, type: dbConnection.QueryTypes.UPDATE, transaction }
                );
            }
        }

    } finally {
        await dbConnection.query(`SET FOREIGN_KEY_CHECKS = 1`, { transaction, type: dbConnection.QueryTypes.RAW });
    }

};

// Paso a Pedido de taller: revisión de refacciones, firma de la rápida,
// folio TALL / TALLR, cambio de folio y salida de las refacciones. Lo
// usan updateTallerStatus (destino 2) y la conversión del borrador.
// No hace COMMIT ni ROLLBACK: eso lo decide quien llama.
// Devuelve { bOK, message, newIdSale }.
// idSaleTypeInterno: solo un trabajo interno (analisis/052) — su tipo da
// la serie TALLI y se queda en `sales`.
const _fn_pasarAPedido = async ({ idTaller, oldIdSale, idSucursal, bEsRapida, oGetDateNow, idUserLogON, transaction, bIncluirLogs = false, idSaleTypeInterno = 0 }) => {

    // Las refacciones de la cotización sacan sus piezas al convertirse en
    // Pedido (analisis/033). Se revisa antes de generar el folio para no
    // gastar un número si no alcanza.
    const oRevisionInv = await fn_aplicarRefaccionesPendientes({
        idTaller, idSale: oldIdSale, oGetDateNow, idUser: idUserLogON, transaction, bSoloValidar: true
    });
    if (!oRevisionInv.bOK) {
        return { bOK: false, message: oRevisionInv.message };
    }

    // Rastro de quién generó la rápida. Va firmada de entrada: nadie tiene
    // que autorizarla, y una firma pendiente dejaría el folio en solo
    // lectura, sin poder capturarle mano de obra ni refacciones.
    if (bEsRapida) {
        await _fn_firmarRapida(idTaller, EST_TALLER.PEDIDO, idUserLogON, oGetDateNow, 'Orden rápida: folio generado', transaction);
    }

    // Tipo solo para la serie del folio (analisis/031).
    const idSaleTypeSerie = idSaleTypeInterno > 0 ? idSaleTypeInterno : ( bEsRapida ? 7 : 5 );
    const newIdSale = await _fn_siguienteFolio(idSaleTypeSerie, idSucursal, idUserLogON, transaction);

    if (!newIdSale) {
        return { bOK: false, message: 'No se pudo generar el folio del pedido.' };
    }

    await _fn_renombrarFolioTaller(idTaller, oldIdSale, newIdSale, transaction, bIncluirLogs, idSaleTypeInterno > 0 ? idSaleTypeInterno : 5);

    // Ya con el folio nuevo, para que el kardex lo diga. Los productos
    // quedaron bloqueados desde la revisión de arriba.
    const oAplicaInv = await fn_aplicarRefaccionesPendientes({
        idTaller, idSale: newIdSale, oGetDateNow, idUser: idUserLogON, transaction
    });
    if (!oAplicaInv.bOK) {
        return { bOK: false, message: oAplicaInv.message };
    }

    return { bOK: true, message: '', newIdSale };
};

// Borra un borrador con todo lo que tenga capturado. Solo actúa si el
// renglón sigue con `bInterno = 1` (tomado FOR UPDATE): un folio real no
// se toca nunca. Devuelve las rutas de las fotos para borrarlas del disco
// DESPUÉS del COMMIT. No hace COMMIT ni ROLLBACK.
const _fn_eliminarTallerInterno = async (idTaller, transaction) => {

    const [oTaller] = await dbConnection.query(
        `SELECT idTaller, idSale, bInterno FROM taller WHERE idTaller = :idTaller LIMIT 1 FOR UPDATE`,
        { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    if (!oTaller || Number(oTaller.bInterno) !== 1) {
        return { bEliminado: false, aArchivos: [] };
    }

    const oTipo = await _fn_getTipoInterno(transaction);

    if (!oTipo) {
        throw new Error('Falta el tipo de folio INT en sales_type.');
    }

    // Fotos del encabezado (idTaller) y del metal del cliente (por
    // idMetalCliente, que en esas fotos va con idTaller = 0).
    const aImagenes = await dbConnection.query(
        `SELECT keyx, nombreImgNew, IFNULL(idMetalCliente, 0) AS idMetalCliente
         FROM taller_metal_cliente_img
         WHERE idTaller = :idTaller
            OR ( IFNULL(idMetalCliente, 0) > 0
                 AND idMetalCliente IN ( SELECT MC.idMetalCliente FROM taller_metal_cliente AS MC WHERE MC.idTaller = :idTaller
                                         UNION
                                         SELECT MCL.idMetalCliente FROM taller_metal_cliente_log AS MCL WHERE MCL.idTaller = :idTaller ) )`,
        { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
    );

    const aArchivos = aImagenes
        .filter(i => i.nombreImgNew)
        .map(i => path.join(__dirname, '../uploads/taller', Number(i.idMetalCliente) > 0 ? 'metales' : 'header', i.nombreImgNew));

    if (aImagenes.length > 0) {
        await dbConnection.query(
            `DELETE FROM taller_metal_cliente_img WHERE keyx IN (:aKeys)`,
            { replacements: { aKeys: aImagenes.map(i => i.keyx) }, type: dbConnection.QueryTypes.DELETE, transaction }
        );
    }

    // Primero los *_log, luego las secciones (los log apuntan a ellas y
    // al folio), luego lo demás que cuelga del taller.
    for (const sTabla of [ ..._TABLAS_LOG_TALLER, ..._TABLAS_SECCION_TALLER, 'taller_firmas_status', 'taller_comisiones', 'taller_responsables_devolucion' ]) {
        await dbConnection.query(
            `DELETE FROM ${ sTabla } WHERE idTaller = :idTaller`,
            { replacements: { idTaller }, type: dbConnection.QueryTypes.DELETE, transaction }
        );
    }

    await dbConnection.query(
        `DELETE FROM taller WHERE idTaller = :idTaller AND bInterno = 1`,
        { replacements: { idTaller }, type: dbConnection.QueryTypes.DELETE, transaction }
    );

    await dbConnection.query(
        `DELETE FROM sales WHERE idSale = :idSale AND idSaleType = :idSaleType`,
        { replacements: { idSale: oTaller.idSale, idSaleType: oTipo.idSaleType }, type: dbConnection.QueryTypes.DELETE, transaction }
    );

    return { bEliminado: true, aArchivos };
};

// Fotos del borrador eliminado: ya sin renglón en la BD. Si un archivo no
// se puede borrar no pasa nada, ya no lo referencia nadie.
const _fn_borrarArchivosTaller = (aArchivos = []) => {
    for (const sArchivo of aArchivos) {
        try {
            if (fs.existsSync(sArchivo)) {
                fs.unlinkSync(sArchivo);
            }
        } catch (error) {
            console.error('No se pudo borrar el archivo del borrador:', error.message);
        }
    }
};

// Crea el borrador al abrir el componente para crear. Vendedor y cliente
// son NOT NULL con FK, así que llevan valores válidos que la pantalla no
// muestra (el usuario que abre y un cliente existente); se reemplazan
// por los capturados al convertir.
const crearTallerInterno = async(req, res = response) => {

    const {
        bRapida = 0,
        bTrabajoInterno = 0,
        idUserLogON,
        idSucursalLogON
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');
    // Un trabajo interno (analisis/052) nunca es rápida.
    const bEsInterno = bTrabajoInterno === true || bTrabajoInterno === 'true' || Number(bTrabajoInterno) === 1;
    const bEsRapida = !bEsInterno && ( bRapida === true || bRapida === 'true' || Number(bRapida) === 1 );

    const transaction = await dbConnection.transaction();

    try {

        const oTipo = await _fn_getTipoInterno(transaction);

        if (!oTipo) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'Falta configurar el catálogo de folios (correr SQL/alter_taller_interno.sql).' });
        }

        let oCliente = null;

        if (bEsInterno) {

            if (!(await _fn_tieneAccion(idUserLogON, 'tall_CrearInterno', transaction))) {
                await transaction.rollback();
                return res.json({ status: 1, message: 'No tienes permiso para crear trabajos internos.' });
            }

            if (!(await _fn_getTipoTallerInterno(transaction))) {
                await transaction.rollback();
                return res.json({ status: 1, message: 'Falta configurar el folio de trabajos internos (correr SQL/insert_trabajo_interno_datos.sql).' });
            }

            // El cliente de un trabajo interno es siempre Violeta.
            oCliente = await _fn_getClienteInterno(transaction);

            if (!oCliente) {
                await transaction.rollback();
                return res.json({ status: 1, message: MSG_SIN_CLIENTE_INTERNO });
            }

        } else {

            [oCliente] = await dbConnection.query(
                `SELECT idCustomer FROM customers ORDER BY IFNULL(active, 0) DESC, idCustomer LIMIT 1`,
                { type: dbConnection.QueryTypes.SELECT, transaction }
            );

            if (!oCliente) {
                await transaction.rollback();
                return res.json({ status: 1, message: 'No hay clientes dados de alta.' });
            }
        }

        const idSale = await _fn_siguienteFolio(oTipo.idSaleType, idSucursalLogON, idUserLogON, transaction);

        if (!idSale) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'No se pudo abrir la captura.' });
        }

        await dbConnection.query(
            `INSERT INTO sales (idSale, createDate, idSucursal, idSeller_idUser, idCustomer, idSaleType, active)
             VALUES (:idSale, :createDate, :idSucursal, :idSeller_idUser, :idCustomer, :idSaleType, 1)`,
            {
                replacements: {
                    idSale,
                    createDate:      oGetDateNow,
                    idSucursal:      idSucursalLogON,
                    idSeller_idUser: idUserLogON,
                    idCustomer:      oCliente.idCustomer,
                    idSaleType:      oTipo.idSaleType
                },
                type: dbConnection.QueryTypes.INSERT,
                transaction
            }
        );

        await dbConnection.query(
            `INSERT INTO taller (idSale, createDate, descripcion, fechaIngreso, fechaPrometida, fechaEntrega, idCustomer, idSucursal, idSeller_idUser, active, idTallerStatus, idCotizacion, bRapida, bInterno, bTrabajoInterno)
             VALUES (:idSale, :createDate, '', :fechaIngreso, NULL, NULL, :idCustomer, :idSucursal, :idSeller_idUser, 1, :idTallerStatus, NULL, :bRapida, 1, :bTrabajoInterno)`,
            {
                replacements: {
                    idSale,
                    createDate:      oGetDateNow,
                    fechaIngreso:    oGetDateNow.substring(0, 10),
                    idCustomer:      oCliente.idCustomer,
                    idSucursal:      idSucursalLogON,
                    idSeller_idUser: idUserLogON,
                    idTallerStatus:  EST_TALLER.COTIZACION,
                    bRapida:         bEsRapida ? 1 : 0,
                    bTrabajoInterno: bEsInterno ? 1 : 0
                },
                type: dbConnection.QueryTypes.INSERT,
                transaction
            }
        );

        const [oNuevo] = await dbConnection.query(
            `SELECT LAST_INSERT_ID() AS idTaller`,
            { type: dbConnection.QueryTypes.SELECT, transaction }
        );

        await transaction.commit();

        res.json({
            status: 0,
            message: 'Listo.',
            data: {
                idTaller: oNuevo.idTaller,
                idSale,
                bTrabajoInterno: bEsInterno,
                // Para pintar el cliente fijo del trabajo interno.
                idCustomer: bEsInterno ? oCliente.idCustomer : 0,
                sCliente: bEsInterno ? oCliente.sNombre : ''
            }
        });

    } catch (error) {

        await transaction.rollback();

        res.json({
            status: 2,
            message: 'Sucedió un error inesperado',
            data: error.message
        });

    }
};

// Vuelve real el borrador: COTIZACION (folio COTI, sigue en estatus 1) o
// PEDIDO (folio TALL / TALLR, estatus 2, por el mismo camino que
// updateTallerStatus). Todo o nada, con el taller tomado FOR UPDATE.
const convertirTallerInterno = async(req, res = response) => {

    const {
        idTaller = 0,
        destino = '',
        idSeller_idUser = 0,
        idCustomer = 0,
        descripcion = '',
        fechaIngreso = '',
        fechaPrometidaEntrega = '',
        precioTotal = 0,
        idUserLogON
    } = req.body;

    const sDestino = String(destino || '').toUpperCase();

    // Trabajo interno (analisis/052): su propio camino, con dos firmas.
    if (sDestino === 'INTERNO') {
        return _fn_convertirTrabajoInterno(req, res);
    }

    if (sDestino !== 'COTIZACION' && sDestino !== 'PEDIDO') {
        return res.json({ status: 1, message: 'No se indicó qué crear.' });
    }

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');
    const fIngreso   = fechaIngreso          ? String(fechaIngreso).substring(0, 10)          : oGetDateNow.substring(0, 10);
    const fPrometida = fechaPrometidaEntrega ? String(fechaPrometidaEntrega).substring(0, 10) : null;

    const transaction = await dbConnection.transaction();

    try {

        const [oTaller] = await dbConnection.query(
            `SELECT idTaller, idSale, idSucursal, IFNULL(bRapida, 0) AS bRapida, bInterno, IFNULL(bTrabajoInterno, 0) AS bTrabajoInterno
             FROM taller WHERE idTaller = :idTaller LIMIT 1 FOR UPDATE`,
            { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!oTaller || Number(oTaller.bInterno) !== 1) {
            await transaction.rollback();
            return res.json({ status: 1, message: MSG_CAPTURA_EXPIRADA, data: { bCapturaExpirada: true } });
        }

        if (Number(oTaller.bTrabajoInterno) === 1) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'Un trabajo interno se crea con "Crear trabajo interno".' });
        }

        if (!String(descripcion || '').trim() || !(Number(idSeller_idUser) > 0) || !(Number(idCustomer) > 0)) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'Debe completar los campos requeridos: Vendedor, Cliente y Descripción' });
        }

        const bEsRapida = Number(oTaller.bRapida) === 1;

        if (sDestino === 'COTIZACION' && bEsRapida) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'Una orden rápida no pasa por cotización.' });
        }

        // Toda rápida lleva importe: queda entregada cuando caja cobra su
        // saldo, y sin importe nunca habría nada que cobrar.
        if (bEsRapida && !( Math.round( ( Number(precioTotal) || 0 ) * 100 ) / 100 > 0 )) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'La orden rápida debe tener importe: captura la mano de obra o lo que lleve antes de generarla.' });
        }

        // El permiso es el mismo que hoy da cada botón en la pantalla.
        const sPermiso = sDestino === 'COTIZACION'
            ? 'tall_CreateEditHeader'
            : ( PERMISO_POR_ESTATUS[ EST_TALLER.PEDIDO ] || 'tall_CreateOrder' );

        if (!(await _fn_tieneAccion(idUserLogON, sPermiso, transaction))) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'No tienes permiso para esta acción.' });
        }

        const oldIdSale = oTaller.idSale;

        // ── Encabezado capturado ──
        await dbConnection.query(
            `UPDATE sales SET idSeller_idUser = :idSeller_idUser, idCustomer = :idCustomer WHERE idSale = :oldIdSale`,
            { replacements: { idSeller_idUser, idCustomer, oldIdSale }, type: dbConnection.QueryTypes.UPDATE, transaction }
        );

        await dbConnection.query(
            `UPDATE taller
             SET descripcion     = :descripcion,
                 fechaIngreso    = :fechaIngreso,
                 fechaPrometida  = :fechaPrometida,
                 idCustomer      = :idCustomer,
                 idSeller_idUser = :idSeller_idUser
             WHERE idTaller = :idTaller`,
            {
                replacements: {
                    descripcion: String(descripcion).substring(0, 5000),
                    fechaIngreso: fIngreso,
                    fechaPrometida: fPrometida,
                    idCustomer,
                    idSeller_idUser,
                    idTaller
                },
                type: dbConnection.QueryTypes.UPDATE,
                transaction
            }
        );

        // ── Folio real ──
        let newIdSale = null;
        let idTallerStatus = EST_TALLER.COTIZACION;

        if (sDestino === 'COTIZACION') {

            newIdSale = await _fn_siguienteFolio(6, oTaller.idSucursal, idUserLogON, transaction);

            if (!newIdSale) {
                await transaction.rollback();
                return res.json({ status: 1, message: 'No se pudo generar el folio de la cotización.' });
            }

            await _fn_renombrarFolioTaller(idTaller, oldIdSale, newIdSale, transaction, true);

            await dbConnection.query(
                `UPDATE taller SET bInterno = 0, createDate = :oGetDateNow, idCotizacion = :newIdSale WHERE idTaller = :idTaller`,
                { replacements: { oGetDateNow, newIdSale, idTaller }, type: dbConnection.QueryTypes.UPDATE, transaction }
            );

        } else {

            const oPedido = await _fn_pasarAPedido({
                idTaller,
                oldIdSale,
                idSucursal: oTaller.idSucursal,
                bEsRapida,
                oGetDateNow,
                idUserLogON,
                transaction,
                bIncluirLogs: true
            });

            if (!oPedido.bOK) {
                await transaction.rollback();
                return res.json({ status: 1, message: oPedido.message });
            }

            newIdSale = oPedido.newIdSale;
            idTallerStatus = EST_TALLER.PEDIDO;

            await dbConnection.query(
                `UPDATE taller
                 SET bInterno = 0, createDate = :oGetDateNow, idTallerStatus = :idTallerStatus, precioTotal = :precioTotal
                 WHERE idTaller = :idTaller`,
                {
                    replacements: {
                        oGetDateNow,
                        idTallerStatus,
                        precioTotal: Math.round( ( Number(precioTotal) || 0 ) * 100 ) / 100,
                        idTaller
                    },
                    type: dbConnection.QueryTypes.UPDATE,
                    transaction
                }
            );

            // Ya es taller o rápida: su metal del cliente entra a la
            // sucursal en el mismo commit (analisis/044). Una cotización
            // no mueve nada.
            const oMetalCliente = await _fn_aplicarMetalClienteTaller(idTaller, oGetDateNow, idUserLogON, transaction);

            if (!oMetalCliente.bOK) {
                await transaction.rollback();
                return res.json({ status: 1, message: oMetalCliente.message });
            }
        }

        // El folio real nace en este momento.
        await dbConnection.query(
            `UPDATE sales SET createDate = :oGetDateNow WHERE idSale = :newIdSale`,
            { replacements: { oGetDateNow, newIdSale }, type: dbConnection.QueryTypes.UPDATE, transaction }
        );

        // La utilidad y las comisiones proyectadas ya con el vendedor real.
        await fn_recalcularUtilidadTaller(idTaller, transaction);

        // Guarda de integridad: `sales` y `taller` con el mismo folio, ya
        // como taller (5) y ya sin la marca de borrador.
        const [oCheck] = await dbConnection.query(
            `SELECT
                ( SELECT COUNT(*) FROM sales WHERE idSale = :newIdSale AND idSaleType = 5 ) AS enSales
                , ( SELECT COUNT(*) FROM taller WHERE idSale = :newIdSale AND idTaller = :idTaller AND bInterno = 0 ) AS enTaller`,
            { replacements: { newIdSale, idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!oCheck || Number(oCheck.enSales) !== 1 || Number(oCheck.enTaller) !== 1) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'No se pudo crear el folio de forma consistente. No se guardó nada.' });
        }

        await transaction.commit();

        const sMensaje = sDestino === 'COTIZACION'
            ? `Cotización ${ newIdSale } creada.`
            : ( bEsRapida ? `Orden rápida ${ newIdSale } generada.` : `Pedido de taller ${ newIdSale } creado.` );

        res.json({
            status: 0,
            message: sMensaje,
            data: { idTaller, idSale: newIdSale, idTallerStatus }
        });

    } catch (error) {

        await dbConnection.query(`SET FOREIGN_KEY_CHECKS = 1`, { transaction, type: dbConnection.QueryTypes.RAW }).catch(() => {});
        await transaction.rollback();

        // Mismo caso que en insertGarantiaByTaller: contadores atrasados.
        const bDuplicado = ( error && error.original && error.original.code === 'ER_DUP_ENTRY' )
            || /Duplicate entry/i.test( ( error && error.message ) || '' );

        res.json({
            status: bDuplicado ? 1 : 2,
            message: bDuplicado
                ? 'El folio generado ya existe. Los contadores de folio están atrasados: correr SQL/fix_ids_bysucursal_realinear.sql.'
                : 'Sucedió un error inesperado',
            data: error.message
        });

    }
};

// "Crear trabajo interno" (analisis/052): el borrador pasa directo a
// Pedido de taller con folio TALLI. Exige dos firmas de personas
// distintas: encargado de taller y encargado de sucursal, cada una con su
// código o rostro (o la autorización especial de cada uno). Cliente fijo
// (constante conf_VioletaInterno) y vendedor = quien crea, sin comisión.
const _fn_convertirTrabajoInterno = async(req, res = response) => {

    const {
        idTaller = 0,
        descripcion = '',
        fechaIngreso = '',
        auth_idUserTaller = 0,
        auth_idUserSucursal = 0,
        idUserLogON
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');
    const fIngreso = fechaIngreso ? String(fechaIngreso).substring(0, 10) : oGetDateNow.substring(0, 10);

    const transaction = await dbConnection.transaction();

    try {

        const [oTaller] = await dbConnection.query(
            `SELECT idTaller, idSale, idSucursal, bInterno, IFNULL(bTrabajoInterno, 0) AS bTrabajoInterno
             FROM taller WHERE idTaller = :idTaller LIMIT 1 FOR UPDATE`,
            { replacements: { idTaller }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!oTaller || Number(oTaller.bInterno) !== 1) {
            await transaction.rollback();
            return res.json({ status: 1, message: MSG_CAPTURA_EXPIRADA, data: { bCapturaExpirada: true } });
        }

        if (Number(oTaller.bTrabajoInterno) !== 1) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'Este folio no es un trabajo interno.' });
        }

        if (!String(descripcion || '').trim()) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'Debe capturar la descripción del trabajo interno.' });
        }

        if (!(await _fn_tieneAccion(idUserLogON, 'tall_CrearInterno', transaction))) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'No tienes permiso para crear trabajos internos.' });
        }

        const oTipo = await _fn_getTipoTallerInterno(transaction);

        if (!oTipo) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'Falta configurar el folio de trabajos internos (correr SQL/insert_trabajo_interno_datos.sql).' });
        }

        const oCliente = await _fn_getClienteInterno(transaction);

        if (!oCliente) {
            await transaction.rollback();
            return res.json({ status: 1, message: MSG_SIN_CLIENTE_INTERNO });
        }

        // ── Las dos firmas ──
        const oFirmaTaller = await _fn_resolverEncargado(oTaller, idUserLogON, Number(auth_idUserTaller) || 0, transaction, ENCARGADO_TALLER_FOLIO, true);

        if (!oFirmaTaller.bOK) {
            await transaction.rollback();
            return res.json({ status: 1, message: `Firma del encargado de taller: ${ oFirmaTaller.message }` });
        }

        const oFirmaSucursal = await _fn_resolverEncargado(oTaller, idUserLogON, Number(auth_idUserSucursal) || 0, transaction, ENCARGADO_SUCURSAL_FOLIO, true);

        if (!oFirmaSucursal.bOK) {
            await transaction.rollback();
            return res.json({ status: 1, message: `Firma del encargado de sucursal: ${ oFirmaSucursal.message }` });
        }

        if (oFirmaTaller.idUserResponsable === oFirmaSucursal.idUserResponsable) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'Las dos firmas deben ser de personas distintas.' });
        }

        const oldIdSale = oTaller.idSale;

        // ── Encabezado: cliente fijo, vendedor = quien crea, sin fecha ──
        await dbConnection.query(
            `UPDATE sales SET idSeller_idUser = :idUserLogON, idCustomer = :idCustomer WHERE idSale = :oldIdSale`,
            { replacements: { idUserLogON, idCustomer: oCliente.idCustomer, oldIdSale }, type: dbConnection.QueryTypes.UPDATE, transaction }
        );

        await dbConnection.query(
            `UPDATE taller
             SET descripcion     = :descripcion,
                 fechaIngreso    = :fechaIngreso,
                 fechaPrometida  = NULL,
                 idCustomer      = :idCustomer,
                 idSeller_idUser = :idUserLogON,
                 bRapida         = 0
             WHERE idTaller = :idTaller`,
            {
                replacements: {
                    descripcion: String(descripcion).substring(0, 5000),
                    fechaIngreso: fIngreso,
                    idCustomer: oCliente.idCustomer,
                    idUserLogON,
                    idTaller
                },
                type: dbConnection.QueryTypes.UPDATE,
                transaction
            }
        );

        // ── Folio real TALLI en Pedido ──
        const oPedido = await _fn_pasarAPedido({
            idTaller,
            oldIdSale,
            idSucursal: oTaller.idSucursal,
            bEsRapida: false,
            oGetDateNow,
            idUserLogON,
            transaction,
            bIncluirLogs: true,
            idSaleTypeInterno: oTipo.idSaleType
        });

        if (!oPedido.bOK) {
            await transaction.rollback();
            return res.json({ status: 1, message: oPedido.message });
        }

        const newIdSale = oPedido.newIdSale;

        await dbConnection.query(
            `UPDATE taller SET bInterno = 0, createDate = :oGetDateNow, idTallerStatus = :idTallerStatus WHERE idTaller = :idTaller`,
            { replacements: { oGetDateNow, idTallerStatus: EST_TALLER.PEDIDO, idTaller }, type: dbConnection.QueryTypes.UPDATE, transaction }
        );

        await dbConnection.query(
            `UPDATE sales SET createDate = :oGetDateNow WHERE idSale = :newIdSale`,
            { replacements: { oGetDateNow, newIdSale }, type: dbConnection.QueryTypes.UPDATE, transaction }
        );

        // ── Firmas aprobadas, con quién firmó ──
        for (const oFirma of [
            { idUser: oFirmaTaller.idUserResponsable, sComentario: 'Trabajo interno: encargado de taller' },
            { idUser: oFirmaSucursal.idUserResponsable, sComentario: 'Trabajo interno: encargado de sucursal' }
        ]) {
            await dbConnection.query(
                `INSERT INTO taller_firmas_status
                    (createDate, firmaDate, idTaller, idTallerStatus, idUserCreate, firma, idUserFirma, comentario)
                 VALUES
                    (:oGetDateNow, :oGetDateNow, :idTaller, :idTallerStatus, :idUserLogON, 1, :idUserFirma, :sComentario)`,
                {
                    replacements: {
                        oGetDateNow, idTaller, idTallerStatus: EST_TALLER.PEDIDO, idUserLogON,
                        idUserFirma: oFirma.idUser, sComentario: oFirma.sComentario
                    },
                    type: dbConnection.QueryTypes.INSERT, transaction
                }
            );
        }

        const oMetalCliente = await _fn_aplicarMetalClienteTaller(idTaller, oGetDateNow, idUserLogON, transaction);

        if (!oMetalCliente.bOK) {
            await transaction.rollback();
            return res.json({ status: 1, message: oMetalCliente.message });
        }

        await fn_recalcularUtilidadTaller(idTaller, transaction);

        // Guarda de integridad: mismo folio en `sales` y `taller`, con su
        // tipo TALLI y ya sin la marca de borrador.
        const [oCheck] = await dbConnection.query(
            `SELECT
                ( SELECT COUNT(*) FROM sales WHERE idSale = :newIdSale AND idSaleType = :idSaleType ) AS enSales
                , ( SELECT COUNT(*) FROM taller WHERE idSale = :newIdSale AND idTaller = :idTaller AND bInterno = 0 AND bTrabajoInterno = 1 ) AS enTaller`,
            { replacements: { newIdSale, idTaller, idSaleType: oTipo.idSaleType }, type: dbConnection.QueryTypes.SELECT, transaction }
        );

        if (!oCheck || Number(oCheck.enSales) !== 1 || Number(oCheck.enTaller) !== 1) {
            await transaction.rollback();
            return res.json({ status: 1, message: 'No se pudo crear el folio de forma consistente. No se guardó nada.' });
        }

        await transaction.commit();

        // El total del folio (lo que costó) con lo capturado en el borrador.
        await _fn_recalcularTotalSaleTaller(newIdSale, idTaller);

        res.json({
            status: 0,
            message: `Trabajo interno ${ newIdSale } creado.`,
            data: { idTaller, idSale: newIdSale, idTallerStatus: EST_TALLER.PEDIDO }
        });

    } catch (error) {

        await dbConnection.query(`SET FOREIGN_KEY_CHECKS = 1`, { transaction, type: dbConnection.QueryTypes.RAW }).catch(() => {});
        await transaction.rollback();

        const bDuplicado = ( error && error.original && error.original.code === 'ER_DUP_ENTRY' )
            || /Duplicate entry/i.test( ( error && error.message ) || '' );

        res.json({
            status: bDuplicado ? 1 : 2,
            message: bDuplicado
                ? 'El folio generado ya existe. Los contadores de folio están atrasados: correr SQL/fix_ids_bysucursal_realinear.sql.'
                : 'Sucedió un error inesperado',
            data: error.message
        });

    }
};

// Al cerrar el modal sin crear: elimina el borrador recibido y, en la
// misma llamada, los borradores con más de 24 horas (los que quedaron
// huérfanos por un navegador cerrado o una sesión perdida). Cada borrador
// en su propia transacción: si uno falla, se revierte ese y se sigue.
// Los recientes no se tocan: pueden estar abiertos por alguien más.
const descartarTallerInterno = async(req, res = response) => {

    const { idTaller = 0 } = req.body;

    let bErrorPropio = false;
    let sError = '';
    let iLimpiados = 0;

    const fn_eliminar = async (idTallerBorrar) => {

        const transaction = await dbConnection.transaction();

        try {
            const oRes = await _fn_eliminarTallerInterno(idTallerBorrar, transaction);
            await transaction.commit();
            _fn_borrarArchivosTaller(oRes.aArchivos);
            return oRes.bEliminado;
        } catch (error) {
            if (!transaction.finished) {
                await transaction.rollback();
            }
            throw error;
        }
    };

    if (Number(idTaller) > 0) {
        try {
            await fn_eliminar(Number(idTaller));
        } catch (error) {
            bErrorPropio = true;
            sError = error.message;
        }
    }

    try {

        // Misma hora que se guardó en createDate (moment, no NOW()).
        const dLimite = moment().subtract(24, 'hours').format('YYYY-MM-DD HH:mm:ss');

        const aViejos = await dbConnection.query(
            `SELECT idTaller FROM taller WHERE bInterno = 1 AND createDate < :dLimite`,
            { replacements: { dLimite }, type: dbConnection.QueryTypes.SELECT }
        );

        for (const oViejo of aViejos) {
            try {
                if (await fn_eliminar(Number(oViejo.idTaller))) {
                    iLimpiados++;
                }
            } catch (error) {
                console.error(`descartarTallerInterno: no se pudo limpiar el borrador ${ oViejo.idTaller }:`, error.message);
            }
        }

    } catch (error) {
        console.error('descartarTallerInterno: limpieza de borradores viejos:', error.message);
    }

    if (bErrorPropio) {
        return res.json({ status: 2, message: 'Sucedió un error inesperado', data: sError });
    }

    res.json({ status: 0, message: 'Listo.', data: { iLimpiados } });
};

module.exports = {
    insertSale
    , getVentasListWithPage
    , getSaleByID
    , insertPayments
    , getPaymentsByIdSaleListWithPage
    , insertSaleByConsignation
    , regresarProductoDeConsignacion

    , getPreCorteCaja
    , getPreEgresosCorteCaja
    , insertCorteCaja
    , insertEgresos

    , disabledEgresos

    , getCorteCajaByID

    , getEgresosByIDCorteCaja

    , getCorteCajaListWithPage

    , disabledSale
    , entregarApartado

    , getConsHistory

    , getEgresoByID
    , disabledPayment
    , getEgresosListWithPage

    , getResumenQuitarRenglon
    , disableSaleDetail

    , editSobreTaller

    , getRepVentasDetailWithPage
    , cbxGetSobreTellerStatusCombo
    , insertIngresos
    , disabledIngresos

    , getPreIngresosCorteCaja

    , getIngresoByID

    , getIngresosByIDCorteCaja

    , getIngresosListWithPage

    , getDatosRelacionadosByIDCorteCaja

    , getRepPagosCanceladosWithPage

    , getRepPagosWithPage
    , getRepPagosResumen

    , addRefaccionTaller
    , deleteRefaccionTaller
    , addServicioExternoTaller
    , deleteServicioExternoTaller
    , saveTallerHeader
    , updateTallerStatus
    , crearTallerInterno
    , convertirTallerInterno
    , descartarTallerInterno
    , getEncargadosByTaller
    , aceptarTallerComoEncargado
    , rechazarTallerComoEncargado
    , regresarEstatusTaller
    , reabrirGarantiaTaller
    , getTallerByID
    , getTallerByIDSeq
    , insertUpdateTallerFirma
    , insertUpdateTallerFirmasMasivo
    , getTallerFirmasHistorial
    , getTallerPaginado
    , getTallerRefaccciones
    , getTallerServiciosExternos
    , cbxGetServiciosExternosCombo
    , addMetalAgranel
    , deleteMetalAgranel
    , getTallerMetalesAgranel
    , addMetalCliente
    , deleteMetalCliente
    , getTallerMetalesCliente
    , getTallerAlertaMetalSucursal
    , addMetalFinal
    , deleteMetalFinal
    , getTallerMetalesFinal
    , uploadMetalClienteImage
    , getMetalClienteImages
    , deleteMetalClienteImage
    , addManoObraTaller
    , deleteManoObraTaller
    , getTallerManoObra
    , updateManoObraPrecio
    , getTallerStatusCat
    , getTallerResponsablesDevolucion
    , insertResponsableDevolucion
    , updateResponsableDevolucion
    , deleteResponsableDevolucion

    , getTalleresParaGarantia
    , insertGarantiaByTaller

    , getTallerDatosCancelacion
    , deleteTallerVacio
    , cancelarTaller
}

