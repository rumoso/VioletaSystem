-- ============================================================
-- COLOR DE LAS SECCIONES DEL MENÚ (analisis/048 de VioletaPlan, T1)
--
-- 1. Columna `menus.color` (`#RRGGBB`). Solo la usan los menús padre
--    (secciones, `idMenuPadre = 0`); las pantallas toman el color de su
--    sección. NULL = el Front usa el morado del tema (#7B1FA2).
--    La estructura la sincroniza Rubén en el modelo de Workbench; esto es
--    la referencia y el script para los ambientes.
-- 2. `getMenuFathersByPermission` (menú del usuario) y
--    `getMenuFathersForPermission` (asignación de permisos) devuelven
--    además `MPadre.color`. Fuera de eso quedan igual.
--
-- Va ANTES de subir el Back: authController lee `color` de esos SPs.
--
-- Respaldo de los SPs anteriores: VioletaPlan/docs/respaldo_048_sp_menu_padres.sql
-- Se crean SIN cláusula DEFINER (ver fix_definer_sps.sql).
--
-- Cómo correrlo:  mysql --default-character-set=utf8mb4 -u <admin> -p <base> < menus_color_iconos.sql
-- Idempotente. No crea triggers.
-- ============================================================

SET @col_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'menus' AND COLUMN_NAME = 'color'
);

SET @sql_alter = IF(@col_exists = 0,
  'ALTER TABLE `menus` ADD COLUMN `color` VARCHAR(20) NULL DEFAULT NULL COMMENT ''Color #RRGGBB de la sección (solo menús padre)'' AFTER `icon`',
  'SELECT 1'
);
PREPARE stmt FROM @sql_alter;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

DELIMITER $$

DROP PROCEDURE IF EXISTS `getMenuFathersByPermission`$$
CREATE PROCEDURE `getMenuFathersByPermission`(IN p_idUser BIGINT)
BEGIN

SET SESSION TRANSACTION ISOLATION LEVEL READ UNCOMMITTED ;

	SELECT *
	FROM
	(
		SELECT
		MPadre.idMenu
		,MPadre.lugar
		,MPadre.name
		,MPadre.icon
		,MPadre.color
		FROM menus AS MPadre
		INNER JOIN menus AS M ON MPadre.idMenu = m.idMenuPadre
		INNER JOIN menupermisos AS MP ON M.idMenu = MP.idMenu AND MP.typeRelation = 'R'
		INNER JOIN rolesconfig AS RC ON MP.idRelation = RC.idRol
		INNER JOIN users AS U ON RC.idUser = U.idUser
		WHERE
			M.active = 1
			AND M.idAplication = 1
			AND MPadre.idMenuPadre = 0
			AND MP.active = 1
			AND U.idUser = p_idUser

		UNION

		SELECT
		MPadre.idMenu
		,MPadre.lugar
		,MPadre.name
		,MPadre.icon
		,MPadre.color
		FROM menus AS MPadre
		INNER JOIN menus AS M ON MPadre.idMenu = m.idMenuPadre
		INNER JOIN menupermisos AS MP ON M.idMenu = MP.idMenu AND MP.typeRelation = 'U'
		WHERE
			M.active = 1
			AND M.idAplication = 1
			AND MPadre.idMenuPadre = 0
			AND MP.active = 1
			AND MP.idRelation = p_idUser
	) AS subquery
	ORDER BY lugar;

 SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ ;

END$$

DROP PROCEDURE IF EXISTS `getMenuFathersForPermission`$$
CREATE PROCEDURE `getMenuFathersForPermission`()
BEGIN

SET SESSION TRANSACTION ISOLATION LEVEL READ UNCOMMITTED ;

	SELECT DISTINCT
	MPadre.idMenu
	,MPadre.lugar
	,MPadre.name
	,MPadre.icon
	,MPadre.color
	FROM menus AS MPadre
	WHERE
		MPadre.active = 1
		AND MPadre.idAplication = 1
		AND MPadre.idMenuPadre = 0
    ORDER BY MPadre.lugar ASC
	;

 SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ ;

END$$

DELIMITER ;

-- Rollback:
--   correr VioletaPlan/docs/respaldo_048_sp_menu_padres.sql (SPs sin color) y
--   ALTER TABLE `menus` DROP COLUMN `color`;
