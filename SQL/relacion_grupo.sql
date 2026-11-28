-- =====================================================================
-- analisis/036 — Familia, Calidad y Origen relacionados a grupos.
-- Estructura: tabla relacionGrupo (una sola para los tres catálogos).
--
--   relationType  'F' familia (families.idFamily)
--                 'C' calidad (quality.idQuality)
--                 'O' origen  (origin.idOrigin)
--   idRelation    el id del registro según el tipo
--   idGroup       el grupo (groups.idGroup)
--
-- Idempotente: se puede correr dos veces sin dañar nada. Sin triggers.
-- Correr ANTES de subir el Back del 036. Después: relacion_grupo_carga_inicial.sql
-- Desde consola: mysql --default-character-set=utf8mb4 ...
-- =====================================================================

CREATE TABLE IF NOT EXISTS relacionGrupo (
    idRelacionGrupo INT NOT NULL AUTO_INCREMENT,
    relationType CHAR(1) NOT NULL,
    idRelation INT NOT NULL,
    idGroup INT NOT NULL,
    createDate DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (idRelacionGrupo),
    UNIQUE KEY uq_relacionGrupo (relationType, idRelation, idGroup),
    KEY ix_relacionGrupo_tipo_grupo (relationType, idGroup),
    CONSTRAINT fk_relacionGrupo_group FOREIGN KEY (idGroup) REFERENCES `groups` (idGroup)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3;

-- Rollback (solo si se necesita deshacer el 036):
-- DROP TABLE IF EXISTS relacionGrupo;
