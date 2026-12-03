-- ============================================================
-- PRODUCTOS QUE NO SE VENDEN (`products.bSalable`)
--
-- Hay productos que existen solo para llevar el control del inventario
-- y que JAMÁS se venden: los de metal (`METAL-ORO-14`, `METAL-PLATA-925`,
-- ...). Salían en los combos de producto de venta y de refacciones de
-- taller, revueltos con la mercancía.
--
-- 1. Columna `products.bSalable` (1 = se vende, 0 = no se vende).
--    DEFAULT 1: todo producto se vende salvo que se le quite la marca
--    en el catálogo de productos. La estructura la sincroniza Rubén en
--    el modelo de Workbench; esto es la referencia y el script para los
--    ambientes.
-- 2. Los productos de metal (`barCode LIKE 'METAL-%'`) quedan en 0 en
--    cada corrida: nunca se venden. Los demás productos no se tocan.
-- 3. `cbxGetProductsCombo` (el único combo de productos: venta,
--    refacciones de taller y su modal, devolución de inventario y
--    verificación de entradas) solo trae los `bSalable = 1`.
--
-- NO cambia `cbxGetProductosMetal` (kardex de metal y metal de taller):
-- ese combo existe justo para elegir los productos de metal.
--
-- Va ANTES de subir el Back: `getProductByID`, `insertProduct`,
-- `updateProduct` y `getProductByBarCode` ya leen/escriben la columna.
--
-- Idempotente. No crea triggers.
-- ============================================================

SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'products' AND COLUMN_NAME = 'bSalable'
);

SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `products` ADD COLUMN `bSalable` TINYINT NOT NULL DEFAULT 1 COMMENT ''1 = se vende, 0 = solo control de inventario (no sale en combos de producto)'' AFTER `active`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_alter;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Los productos de metal nunca se venden: SIEMPRE, no solo al crear la
-- columna. En producción la columna llega antes por Workbench, así que
-- con "solo al crear" los 12 METAL quedaban vendibles (ensayo del
-- 2026-11-30, corregido 2026-12-01). Idempotente.
UPDATE `products` SET `bSalable` = 0 WHERE `barCode` LIKE 'METAL-%' AND `bSalable` <> 0;

DROP PROCEDURE IF EXISTS `cbxGetProductsCombo`;

DELIMITER $$

CREATE PROCEDURE `cbxGetProductsCombo`(
IN p_iOption BIGINT
, IN p_search VARCHAR(500)
, IN p_idUser BIGINT
)
BEGIN

SET SESSION TRANSACTION ISOLATION LEVEL READ UNCOMMITTED ;


	SELECT
	P.idProduct
	, P.barCode
	, ROUND( P.cost ,2) AS cost
    , ROUND( P.cost * 1.30 ,2) AS costPlusPorcent
	, ROUND( P.price ,2) AS price
	, P.name
	, CONCAT( P.barCode, ' - ', P.name) AS nameConcat
	, IFNULL( IIL.catInventary, 0) AS catInventary
	FROM products as P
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
	) AS IIL ON IIL.idProduct = P.idProduct
	INNER JOIN sucursalesconfig AS SC ON P.idSucursal = SC.idSucursal
	WHERE P.active = 1
	AND P.bSalable = 1
	AND SC.idUser = p_idUser
	AND
	(
		p_iOption = 2
		OR IIL.catInventary > 0
	)
	AND
	(
		p_search = ''
		OR P.name LIKE CONCAT('%', p_search ,'%')
	)
    ORDER BY P.idProduct DESC
	LIMIT 0, 5;

 SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ ;

END$$

DELIMITER ;

-- Confirmación:
--
--   SHOW COLUMNS FROM products LIKE 'bSalable';
--   SELECT idProduct, barCode, name, bSalable FROM products WHERE bSalable = 0;

-- ============================================================
-- ROLLBACK (a mano, solo si hiciera falta): quitar la línea
-- `AND P.bSalable = 1` de `cbxGetProductsCombo` y después
--
--   ALTER TABLE `products` DROP COLUMN `bSalable`;
-- ============================================================
