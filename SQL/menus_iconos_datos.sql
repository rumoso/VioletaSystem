-- ============================================================
-- ÍCONOS Y COLORES INICIALES DEL MENÚ, Y PANTALLA "MENÚS"
-- (analisis/048 de VioletaPlan, T2)
--
-- Depende de menus_color_iconos.sql (columna `menus.color`).
--
-- 1. Ícono y color de las 9 secciones (tabla del análisis).
-- 2. Ícono de cada pantalla (nombres de Material Icons, la fuente
--    clásica que carga index.html). Todos están en el catálogo del
--    selector de íconos del Front (components/icon-picker).
-- 3. Arreglo del renglón 28 (Reporte de Pagos Cancelados): la imagen
--    estaba en `icon` y el tamaño (80) en `linkCat`.
-- 4. Alta de la pantalla "Menús" (`linkList = 'menusList'`) en Seguridad.
-- 5. Permiso de esa pantalla para los puestos que hoy tienen Puestos
--    (`roleList`).
--
-- Los UPDATE van por `idMenu` y SOLO llenan lo que está vacío. Excepción:
-- Taller y Constantes van por `linkList`, porque en la producción real
-- (respaldo del 2026-11-29) nacen con otro id (Taller no es el 34 y el
-- 48 es Taller, no Constantes); por id le ponía a Taller el ícono de
-- Constantes y a Constantes ninguno. Si después se cambia
-- un ícono o un color desde la pantalla Menús, volver a correr este
-- script no lo pisa.
--
-- Cómo correrlo:  mysql --default-character-set=utf8mb4 -u <admin> -p <base> < menus_iconos_datos.sql
-- Idempotente. No crea triggers.
-- ============================================================

-- ── 1. Secciones: ícono y color ──
UPDATE menus SET icon  = 'insights'             WHERE idMenu = 45 AND idMenuPadre = 0 AND IFNULL(TRIM(icon), '') = '';   -- Dirección
UPDATE menus SET color = '#4A148C'              WHERE idMenu = 45 AND idMenuPadre = 0 AND IFNULL(TRIM(color), '') = '';  -- Dirección: Morado oscuro
UPDATE menus SET icon  = 'point_of_sale'        WHERE idMenu = 1  AND idMenuPadre = 0 AND IFNULL(TRIM(icon), '') = '';   -- Ventas
UPDATE menus SET color = '#7B1FA2'              WHERE idMenu = 1  AND idMenuPadre = 0 AND IFNULL(TRIM(color), '') = '';  -- Ventas: Morado Violeta
UPDATE menus SET icon  = 'inventory_2'          WHERE idMenu = 3  AND idMenuPadre = 0 AND IFNULL(TRIM(icon), '') = '';   -- Catálogos de ventas
UPDATE menus SET color = '#3949AB'              WHERE idMenu = 3  AND idMenuPadre = 0 AND IFNULL(TRIM(color), '') = '';  -- Catálogos de ventas: Índigo
UPDATE menus SET icon  = 'account_balance'      WHERE idMenu = 31 AND idMenuPadre = 0 AND IFNULL(TRIM(icon), '') = '';   -- Finanzas
UPDATE menus SET color = '#43A047'              WHERE idMenu = 31 AND idMenuPadre = 0 AND IFNULL(TRIM(color), '') = '';  -- Finanzas: Verde
UPDATE menus SET icon  = 'engineering'          WHERE idMenu = 19 AND idMenuPadre = 0 AND IFNULL(TRIM(icon), '') = '';   -- Operación
UPDATE menus SET color = '#FB8C00'              WHERE idMenu = 19 AND idMenuPadre = 0 AND IFNULL(TRIM(color), '') = '';  -- Operación: Naranja
UPDATE menus SET icon  = 'badge'                WHERE idMenu = 37 AND idMenuPadre = 0 AND IFNULL(TRIM(icon), '') = '';   -- Personal
UPDATE menus SET color = '#00897B'              WHERE idMenu = 37 AND idMenuPadre = 0 AND IFNULL(TRIM(color), '') = '';  -- Personal: Turquesa
UPDATE menus SET icon  = 'assessment'           WHERE idMenu = 13 AND idMenuPadre = 0 AND IFNULL(TRIM(icon), '') = '';   -- Reportes
UPDATE menus SET color = '#1E88E5'              WHERE idMenu = 13 AND idMenuPadre = 0 AND IFNULL(TRIM(color), '') = '';  -- Reportes: Azul
UPDATE menus SET icon  = 'settings'             WHERE idMenu = 11 AND idMenuPadre = 0 AND IFNULL(TRIM(icon), '') = '';   -- Configuración
UPDATE menus SET color = '#546E7A'              WHERE idMenu = 11 AND idMenuPadre = 0 AND IFNULL(TRIM(color), '') = '';  -- Configuración: Gris azulado
UPDATE menus SET icon  = 'admin_panel_settings' WHERE idMenu = 8  AND idMenuPadre = 0 AND IFNULL(TRIM(icon), '') = '';   -- Seguridad
UPDATE menus SET color = '#E53935'              WHERE idMenu = 8  AND idMenuPadre = 0 AND IFNULL(TRIM(color), '') = '';  -- Seguridad: Rojo

-- ── 3. Renglón 28 (Reporte de Pagos Cancelados): la imagen pasa a `imgDash`,
--      el 80 a `imgDashSize` y `linkCat` queda vacío. Solo mientras siga corrido.
UPDATE menus
SET imgDash     = icon
  , imgDashSize = IFNULL(imgDashSize, 80)
  , linkCat     = ''
  , icon        = 'cancel'
WHERE idMenu = 28 AND icon LIKE 'assets/%';                                                                               -- Reporte de Pagos Cancelados

-- ── 2. Pantallas: ícono ──
-- Dirección
UPDATE menus SET icon = 'dashboard'              WHERE idMenu = 46 AND IFNULL(TRIM(icon), '') = '';  -- Panel del director
-- Ventas
UPDATE menus SET icon = 'shopping_cart'          WHERE idMenu = 2  AND IFNULL(TRIM(icon), '') = '';  -- Ventas
UPDATE menus SET icon = 'point_of_sale'          WHERE idMenu = 15 AND IFNULL(TRIM(icon), '') = '';  -- Cortes de Caja
UPDATE menus SET icon = 'money_off'              WHERE idMenu = 21 AND IFNULL(TRIM(icon), '') = '';  -- Egresos
UPDATE menus SET icon = 'attach_money'           WHERE idMenu = 27 AND IFNULL(TRIM(icon), '') = '';  -- Ingresos
UPDATE menus SET icon = 'manage_search'          WHERE idMenu = 33 AND IFNULL(TRIM(icon), '') = '';  -- Rastreo de productos
UPDATE menus SET icon = 'build'                  WHERE linkList = 'tallerList' AND IFNULL(TRIM(icon), '') = '';  -- Taller (por linkList: el id cambia entre ambientes)
UPDATE menus SET icon = 'scale'                  WHERE idMenu = 35 AND IFNULL(TRIM(icon), '') = '';  -- Inventario Metal
UPDATE menus SET icon = 'face'                   WHERE idMenu = 36 AND IFNULL(TRIM(icon), '') = '';  -- Bitácora Facial
-- Catálogos de ventas
UPDATE menus SET icon = 'people'                 WHERE idMenu = 4  AND IFNULL(TRIM(icon), '') = '';  -- Clientes
UPDATE menus SET icon = 'diamond'                WHERE idMenu = 5  AND IFNULL(TRIM(icon), '') = '';  -- Productos
UPDATE menus SET icon = 'payment'                WHERE idMenu = 6  AND IFNULL(TRIM(icon), '') = '';  -- Formas de pago (inactiva)
UPDATE menus SET icon = 'sell'                   WHERE idMenu = 7  AND IFNULL(TRIM(icon), '') = '';  -- Tipos de venta (inactiva)
-- Finanzas
UPDATE menus SET icon = 'analytics'              WHERE idMenu = 32 AND IFNULL(TRIM(icon), '') = '';  -- Información financiera
-- Operación
UPDATE menus SET icon = 'percent'                WHERE idMenu = 20 AND IFNULL(TRIM(icon), '') = '';  -- Comisiones (inactiva)
UPDATE menus SET icon = 'playlist_add_check'     WHERE idMenu = 23 AND IFNULL(TRIM(icon), '') = '';  -- Verificación de entradas
UPDATE menus SET icon = 'assignment_return'      WHERE idMenu = 26 AND IFNULL(TRIM(icon), '') = '';  -- Devolución de inventario
-- Personal
UPDATE menus SET icon = 'handyman'               WHERE idMenu = 38 AND IFNULL(TRIM(icon), '') = '';  -- Técnicos (inactiva)
UPDATE menus SET icon = 'support_agent'          WHERE idMenu = 39 AND IFNULL(TRIM(icon), '') = '';  -- Vendedores (inactiva)
UPDATE menus SET icon = 'groups'                 WHERE idMenu = 40 AND IFNULL(TRIM(icon), '') = '';  -- Empleados (inactiva)
UPDATE menus SET icon = 'list_alt'               WHERE idMenu = 41 AND IFNULL(TRIM(icon), '') = '';  -- Conceptos de Nómina
UPDATE menus SET icon = 'percent'                WHERE idMenu = 42 AND IFNULL(TRIM(icon), '') = '';  -- Comisiones
UPDATE menus SET icon = 'payments'               WHERE idMenu = 43 AND IFNULL(TRIM(icon), '') = '';  -- Nómina
UPDATE menus SET icon = 'schedule'               WHERE idMenu = 44 AND IFNULL(TRIM(icon), '') = '';  -- Asistencia
-- Reportes
UPDATE menus SET icon = 'inventory'              WHERE idMenu = 14 AND IFNULL(TRIM(icon), '') = '';  -- Reporte de Inventario
UPDATE menus SET icon = 'trending_up'            WHERE idMenu = 16 AND IFNULL(TRIM(icon), '') = '';  -- Reporte de Utilidad
UPDATE menus SET icon = 'fact_check'             WHERE idMenu = 18 AND IFNULL(TRIM(icon), '') = '';  -- Inventario físico
UPDATE menus SET icon = 'local_shipping'         WHERE idMenu = 22 AND IFNULL(TRIM(icon), '') = '';  -- Reporte de compras a proveedores
UPDATE menus SET icon = 'account_balance_wallet' WHERE idMenu = 24 AND IFNULL(TRIM(icon), '') = '';  -- Reporte de dinero electrónico
UPDATE menus SET icon = 'bar_chart'              WHERE idMenu = 25 AND IFNULL(TRIM(icon), '') = '';  -- Reporte de Ventas
UPDATE menus SET icon = 'cancel'                 WHERE idMenu = 28 AND IFNULL(TRIM(icon), '') = '';  -- Reporte de Pagos Cancelados
UPDATE menus SET icon = 'receipt_long'           WHERE idMenu = 29 AND IFNULL(TRIM(icon), '') = '';  -- Reporte de Pagos
-- Configuración
UPDATE menus SET icon = 'currency_exchange'      WHERE idMenu = 12 AND IFNULL(TRIM(icon), '') = '';  -- Tipos de Cambio
UPDATE menus SET icon = 'store'                  WHERE idMenu = 47 AND IFNULL(TRIM(icon), '') = '';  -- Sucursales
UPDATE menus SET icon = 'tune'                   WHERE linkList = 'constanteList' AND IFNULL(TRIM(icon), '') = '';  -- Constantes (por linkList: el id cambia entre ambientes)
-- Seguridad
UPDATE menus SET icon = 'manage_accounts'        WHERE idMenu = 9  AND IFNULL(TRIM(icon), '') = '';  -- Empleados (usuarios)
UPDATE menus SET icon = 'work'                   WHERE idMenu = 17 AND IFNULL(TRIM(icon), '') = '';  -- Puestos

-- ── 4. Pantalla "Menús" en Seguridad ──
INSERT INTO menus (createDate, idMenuPadre, lugar, name, description, icon, color, linkCat, linkList, imgDash, imgDashSize, idAplication, active)
SELECT NOW(), M.idMenu, 3, 'Menús', 'Secciones, pantallas, íconos y colores del menú', 'account_tree', NULL, NULL, 'menusList', NULL, NULL, 1, 1
FROM menus AS M
WHERE M.idMenu = 8 AND M.idMenuPadre = 0                                                                                -- Seguridad
AND NOT EXISTS ( SELECT 1 FROM menus WHERE linkList = 'menusList' )
LIMIT 1;

-- ── 5. Permiso de MENÚ para los puestos que tienen Puestos (`roleList`) ──
-- `menupermisos.idMenuPermiso` NO es auto_increment: lo genera el SP
-- `insertMenuPermisoByIdRelation` (contador por usuario en ids_by_user),
-- que no es idempotente y es por renglón. Como el número de puestos
-- varía por ambiente, se recorre con un procedimiento TEMPORAL que se
-- borra al final de este mismo script (no queda en la base).
SET @idMenuMenus = ( SELECT idMenu FROM menus WHERE linkList = 'menusList' ORDER BY idMenu LIMIT 1 );

DROP PROCEDURE IF EXISTS `tmp_048_permisos_menus`;

DELIMITER $$
CREATE PROCEDURE `tmp_048_permisos_menus`(IN p_idMenu BIGINT)
BEGIN
	DECLARE v_idRol BIGINT;
	DECLARE v_fin INT DEFAULT 0;
	DECLARE c_roles CURSOR FOR
		SELECT DISTINCT MP.idRelation
		FROM menupermisos AS MP
		INNER JOIN menus AS M ON M.idMenu = MP.idMenu
		WHERE M.linkList = 'roleList' AND MP.typeRelation = 'R' AND MP.active = 1
		  AND NOT EXISTS (
		      SELECT 1 FROM menupermisos AS X
		      WHERE X.typeRelation = 'R' AND X.idRelation = MP.idRelation AND X.idMenu = p_idMenu
		  );
	DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_fin = 1;

	IF p_idMenu IS NOT NULL THEN
		OPEN c_roles;
		ciclo: LOOP
			FETCH c_roles INTO v_idRol;
			IF v_fin = 1 THEN
				LEAVE ciclo;
			END IF;
			CALL insertMenuPermisoByIdRelation('R', v_idRol, p_idMenu, 1);
		END LOOP;
		CLOSE c_roles;
	END IF;
END$$
DELIMITER ;

CALL `tmp_048_permisos_menus`( @idMenuMenus );

DROP PROCEDURE IF EXISTS `tmp_048_permisos_menus`;

-- ── Verificación (deben salir 0, 0, 1) ──
SELECT COUNT(*) AS seccionesSinIconoOColor
FROM menus
WHERE active = 1 AND idAplication = 1 AND idMenuPadre = 0
  AND ( IFNULL(TRIM(icon), '') = '' OR IFNULL(TRIM(color), '') = '' );

SELECT COUNT(*) AS pantallasSinIcono
FROM menus
WHERE active = 1 AND idAplication = 1 AND idMenuPadre > 0 AND IFNULL(TRIM(icon), '') = '';

SELECT COUNT(*) AS pantallasMenus FROM menus WHERE linkList = 'menusList';

-- Rollback (datos): los valores anteriores están en
-- VioletaPlan/docs/respaldo_048_menus_menupermisos.sql. La pantalla Menús
-- no se borra (tiene permisos y visitas): se desactiva con
--   UPDATE menus SET active = 0 WHERE linkList = 'menusList';
