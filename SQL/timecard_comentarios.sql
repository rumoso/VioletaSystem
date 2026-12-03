-- ============================================================
-- COMENTARIOS DE RH EN ASISTENCIA (analisis/062-marcajes-intocables-y-comentarios-de-rh.md)
--
-- Los marcajes ya no se capturan ni se corrigen a mano: RH solo
-- deja comentarios sobre el día de un empleado (ej. "se le permitió
-- el retardo"). Un comentario NO cambia el cálculo y NO se edita ni se
-- borra: si hay que aclarar, se agrega otro. Por eso la tabla no
-- lleva `active` ni `updateDate`.
--
-- ESTRUCTURA: a producción va por Workbench. Idempotente.
-- ============================================================

CREATE TABLE IF NOT EXISTS `timecard_comentarios` (
  `idComentario`   BIGINT NOT NULL AUTO_INCREMENT,
  `idEmpleado`     BIGINT NOT NULL,
  `fecha`          DATE NOT NULL COMMENT 'dia de la jornada comentada',
  `comentario`     VARCHAR(500) NOT NULL,
  `idMarcaje`      BIGINT NULL COMMENT 'opcional: marcaje al que se refiere',
  `createDate`     DATETIME NOT NULL,
  `idCreateUser`   BIGINT NOT NULL COMMENT 'quien escribio el comentario',
  PRIMARY KEY (`idComentario`),
  INDEX `idx_empleado_fecha` (`idEmpleado`, `fecha`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
