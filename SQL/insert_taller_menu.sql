-- Insertar nuevo menú para Taller en la sección de Ventas.
-- Idempotente (antes no lo era: cada corrida agregaba otro "Taller").
-- El permiso del menú se da desde Puestos → permisos.
INSERT INTO `menus` (`idMenu`, `createDate`, `idMenuPadre`, `lugar`, `name`, `description`, `icon`, `linkCat`, `linkList`, `imgDash`, `imgDashSize`, `idAplication`, `active`)
SELECT NULL, NOW(), '1', '6', 'Taller', 'Listado de taller', NULL, NULL, 'tallerList', 'assets/img/icons/tallerIco.png', '80', '1', '1'
FROM DUAL
WHERE NOT EXISTS ( SELECT 1 FROM `menus` WHERE `linkList` = 'tallerList' );
