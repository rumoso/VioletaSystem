-- ============================================================
-- Sueldo proporcional a las horas trabajadas
-- (analisis/019-sueldo-proporcional-horas.md).
--
-- valor de la hora = sueldo base del recibo / horas de una semana
-- completa del horario; la diferencia trabajadas - esperadas se paga
-- como "Horas extra" o se descuenta como "Horas no trabajadas". El
-- estado del ajuste vive en el RECIBO (no en la linea) para recordar
-- que se quito a mano aunque la linea ya no exista.
--
-- Idempotente (patron INFORMATION_SCHEMA de alter_nomina_recibos_pago.sql).
-- Sin triggers.
-- ============================================================

-- Concepto de fabrica (tambien en insert_nomina_conceptos.sql)
INSERT INTO nomina_conceptos (name, tipo, bSistema, active, createDate, idCreateUser)
SELECT 'Horas no trabajadas', 'DEDUCCION', 1, 1, NOW(), 1
FROM DUAL
WHERE NOT EXISTS ( SELECT 1 FROM nomina_conceptos WHERE name = 'Horas no trabajadas' );

-- nomina_recibos: datos del calculo (vivos en BORRADOR, congelados al pagar)

SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'nomina_recibos' AND COLUMN_NAME = 'iIncompletas'
);
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `nomina_recibos` ADD COLUMN `iIncompletas` INT NOT NULL DEFAULT 0 COMMENT ''dias con marcaje incompleto en el periodo (bloquea pagar)'' AFTER `iFaltas`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_alter;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'nomina_recibos' AND COLUMN_NAME = 'horasSemanaHorario'
);
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `nomina_recibos` ADD COLUMN `horasSemanaHorario` DECIMAL(6,2) NULL COMMENT ''horas de una semana completa segun el horario efectivo'' AFTER `iIncompletas`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_alter;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'nomina_recibos' AND COLUMN_NAME = 'valorHora'
);
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `nomina_recibos` ADD COLUMN `valorHora` DECIMAL(12,4) NULL COMMENT ''sueldo base / horasSemanaHorario (solo para mostrar)'' AFTER `horasSemanaHorario`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_alter;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'nomina_recibos' AND COLUMN_NAME = 'montoAjusteCalculado'
);
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `nomina_recibos` ADD COLUMN `montoAjusteCalculado` DECIMAL(10,2) NULL COMMENT ''ajuste por horas calculado, con signo (negativo = descuento)'' AFTER `valorHora`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_alter;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'nomina_recibos' AND COLUMN_NAME = 'bAjusteHorasManual'
);
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `nomina_recibos` ADD COLUMN `bAjusteHorasManual` TINYINT NOT NULL DEFAULT 0 COMMENT ''1 = el ajuste por horas se edito o quito a mano'' AFTER `montoAjusteCalculado`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_alter;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'nomina_recibos' AND COLUMN_NAME = 'sAjusteHorasMotivo'
);
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `nomina_recibos` ADD COLUMN `sAjusteHorasMotivo` VARCHAR(30) NULL COMMENT ''SIN_FECHAS | SIN_HORARIO | SIN_SUELDO | SIN_DIAS_CERRADOS; NULL = se calculo'' AFTER `bAjusteHorasManual`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_alter;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- nomina_recibo_detalle: marca la linea generada por el calculo

SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'nomina_recibo_detalle' AND COLUMN_NAME = 'bAjusteHoras'
);
SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `nomina_recibo_detalle` ADD COLUMN `bAjusteHoras` TINYINT NOT NULL DEFAULT 0 COMMENT ''linea generada por el ajuste de horas (analisis/019)'' AFTER `bEsComisiones`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_alter;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
