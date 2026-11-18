-- Reporte de pagos: filtro por vendedor de la venta.
--
-- Agrega el parámetro p_idSeller a getRepPagosWithPage y getRepPagosSUM
-- (va después de p_idCorteCaja). Con 0 no filtra; con un idUser deja solo
-- los pagos de las ventas de ese vendedor (sales.idSeller_idUser), que es
-- el que ya muestra la columna "Vendedor" del reporte.
--
-- El resto de cada procedimiento queda igual. Se crean SIN cláusula
-- DEFINER, así que el dueño es quien corra el script (ver
-- SQL/fix_definer_sps.sql).
--
-- OJO: cambia el número de parámetros. El Back nuevo ya manda el valor;
-- correr este script junto con esa versión del Back, porque el Back
-- anterior llamaría con un parámetro de menos y el reporte tronaría.
--
-- Cómo correrlo:  mysql -u <admin> -p <base> < sp_getRepPagos_vendedor.sql

DELIMITER $$

DROP PROCEDURE IF EXISTS `getRepPagosWithPage`$$
CREATE PROCEDURE `getRepPagosWithPage`(
IN p_idUser BIGINT
, IN p_createDateStart VARCHAR(500)
, IN p_createDateEnd VARCHAR(500)
, IN p_idCustomer BIGINT
, IN p_idSale VARCHAR(100)
, IN p_idPayment VARCHAR(100)
, IN p_idCorteCaja VARCHAR(100)
, IN p_idSeller BIGINT

, IN p_search VARCHAR(500)
, IN p_start INT
, IN p_limiter INT

, IN p_idSucursal INT
)
BEGIN
SET SESSION TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;

	SET @iRows = 0;
	
	CREATE TEMPORARY TABLE paymentListSec (
		id BIGINT AUTO_INCREMENT,
		idPayment VARCHAR(100),
		PRIMARY KEY(id)
	) ENGINE=InnoDB;
	
	INSERT INTO paymentListSec( idPayment )
	SELECT
	P.idPayment
	FROM payments AS P
	INNER JOIN sales AS S ON P.idRelation = S.idSale
	INNER JOIN sucursalesconfig AS SC ON S.idSucursal = SC.idSucursal
	LEFT JOIN corte_caja_ingresos AS CCI ON CCI.idPayment = P.idPayment AND CCI.idCorteCaja = p_idCorteCaja
	WHERE
		SC.idUser = p_idUser
		AND
		(
			p_idSucursal = 0
			OR S.idSucursal = p_idSucursal
		)
		AND
		(
			p_createDateStart = ''
			OR CAST( P.createDate AS DATE ) BETWEEN CAST( p_createDateStart AS DATE ) AND CAST( p_createDateEnd AS DATE )
		)
		AND
		(
			p_idCustomer = 0
			OR S.idCustomer = p_idCustomer
		)
		AND
		(
			p_idSale = ''
			OR S.idSale = p_idSale
		)
		AND
		(
			p_idPayment = ''
			OR P.idPayment = p_idPayment
		)
		AND
		(
			p_idCorteCaja = ''
			OR CCI.idCorteCaja IS NOT NULL
		)
		AND
		(
			p_idSeller = 0
			OR S.idSeller_idUser = p_idSeller
		)
		;
    
    SET @iRows = ( SELECT COUNT(*) FROM paymentListSec );
    
    SELECT
	@iRows AS iRows
	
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
	
	, IFNULL( CCI.idCorteCaja ,'') AS idCorteCaja
	
	FROM payments AS P
	INNER JOIN sales AS S ON P.idRelation = S.idSale
	INNER JOIN sucursales AS SS ON S.idSucursal = SS.idSucursal
	INNER JOIN paymentListSec AS temp ON P.idPayment = temp.idPayment
	INNER JOIN users AS U ON S.idSeller_idUser = U.idUser
	INNER JOIN customers AS C ON S.idCustomer = C.idCustomer
	LEFT JOIN corte_caja_ingresos AS CCI ON CCI.idPayment = P.idPayment
    ORDER BY P.keyx DESC
	LIMIT p_start, p_limiter;
    
    DROP TABLE paymentListSec;

 SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ ;

END$$

DROP PROCEDURE IF EXISTS `getRepPagosSUM`$$
CREATE PROCEDURE `getRepPagosSUM`(
IN p_idUser BIGINT
, IN p_createDateStart VARCHAR(500)
, IN p_createDateEnd VARCHAR(500)
, IN p_idCustomer BIGINT
, IN p_idSale VARCHAR(100)
, IN p_idPayment VARCHAR(100)
, IN p_idCorteCaja VARCHAR(100)
, IN p_idSeller BIGINT

, IN p_search VARCHAR(500)
, IN p_start INT
, IN p_limiter INT

, IN p_idSucursal INT
)
BEGIN
SET SESSION TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;

	SELECT
	ROUND( SUM(P.pago ) ,2) AS sumPagos
	FROM payments AS P
	INNER JOIN sales AS S ON P.idRelation = S.idSale
	INNER JOIN sucursalesconfig AS SC ON S.idSucursal = SC.idSucursal
	LEFT JOIN corte_caja_ingresos AS CCI ON CCI.idPayment = P.idPayment AND CCI.idCorteCaja = p_idCorteCaja
	WHERE
		SC.idUser = p_idUser
		AND
		(
			p_idSucursal = 0
			OR S.idSucursal = p_idSucursal
		)
		AND
		(
			p_createDateStart = ''
			OR CAST( P.createDate AS DATE ) BETWEEN CAST( p_createDateStart AS DATE ) AND CAST( p_createDateEnd AS DATE )
		)
		AND
		(
			p_idCustomer = 0
			OR S.idCustomer = p_idCustomer
		)
		AND
		(
			p_idSale = ''
			OR S.idSale = p_idSale
		)
		AND
		(
			p_idPayment = ''
			OR P.idPayment = p_idPayment
		)
		AND
		(
			p_idCorteCaja = ''
			OR CCI.idCorteCaja IS NOT NULL
		)
		AND
		(
			p_idSeller = 0
			OR S.idSeller_idUser = p_idSeller
		)
		;

 SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ ;

END$$

DELIMITER ;
