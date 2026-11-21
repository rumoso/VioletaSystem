const { response } = require('express');
const moment = require('moment');

const { dbConnection } = require('../database/config');
const { fn_tieneAccion } = require('../helpers/permisos');

const getMetalInventarioSaldos = async(req, res = response) => {

    const {
        tipoPropietario = ''
        , idPropietario = 0

        , idUserLogON
        , idSucursalLogON
    } = req.body;

    try{

        var OSQL = await dbConnection.query(
            `call getMetalInventarioSaldos(:tipoPropietario, :idPropietario)`,
            { replacements: { tipoPropietario, idPropietario }, type: dbConnection.QueryTypes.RAW }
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
};

// Movimientos que tocan al origen (entran o salen de él)
const _sqlFiltroOrigen = `
    ( ( T.tipoOrigen = :tipoPropietario AND T.idOrigen = :idPropietario )
      OR ( T.tipoDestino = :tipoPropietario AND T.idDestino = :idPropietario ) )`;

const getMetalInventarioTrack = async(req, res = response) => {

    const {
        tipoPropietario
        , idPropietario
        , idProduct = 0
        , tipoMetal = ''
        , startDate = ''
        , endDate = ''

        , limiter = 10
        , start = 0

        , idUserLogON
        , idSucursalLogON
    } = req.body;

    try{

        // La sucursal solo guarda fino: su detalle se pide por metal (oro o
        // plata) y trae los movimientos de cualquier kilataje/ley, porque
        // todos le entran o le salen como fino. El técnico se pide por producto.
        const sTipoMetal = String(tipoMetal || '').toLowerCase();
        const sBarCodeMetal = sTipoMetal === 'oro' ? 'METAL-ORO-%' : ( sTipoMetal === 'plata' ? 'METAL-PLATA-%' : '' );

        const replacements = {
            tipoPropietario, idPropietario,
            sBarCodeMetal,
            idProduct: sBarCodeMetal ? 0 : ( parseInt(idProduct) || 0 ),
            startDate: startDate ? startDate.substring(0, 10) : null,
            endDate: endDate ? endDate.substring(0, 10) : null,
            start: parseInt(start) || 0,
            limiter: parseInt(limiter) || 10
        };

        const sWhere = `
            WHERE ${ _sqlFiltroOrigen }
            AND ( :idProduct = 0 OR T.idProduct = :idProduct )
            AND ( :sBarCodeMetal = '' OR P.barCode LIKE :sBarCodeMetal )
            AND ( :startDate IS NULL OR T.createDate >= CAST(:startDate AS DATE) )
            AND ( :endDate IS NULL OR T.createDate < CAST(:endDate AS DATE) + INTERVAL 1 DAY )`;

        const oCount = await dbConnection.query(
            `SELECT COUNT(*) AS iRows
             FROM metal_inventario_track AS T
             INNER JOIN products AS P ON P.idProduct = T.idProduct
             ${ sWhere }`,
            { replacements, type: dbConnection.QueryTypes.SELECT }
        );

        const OSQL = await dbConnection.query(
            `SELECT
                T.idMetalInventarioTrack,
                T.createDate,
                DATE_FORMAT( T.createDate, '%d-%m-%Y %h:%i %p' ) AS createDateDesc,
                T.tipoMovimiento,
                T.tipoOrigen,
                T.idOrigen,
                CASE T.tipoOrigen
                    WHEN 'SUCURSAL' THEN CONCAT( SO.name, ' - Sucursal' )
                    WHEN 'TECNICO' THEN CONCAT( UO.name, ' - Técnico' )
                    WHEN 'CLIENTE' THEN CONCAT( IFNULL(CO.name,''), ' ', IFNULL(CO.lastName,''), ' - Cliente' )
                    ELSE 'Externo' END AS origenDesc,
                T.tipoDestino,
                T.idDestino,
                CASE T.tipoDestino
                    WHEN 'SUCURSAL' THEN CONCAT( SD.name, ' - Sucursal' )
                    WHEN 'TECNICO' THEN CONCAT( UD.name, ' - Técnico' )
                    WHEN 'CLIENTE' THEN CONCAT( IFNULL(CD.name,''), ' ', IFNULL(CD.lastName,''), ' - Cliente' )
                    ELSE 'Externo' END AS destinoDesc,
                T.idProduct,
                P.barCode,
                P.name AS productName,
                CASE WHEN P.barCode LIKE 'METAL-ORO-%' THEN 'oro' ELSE 'plata' END AS tipoMetal,
                CAST( SUBSTRING_INDEX( P.barCode, '-', -1 ) AS DECIMAL(18,2) ) AS medida,
                T.gramos,
                T.gramosFino,
                -- 1 = le entra al origen consultado, -1 = le sale
                CASE WHEN T.tipoDestino = :tipoPropietario AND T.idDestino = :idPropietario THEN 1 ELSE -1 END AS iSigno,
                T.idTaller,
                T.idSale,
                T.referencia,
                T.idCreateUser,
                UC.name AS createUserDesc,
                T.idUserFirma,
                UF.name AS firmaUserDesc,
                T.firmaDate,
                DATE_FORMAT( T.firmaDate, '%d-%m-%Y %h:%i %p' ) AS firmaDateDesc
            FROM metal_inventario_track AS T
            INNER JOIN products AS P ON P.idProduct = T.idProduct
            LEFT JOIN sucursales AS SO ON T.tipoOrigen = 'SUCURSAL' AND SO.idSucursal = T.idOrigen
            LEFT JOIN users AS UO ON T.tipoOrigen = 'TECNICO' AND UO.idUser = T.idOrigen
            LEFT JOIN customers AS CO ON T.tipoOrigen = 'CLIENTE' AND CO.idCustomer = T.idOrigen
            LEFT JOIN sucursales AS SD ON T.tipoDestino = 'SUCURSAL' AND SD.idSucursal = T.idDestino
            LEFT JOIN users AS UD ON T.tipoDestino = 'TECNICO' AND UD.idUser = T.idDestino
            LEFT JOIN customers AS CD ON T.tipoDestino = 'CLIENTE' AND CD.idCustomer = T.idDestino
            LEFT JOIN users AS UC ON UC.idUser = T.idCreateUser
            LEFT JOIN users AS UF ON UF.idUser = T.idUserFirma
            ${ sWhere }
            ORDER BY T.createDate DESC, T.idMetalInventarioTrack DESC
            LIMIT :start, :limiter`,
            { replacements, type: dbConnection.QueryTypes.SELECT }
        );

        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: {
                count: oCount[0].iRows,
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
};

// Saldo al día del origen por producto: lo que entra menos lo que sale,
// en gramos del kilataje/ley original y en el fino guardado por movimiento.
const getMetalInventarioResumen = async(req, res = response) => {

    const {
        tipoPropietario
        , idPropietario

        , idUserLogON
        , idSucursalLogON
    } = req.body;

    try{

        // La sucursal SIEMPRE maneja solo oro fino y plata fina: todo lo que
        // le entra o le sale se cuenta por su equivalente en fino, venga en
        // el kilataje/ley que venga (ella convierte). Un renglón por metal.
        if (String(tipoPropietario || '').toUpperCase() === 'SUCURSAL') {

            const OFino = await dbConnection.query(
                `SELECT
                    PF.idProduct,
                    PF.barCode,
                    PF.name AS productName,
                    R.tipoMetal,
                    CAST( SUBSTRING_INDEX( PF.barCode, '-', -1 ) AS DECIMAL(18,2) ) AS medida,
                    ROUND( R.gramosFino, 2 ) AS gramos,
                    ROUND( R.gramosFino, 2 ) AS gramosFino,
                    R.iMovimientos
                FROM (
                    SELECT
                        CASE WHEN P.barCode LIKE 'METAL-ORO-%' THEN 'oro' ELSE 'plata' END AS tipoMetal,
                        SUM( CASE WHEN T.tipoDestino = :tipoPropietario AND T.idDestino = :idPropietario THEN T.gramosFino ELSE 0 END
                           - CASE WHEN T.tipoOrigen = :tipoPropietario AND T.idOrigen = :idPropietario THEN T.gramosFino ELSE 0 END ) AS gramosFino,
                        COUNT(*) AS iMovimientos
                    FROM metal_inventario_track AS T
                    INNER JOIN products AS P ON P.idProduct = T.idProduct
                    WHERE ${ _sqlFiltroOrigen }
                    GROUP BY tipoMetal
                ) AS R
                INNER JOIN products AS PF
                    ON PF.barCode = CASE WHEN R.tipoMetal = 'oro' THEN 'METAL-ORO-24' ELSE 'METAL-PLATA-1000' END
                ORDER BY R.tipoMetal`,
                { replacements: { tipoPropietario, idPropietario }, type: dbConnection.QueryTypes.SELECT }
            );

            return res.json({
                status: 0,
                message: "Ejecutado correctamente.",
                data: {
                    rows: OFino
                }
            });

        }

        const OSQL = await dbConnection.query(
            `SELECT
                R.idProduct,
                P.barCode,
                P.name AS productName,
                CASE WHEN P.barCode LIKE 'METAL-ORO-%' THEN 'oro' ELSE 'plata' END AS tipoMetal,
                CAST( SUBSTRING_INDEX( P.barCode, '-', -1 ) AS DECIMAL(18,2) ) AS medida,
                ROUND( R.gramos, 1 ) AS gramos,
                ROUND( R.gramosFino, 2 ) AS gramosFino,
                R.iMovimientos
            FROM (
                SELECT
                    T.idProduct,
                    SUM( CASE WHEN T.tipoDestino = :tipoPropietario AND T.idDestino = :idPropietario THEN T.gramos ELSE 0 END
                       - CASE WHEN T.tipoOrigen = :tipoPropietario AND T.idOrigen = :idPropietario THEN T.gramos ELSE 0 END ) AS gramos,
                    SUM( CASE WHEN T.tipoDestino = :tipoPropietario AND T.idDestino = :idPropietario THEN T.gramosFino ELSE 0 END
                       - CASE WHEN T.tipoOrigen = :tipoPropietario AND T.idOrigen = :idPropietario THEN T.gramosFino ELSE 0 END ) AS gramosFino,
                    COUNT(*) AS iMovimientos
                FROM metal_inventario_track AS T
                WHERE ${ _sqlFiltroOrigen }
                GROUP BY T.idProduct
            ) AS R
            INNER JOIN products AS P ON P.idProduct = R.idProduct
            ORDER BY tipoMetal, medida DESC`,
            { replacements: { tipoPropietario, idPropietario }, type: dbConnection.QueryTypes.SELECT }
        );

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
};

const addMetalInventarioMovimiento = async(req, res = response) => {

    const {
        tipoMovimiento = 'ENTRADA'
        , tipoOrigen = 'EXTERNO'
        , idOrigen = 0
        , tipoDestino
        , idDestino
        , idProduct
        , gramos = 0
        , referencia = ''
        , auth_idUser = 0

        , idUserLogON
        , idSucursalLogON
    } = req.body;

    const oGetDateNow = moment().format('YYYY-MM-DD HH:mm:ss');

    let transaction = null;

    try{

        // Cada movimiento manual tiene su permiso. Antes solo lo revisaba
        // la pantalla, así que una llamada directa se lo saltaba.
        const sOrigen = String(tipoOrigen || '').toUpperCase();
        const sDestino = String(tipoDestino || '').toUpperCase();

        let sPermiso = '';

        if (sOrigen === 'EXTERNO' && sDestino === 'SUCURSAL') {
            sPermiso = 'tall_MetalInvAltaSucursal';
        } else if (sOrigen === 'SUCURSAL' && sDestino === 'TECNICO') {
            sPermiso = 'tall_MetalInvTraspasoTecnico';
        } else if (sOrigen === 'TECNICO' && sDestino === 'SUCURSAL') {
            sPermiso = 'tall_MetalInvTransferir';
        } else {
            return res.json({ status: 1, message: 'Ese movimiento de metal no se registra a mano.' });
        }

        if (!(await fn_tieneAccion(idUserLogON, sPermiso))) {
            return res.json({ status: 1, message: 'No tienes permiso para registrar este movimiento de metal.' });
        }

        // Traspaso sucursal → técnico: el técnico que recibe firma de
        // recibido (código o rostro) y debe ser exactamente el destino.
        const bFirmaRecibido = sOrigen === 'SUCURSAL' && sDestino === 'TECNICO';

        if (bFirmaRecibido) {

            if (!(Number(auth_idUser) > 0)) {
                return res.json({ status: 1, message: 'Falta la firma de recibido del técnico.' });
            }

            if (Number(auth_idUser) !== Number(idDestino)) {
                return res.json({ status: 1, message: 'Quien firma debe ser el técnico que recibe el metal.' });
            }

            if (!(await fn_tieneAccion(auth_idUser, 'tall_MetalInvRecibir'))) {
                return res.json({ status: 1, message: 'El técnico no tiene permiso para firmar de recibido el metal.' });
            }

        }

        // Datos del producto: metal, kilataje/ley y su equivalente en fino
        const oProducto = await dbConnection.query(
            `SELECT name, barCode,
                CASE WHEN barCode LIKE 'METAL-ORO-%' THEN 'oro' ELSE 'plata' END AS tipoMetal,
                CAST( SUBSTRING_INDEX( barCode, '-', -1 ) AS DECIMAL(18,2) ) AS medida
             FROM products
             WHERE idProduct = :idProduct AND barCode LIKE 'METAL-%' AND active = 1
             LIMIT 1`,
            { replacements: { idProduct: idProduct || 0 }, type: dbConnection.QueryTypes.SELECT }
        );

        if (oProducto.length === 0) {
            return res.json({ status: 1, message: 'El producto no es un producto de metal válido.' });
        }

        const sTipoMetal = oProducto[0].tipoMetal;
        const sMetalFino = sTipoMetal === 'oro' ? 'oro fino' : 'plata fina';
        const sBarCodeFino = sTipoMetal === 'oro' ? 'METAL-ORO-24' : 'METAL-PLATA-1000';
        const nGramos = Math.round( ( parseFloat(gramos) || 0 ) * 100 ) / 100;
        const nGramosFino = Math.round( nGramos * parseFloat(oProducto[0].medida) / ( sTipoMetal === 'oro' ? 24 : 1000 ) * 100 ) / 100;

        // A la sucursal solo le entra oro fino o plata fina.
        if (sOrigen === 'EXTERNO' && oProducto[0].barCode !== sBarCodeFino) {
            return res.json({ status: 1, message: `A la sucursal solo se le da entrada como ${ sMetalFino }.` });
        }

        transaction = await dbConnection.transaction();

        // No se puede sacar más de lo que el origen tiene. La sucursal
        // entrega el kilataje/ley que se pida, pero se le descuenta en fino.
        if (sOrigen === 'SUCURSAL' || sOrigen === 'TECNICO') {

            const oSaldo = await dbConnection.query(
                sOrigen === 'SUCURSAL'
                    ? `SELECT IFNULL( SUM(MI.gramos), 0 ) AS gramos
                       FROM metal_inventario AS MI
                       INNER JOIN products AS P ON P.idProduct = MI.idProduct
                       WHERE MI.tipoPropietario = 'SUCURSAL' AND MI.idPropietario = :idOrigen AND P.barCode = :sBarCodeFino`
                    : `SELECT IFNULL( SUM(MI.gramos), 0 ) AS gramos
                       FROM metal_inventario AS MI
                       WHERE MI.tipoPropietario = 'TECNICO' AND MI.idPropietario = :idOrigen AND MI.idProduct = :idProduct`,
                { replacements: { idOrigen: idOrigen || 0, idProduct, sBarCodeFino }, type: dbConnection.QueryTypes.SELECT, transaction }
            );

            const nDisponible = Math.round( ( parseFloat(oSaldo[0].gramos) || 0 ) * 100 ) / 100;
            const nNecesario = sOrigen === 'SUCURSAL' ? nGramosFino : nGramos;

            if (nNecesario > nDisponible) {
                await transaction.rollback();
                transaction = null;
                return res.json({
                    status: 1,
                    message: sOrigen === 'SUCURSAL'
                        ? `La sucursal solo tiene ${ nDisponible } g de ${ sMetalFino } y este traspaso ocupa ${ nNecesario } g.`
                        : `El técnico solo tiene ${ nDisponible } g de ${ oProducto[0].name }.`
                });
            }

        }

        var OSQL = await dbConnection.query(
            `call insertMetalInventarioMovimiento(:oGetDateNow, :tipoMovimiento, :tipoOrigen, :idOrigen, :tipoDestino, :idDestino, :idProduct, :gramos, :referencia, :idUserLogON)`,
            { replacements: {
                oGetDateNow, tipoMovimiento,
                tipoOrigen, idOrigen: idOrigen || 0,
                tipoDestino, idDestino: idDestino || 0,
                idProduct, gramos, referencia, idUserLogON
            }, type: dbConnection.QueryTypes.RAW, transaction }
        )

        if (!(OSQL[0].out_id > 0)) {
            await transaction.rollback();
            transaction = null;
            return res.json({ status: 1, message: OSQL[0].message });
        }

        if (bFirmaRecibido) {

            // metalInventario_apply inserta UN renglón de track por llamada.
            // LAST_INSERT_ID() no sirve: después del track el SP inserta en
            // metal_inventario y eso lo mueve. Se ubica el renglón por sus
            // datos (createDate = oGetDateNow, mismo origen/destino/producto/
            // usuario, aún sin firma) dentro de esta misma transacción.
            const [, iAfectados] = await dbConnection.query(
                `UPDATE metal_inventario_track
                 SET idUserFirma = :auth_idUser, firmaDate = :oGetDateNow
                 WHERE createDate = :oGetDateNow
                   AND tipoOrigen = 'SUCURSAL' AND idOrigen = :idOrigen
                   AND tipoDestino = 'TECNICO' AND idDestino = :idDestino
                   AND idProduct = :idProduct
                   AND idCreateUser = :idUserLogON
                   AND idUserFirma IS NULL
                 ORDER BY idMetalInventarioTrack DESC
                 LIMIT 1`,
                { replacements: {
                    auth_idUser: Number(auth_idUser), oGetDateNow,
                    idOrigen: idOrigen || 0, idDestino: idDestino || 0,
                    idProduct, idUserLogON
                }, type: dbConnection.QueryTypes.UPDATE, transaction }
            );

            if (!(iAfectados > 0)) {
                await transaction.rollback();
                transaction = null;
                return res.json({ status: 1, message: 'No se pudo registrar la firma de recibido; el traspaso no se guardó.' });
            }

        }

        await transaction.commit();
        transaction = null;

        res.json({
            status: 0,
            message: OSQL[0].message
        });

    }catch(error){

        if (transaction) {
            try { await transaction.rollback(); } catch (e) {}
        }

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

const cbxGetProductosMetal = async(req, res = response) => {

    try{

        var OSQL = await dbConnection.query(
            `SELECT idProduct, barCode, name,
                CASE WHEN barCode LIKE 'METAL-ORO-%' THEN 'oro' ELSE 'plata' END AS tipoMetal,
                CAST( SUBSTRING_INDEX( barCode, '-', -1 ) AS DECIMAL(18,2) ) AS medida
            FROM products
            WHERE barCode LIKE 'METAL-%' AND active = 1
            ORDER BY tipoMetal, medida DESC`,
            { type: dbConnection.QueryTypes.SELECT }
        )

        res.json({
            status: 0,
            message: "Ejecutado correctamente.",
            data: OSQL
        });

    }catch(error){

        res.json({
            status: 2,
            message: "Sucedió un error inesperado",
            data: error.message
        });

    }
};

module.exports = {
    getMetalInventarioSaldos
    , getMetalInventarioTrack
    , getMetalInventarioResumen
    , addMetalInventarioMovimiento
    , cbxGetProductosMetal
}
