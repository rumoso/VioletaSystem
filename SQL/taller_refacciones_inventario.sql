-- ══════════════════════════════════════════════════════════════
-- REFACCIONES DEL TALLER CON INVENTARIO
-- (analisis/033-refacciones-con-inventario.md)
--
-- Una refaccion de producto baja el inventario desde que se agrega a un
-- folio que ya es Pedido (en Cotizacion solo se valida), y regresa al
-- quitarla o al cancelar el taller. La bandera dice si las piezas del
-- renglon estan FUERA del inventario:
--
--   taller_refacciones.bAfectoInventario — 1 = ya salieron; quitar el
--   renglon las regresa. 0 = nunca salieron (cotizacion, "Por definir",
--   o renglones capturados antes de este cambio): quitarlo no regresa
--   nada.
--
-- Los movimientos los escribe el Back (helpers/tallerRefaccionesInventario.js)
-- en `inventarylog`, igual que las salidas por venta.
--
-- Idempotente. No necesita backfill: los renglones que ya existen
-- quedan en 0 porque nunca sacaron piezas.
-- ══════════════════════════════════════════════════════════════

-- ---------- Columnas ----------

SET @stmt = (SELECT IF(
  NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'taller_refacciones' AND COLUMN_NAME = 'bAfectoInventario'),
  'ALTER TABLE taller_refacciones ADD COLUMN bAfectoInventario TINYINT NOT NULL DEFAULT 0 AFTER precio',
  'SELECT ''taller_refacciones.bAfectoInventario ya existe'''));
PREPARE s FROM @stmt; EXECUTE s; DEALLOCATE PREPARE s;

SET @stmt = (SELECT IF(
  NOT EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'taller_refacciones_log' AND COLUMN_NAME = 'bAfectoInventario'),
  'ALTER TABLE taller_refacciones_log ADD COLUMN bAfectoInventario TINYINT NOT NULL DEFAULT 0 AFTER precio',
  'SELECT ''taller_refacciones_log.bAfectoInventario ya existe'''));
PREPARE s FROM @stmt; EXECUTE s; DEALLOCATE PREPARE s;

-- ---------- getTallerRefaccciones ----------
--
-- Agrega la bandera, la existencia actual del producto (la misma de
-- `cbxGetProductsCombo`: entradas ya firmadas) y el `tipo` que la
-- pantalla usa para el icono del renglon.

DROP PROCEDURE IF EXISTS `getTallerRefaccciones`;

DELIMITER $$

CREATE PROCEDURE `getTallerRefaccciones`(IN p_idTaller BIGINT)
BEGIN

	SELECT
	SD.idRefaccion
	, SD.idTaller
	, SD.createDate
	, DATE_FORMAT( SD.createDate, '%d-%m-%Y %h:%i:%s %p') AS createDateString
	, DATE_FORMAT( SD.createDate, '%d-%m-%Y') AS createDateDate
	, DATE_FORMAT( SD.createDate, '%h:%i:%s %p') AS createDateHours

	, SD.idSale
	, IFNULL( SD.idProduct ,0) AS idProduct
	, IF( SD.idProduct > 0, 'producto', 'porDefinir' ) AS tipo
	, IF( SD.idProduct > 0, CONCAT( p.barCode, ' - ', P.name ), IFNULL( SD.descripcion ,'') ) AS productDesc
	, IFNULL( SD.cantidad ,0) AS cantidad
	, IFNULL( SD.costo ,0) AS costo
	, IFNULL( SD.precio ,0) AS precio
	, IFNULL( SD.cantidad ,0) * IFNULL( SD.precio ,0) AS total
	, IFNULL( SD.bAfectoInventario ,0) AS bAfectoInventario
	, IF( SD.idProduct > 0, IFNULL((
		SELECT ROUND( SUM( IL.cantidad ) ,2)
		FROM inventarylog AS IL
		WHERE IL.idProduct = SD.idProduct
		  AND IL.active = 1
		  AND IL.firmaVer = 1
		  AND IL.firmaMost = 1
	), 0), 0 ) AS catInventary

	, SD.idCreateUser

	FROM taller_refacciones AS SD
	INNER JOIN sales AS S ON S.active = 1 AND SD.idSale = S.idSale
	INNER JOIN products AS P ON P.active = 1 AND SD.idProduct = P.idProduct
	WHERE
		SD.idTaller = p_idTaller
	;

END$$

DELIMITER ;
