-- Reportes de utilidad e información financiera en una pasada
-- (analisis/047 de VioletaPlan, T12). Correr DESPUÉS de sp_fechas_047.sql.
--
-- Antes, por cada venta del rango se hacían 6-7 subconsultas (costo,
-- importe, pagos previos, pagos del rango, descripción). Ahora se calculan
-- en una pasada por renglones y otra por pagos sobre las ventas del rango,
-- con las mismas condiciones. Mismos parámetros, columnas, orden y
-- resultados. Se crean SIN cláusula DEFINER.
--
-- Cómo correrlo:  mysql -u <admin> -p <base> < sp_utilidad_047.sql

DELIMITER $$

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
    
	-- Ventas del rango (mismo filtro que antes), una vez.
	INSERT INTO salesListSec ( idSale )
	SELECT S.idSale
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

	-- Copias para poder usarla en varias tablas derivadas (MySQL no reabre
	-- una tabla temporal dentro de la misma consulta).
	CREATE TEMPORARY TABLE salesListSec2 ( idSale VARCHAR(100), INDEX ix_v2 ( idSale ) ) ENGINE=InnoDB;
	CREATE TEMPORARY TABLE salesListSec3 ( idSale VARCHAR(100), INDEX ix_v3 ( idSale ) ) ENGINE=InnoDB;
	INSERT INTO salesListSec2 ( idSale ) SELECT idSale FROM salesListSec;
	INSERT INTO salesListSec3 ( idSale ) SELECT idSale FROM salesListSec;

	-- Montos de cada venta en UNA pasada por renglones y otra por pagos
	-- (antes: 6-7 subconsultas por venta). Mismas condiciones que antes.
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
	SELECT
		T.idSale
		, IFNULL( D.costSale, 0)
		, IFNULL( D.impSale, 0)
		, IFNULL( D.impSaleThis, 0)
		, IFNULL( PG.paymentsHist, 0)
		, IFNULL( PG.paymentsRange, 0)
		, IFNULL( D.ventaDesc, 0)
	FROM salesListSec AS T
	LEFT JOIN
	(
		SELECT
			SDD.idSale
			, SUM( CASE WHEN ( p_idGroup = 0 OR PPP.idGroup = p_idGroup ) THEN SDD.cost * SDD.cantidad END ) AS costSale
			, SUM( SDD.importe ) AS impSale
			, SUM( CASE WHEN ( p_idGroup = 0 OR PPP.idGroup = p_idGroup ) THEN SDD.importe END ) AS impSaleThis
			, GROUP_CONCAT( CASE WHEN ( p_idGroup = 0 OR PPP.idGroup = p_idGroup ) THEN PPP.name END ) AS ventaDesc
		FROM salesListSec2 AS T2
		INNER JOIN salesdetail AS SDD ON SDD.idSale = T2.idSale AND SDD.active = 1
		INNER JOIN products AS PPP ON SDD.idProduct = PPP.idProduct
		GROUP BY SDD.idSale
	) AS D ON D.idSale = T.idSale
	LEFT JOIN
	(
		SELECT
			P2.idRelation
			, SUM( CASE WHEN LENGTH( p_startDate ) > 0 AND LENGTH( p_endDate ) > 0
			             AND P2.createDate < CAST( p_startDate AS DATE ) THEN P2.pago END ) AS paymentsHist
			, SUM( CASE WHEN p_startDate = ''
			             OR ( P2.createDate >= CAST( p_startDate AS DATE ) AND P2.createDate < CAST( p_endDate AS DATE ) + INTERVAL 1 DAY )
			            THEN P2.pago END ) AS paymentsRange
		FROM salesListSec3 AS T3
		INNER JOIN payments AS P2 ON P2.idRelation = T3.idSale
		WHERE P2.active = 1
		GROUP BY P2.idRelation
	) AS PG ON PG.idRelation = T.idSale
	ORDER BY T.id;

	DROP TABLE salesListSec2;
	DROP TABLE salesListSec3;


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
    
	-- Ventas del rango (mismo filtro que antes), una vez.
	INSERT INTO salesListSec ( idSale )
	SELECT S.idSale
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

	-- Copias para poder usarla en varias tablas derivadas (MySQL no reabre
	-- una tabla temporal dentro de la misma consulta).
	CREATE TEMPORARY TABLE salesListSec2 ( idSale VARCHAR(100), INDEX ix_v2 ( idSale ) ) ENGINE=InnoDB;
	CREATE TEMPORARY TABLE salesListSec3 ( idSale VARCHAR(100), INDEX ix_v3 ( idSale ) ) ENGINE=InnoDB;
	INSERT INTO salesListSec2 ( idSale ) SELECT idSale FROM salesListSec;
	INSERT INTO salesListSec3 ( idSale ) SELECT idSale FROM salesListSec;

	-- Montos de cada venta en UNA pasada por renglones y otra por pagos
	-- (antes: 6-7 subconsultas por venta). Mismas condiciones que antes.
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
	SELECT
		T.idSale
		, IFNULL( D.costSale, 0)
		, IFNULL( D.costSaleThis, 0)
		, IFNULL( D.impSale, 0)
		, IFNULL( D.impSaleThis, 0)
		, IFNULL( PG.paymentsHist, 0)
		, IFNULL( PG.paymentsRange, 0)
		, IFNULL( D.ventaDesc, 0)
	FROM salesListSec AS T
	LEFT JOIN
	(
		SELECT
			SDD.idSale
			, SUM( SDD.cost * SDD.cantidad ) AS costSale
			, SUM( CASE WHEN ( p_idGroup = 0 OR PPP.idGroup = p_idGroup ) THEN SDD.cost * SDD.cantidad END ) AS costSaleThis
			, SUM( SDD.importe ) AS impSale
			, SUM( CASE WHEN ( p_idGroup = 0 OR PPP.idGroup = p_idGroup ) THEN SDD.importe END ) AS impSaleThis
			, GROUP_CONCAT( CASE WHEN ( p_idGroup = 0 OR PPP.idGroup = p_idGroup ) THEN PPP.name END ) AS ventaDesc
		FROM salesListSec2 AS T2
		INNER JOIN salesdetail AS SDD ON SDD.idSale = T2.idSale AND SDD.active = 1
		INNER JOIN products AS PPP ON PPP.active = 1 AND SDD.idProduct = PPP.idProduct
		GROUP BY SDD.idSale
	) AS D ON D.idSale = T.idSale
	LEFT JOIN
	(
		SELECT
			P2.idRelation
			, SUM( CASE WHEN LENGTH( p_startDate ) > 0 AND LENGTH( p_endDate ) > 0
			             AND P2.createDate < CAST( p_startDate AS DATE ) THEN P2.pago END ) AS paymentsHist
			, SUM( CASE WHEN p_startDate = ''
			             OR ( P2.createDate >= CAST( p_startDate AS DATE ) AND P2.createDate < CAST( p_endDate AS DATE ) + INTERVAL 1 DAY )
			            THEN P2.pago END ) AS paymentsRange
		FROM salesListSec3 AS T3
		INNER JOIN payments AS P2 ON P2.idRelation = T3.idSale
		WHERE P2.active = 1
			AND P2.idFormaPago <> 5 -- NO APLICA EL PAGO ELECTRÓNICO
		GROUP BY P2.idRelation
	) AS PG ON PG.idRelation = T.idSale
	ORDER BY T.id;

	DROP TABLE salesListSec2;
	DROP TABLE salesListSec3;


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

DELIMITER ;
