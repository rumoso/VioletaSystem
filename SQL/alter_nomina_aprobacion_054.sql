-- ============================================================
-- NÓMINA: APROBAR RECIBO POR RECIBO Y PAGAR EN CAJA
-- (analisis/054-aprobar-nomina-recibo-por-recibo.md)
--
-- El recibo pasa por BORRADOR -> APROBADA -> PAGADA (o CANCELADA).
--
-- nomina_recibos:
--   aprobadaDate      cuándo se aprobó.
--   idAprobacionUser  quién AUTORIZÓ (código o rostro), no el conectado.
--   idFormaPago       1 Efectivo (por omisión) o 6 Transferencia.
--   idRecibioUser     el empleado que firmó de recibido.
--   idEgreso          egreso de caja del pago en efectivo.
--   referenciaPago    referencia de la transferencia.
--   idPagoUser        (ya existía) desde aquí: quien entregó en caja o
--                     registró la transferencia.
-- nomina:
--   aprobadaDate      cuándo quedó sin borradores.
--
-- Los recibos ya existentes no se tocan: los PAGADA quedan en
-- efectivo, sin egreso ni firmas.
--
-- Aplica en LOCAL y PRODUCCIÓN. Idempotente (patrón INFORMATION_SCHEMA).
-- ============================================================

SET @col_exists = ( SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'nomina_recibos' AND COLUMN_NAME = 'aprobadaDate' );
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `nomina_recibos` ADD COLUMN `aprobadaDate` DATETIME NULL AFTER `estatus`',
  'SELECT 1');
PREPARE stmt FROM @sql_alter; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = ( SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'nomina_recibos' AND COLUMN_NAME = 'idAprobacionUser' );
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `nomina_recibos` ADD COLUMN `idAprobacionUser` BIGINT NULL AFTER `aprobadaDate`',
  'SELECT 1');
PREPARE stmt FROM @sql_alter; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = ( SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'nomina_recibos' AND COLUMN_NAME = 'idFormaPago' );
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `nomina_recibos` ADD COLUMN `idFormaPago` INT NOT NULL DEFAULT 1 COMMENT ''1 Efectivo | 6 Transferencia'' AFTER `idAprobacionUser`',
  'SELECT 1');
PREPARE stmt FROM @sql_alter; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = ( SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'nomina_recibos' AND COLUMN_NAME = 'idRecibioUser' );
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `nomina_recibos` ADD COLUMN `idRecibioUser` BIGINT NULL COMMENT ''Empleado que firmó de recibido'' AFTER `idPagoUser`',
  'SELECT 1');
PREPARE stmt FROM @sql_alter; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = ( SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'nomina_recibos' AND COLUMN_NAME = 'idEgreso' );
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `nomina_recibos` ADD COLUMN `idEgreso` VARCHAR(100) NULL COMMENT ''Egreso de caja del pago en efectivo'' AFTER `idRecibioUser`',
  'SELECT 1');
PREPARE stmt FROM @sql_alter; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = ( SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'nomina_recibos' AND COLUMN_NAME = 'referenciaPago' );
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `nomina_recibos` ADD COLUMN `referenciaPago` VARCHAR(100) NULL COMMENT ''Referencia de la transferencia'' AFTER `idEgreso`',
  'SELECT 1');
PREPARE stmt FROM @sql_alter; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Índice para encontrar el recibo de un egreso (Egresos no deja
-- desactivar uno de nómina).
SET @idx_exists = ( SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'nomina_recibos' AND INDEX_NAME = 'idx_nomina_recibos_idEgreso' );
SET @sql_alter = IF(@idx_exists = 0,
  'ALTER TABLE `nomina_recibos` ADD INDEX `idx_nomina_recibos_idEgreso` (`idEgreso`)',
  'SELECT 1');
PREPARE stmt FROM @sql_alter; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = ( SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'nomina' AND COLUMN_NAME = 'aprobadaDate' );
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `nomina` ADD COLUMN `aprobadaDate` DATETIME NULL AFTER `estatus`',
  'SELECT 1');
PREPARE stmt FROM @sql_alter; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Comentarios de estatus (no es ENUM: VARCHAR(20)).
ALTER TABLE `nomina_recibos` MODIFY COLUMN `estatus` VARCHAR(20) NOT NULL DEFAULT 'BORRADOR' COMMENT 'BORRADOR | APROBADA | PAGADA | CANCELADA';
ALTER TABLE `nomina` MODIFY COLUMN `estatus` VARCHAR(20) NOT NULL DEFAULT 'BORRADOR' COMMENT 'BORRADOR | APROBADA | PAGADA | CANCELADA';

-- Confirmación:
--
--   SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, COLUMN_DEFAULT, COLUMN_COMMENT
--   FROM INFORMATION_SCHEMA.COLUMNS
--   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('nomina', 'nomina_recibos')
--   AND COLUMN_NAME IN ('estatus', 'aprobadaDate', 'idAprobacionUser', 'idFormaPago',
--                       'idRecibioUser', 'idEgreso', 'referenciaPago');
