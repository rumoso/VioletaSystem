-- ============================================================
-- Reporte de inventario: filtro "Inventario negativo".
-- Redefine getInventaryListWithPage y getInventaryBySucursal con el
-- parámetro nuevo p_iInventarioNegativo (al final de los filtros,
-- antes de la paginación). Con 1 solo salen los productos con alguna
-- existencia en negativo (Mostrador, Apartado o Consignación).
-- Capturados desde la BD en vivo (no versionados antes en este repo);
-- el resto de cada procedimiento queda IDÉNTICO, solo se tocan las
-- líneas marcadas con "-- NEGATIVO".
-- Back y Front van juntos con este script (la llamada cambia de firma).
-- ============================================================

DROP PROCEDURE IF EXISTS `getInventaryListWithPage`;

DELIMITER $$

CREATE PROCEDURE `getInventaryListWithPage`(
IN p_idUser bigint
, IN p_idSucursal int
, IN p_barCode varchar(500)
, IN p_name varchar(500)
, IN p_idFamily bigint
, IN p_idGroup bigint
, IN p_idQuality bigint
, IN p_idOrigin bigint
, IN p_iConInventario smallint
, IN p_iInventarioNegativo smallint -- NEGATIVO
, IN p_search varchar(500)
, IN p_start int
, IN p_limiter int
)
BEGIN

SET SESSION TRANSACTION ISOLATION LEVEL READ UNCOMMITTED ;

	SET @iRows = 0;

	CREATE TEMPORARY TABLE ODataTemp (
		id BIGINT AUTO_INCREMENT,
		idRelation BIGINT,
		catInventary FLOAT,
		catInventaryApart FLOAT,
		catInventaryCons FLOAT,
		PRIMARY KEY(id)
	) ENGINE=InnoDB;


	INSERT INTO ODataTemp( idRelation, catInventary, catInventaryApart, catInventaryCons )
	SELECT DISTINCT
	T.idRelation

	,ROUND( IFNULL( T.catInventary, 0) ,2) AS catInventary
	,ROUND( IFNULL( T.catInventaryApart, 0) ,2) AS catInventaryApart
	,ROUND( IFNULL( T.catInventaryCons, 0) ,2) AS catInventaryCons

	FROM
	(
		SELECT
		P.idProduct AS idRelation
		,ROUND( IFNULL( ILL.catInventary, 0) ,2) AS catInventary
		,ROUND( IFNULL( catInvApart.catInventaryApart, 0) ,2) AS catInventaryApart
		,ROUND( IFNULL( catInvCons.catInventaryCons, 0) ,2) AS catInventaryCons
		FROM products as P
		INNER JOIN sucursalesconfig AS SC ON P.idSucursal = SC.idSucursal
		LEFT JOIN
		(
			SELECT
			IL.idProduct
			,ROUND( SUM( IL.cantidad ) ,2) AS catInventary
			FROM inventarylog AS IL
			WHERE
				IL.active = 1
				AND IL.firmaVer = 1
				AND IL.firmaMost = 1
			GROUP BY IL.idProduct
		) AS ILL
			ON
				P.idProduct = ILL.idProduct
		LEFT JOIN
		(
			SELECT saleDet.idProduct, ROUND( SUM( saleDet.cantidad ) ,2) AS catInventaryCons
			FROM sales AS sale
			INNER JOIN salesdetail AS saleDet ON sale.idSale = saleDet.idSale
			WHERE
				sale.active = 1
				AND saleDet.active = 1
				AND sale.idSaleType = 4
			GROUP BY saleDet.idProduct
		) AS catInvCons
			ON
				catInvCons.idProduct = P.idProduct

		LEFT JOIN
		(
			SELECT saleDet.idProduct, ROUND( SUM( saleDet.cantidad ) ,2) AS catInventaryApart
			FROM sales AS sale
			INNER JOIN salesdetail AS saleDet ON sale.idSale = saleDet.idSale
			LEFT JOIN
			(
				SELECT
				SD.idSale
				,ROUND( SUM( SD.importe ) ,2) AS total
				FROM salesdetail AS SD
				WHERE SD.active = 1
				GROUP BY SD.idSale
			) AS SDD ON sale.idSale = SDD.idSale
			LEFT JOIN
			(
				SELECT
				idRelation
				,ROUND( SUM( PP.pago ) ,2) AS abonado
				FROM payments AS PP
				WHERE PP.relationType IN('V','A')
				AND PP.active = 1
				GROUP BY PP.idRelation
			) AS AAA ON AAA.idRelation = sale.idSale

			WHERE
				sale.active = 1
				AND sale.idSaleType = 3
				AND saleDet.active = 1
				AND IFNULL( AAA.abonado ,0) < IFNULL( SDD.total ,0)
			GROUP BY saleDet.idProduct
		) AS catInvApart
			ON
				catInvApart.idProduct = P.idProduct
		WHERE SC.idUser = p_idUser
		AND P.active = 1

		AND
		(
			p_name = ''
			OR P.name LIKE CONCAT('%', p_name ,'%')
		)
		AND
		(
			p_idSucursal = 0
			OR P.idSucursal = p_idSucursal
		)
		AND
		(
			p_barCode = ''
			OR P.barCode = p_barCode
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
		AND
		(
			p_idQuality = 0
			OR P.idQuality = p_idQuality
		)
		AND
		(
			p_idOrigin = 0
			OR P.idOrigin = p_idOrigin
		)
        AND
        (
			p_iConInventario = 0
            OR
			(
				ROUND( IFNULL( ILL.catInventary, 0) ,2)
				+ ROUND( IFNULL( catInvApart.catInventaryApart, 0) ,2)
				+ ROUND( IFNULL( catInvCons.catInventaryCons, 0) ,2)
			) > 0
        )
        AND -- NEGATIVO
        (
			p_iInventarioNegativo = 0
			OR ROUND( IFNULL( ILL.catInventary, 0) ,2) < 0
			OR ROUND( IFNULL( catInvApart.catInventaryApart, 0) ,2) < 0
			OR ROUND( IFNULL( catInvCons.catInventaryCons, 0) ,2) < 0
        )

	) AS T;

	SET @iRows = ( SELECT COUNT(*) FROM ODataTemp );

	SELECT
	@iRows AS iRows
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

	,IFNULL( ROUND( tmp.catInventary ,2) ,0) AS catInventary

	,ROUND( ( ROUND( IFNULL( tmp.catInventary, 0) ,2) + ROUND( IFNULL( tmp.catInventaryApart, 0) ,2) + ROUND( IFNULL( tmp.catInventaryCons, 0) ,2) ) * P.cost ,2) AS costoT
	,ROUND( ( ROUND( IFNULL( tmp.catInventary, 0) ,2) + ROUND( IFNULL( tmp.catInventaryApart, 0) ,2) + ROUND( IFNULL( tmp.catInventaryCons, 0) ,2) ) * P.price ,2) AS importeT

	,ROUND( IFNULL( tmp.catInventaryApart, 0) ,2) AS catInventaryApart
	,ROUND( IFNULL( tmp.catInventaryCons, 0) ,2) AS catInventaryCons

	FROM products AS P
	INNER JOIN ODataTemp AS tmp ON P.idProduct = tmp.idRelation
	INNER JOIN sucursales AS S ON P.idSucursal = S.idSucursal
	INNER JOIN families AS F ON P.idFamily = F.idFamily
	INNER JOIN `groups` AS G ON P.idGroup = G.idGroup
	INNER JOIN quality AS Q ON P.idQuality = Q.idQuality
	INNER JOIN origin AS O ON P.idOrigin = O.idOrigin

	WHERE
	P.active = 1
	LIMIT p_start, p_limiter;

    DROP TABLE ODataTemp;

 SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ ;

END$$

DELIMITER ;


DROP PROCEDURE IF EXISTS `getInventaryBySucursal`;

DELIMITER $$

CREATE PROCEDURE `getInventaryBySucursal`(
IN p_idUser bigint
, IN p_idSucursal int
, IN p_barCode varchar(500)
, IN p_name varchar(500)
, IN p_idFamily bigint
, IN p_idGroup bigint
, IN p_idQuality bigint
, IN p_idOrigin bigint
, IN p_iConInventario smallint
, IN p_iInventarioNegativo smallint -- NEGATIVO
)
BEGIN

SET SESSION TRANSACTION ISOLATION LEVEL READ UNCOMMITTED ;

	SET @iRows = 0;

	CREATE TEMPORARY TABLE ODataTemp (
		id BIGINT AUTO_INCREMENT,
		idRelation BIGINT,
		PRIMARY KEY(id)
	) ENGINE=InnoDB;


	INSERT INTO ODataTemp( idRelation )
	SELECT DISTINCT
	T.idRelation
	FROM
	(
		SELECT
		P.idSucursal AS idRelation
		FROM products as P
		INNER JOIN sucursalesconfig AS SC ON P.idSucursal = SC.idSucursal

		WHERE SC.idUser = p_idUser
		AND P.active = 1
		AND
		(
			p_idSucursal = 0
			OR P.idSucursal = p_idSucursal
		)
		AND
		(
			p_barCode = ''
			OR P.barCode = p_barCode
		)
		AND
		(
			p_name = ''
			OR P.name LIKE CONCAT('%', p_name ,'%')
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
		AND
		(
			p_idQuality = 0
			OR P.idQuality = p_idQuality
		)
		AND
		(
			p_idOrigin = 0
			OR P.idOrigin = p_idOrigin
		)
	) AS T;

	SET @iRows = ( SELECT COUNT(*) FROM ODataTemp );


	CREATE TEMPORARY TABLE OProductTemp (
		id BIGINT AUTO_INCREMENT,
		idProduct BIGINT,
		catInventary FLOAT,
		catInventaryApart FLOAT,
		catInventaryCons FLOAT,
		PRIMARY KEY(id)
	) ENGINE=InnoDB;


	INSERT INTO OProductTemp( idProduct, catInventary, catInventaryApart, catInventaryCons )
	SELECT DISTINCT
	T.idProduct
	,ROUND( IFNULL( T.catInventary, 0) ,2) AS catInventary
	,ROUND( IFNULL( T.catInventaryApart, 0) ,2) AS catInventaryApart
	,ROUND( IFNULL( T.catInventaryCons, 0) ,2) AS catInventaryCons
	FROM
	(
		SELECT
		P.idProduct AS idProduct

		,ROUND( IFNULL( ILL.catInventary, 0) ,2) AS catInventary
		,ROUND( IFNULL( catInvApart.catInventaryApart, 0) ,2) AS catInventaryApart
		,ROUND( IFNULL( catInvCons.catInventaryCons, 0) ,2) AS catInventaryCons
		FROM products as P
		INNER JOIN sucursalesconfig AS SC ON P.idSucursal = SC.idSucursal
		LEFT JOIN
		(
			SELECT
			IL.idProduct
			,ROUND( SUM( IL.cantidad ) ,2) AS catInventary
			FROM inventarylog AS IL
			WHERE
				IL.active = 1
				AND IL.firmaVer = 1
				AND IL.firmaMost = 1
			GROUP BY IL.idProduct
		) AS ILL ON P.idProduct = ILL.idProduct

		LEFT JOIN
		(
			SELECT saleDet.idProduct, ROUND( SUM( saleDet.cantidad ) ,2) AS catInventaryCons
			FROM sales AS sale
			INNER JOIN salesdetail AS saleDet ON sale.idSale = saleDet.idSale
			WHERE
				sale.active = 1
				AND saleDet.active = 1
				AND sale.idSaleType = 4
			GROUP BY saleDet.idProduct
		) AS catInvCons
			ON
				catInvCons.idProduct = P.idProduct

		LEFT JOIN
		(
			SELECT saleDet.idProduct, ROUND( SUM( saleDet.cantidad ) ,2) AS catInventaryApart
			FROM sales AS sale
			INNER JOIN salesdetail AS saleDet ON sale.idSale = saleDet.idSale
			LEFT JOIN
			(
				SELECT
				SD.idSale
				,ROUND( SUM( SD.importe ) ,2) AS total
				FROM salesdetail AS SD
				WHERE SD.active = 1
				GROUP BY SD.idSale
			) AS SDD ON sale.idSale = SDD.idSale
			LEFT JOIN
			(
				SELECT
				idRelation
				,ROUND( SUM( PP.pago ) ,2) AS abonado
				FROM payments AS PP
				WHERE PP.relationType IN('V','A')
				AND PP.active = 1
				GROUP BY PP.idRelation
			) AS AAA ON AAA.idRelation = sale.idSale

			WHERE
				sale.active = 1
				AND sale.idSaleType = 3
				AND saleDet.active = 1
				AND IFNULL( AAA.abonado ,0) < IFNULL( SDD.total ,0)
			GROUP BY saleDet.idProduct
		) AS catInvApart
			ON
				catInvApart.idProduct = P.idProduct

		WHERE SC.idUser = p_idUser
		AND P.active = 1
		AND
		(
			p_idSucursal = 0
			OR P.idSucursal = p_idSucursal
		)
		AND
		(
			p_barCode = ''
			OR P.barCode = p_barCode
		)
		AND
		(
			p_name = ''
			OR P.name LIKE CONCAT('%', p_name ,'%')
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
		AND
		(
			p_idQuality = 0
			OR P.idQuality = p_idQuality
		)
		AND
		(
			p_idOrigin = 0
			OR P.idOrigin = p_idOrigin
		)
		AND
        (
			p_iConInventario = 0
            OR
			(
				ROUND( IFNULL( ILL.catInventary, 0) ,2)
				+ ROUND( IFNULL( catInvApart.catInventaryApart, 0) ,2)
				+ ROUND( IFNULL( catInvCons.catInventaryCons, 0) ,2)
			) > 0
        )
        AND -- NEGATIVO
        (
			p_iInventarioNegativo = 0
			OR ROUND( IFNULL( ILL.catInventary, 0) ,2) < 0
			OR ROUND( IFNULL( catInvApart.catInventaryApart, 0) ,2) < 0
			OR ROUND( IFNULL( catInvCons.catInventaryCons, 0) ,2) < 0
        )

	) AS T;

	SELECT
	@iRows AS iRows

	, S.idSucursal
	, S.name AS sucursalDesc

	, ROUND( ( ROUND( IFNULL( SUM( PT.catInventary ), 0) ,2) + ROUND( IFNULL( SUM( PT.catInventaryApart ), 0) ,2) + ROUND( IFNULL( SUM( PT.catInventaryCons ), 0) ,2) ) ,2) AS sumPiezas
	, ROUND( ( ROUND( IFNULL( SUM( PT.catInventary * P1.cost ), 0) ,2) + ROUND( IFNULL( SUM( PT.catInventaryApart * P1.cost ), 0) ,2) + ROUND( IFNULL( SUM( PT.catInventaryCons * P1.cost ), 0) ,2) ) ,2) AS sumCost
	, ROUND( ( ROUND( IFNULL( SUM( PT.catInventary * P1.price ), 0) ,2) + ROUND( IFNULL( SUM( PT.catInventaryApart * P1.price ), 0) ,2) + ROUND( IFNULL( SUM( PT.catInventaryCons * P1.price ), 0) ,2) ) ,2) AS sumPrice

	FROM sucursales AS S
	INNER JOIN products AS P1 ON P1.idSucursal = S.idSucursal AND P1.active = 1
	INNER JOIN OProductTemp AS PT ON P1.idProduct = PT.idProduct
	GROUP BY S.idSucursal, S.name;

	DROP TABLE ODataTemp;
	DROP TABLE OProductTemp;

 SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ ;

END$$

DELIMITER ;
