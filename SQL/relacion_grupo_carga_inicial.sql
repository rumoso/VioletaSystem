-- =====================================================================
-- analisis/036 — Carga inicial de relacionGrupo desde los productos.
--
-- Genera las relaciones grupo–familia, grupo–calidad y grupo–origen que
-- YA existen en products (cualquier producto, activo o no). Ignora ids en
-- 0/NULL y los que ya no existen en su catálogo. También reproduce los
-- errores de captura que haya; por eso al final viene un listado de
-- revisión (de menos a más productos: arriba quedan las sospechosas)
-- para quitar desde el modal de catálogo las que no deban existir.
--
-- Familias/calidades/orígenes sin ningún producto quedan sin grupo: se
-- asignan a mano desde el modal (el combo del producto no los ofrece
-- hasta entonces).
--
-- Re-ejecutable sin duplicar (INSERT IGNORE sobre la llave única).
-- Requiere relacion_grupo.sql. Sin triggers.
-- Desde consola: mysql --default-character-set=utf8mb4 ...
-- =====================================================================

INSERT IGNORE INTO relacionGrupo ( relationType, idRelation, idGroup )
SELECT DISTINCT 'F', P.idFamily, P.idGroup
FROM products AS P
INNER JOIN families AS F ON F.idFamily = P.idFamily
INNER JOIN `groups` AS G ON G.idGroup = P.idGroup
WHERE P.idFamily > 0 AND P.idGroup > 0;

INSERT IGNORE INTO relacionGrupo ( relationType, idRelation, idGroup )
SELECT DISTINCT 'C', P.idQuality, P.idGroup
FROM products AS P
INNER JOIN quality AS Q ON Q.idQuality = P.idQuality
INNER JOIN `groups` AS G ON G.idGroup = P.idGroup
WHERE P.idQuality > 0 AND P.idGroup > 0;

INSERT IGNORE INTO relacionGrupo ( relationType, idRelation, idGroup )
SELECT DISTINCT 'O', P.idOrigin, P.idGroup
FROM products AS P
INNER JOIN origin AS O ON O.idOrigin = P.idOrigin
INNER JOIN `groups` AS G ON G.idGroup = P.idGroup
WHERE P.idOrigin > 0 AND P.idGroup > 0;

-- ---------------------------------------------------------------------
-- Listado de revisión: cada relación con su número de productos.
-- ---------------------------------------------------------------------
SELECT
    CASE R.relationType WHEN 'F' THEN 'Familia' WHEN 'C' THEN 'Calidad' ELSE 'Origen' END AS tipo
    , COALESCE( F.name, Q.name, O.name ) AS registro
    , G.name AS grupo
    , ( SELECT COUNT(*) FROM products AS P
        WHERE P.idGroup = R.idGroup
          AND ( ( R.relationType = 'F' AND P.idFamily = R.idRelation )
             OR ( R.relationType = 'C' AND P.idQuality = R.idRelation )
             OR ( R.relationType = 'O' AND P.idOrigin = R.idRelation ) ) ) AS productos
FROM relacionGrupo AS R
INNER JOIN `groups` AS G ON G.idGroup = R.idGroup
LEFT JOIN families AS F ON R.relationType = 'F' AND F.idFamily = R.idRelation
LEFT JOIN quality AS Q ON R.relationType = 'C' AND Q.idQuality = R.idRelation
LEFT JOIN origin AS O ON R.relationType = 'O' AND O.idOrigin = R.idRelation
ORDER BY productos ASC, tipo, registro, grupo;

-- Registros activos que se quedaron sin grupo (asignar desde el modal):
SELECT 'Familia' AS tipo, F.name AS registro FROM families AS F
WHERE F.active = 1 AND NOT EXISTS ( SELECT 1 FROM relacionGrupo R WHERE R.relationType = 'F' AND R.idRelation = F.idFamily )
UNION ALL
SELECT 'Calidad', Q.name FROM quality AS Q
WHERE Q.active = 1 AND NOT EXISTS ( SELECT 1 FROM relacionGrupo R WHERE R.relationType = 'C' AND R.idRelation = Q.idQuality )
UNION ALL
SELECT 'Origen', O.name FROM origin AS O
WHERE O.active = 1 AND NOT EXISTS ( SELECT 1 FROM relacionGrupo R WHERE R.relationType = 'O' AND R.idRelation = O.idOrigin )
ORDER BY tipo, registro;
