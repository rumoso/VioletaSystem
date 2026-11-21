-- ============================================================
-- Accesos rápidos del encabezado: pantallas más visitadas (analisis/045)
-- ============================================================
-- Cada entrada a una pantalla del menú suma 1 al contador del día de ese
-- usuario: UN renglón por usuario + pantalla + día, no uno por visita,
-- para que la tabla no crezca con cada clic. El encabezado muestra las 5
-- más visitadas de los 2 últimos días con actividad del usuario.
--
-- La llave única (idUser, fecha, idMenu) sirve al "inserta o suma" y a
-- la consulta del top. Sin llave foránea a `menus` a propósito: las
-- consultas ya cruzan con los menús activos y permitidos.
--
-- `fecha` y `ultimaVisita` las manda el Back con la hora del negocio
-- (no CURDATE()/NOW(): la sesión de MySQL está en +00:00).
--
-- Solo estructura, sin datos. Idempotente: se puede correr más de una vez.
-- ============================================================

CREATE TABLE IF NOT EXISTS `menus_visitas` (
    `idMenuVisita`  BIGINT   NOT NULL AUTO_INCREMENT,
    `idUser`        BIGINT   NOT NULL,
    `idMenu`        BIGINT   NOT NULL,
    `fecha`         DATE     NOT NULL,
    `visitas`       INT      NOT NULL DEFAULT 1,
    `ultimaVisita`  DATETIME NOT NULL,
    PRIMARY KEY (`idMenuVisita`),
    UNIQUE KEY `ux_menus_visitas_user_fecha_menu` (`idUser`, `fecha`, `idMenu`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Rollback:
-- DROP TABLE IF EXISTS `menus_visitas`;
