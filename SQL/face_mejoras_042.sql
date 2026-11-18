-- ============================================================
-- FACIAL: MEJORAS TRAÍDAS DE AGROENVASES
-- (analisis/042-facial-mejoras-de-agroenvases.md). Idempotente: se puede
-- correr más de una vez sin duplicar nada.
--
-- Correr desde consola con --default-character-set=utf8mb4.
-- Requiere `constantes.sql` (analisis/040). Sin este script el Back sigue
-- funcionando como antes: umbrales por default, sin autorización, sin
-- foto de perfil.
--
--   face_consentimiento   autorización de la persona para usar su rostro
--   face_reference        + idConsentUser / consentDate (con qué
--                         autorización se registró ese rostro)
--   user_foto             foto de perfil del usuario (la que se MUESTRA)
--   constantes            FACIAL_UMBRAL, FACIAL_AVISO_SIMILITUD
-- ============================================================

-- ── Autorización de la persona para usar su rostro ──
-- Aparte del Face ID: se conserva aunque se quite o se vuelva a registrar
-- el rostro. bAutorizado = 0 es una autorización retirada.
CREATE TABLE IF NOT EXISTS `face_consentimiento` (
  `tipoPersona`   VARCHAR(20) NOT NULL COMMENT 'CLIENTE | USUARIO',
  `idPersona`     BIGINT NOT NULL,
  `bAutorizado`   TINYINT NOT NULL DEFAULT 1,
  `updateDate`    DATETIME NOT NULL,
  `idUpdateUser`  BIGINT NOT NULL COMMENT 'quién confirmó (o retiró) la autorización',
  PRIMARY KEY (`tipoPersona`, `idPersona`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Con qué autorización se registró cada rostro ──
-- MySQL 8 no tiene ADD COLUMN IF NOT EXISTS: alta condicional.
SET @existe = ( SELECT COUNT(*) FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'face_reference' AND COLUMN_NAME = 'idConsentUser' );
SET @sql_col = IF(@existe = 0,
  'ALTER TABLE `face_reference` ADD COLUMN `idConsentUser` BIGINT NULL DEFAULT NULL COMMENT ''quién confirmó la autorización con la que se registró el rostro'' AFTER `idCreateUser`',
  'SELECT 1');
PREPARE stmt FROM @sql_col;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @existe = ( SELECT COUNT(*) FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'face_reference' AND COLUMN_NAME = 'consentDate' );
SET @sql_col = IF(@existe = 0,
  'ALTER TABLE `face_reference` ADD COLUMN `consentDate` DATETIME NULL DEFAULT NULL COMMENT ''fecha de esa autorización'' AFTER `idConsentUser`',
  'SELECT 1');
PREPARE stmt FROM @sql_col;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ── Foto de perfil del usuario ──
-- Distinta de la miniatura del Face ID (160 px, solo para comparar en la
-- bitácora). Tabla aparte para no cargar la imagen cada vez que se lee
-- `users`. Sin historial: reemplazarla borra la anterior.
CREATE TABLE IF NOT EXISTS `user_foto` (
  `idUser`        BIGINT NOT NULL,
  `imgFoto`       MEDIUMTEXT NOT NULL COMMENT 'data:image/(jpeg|png|webp);base64, cuadrada, ~400 px',
  `updateDate`    DATETIME NOT NULL,
  `idUpdateUser`  BIGINT NOT NULL,
  PRIMARY KEY (`idUser`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Constantes ──
-- Quien las crea: el primer usuario con rol Admin.
SET @idAdmin = ( SELECT RC.idUser FROM rolesconfig AS RC INNER JOIN roles AS R ON R.idRol = RC.idRol WHERE R.name = 'Admin' ORDER BY RC.idUser LIMIT 1 );

INSERT INTO constantes (createDate, active, idCreateUser, sKey, sValue, sValue2)
SELECT NOW(), 1, @idAdmin, 'FACIAL_UMBRAL', '0.5', 'Face ID: distancia máxima para que dos rostros se consideren la misma persona (0.3 a 0.7). Menor = más estricto. Fuera de rango se usa 0.5'
FROM DUAL
WHERE @idAdmin IS NOT NULL AND NOT EXISTS ( SELECT 1 FROM constantes WHERE sKey = 'FACIAL_UMBRAL' );

INSERT INTO constantes (createDate, active, idCreateUser, sKey, sValue, sValue2)
SELECT NOW(), 1, @idAdmin, 'FACIAL_AVISO_SIMILITUD', '0.57', 'Face ID: si el promedio de similitud de las últimas identificaciones baja de esto (0 a 1), se sugiere actualizar el Face ID. Fuera de rango se usa 0.57'
FROM DUAL
WHERE @idAdmin IS NOT NULL AND NOT EXISTS ( SELECT 1 FROM constantes WHERE sKey = 'FACIAL_AVISO_SIMILITUD' );

-- Rollback:
-- DELETE FROM constantes WHERE sKey IN ('FACIAL_UMBRAL','FACIAL_AVISO_SIMILITUD');
-- DROP TABLE IF EXISTS user_foto;
-- ALTER TABLE face_reference DROP COLUMN consentDate, DROP COLUMN idConsentUser;
-- DROP TABLE IF EXISTS face_consentimiento;
