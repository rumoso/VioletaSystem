// Los renglones de la lista de Taller, en un solo lugar (analisis/053).
//
// Los usan la lista normal (`getTallerPaginado`) y la consulta que abre
// el panel del director (`getTallerConjunto`): así la pantalla pinta
// exactamente lo mismo venga de donde venga. Solo cambia el filtro.
//
// Replacements que necesitan: :payActive (1 activos, 0 cancelados) y
// :hoy ('AAAA-MM-DD' del negocio, mandado desde Node: la sesión de MySQL
// está en +00:00 y CURDATE() por la tarde ya da mañana).

const { sqlDeVueltaActual } = require('./tallerVueltas');

// ── Abonado de UN folio ──
// Se suma por folio, con el índice de idRelation: solo para los folios de
// la página, o para los que pasan los demás filtros cuando se pide
// Pendientes/Pagadas (analisis/047).
const _SQL_ABONADO_TALLER = `(
                SELECT ROUND( SUM(PP.pago), 2)
                FROM payments AS PP
                WHERE PP.relationType IN ('V','A')
                  AND PP.active = :payActive
                  AND PP.idRelation = T.idSale
            )`;

// Fecha prometida vencida: el trabajo sigue en el taller (Cotización,
// Pedido o Asignado) y la fecha prometida al cliente ya pasó. Desde
// Finalizado/Mostrador el taller ya cumplió (la pieza espera al
// cliente), y un folio sin fecha prometida (rápidas) nunca vence.
const _SQL_DIAS_VENCIDO_TALLER = `
            CASE WHEN T.idTallerStatus IN (1, 2, 3)
                  AND T.fechaPrometida IS NOT NULL
                  AND DATE(T.fechaPrometida) < :hoy
                 THEN DATEDIFF(:hoy, DATE(T.fechaPrometida))
                 ELSE 0
            END
        `;

// SELECT de los renglones, sin ORDER BY ni LIMIT. `sFiltro` va después de
// los JOIN de siempre: más JOIN (sucursal, conjunto) y el WHERE.
const fn_sqlTallerRenglones = (sFiltro) => `
            SELECT
                T.idTaller
                , T.idSale
                , T.createDate
                , DATE_FORMAT(T.createDate, '%d-%m-%Y')      AS createDateDate
                , DATE_FORMAT(T.createDate, '%h:%i:%s %p')   AS createDateHours
                , IFNULL(T.descripcion, '')                  AS descripcion
                , IFNULL(T.fechaIngreso, '')                 AS fechaIngreso
                , IFNULL(T.fechaPrometida, '')               AS fechaPrometida
                , IFNULL(T.fechaEntrega, '')                 AS fechaEntrega
                , T.idCustomer
                , CONCAT(C.lastName, ' ', C.name, ' - ', C.tel, ' - ', C.address) AS customerDesc
                , T.idSucursal
                , SS.name                                    AS sucursalDesc
                , T.idSeller_idUser
                , CONCAT('#', U.idUser, ' - ', U.name)       AS sellerDesc
                , T.active
                , T.idTallerStatus
                , TSC.nombre                                 AS statusName
                , 5                                          AS idSaleType
                , IFNULL(T.bRapida, 0)                       AS bRapida
                , IFNULL(T.bTrabajoInterno, 0)               AS bTrabajoInterno
                , IFNULL(DATE_FORMAT(T.cancelDate, '%d-%m-%Y %h:%i %p'), '') AS cancelDateDesc
                , IFNULL(T.motivoCancelacion, '')            AS motivoCancelacion
                , IFNULL(UC.name, '')                        AS cancelUserDesc
                , IFNULL(DATE_FORMAT(T.fechaPrometida, '%d-%m-%Y'), '') AS fechaPrometidaDesc
                , ${_SQL_DIAS_VENCIDO_TALLER}                          AS diasVencido
                , CASE WHEN T.idTallerStatus IN (1, 2, 3)
                        AND DATE(T.fechaPrometida) = :hoy
                       THEN 1 ELSE 0
                  END                                        AS bVenceHoy
                , ROUND(IFNULL(T.precioTotal, 0), 2)         AS total
                , ROUND(IFNULL(${_SQL_ABONADO_TALLER}, 0), 2)        AS abonado
                -- Un trabajo interno no se cobra: nunca tiene saldo (analisis/052).
                , CASE WHEN T.bTrabajoInterno = 1 THEN 0
                       ELSE ROUND(IFNULL(T.precioTotal, 0) - IFNULL(${_SQL_ABONADO_TALLER}, 0), 2) END AS pendingAmount
                , IFNULL((
                    SELECT ROUND(SUM(PP2.pago), 2)
                    FROM payments AS PP2
                    INNER JOIN corte_caja_ingresos AS CCI ON PP2.idPayment = CCI.idPayment
                    WHERE PP2.active = 1
                      AND PP2.relationType IN ('V','A')
                      AND PP2.idRelation = T.idSale
                      AND PP2.idFormaPago <> 5
                    GROUP BY PP2.idRelation
                ), 0)                                        AS pagosYaEnCorte
                , (
                    SELECT IFNULL(TFS.firma, 0)
                    FROM taller_firmas_status AS TFS
                    WHERE TFS.idTaller = T.idTaller
                      AND TFS.idTallerStatus = T.idTallerStatus
                      AND ${ sqlDeVueltaActual('TFS') }
                    ORDER BY TFS.idFirma DESC
                    LIMIT 1
                )                                            AS firmaStatus
                , (
                    SELECT CASE WHEN TFS2.firma = 1 THEN 'Aprobado'
                                WHEN TFS2.firma = 2 THEN 'Rechazado'
                                ELSE 'Sin Revisar'
                           END
                    FROM taller_firmas_status AS TFS2
                    WHERE TFS2.idTaller = T.idTaller
                      AND TFS2.idTallerStatus = T.idTallerStatus
                      AND ${ sqlDeVueltaActual('TFS2') }
                    ORDER BY TFS2.idFirma DESC
                    LIMIT 1
                )                                            AS firmaDesc
                , (
                    SELECT COUNT(*)
                    FROM taller_mano_obra AS TMO
                    WHERE TMO.idTaller = T.idTaller
                      AND ${ sqlDeVueltaActual('TMO') }
                )                                            AS totalTecnicos
            FROM taller AS T
            INNER JOIN taller_status_cat AS TSC ON T.idTallerStatus = TSC.idTallerStatus
            INNER JOIN sucursales        AS SS  ON T.idSucursal      = SS.idSucursal
            INNER JOIN users             AS U   ON T.idSeller_idUser = U.idUser
            INNER JOIN customers         AS C   ON T.idCustomer      = C.idCustomer
            LEFT JOIN  users             AS UC  ON T.idCancelUser    = UC.idUser
            ${sFiltro}`;

module.exports = {
    _SQL_ABONADO_TALLER,
    _SQL_DIAS_VENCIDO_TALLER,
    fn_sqlTallerRenglones
};
