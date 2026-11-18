-- ============================================================
-- BORRADOR INTERNO DE TALLER (analisis/041-folio-interno-taller-y-rapida.md)
--
-- Al abrir "Nuevo taller" o "Nueva rápida" el sistema crea solo un
-- borrador: un renglón normal de `taller` en estatus 1 (Cotización)
-- con `bInterno = 1`. Su folio sale de un tipo propio en `sales_type`
-- (sig = 'INT'), con contador propio: abrir y cerrar el componente no
-- mueve la numeración de COTI, TALL ni TALLR. El folio real se gasta
-- solo al dar "Crear cotización", "Crear pedido de taller" o "Crear
-- Rápida", y ahí `bInterno` vuelve a 0.
--
-- 1. Columna `taller.bInterno` (0 = folio real, 1 = borrador). La
--    estructura la sincroniza Rubén en el modelo de Workbench; esto es
--    la referencia y el script para los ambientes.
-- 2. Tipo de folio 'INT' en `sales_type`, con `active = 0`: los combos
--    de tipo de venta (cbxGetSalesTypeCombo / ...ComboSales) filtran
--    `active = 1`, así que el tipo no se ve en ninguna pantalla. El
--    generador de folios (`getIDs_BySucursal`) no mira `active`. El
--    código lo resuelve por `sig`, nunca por número.
--
-- Idempotente (patrón INFORMATION_SCHEMA + PREPARE/EXECUTE de
-- alter_taller_garantia.sql y WHERE NOT EXISTS de
-- insert_sales_type_garantia.sql). No crea triggers ni SPs.
--
-- Valores del borrador vacío: `taller.idCustomer`, `taller.idSeller_idUser`,
-- `sales.idCustomer` y `sales.idSeller_idUser` son NOT NULL con FK a
-- `customers` / `users`, así que NO aceptan 0. El Back los llena con el
-- usuario que abre el componente y con un cliente existente; la pantalla
-- nunca los muestra y se reemplazan por los capturados al crear el folio
-- real. `taller.descripcion` acepta '' (DEFAULT NULL).
-- ============================================================

SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'taller' AND COLUMN_NAME = 'bInterno'
);
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `taller` ADD COLUMN `bInterno` TINYINT NOT NULL DEFAULT 0 COMMENT ''1 = borrador interno (analisis/041), 0 = folio real'' AFTER `bRapida`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_alter;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- La limpieza de borradores busca por `bInterno = 1` y antigüedad.
SET @idx_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'taller' AND INDEX_NAME = 'idx_taller_interno'
);
SET @sql_alter = IF(@idx_exists = 0,
  'ALTER TABLE `taller` ADD INDEX `idx_taller_interno` (`bInterno`, `createDate`)',
  'SELECT 1'
);
PREPARE stmt FROM @sql_alter;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

INSERT INTO sales_type (createDate, name, sig, description, active)
SELECT NOW(), 'Interno', 'INT', 'Borrador interno de taller: no es venta ni folio real', 0
FROM DUAL
WHERE NOT EXISTS ( SELECT 1 FROM sales_type WHERE sig = 'INT' );

-- Confirmación:
--
--   SELECT idSaleType, sig, name, active FROM sales_type WHERE sig = 'INT';
--   SHOW COLUMNS FROM taller LIKE 'bInterno';

-- ============================================================
-- ROLLBACK (correr a mano solo si hiciera falta revertir, y solo
-- después de borrar los borradores que existan):
--
--   DELETE FROM sales_type WHERE sig = 'INT'
--     AND NOT EXISTS ( SELECT 1 FROM sales AS S WHERE S.idSaleType = sales_type.idSaleType );
--   ALTER TABLE `taller` DROP INDEX `idx_taller_interno`;
--   ALTER TABLE `taller` DROP COLUMN `bInterno`;
-- ============================================================
