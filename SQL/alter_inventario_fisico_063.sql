-- ============================================================
-- INVENTARIO FISICO: MOVIMIENTOS DURANTE EL CONTEO
-- (analisis/063-inventario-fisico-con-movimientos-durante-el-conteo.md)
--
-- La foto del inventario (cCantidad) se conserva; el usuario decide si
-- la empareja con la existencia actual, cuenta de nuevo o conserva la
-- foto. Sin recalculo automatico, sin triggers.
--
-- physical_inventory_detail:
--   cCantidadOriginal    foto original (se guarda la primera vez que se empareja)
--   cExistenciaAlContar  existencia del sistema en el ultimo conteo
--   cExistenciaRevisada  existencia cuando se decidio conservar la foto
--   conteoDate, emparejadoDate, revisadoDate   cuando
--   idEmparejoUser, idRevisoUser               quien autorizo
--   cPendiente, bPendienteAutorizar            entradas/devoluciones sin autorizar al contar
--   bAgregado            renglon agregado al escanear (no estaba en la foto)
--
-- No cambia datos existentes. Aplica en LOCAL y PRODUCCION.
-- Idempotente (patron INFORMATION_SCHEMA): se puede correr dos veces.
-- ============================================================

SET @col_exists = ( SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'physical_inventory_detail' AND COLUMN_NAME = 'cCantidadOriginal' );
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `physical_inventory_detail` ADD COLUMN `cCantidadOriginal` FLOAT NULL COMMENT ''Foto original antes de emparejar; NULL = nunca se empareja'' AFTER `cDiff`',
  'SELECT 1');
PREPARE stmt FROM @sql_alter; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = ( SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'physical_inventory_detail' AND COLUMN_NAME = 'cExistenciaAlContar' );
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `physical_inventory_detail` ADD COLUMN `cExistenciaAlContar` FLOAT NULL COMMENT ''Existencia del sistema en el ultimo conteo del renglon'' AFTER `cCantidadOriginal`',
  'SELECT 1');
PREPARE stmt FROM @sql_alter; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = ( SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'physical_inventory_detail' AND COLUMN_NAME = 'cExistenciaRevisada' );
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `physical_inventory_detail` ADD COLUMN `cExistenciaRevisada` FLOAT NULL COMMENT ''Existencia al decidir conservar la foto'' AFTER `cExistenciaAlContar`',
  'SELECT 1');
PREPARE stmt FROM @sql_alter; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = ( SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'physical_inventory_detail' AND COLUMN_NAME = 'conteoDate' );
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `physical_inventory_detail` ADD COLUMN `conteoDate` DATETIME NULL AFTER `cExistenciaRevisada`',
  'SELECT 1');
PREPARE stmt FROM @sql_alter; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = ( SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'physical_inventory_detail' AND COLUMN_NAME = 'emparejadoDate' );
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `physical_inventory_detail` ADD COLUMN `emparejadoDate` DATETIME NULL AFTER `conteoDate`',
  'SELECT 1');
PREPARE stmt FROM @sql_alter; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = ( SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'physical_inventory_detail' AND COLUMN_NAME = 'revisadoDate' );
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `physical_inventory_detail` ADD COLUMN `revisadoDate` DATETIME NULL AFTER `emparejadoDate`',
  'SELECT 1');
PREPARE stmt FROM @sql_alter; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = ( SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'physical_inventory_detail' AND COLUMN_NAME = 'idEmparejoUser' );
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `physical_inventory_detail` ADD COLUMN `idEmparejoUser` BIGINT NULL AFTER `revisadoDate`',
  'SELECT 1');
PREPARE stmt FROM @sql_alter; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = ( SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'physical_inventory_detail' AND COLUMN_NAME = 'idRevisoUser' );
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `physical_inventory_detail` ADD COLUMN `idRevisoUser` BIGINT NULL AFTER `idEmparejoUser`',
  'SELECT 1');
PREPARE stmt FROM @sql_alter; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = ( SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'physical_inventory_detail' AND COLUMN_NAME = 'cPendiente' );
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `physical_inventory_detail` ADD COLUMN `cPendiente` FLOAT NOT NULL DEFAULT 0 COMMENT ''Piezas pendientes de autorizar al contar'' AFTER `idRevisoUser`',
  'SELECT 1');
PREPARE stmt FROM @sql_alter; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = ( SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'physical_inventory_detail' AND COLUMN_NAME = 'bPendienteAutorizar' );
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `physical_inventory_detail` ADD COLUMN `bPendienteAutorizar` TINYINT NOT NULL DEFAULT 0 AFTER `cPendiente`',
  'SELECT 1');
PREPARE stmt FROM @sql_alter; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = ( SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'physical_inventory_detail' AND COLUMN_NAME = 'bAgregado' );
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `physical_inventory_detail` ADD COLUMN `bAgregado` TINYINT NOT NULL DEFAULT 0 COMMENT ''1 = agregado al escanear, fuera de la foto'' AFTER `bPendienteAutorizar`',
  'SELECT 1');
PREPARE stmt FROM @sql_alter; EXECUTE stmt; DEALLOCATE PREPARE stmt;
