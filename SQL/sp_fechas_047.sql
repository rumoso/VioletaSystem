-- Reportes: filtros de fecha sin función sobre la columna e índice en la
-- tabla temporal del JOIN (analisis/047 de VioletaPlan, T11).
--
-- Generado de la definición vigente de cada SP. Cambia SOLO:
--   * CAST( col AS DATE ) BETWEEN a AND b  ->  col >= a AND col < b + 1 día
--     (mismo rango de días completos; así se usa el índice de fecha);
--   * un índice en la tabla temporal por la columna con la que se une
--     (antes el JOIN recorría la tabla temporal completa por cada renglón).
-- Mismos parámetros, columnas y resultados. Se crean SIN cláusula DEFINER.
--
-- Cómo correrlo:  mysql -u <admin> -p <base> < sp_fechas_047.sql

DELIMITER $$

-- rep_getUtilidades: 3 filtro(s) de fecha, 1 índice(s) en tabla temporal
DROP PROCEDURE IF EXISTS `rep_getUtilidades`$$
CREATE PROCEDURE `rep_getUtilidades`(
IN p_startDate VARCHAR(500)
, IN p_endDate VARCHAR(500)
, IN p_idSucursal INT
, IN idSeller_idUser BIGINT
, IN p_idGroup INT

, IN p_idUserC BIGINT
)
BEGIN

SET SESSION TRANSACTION ISOLATION LEVEL READ UNCOMMITTED ;

	SET @iRows = 0;
	
	-- Crear la tabla temporal
	CREATE TEMPORARY TABLE salesListSec (
		id BIGINT AUTO_INCREMENT,
		idSale VARCHAR(100),
		idSaleDetail BIGINT,
		PRIMARY KEY (id)
		, INDEX ix_salesListSec_idSale ( idSale )
	) ENGINE=InnoDB;
    
	CREATE TEMPORARY TABLE amountProseced (
		id BIGINT AUTO_INCREMENT,
		idSale VARCHAR(100),
		costSale FLOAT,
		impSale FLOAT,
		impSaleThis FLOAT,
		paymentsHist FLOAT,
		paymentsRange FLOAT,
		ventaDesc VARCHAR(5000),
		PRIMARY KEY (id)
	) ENGINE=InnoDB;
    
	INSERT INTO amountProseced
	(
		idSale
		, costSale
		, impSale
		, impSaleThis
		, paymentsHist
		, paymentsRange
		, ventaDesc
	)
	-- Mostrar los datos de la tabla temporal
	SELECT

	S.idSale
	,IFNULL(
		(
			SELECT SUM( SDD.cost * SDD.cantidad )
			FROM salesdetail AS SDD
			INNER JOIN products AS PPP ON SDD.idProduct = PPP.idProduct
			WHERE
				SDD.active = 1
				AND SDD.idSale = S.idSale
				AND
				(
					p_idGroup = 0
					OR PPP.idGroup = p_idGroup
				)
			GROUP BY S.idSale
		), 0) AS costSale

	,IFNULL(
		(
			SELECT SUM( SDD.importe )
			FROM salesdetail AS SDD
			INNER JOIN products AS PPP ON SDD.idProduct = PPP.idProduct
			WHERE
				SDD.active = 1
				AND SDD.idSale = S.idSale
			GROUP BY S.idSale
		), 0) AS impSale

	,IFNULL(
		(
			SELECT SUM( SDD.importe )
			FROM salesdetail AS SDD
			INNER JOIN products AS PPP ON SDD.idProduct = PPP.idProduct
			WHERE
				SDD.active = 1
				AND SDD.idSale = S.idSale
				AND
				(
					p_idGroup = 0
					OR PPP.idGroup = p_idGroup
				)
			GROUP BY S.idSale
		), 0) AS impSaleThis

	,IFNULL(
		(
			SELECT SUM( pago )
			FROM payments AS P2
			WHERE
				P2.active = 1
				AND P2.idRelation = S.idSale
				AND
				(
					LENGTH( p_startDate ) > 0
					AND LENGTH( p_endDate ) > 0
					AND P2.createDate < CAST( p_startDate AS DATE )
				)
			GROUP BY S.idSale
		), 0) AS paymentsHist

	,IFNULL(
		(
			SELECT SUM( pago )
			FROM payments AS P3
			WHERE
				P3.active = 1
				AND P3.idRelation = S.idSale
				AND
				(
					p_startDate = ''
					OR P3.createDate >= CAST( p_startDate AS DATE ) AND P3.createDate < CAST( p_endDate AS DATE ) + INTERVAL 1 DAY
				)
			GROUP BY S.idSale

		), 0) AS paymentsRange

	,IFNULL(
	(
		SELECT GROUP_CONCAT( PPP.name )
		FROM salesdetail AS SDD
		INNER JOIN products AS PPP ON SDD.idProduct = PPP.idProduct
		WHERE
			SDD.active = 1
			AND SDD.idSale = S.idSale
			AND
			(
				p_idGroup = 0
				OR PPP.idGroup = p_idGroup
			)
		GROUP BY S.idSale
	), 0) AS ventaDesc

	
	FROM payments AS P
	INNER JOIN sales AS S ON S.active = 1 AND P.idRelation = S.idSale
	INNER JOIN sucursalesconfig AS SC ON S.idSucursal = SC.idSucursal
	INNER JOIN salesdetail AS SD ON SD.active = 1 AND S.idSale = SD.idSale
	INNER JOIN products AS PP ON SD.idProduct = PP.idProduct
	WHERE
		P.active = 1
		AND SC.idUser = p_idUserC
		AND
		(
			p_startDate = ''
			OR P.createDate >= CAST( p_startDate AS DATE ) AND P.createDate < CAST( p_endDate AS DATE ) + INTERVAL 1 DAY
		)
		AND
		(
			p_idSucursal = 0
			OR S.idSucursal = p_idSucursal
		)
		AND
		(
			idSeller_idUser = 0
			OR S.idSeller_idUser = idSeller_idUser
		)
		AND
		(
			p_idGroup = 0
			OR PP.idGroup = p_idGroup
		)
	GROUP BY P.idRelation, S.idSale;

	SET @sumUtilidad = 0;

	SET @sumUtilidad =
	IFNULL(
	(
		SELECT
			ROUND( SUM(
							( 
								( ( paymentsHist + paymentsRange ) * ( ( impSaleThis * 100 / impSale ) / 100 ) ) - costSale
							)
						) ,2)
		FROM amountProseced AS S
		WHERE ( ( ( paymentsHist + paymentsRange ) * ( ( impSaleThis * 100 / impSale ) / 100 ) ) - costSale ) > 0
	), 0);

	SELECT
	S.idSale
	, S.costSale
	, S.impSale
	, S.impSaleThis
	, S.paymentsHist
	, S.paymentsRange

	, ( ( impSaleThis * 100 / impSale ) / 100 ) AS porcentaje

	, ( ( paymentsHist + paymentsRange ) * ( ( impSaleThis * 100 / impSale ) / 100 ) ) - costSale AS fUtilidad

	, @sumUtilidad AS sumUtilidad

	, ventaDesc
	
	FROM amountProseced AS S
	WHERE ( ( ( paymentsHist + paymentsRange ) * ( ( impSaleThis * 100 / impSale ) / 100 ) ) - costSale ) > 0
	;
    
    DROP TABLE salesListSec;
    DROP TABLE amountProseced;

 SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ ;

END$$

-- getInfFinanciera: 3 filtro(s) de fecha, 1 índice(s) en tabla temporal
DROP PROCEDURE IF EXISTS `getInfFinanciera`$$
CREATE PROCEDURE `getInfFinanciera`(
IN p_startDate VARCHAR(500)
, IN p_endDate VARCHAR(500)
, IN p_idSucursal INT
, IN idSeller_idUser BIGINT
, IN p_idGroup INT

, IN p_idUserC BIGINT
)
BEGIN

SET SESSION TRANSACTION ISOLATION LEVEL READ UNCOMMITTED ;

	SET @iRows = 0;
	
	-- Crear la tabla temporal
	CREATE TEMPORARY TABLE salesListSec (
		id BIGINT AUTO_INCREMENT,
		idSale VARCHAR(100),
		idSaleDetail BIGINT,
		PRIMARY KEY (id)
		, INDEX ix_salesListSec_idSale ( idSale )
	) ENGINE=InnoDB;
    
	CREATE TEMPORARY TABLE amountProseced (
		id BIGINT AUTO_INCREMENT,
		idSale VARCHAR(100),
		costSale FLOAT,
		costSaleThis FLOAT,
		impSale FLOAT,
		impSaleThis FLOAT,
		paymentsHist FLOAT,
		paymentsRange FLOAT,
		ventaDesc VARCHAR(5000),
		PRIMARY KEY (id)
	) ENGINE=InnoDB;
    
	INSERT INTO amountProseced
	(
		idSale
		, costSale
		, costSaleThis
		, impSale
		, impSaleThis
		, paymentsHist
		, paymentsRange
		, ventaDesc
	)
	-- Mostrar los datos de la tabla temporal
	SELECT

	S.idSale
	,IFNULL(
		(
			SELECT SUM( SDD.cost * SDD.cantidad )
			FROM salesdetail AS SDD
			INNER JOIN products AS PPP ON PPP.active = 1 AND SDD.idProduct = PPP.idProduct
			WHERE
				SDD.active = 1
				AND SDD.idSale = S.idSale
			GROUP BY S.idSale
		), 0) AS costSale
		
	,IFNULL(
		(
			SELECT SUM( SDD.cost * SDD.cantidad )
			FROM salesdetail AS SDD
			INNER JOIN products AS PPP ON PPP.active = 1 AND SDD.idProduct = PPP.idProduct
			WHERE
				SDD.active = 1
				AND SDD.idSale = S.idSale
				AND
				(
					p_idGroup = 0
					OR PPP.idGroup = p_idGroup
				)
			GROUP BY S.idSale
		), 0) AS costSaleThis

	,IFNULL(
		(
			SELECT SUM( SDD.importe )
			FROM salesdetail AS SDD
			INNER JOIN products AS PPP ON PPP.active = 1 AND SDD.idProduct = PPP.idProduct
			WHERE
				SDD.active = 1
				AND SDD.idSale = S.idSale
			GROUP BY S.idSale
		), 0) AS impSale

	,IFNULL(
		(
			SELECT SUM( SDD.importe )
			FROM salesdetail AS SDD
			INNER JOIN products AS PPP ON PPP.active = 1 AND SDD.idProduct = PPP.idProduct
			WHERE
				SDD.active = 1
				AND SDD.idSale = S.idSale
				AND
				(
					p_idGroup = 0
					OR PPP.idGroup = p_idGroup
				)
			GROUP BY S.idSale
		), 0) AS impSaleThis

	,IFNULL(
		(
			SELECT SUM( pago )
			FROM payments AS P2
			WHERE
				P2.active = 1
				AND P2.idRelation = S.idSale
                AND P2.idFormaPago <> 5 -- NO APLICA EL PAGO ELENCTRÓNICO
				AND
				(
					LENGTH( p_startDate ) > 0
					AND LENGTH( p_endDate ) > 0
					AND P2.createDate < CAST( p_startDate AS DATE )
				)
			GROUP BY S.idSale
		), 0) AS paymentsHist

	,IFNULL(
		(
			SELECT SUM( pago )
			FROM payments AS P3
			WHERE
				P3.active = 1
				AND P3.idRelation = S.idSale
                AND P3.idFormaPago <> 5 -- NO APLICA EL PAGO ELENCTRÓNICO
				AND
				(
					p_startDate = ''
					OR P3.createDate >= CAST( p_startDate AS DATE ) AND P3.createDate < CAST( p_endDate AS DATE ) + INTERVAL 1 DAY
				)
			GROUP BY S.idSale

		), 0) AS paymentsRange

	,IFNULL(
	(
		SELECT GROUP_CONCAT( PPP.name )
		FROM salesdetail AS SDD
		INNER JOIN products AS PPP ON PPP.active = 1 AND SDD.idProduct = PPP.idProduct
		WHERE
			SDD.active = 1
			AND SDD.idSale = S.idSale
			AND
			(
				p_idGroup = 0
				OR PPP.idGroup = p_idGroup
			)
		GROUP BY S.idSale
	), 0) AS ventaDesc

	
	FROM payments AS P
	INNER JOIN sales AS S ON S.active = 1 AND P.idRelation = S.idSale
	INNER JOIN sucursalesconfig AS SC ON S.idSucursal = SC.idSucursal
	INNER JOIN salesdetail AS SD ON SD.active = 1 AND S.idSale = SD.idSale
	INNER JOIN products AS PP ON PP.active = 1 AND SD.idProduct = PP.idProduct
	WHERE
		P.active = 1
		AND SC.idUser = p_idUserC
        AND P.idFormaPago <> 5 -- NO APLICA EL PAGO ELENCTRÓNICO
		AND S.idSaleType NOT IN( 5 ) -- NO APLICA LAS VENTAS DE TALLER
		AND
		(
			p_startDate = ''
			OR P.createDate >= CAST( p_startDate AS DATE ) AND P.createDate < CAST( p_endDate AS DATE ) + INTERVAL 1 DAY
		)
		AND
		(
			p_idSucursal = 0
			OR S.idSucursal = p_idSucursal
		)
		AND
		(
			idSeller_idUser = 0
			OR S.idSeller_idUser = idSeller_idUser
		)
		AND
		(
			p_idGroup = 0
			OR PP.idGroup = p_idGroup
		)
	GROUP BY P.idRelation, S.idSale;

	SET @sumUtilidad = 0;

	SET @sumUtilidad =
	IFNULL(
	(
		SELECT
			ROUND( SUM(
							( 
								( ( paymentsHist + paymentsRange ) * ( ( impSaleThis * 100 / impSale ) / 100 ) ) - costSaleThis
							)
						) ,2)
		FROM amountProseced AS S
		WHERE ( ( ( paymentsHist + paymentsRange ) * ( ( impSaleThis * 100 / impSale ) / 100 ) ) - costSaleThis ) > 0
	), 0);
	
	SET @sumCostoDeLoVendido = 0;

	SET @sumCostoDeLoVendido =
	IFNULL(
	(
		SELECT
			ROUND( SUM(
							( 
								( ( CASE WHEN ( paymentsHist + paymentsRange ) >= costSale THEN costSale ELSE ( paymentsHist + paymentsRange ) END ) * ( ( costSaleThis * 100 / costSale ) / 100 ) )
							)
						) ,2)
		FROM amountProseced AS S
		WHERE ( ( ( paymentsHist + paymentsRange ) * ( ( impSaleThis * 100 / impSale ) / 100 ) ) - costSaleThis ) > 0
	), 0);
	
	SET @sumPriceDeLoVendido = 0;
	
	SET @sumPriceDeLoVendido =
	IFNULL(
	(
		SELECT
			ROUND( SUM(
							( 
								( ( paymentsHist + paymentsRange ) * ( ( impSaleThis * 100 / impSale ) / 100 ) )
							)
						) ,2)
		FROM amountProseced AS S
		WHERE ( ( ( paymentsHist + paymentsRange ) * ( ( impSaleThis * 100 / impSale ) / 100 ) ) - costSaleThis ) > 0
	), 0);

	SELECT
	S.idSale
	, S.costSaleThis
	, S.impSale
	, S.impSaleThis
	, S.paymentsHist
	, S.paymentsRange

	, ( ( impSaleThis * 100 / impSale ) / 100 ) AS porcentaje

	, ( ( paymentsHist + paymentsRange ) * ( ( impSaleThis * 100 / impSale ) / 100 ) ) - costSaleThis AS fUtilidad

	, ROUND( @sumUtilidad ,2) AS sumUtilidad
	, ROUND( @sumCostoDeLoVendido ,2) AS sumCostoDeLoVendido
	, ROUND( @sumPriceDeLoVendido ,2) AS sumPriceDeLoVendido
	, ROUND( ( ( @sumPriceDeLoVendido - @sumCostoDeLoVendido ) / @sumCostoDeLoVendido ) * 100 ,2) AS margenUtilidad

	, ventaDesc
	
	FROM amountProseced AS S
	WHERE ( ( ( paymentsHist + paymentsRange ) * ( ( impSaleThis * 100 / impSale ) / 100 ) ) - costSaleThis ) > 0
	;
    
    DROP TABLE salesListSec;
    DROP TABLE amountProseced;

 SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ ;

END$$

-- getTestUtilidades: 3 filtro(s) de fecha, 1 índice(s) en tabla temporal
DROP PROCEDURE IF EXISTS `getTestUtilidades`$$
CREATE PROCEDURE `getTestUtilidades`(
IN p_startDate VARCHAR(500)
, IN p_endDate VARCHAR(500)

, IN p_idSucursal INT
)
BEGIN

SET SESSION TRANSACTION ISOLATION LEVEL READ UNCOMMITTED ;

	SET @iRows = 0;
	
	-- Crear la tabla temporal
	CREATE TEMPORARY TABLE salesListSec (
	  id BIGINT AUTO_INCREMENT,
	  idSale VARCHAR(100),
	  PRIMARY KEY (id)
		, INDEX ix_salesListSec_idSale ( idSale )
	) ENGINE=InnoDB;

	-- Insertar datos en la tabla temporal
	INSERT INTO salesListSec (idSale)
	SELECT P.idRelation
	FROM payments AS P
	INNER JOIN sales AS S ON S.active = 1 AND P.idRelation = S.idSale
	INNER JOIN salesdetail AS SD ON SD.active = 1 AND S.idSale = SD.idSale
	WHERE
		P.active = 1
		AND P.createDate >= CAST( p_startDate AS DATE ) AND P.createDate < CAST( p_endDate AS DATE ) + INTERVAL 1 DAY
	GROUP BY P.idRelation;



	CREATE TEMPORARY TABLE salesProseced (
		id BIGINT AUTO_INCREMENT,
		idSale VARCHAR(100),
		costSale FLOAT,
		impSale FLOAT,
		paymentsHist FLOAT,
		paymentsRange FLOAT,
		PRIMARY KEY (id)
	) ENGINE=InnoDB;


	INSERT INTO salesProseced
	(
		idSale
		, costSale
		, impSale
		, paymentsHist
		, paymentsRange
	)
	-- Mostrar los datos de la tabla temporal
	SELECT

	S.idSale
	,IFNULL(
		(
			SELECT SUM( cost * cantidad )
			FROM salesdetail AS SD
			WHERE
				SD.active = 1
				AND SD.idSale = S.idSale
		), 0) AS costSale

	,IFNULL(
		(
			SELECT SUM( importe )
			FROM salesdetail AS SD
			WHERE
				SD.active = 1
				AND SD.idSale = S.idSale
		), 0) AS impSale

	,IFNULL(
		(
			SELECT SUM( pago )
			FROM payments AS P
			WHERE
				P.active = 1
				AND P.idRelation = S.idSale
				AND P.createDate < CAST( p_startDate AS DATE )

		), 0) AS paymentsHist

	,IFNULL(
		(
			SELECT SUM( pago )
			FROM payments AS P
			WHERE
				P.active = 1
				AND P.idRelation = S.idSale
				AND P.createDate >= CAST( p_startDate AS DATE ) AND P.createDate < CAST( p_endDate AS DATE ) + INTERVAL 1 DAY

		), 0) AS paymentsRange

	
	FROM sales AS S
	INNER JOIN salesListSec AS SL ON S.idSale = SL.idSale;

	SET @sumUtilidad = 0;

	SET @sumUtilidad =
	IFNULL(
	(
		SELECT
		ROUND( SUM( ( paymentsHist + paymentsRange ) - costSale ) ,2)
		FROM salesProseced AS S
	), 0);

	SELECT
	S.idSale
	, S.costSale
	, S.impSale
	, S.paymentsHist
	, S.paymentsRange

	, ( paymentsHist + paymentsRange ) - costSale AS fUtilidad

	, @sumUtilidad AS sumUtilidad

	,IFNULL(
	(
		SELECT GROUP_CONCAT( P.name )
		FROM salesdetail AS SD
		INNER JOIN products AS P ON SD.idProduct = P.idProduct
		WHERE SD.idSale = S.idSale
		AND SD.active = 1
	), 0) AS ventaDesc
	
	FROM salesProseced AS S
	WHERE ( ( paymentsHist + paymentsRange ) - costSale ) > 0
	;

 SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ ;

END$$

-- getRepPagosCanceladosWithPage: 1 filtro(s) de fecha, 0 índice(s) en tabla temporal
DROP PROCEDURE IF EXISTS `getRepPagosCanceladosWithPage`$$
CREATE PROCEDURE `getRepPagosCanceladosWithPage`(
IN p_idUser BIGINT
, IN p_createDateStart VARCHAR(500)
, IN p_createDateEnd VARCHAR(500)
, IN p_idCustomer BIGINT
, IN p_idSale VARCHAR(100)
, IN p_idPayment VARCHAR(100)

, IN p_search VARCHAR(500)
, IN p_start INT
, IN p_limiter INT

, IN p_idSucursal INT
)
BEGIN
SET SESSION TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;

	SET @iRows = 0;
	
	CREATE TEMPORARY TABLE paymentCanceladosListSec (
		id BIGINT AUTO_INCREMENT,
		idPayment VARCHAR(100),
		PRIMARY KEY(id)
	) ENGINE=InnoDB;
	
	INSERT INTO paymentCanceladosListSec( idPayment )
	SELECT
	PC.idPayment
	FROM payments_canceled AS PC
	INNER JOIN payments AS P ON PC.idPayment = P.idPayment
	INNER JOIN sales AS S ON P.idRelation = S.idSale
	INNER JOIN sucursalesconfig AS SC ON S.idSucursal = SC.idSucursal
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
			OR PC.createDate >= CAST( p_createDateStart AS DATE ) AND PC.createDate < CAST( p_createDateEnd AS DATE ) + INTERVAL 1 DAY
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
		);
    
    SET @iRows = ( SELECT COUNT(*) FROM paymentCanceladosListSec );
    
    SELECT
	@iRows AS iRows
	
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
	
	FROM payments_canceled AS PC
	INNER JOIN payments AS P ON PC.idPayment = P.idPayment
	INNER JOIN sales AS S ON P.idRelation = S.idSale
	INNER JOIN sucursales AS SS ON S.idSucursal = SS.idSucursal
	INNER JOIN paymentCanceladosListSec AS temp ON PC.idPayment = temp.idPayment
	INNER JOIN users AS U ON S.idSeller_idUser = U.idUser
	INNER JOIN customers AS C ON S.idCustomer = C.idCustomer
	LEFT JOIN corte_caja_ingresos AS CCI ON CCI.idPayment = PC.idPayment
    ORDER BY PC.createDate DESC
	LIMIT p_start, p_limiter;
	
	DROP TABLE paymentCanceladosListSec;

 SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ ;

END$$

-- getPhysicalInventoryListWithPage: 1 filtro(s) de fecha, 0 índice(s) en tabla temporal
DROP PROCEDURE IF EXISTS `getPhysicalInventoryListWithPage`$$
CREATE PROCEDURE `getPhysicalInventoryListWithPage`(
IN p_startDate VARCHAR(50)
, IN p_endDate VARCHAR(50)
, IN p_idSucursal INT
, IN p_idFamily BIGINT
, IN p_idGroup BIGINT

, IN p_search VARCHAR(500)
, IN p_start INT
, IN p_limiter INT
)
BEGIN

SET SESSION TRANSACTION ISOLATION LEVEL READ UNCOMMITTED ;

	SET @iRows = 0;

	CREATE TEMPORARY TABLE ODataTemp (
		id BIGINT AUTO_INCREMENT,
		idRelation VARCHAR(100),
		PRIMARY KEY(id)
	) ENGINE=InnoDB;


	INSERT INTO ODataTemp( idRelation )
	SELECT DISTINCT
	T.idRelation
	FROM
	(
		SELECT
		PII.idPhysicalInventory AS idRelation
		FROM physical_inventory AS PII
		INNER JOIN physical_inventory_detail AS PID ON PII.idPhysicalInventory = PID.idPhysicalInventory
		INNER JOIN products AS P ON P.active = 1 AND PID.idProduct = P.idProduct
		WHERE
		(
			p_startDate = ''
			OR PII.createDate >= CAST( p_startDate AS DATE ) AND PII.createDate < CAST( p_endDate AS DATE ) + INTERVAL 1 DAY
		)
		AND
		(
			p_idSucursal = 0
			OR PII.idSucursal = p_idSucursal
		)
		AND
		(
			p_idFamily = 0
			OR P.idFamily = p_idFamily
		)
		AND
		(
			p_idGroup = 0
			OR P.idGroup = p_idGroup
		)
	) AS T;

	SET @iRows = ( SELECT COUNT(*) FROM ODataTemp );

	SELECT
	@iRows AS iRows
	, PII.idPhysicalInventory
	, DATE_FORMAT( PII.createDate, '%d-%m-%Y') AS createDateDate
	, DATE_FORMAT( PII.createDate, '%h:%i:%s %p') AS createDateHours
	, PIS.idStatus
	, PIS.name AS statusName
	, S.name AS sucursalName
	, U.name AS userName
	, PII.bOK
    , PII.bBlock
	, PII.active
	, (
		SELECT GROUP_CONCAT(DISTINCT G.name ORDER BY G.name SEPARATOR ', ')
		FROM physical_inventory_detail AS PIDG
		INNER JOIN products AS PG ON PG.idProduct = PIDG.idProduct
		LEFT JOIN `groups` AS G ON G.idGroup = PG.idGroup
		WHERE PIDG.idPhysicalInventory = PII.idPhysicalInventory
	) AS gruposDesc
	, (
		SELECT GROUP_CONCAT(DISTINCT F.name ORDER BY F.name SEPARATOR ', ')
		FROM physical_inventory_detail AS PIDF
		INNER JOIN products AS PF ON PF.idProduct = PIDF.idProduct
		LEFT JOIN families AS F ON F.idFamily = PF.idFamily
		WHERE PIDF.idPhysicalInventory = PII.idPhysicalInventory
	) AS familiasDesc
	FROM physical_inventory AS PII
	INNER JOIN physical_inventory_status AS PIS ON PII.idStatus = PIS.idStatus
	INNER JOIN sucursales AS S ON PII.idSucursal = S.idSucursal
	INNER JOIN users AS U ON PII.idUser = U.idUser
	INNER JOIN ODataTemp AS T ON PII.idPhysicalInventory = T.idRelation
	ORDER BY PII.keyx DESC
	LIMIT p_start, p_limiter;

	DROP TABLE ODataTemp;

 SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ ;

END$$

DELIMITER ;
