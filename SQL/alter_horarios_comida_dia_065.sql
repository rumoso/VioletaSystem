-- ============================================================
-- "Sale a comer" por dia del horario
-- (analisis/065-comida-en-jornada-y-horas-del-horario.md).
--
-- empleado_horarios.bComida   1 = ese dia sale a comer
-- sucursal_horarios.bComida   1 = ese dia se sale a comer (aplica a
--                             quien usa el horario de la sucursal)
--
-- El tiempo de comida y si cuenta dentro de la jornada siguen siendo
-- del empleado (alter_empleados_comida_065.sql); aqui solo se dice que
-- dias aplica. Por omision 1: todos los dias, como hasta ahora.
--
-- Idempotente (patron INFORMATION_SCHEMA). Sin triggers. No cambia datos.
-- ============================================================

SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'empleado_horarios' AND COLUMN_NAME = 'bComida'
);
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `empleado_horarios` ADD COLUMN `bComida` TINYINT NOT NULL DEFAULT 1 COMMENT ''1 = ese dia sale a comer'' AFTER `horaSalida`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_alter;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sucursal_horarios' AND COLUMN_NAME = 'bComida'
);
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `sucursal_horarios` ADD COLUMN `bComida` TINYINT NOT NULL DEFAULT 1 COMMENT ''1 = ese dia se sale a comer'' AFTER `horaSalida`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_alter;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
