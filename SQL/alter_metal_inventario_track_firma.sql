-- ============================================================
-- INVENTARIO DE METAL: FIRMA DE RECIBIDO DEL TÉCNICO
--
-- Al traspasar metal de la sucursal a un técnico ("Movimiento manual
-- de inventario"), el técnico que recibe firma de recibido en ese
-- momento con su código o su rostro (acción `tall_MetalInvRecibir`,
-- ver insert_actions_metal_recibir.sql). La firma queda en el mismo
-- renglón del kardex:
--
--   idUserFirma  users.idUser de quien firmó (el técnico destino)
--   firmaDate    fecha/hora de la firma
--
-- NULL en todos los demás movimientos (entradas, devoluciones,
-- asignaciones de taller, metal final, reversas) y en los traspasos
-- anteriores a este cambio.
--
-- Va ANTES de subir el Back: `getMetalInventarioTrack` ya lee las dos
-- columnas y `addMetalInventarioMovimiento` las escribe.
--
-- La estructura la sincroniza Rubén en el modelo de Workbench; esto es
-- la referencia y el script para los ambientes. Idempotente. No crea
-- triggers.
-- ============================================================

SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'metal_inventario_track' AND COLUMN_NAME = 'idUserFirma'
);

SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `metal_inventario_track` ADD COLUMN `idUserFirma` BIGINT NULL COMMENT ''técnico que firmó de recibido (traspaso sucursal → técnico)'' AFTER `idCreateUser`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_alter;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'metal_inventario_track' AND COLUMN_NAME = 'firmaDate'
);

SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `metal_inventario_track` ADD COLUMN `firmaDate` DATETIME NULL COMMENT ''fecha/hora de la firma de recibido'' AFTER `idUserFirma`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_alter;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Confirmación:
--
--   SHOW COLUMNS FROM metal_inventario_track WHERE Field IN ('idUserFirma', 'firmaDate');

-- ============================================================
-- ROLLBACK (a mano, solo si hiciera falta; antes regresar el Back):
--
--   ALTER TABLE `metal_inventario_track` DROP COLUMN `firmaDate`, DROP COLUMN `idUserFirma`;
-- ============================================================
