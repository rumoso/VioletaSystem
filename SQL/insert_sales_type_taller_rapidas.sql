-- ============================================================
-- TIPO DE FOLIO "TALLER RÁPIDAS" (TALLR) CON idSaleType = 7 FIJO
--
-- El Back toma el 7 fijo para la serie de las rápidas
-- (salesController.js: `bEsRapida ? 7 : 5`): el 7 da el prefijo y el
-- contador de `getIDs_BySucursal` (TALLR1-1, TALLR1-2...). El renglón de
-- `sales` se guarda con idSaleType = 5, igual que Garantía.
--
-- En Local existe desde el 2026-06-27, pero nunca estuvo en un script.
-- La producción real (respaldo del 2026-11-29) llega hasta el 6, con
-- AUTO_INCREMENT en 7: si cualquier otro tipo se inserta antes sin id,
-- se queda con el 7. Por eso este script va ANTES de
-- insert_sales_type_garantia.sql, alter_taller_interno.sql e
-- insert_trabajo_interno_datos.sql.
--
-- Si el 7 ya está ocupado por otro tipo, aborta sin tocar nada.
-- Idempotente.
-- ============================================================

DROP PROCEDURE IF EXISTS `tmp_insert_sales_type_tallr`;

DELIMITER $$

CREATE PROCEDURE `tmp_insert_sales_type_tallr`()
BEGIN

	IF EXISTS ( SELECT 1 FROM sales_type WHERE idSaleType = 7 AND IFNULL(sig, '') <> 'TALLR' ) THEN
		SIGNAL SQLSTATE '45000'
		SET MESSAGE_TEXT = 'ABORTA: el idSaleType 7 ya existe con otro tipo. TallerRapidas necesita el 7 (fijo en el Back); revisar a mano.';
	END IF;

	IF EXISTS ( SELECT 1 FROM sales_type WHERE sig = 'TALLR' AND idSaleType <> 7 ) THEN
		SIGNAL SQLSTATE '45000'
		SET MESSAGE_TEXT = 'ABORTA: TALLR ya existe con un id distinto de 7; revisar a mano.';
	END IF;

	INSERT INTO sales_type ( idSaleType, createDate, name, sig, description, active )
	SELECT 7, NOW(), 'TallerRápidas', 'TALLR', 'Taller Rápidas', 1
	FROM DUAL
	WHERE NOT EXISTS ( SELECT 1 FROM sales_type WHERE idSaleType = 7 );

END$$

DELIMITER ;

CALL `tmp_insert_sales_type_tallr`();
DROP PROCEDURE IF EXISTS `tmp_insert_sales_type_tallr`;

-- Verificación: debe salir 7 | TALLR
--   SELECT idSaleType, sig, name FROM sales_type WHERE sig = 'TALLR';
