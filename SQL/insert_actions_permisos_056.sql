-- ============================================================
-- PERMISOS DE PERMISOS (analisis/056-pantallas-de-permisos-como-agroenvases.md)
--
-- Las pantallas de permisos de menús y de acciones ya no reconocen a
-- Admin/CEO por su id en el código: piden una acción, revisada también
-- en el servidor.
--
--   users_actionPermission        (ya existe) asignar acciones
--   seg_AsignarPermisosMenus      (nueva)     asignar menús
--   seg_AsignarPermisosEspeciales (nueva)     mover acciones especiales
--
-- Las tres quedan ESPECIALES (nSpecial = 1): quien solo puede asignar
-- acciones no se puede dar a sí mismo el control total.
--
-- Para que nadie pierda lo que hoy puede hacer:
--   - Admin y CEO reciben las tres.
--   - Quien hoy tiene users_actionPermission (por puesto o directo)
--     recibe también seg_AsignarPermisosMenus (hoy el modal de menús no
--     pedía nada).
--
-- Aplica en LOCAL y PRODUCCIÓN. Idempotente. Correr con
-- --default-character-set=utf8mb4.
-- ============================================================

-- ── 1. Acciones nuevas (sección Usuarios) ──
INSERT INTO actions (createDate, idActionSection, name, nameHtml, description, active, nSpecial)
SELECT NOW(), S.idActionSection, 'seg_AsignarPermisosMenus', 'Asignar permisos de menús',
       'Dar o quitar pantallas del menú a un puesto o a un usuario, desde Puestos y Usuarios', 1, 1
FROM actionsection AS S
WHERE S.sectionName = 'Usuarios'
AND NOT EXISTS ( SELECT 1 FROM ( SELECT idAction FROM actions WHERE name = 'seg_AsignarPermisosMenus' ) AS X )
LIMIT 1;

INSERT INTO actions (createDate, idActionSection, name, nameHtml, description, active, nSpecial)
SELECT NOW(), S.idActionSection, 'seg_AsignarPermisosEspeciales', 'Asignar acciones especiales',
       'Dar o quitar las acciones marcadas con candado. Sin este permiso esos switches aparecen deshabilitados', 1, 1
FROM actionsection AS S
WHERE S.sectionName = 'Usuarios'
AND NOT EXISTS ( SELECT 1 FROM ( SELECT idAction FROM actions WHERE name = 'seg_AsignarPermisosEspeciales' ) AS X )
LIMIT 1;

UPDATE actions SET nSpecial = 1
WHERE name IN ( 'users_actionPermission', 'seg_AsignarPermisosMenus', 'seg_AsignarPermisosEspeciales' );

UPDATE actions
SET description = 'Dar o quitar acciones a un puesto o a un usuario, desde Puestos y Usuarios'
WHERE name = 'users_actionPermission' AND ( description IS NULL OR description = '' );

-- ── 2. Admin y CEO: las tres ──
INSERT INTO actionsconf (createDate, relationType, idRelation, idAction, active)
SELECT NOW(), 'R', R.idRol, A.idAction, 1
FROM roles AS R CROSS JOIN actions AS A
WHERE R.name IN ('Admin', 'CEO')
  AND A.name IN ('users_actionPermission', 'seg_AsignarPermisosMenus', 'seg_AsignarPermisosEspeciales')
  AND NOT EXISTS ( SELECT 1 FROM actionsconf AS AC
                   WHERE AC.relationType = 'R' AND AC.idRelation = R.idRol AND AC.idAction = A.idAction AND AC.active = 1 );

-- ── 3. Quien asigna acciones hoy, también asigna menús ──
INSERT INTO actionsconf (createDate, relationType, idRelation, idAction, active)
SELECT DISTINCT NOW(), AC.relationType, AC.idRelation, AM.idAction, 1
FROM actionsconf AS AC
INNER JOIN actions AS AP ON AP.idAction = AC.idAction AND AP.name = 'users_actionPermission'
CROSS JOIN actions AS AM
WHERE AM.name = 'seg_AsignarPermisosMenus'
  AND AC.active = 1
  AND NOT EXISTS ( SELECT 1 FROM ( SELECT relationType, idRelation, idAction FROM actionsconf WHERE active = 1 ) AS X
                   WHERE X.relationType = AC.relationType AND X.idRelation = AC.idRelation AND X.idAction = AM.idAction );

-- Confirmación:
--
--   SELECT name, nameHtml, nSpecial FROM actions
--   WHERE name IN ('users_actionPermission', 'seg_AsignarPermisosMenus', 'seg_AsignarPermisosEspeciales');
--
--   SELECT A.name, AC.relationType, AC.idRelation, IFNULL(R.name, U.name) AS quien
--   FROM actionsconf AC INNER JOIN actions A ON A.idAction = AC.idAction
--   LEFT JOIN roles R ON AC.relationType = 'R' AND R.idRol = AC.idRelation
--   LEFT JOIN users U ON AC.relationType = 'U' AND U.idUser = AC.idRelation
--   WHERE AC.active = 1 AND A.name IN ('users_actionPermission', 'seg_AsignarPermisosMenus', 'seg_AsignarPermisosEspeciales')
--   ORDER BY A.name, quien;
