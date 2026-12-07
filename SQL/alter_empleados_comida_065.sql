-- ============================================================
-- Comida dentro o fuera de la jornada, por empleado
-- (analisis/065-comida-en-jornada-y-horas-del-horario.md).
--
-- empleados.minutosComida      minutos de comida al dia (0 = no tiene)
-- empleados.bComidaEnJornada   1 = la comida es tiempo pagado
-- timecard_jornadas.bComidaNoMarcada
--                              1 = se desconto la comida asignada
--                              porque no la marco
--
-- Los valores por omision (0 / 0) dan el calculo de siempre: nada
-- cambia hasta que RH capture los datos de cada empleado.
--
-- Idempotente (patron INFORMATION_SCHEMA de alter_nomina_ajuste_horas.sql).
-- Sin triggers. No cambia datos.
-- ============================================================

SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'empleados' AND COLUMN_NAME = 'minutosComida'
);
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `empleados` ADD COLUMN `minutosComida` SMALLINT NOT NULL DEFAULT 0 COMMENT ''minutos de comida al dia (0 = no tiene)'' AFTER `horasSemana`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_alter;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'empleados' AND COLUMN_NAME = 'bComidaEnJornada'
);
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `empleados` ADD COLUMN `bComidaEnJornada` TINYINT NOT NULL DEFAULT 0 COMMENT ''1 = la comida cuenta dentro de la jornada (tiempo pagado)'' AFTER `minutosComida`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_alter;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'timecard_jornadas' AND COLUMN_NAME = 'bComidaNoMarcada'
);
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `timecard_jornadas` ADD COLUMN `bComidaNoMarcada` TINYINT NOT NULL DEFAULT 0 COMMENT ''1 = se desconto la comida asignada sin marcaje'' AFTER `minutosRetardo`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_alter;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
