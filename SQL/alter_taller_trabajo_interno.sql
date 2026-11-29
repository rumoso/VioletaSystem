-- ============================================================
-- TRABAJO INTERNO DE TALLER (analisis/052-trabajo-interno-de-taller.md)
--
-- Tercer tipo de folio de taller: un trabajo que el taller hace para la
-- propia joyería. No se cobra, no genera comisión de vendedor ni
-- utilidad; solo destajo del técnico ("Destajo taller interno").
--
-- Columna `taller.bTrabajoInterno` (0 = taller o rápida, 1 = trabajo
-- interno). NO confundir con `taller.bInterno`, que es el borrador
-- invisible del analisis/041: mientras es borrador, un trabajo interno
-- lleva las dos en 1; al crearse queda bInterno = 0, bTrabajoInterno = 1.
--
-- La estructura la sincroniza Rubén en el modelo de Workbench; esto es
-- la referencia y el script para los ambientes. Sin backfill: todo
-- folio existente queda en 0. Idempotente. No crea triggers ni SPs.
-- ============================================================

SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'taller' AND COLUMN_NAME = 'bTrabajoInterno'
);
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `taller` ADD COLUMN `bTrabajoInterno` TINYINT NOT NULL DEFAULT 0 COMMENT ''1 = trabajo interno para la joyeria (analisis/052)'' AFTER `bInterno`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_alter;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Panel del director: costo de los trabajos internos por periodo.
SET @idx_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'taller' AND INDEX_NAME = 'idx_taller_trabajo_interno'
);
SET @sql_alter = IF(@idx_exists = 0,
  'ALTER TABLE `taller` ADD INDEX `idx_taller_trabajo_interno` (`bTrabajoInterno`, `fechaEntrega`)',
  'SELECT 1'
);
PREPARE stmt FROM @sql_alter;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Confirmación:
--
--   SHOW COLUMNS FROM taller LIKE 'bTrabajoInterno';

-- ============================================================
-- ROLLBACK (a mano, solo si no hay trabajos internos):
--
--   ALTER TABLE `taller` DROP INDEX `idx_taller_trabajo_interno`;
--   ALTER TABLE `taller` DROP COLUMN `bTrabajoInterno`;
-- ============================================================
