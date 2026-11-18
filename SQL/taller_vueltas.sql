-- ============================================================
-- VUELTAS DE UNA GARANTÍA (analisis/034-reabrir-garantia-entregada.md)
--
-- Una garantía entregada se puede reabrir con autorización especial.
-- Cada vez que la pieza vuelve a entrar con el mismo folio es una
-- VUELTA: la nueva arranca en blanco y lo de las anteriores queda en
-- consulta.
--
-- - `taller.iVuelta`: la vuelta actual del folio (arranca en 1).
-- - `taller_vueltas`: una fila por vuelta CERRADA, con el encabezado
--   que tenía al reabrirse (descripción, fechas, precio) y los datos de
--   la reapertura (quién, cuándo, por qué).
--
-- Lo que se capturó en cada vuelta NO lleva columna propia: una vuelta
-- es la ventana de tiempo entre la reapertura anterior y la siguiente.
-- Renglones, pagos, firmas y movimientos de metal ya traen su
-- `createDate`, y los de una vuelta cerrada no se pueden tocar, así que
-- la fecha no cambia. El inicio de la vuelta actual es
-- MAX(taller_vueltas.fechaReapertura) del folio.
--
-- `taller.precioTotal` sigue siendo lo que vale la venta del folio
-- (todas las vueltas): pagos, cortes, lista de talleres y reportes lo
-- leen así. El precio de la vuelta actual = precioTotal − la suma de
-- `taller_vueltas.precioTotal`.
--
-- Aplica en LOCAL y PRODUCCIÓN, ANTES de sp_metal_reasignacion.sql.
-- Idempotente.
-- ============================================================

-- ── 1) Vuelta actual del folio ──
SET @x = ( SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'taller' AND COLUMN_NAME = 'iVuelta' );
SET @s = IF(@x = 0,
  'ALTER TABLE `taller` ADD COLUMN `iVuelta` INT NOT NULL DEFAULT 1 COMMENT ''vuelta actual de una garantía reabierta (analisis/034)'' AFTER `idTallerOrigen`',
  'SELECT 1');
PREPARE stmt FROM @s; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ── 2) Vueltas cerradas ──
CREATE TABLE IF NOT EXISTS `taller_vueltas` (
    `idTallerVuelta`     BIGINT NOT NULL AUTO_INCREMENT,
    `createDate`         DATETIME NOT NULL,
    `idTaller`           BIGINT NOT NULL,
    `iVuelta`            INT NOT NULL COMMENT 'la vuelta que se cerró',
    -- Encabezado de la vuelta tal como estaba al reabrirse
    `descripcion`        TEXT NULL,
    `fechaIngreso`       DATETIME NULL,
    `fechaPrometida`     DATETIME NULL,
    `fechaEntrega`       DATETIME NULL,
    `idUserEntrega`      BIGINT NULL,
    `precioTotal`        DECIMAL(12,2) NOT NULL DEFAULT 0 COMMENT 'precio de ESTA vuelta, no del folio',
    `manoObraPrecio`     DECIMAL(12,2) NOT NULL DEFAULT 0,
    -- La reapertura que la cerró
    `fechaReapertura`    DATETIME NOT NULL COMMENT 'fin de esta vuelta e inicio de la siguiente',
    `motivoReapertura`   VARCHAR(500) NOT NULL,
    `idUserCreate`       BIGINT NOT NULL,
    `idUserAutoriza`     BIGINT NOT NULL,
    PRIMARY KEY (`idTallerVuelta`),
    UNIQUE KEY `uq_taller_vuelta` (`idTaller`, `iVuelta`),
    INDEX `idx_tv_reapertura` (`idTaller`, `fechaReapertura`)
) ENGINE=InnoDB;
