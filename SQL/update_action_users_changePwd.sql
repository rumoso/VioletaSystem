-- ============================================================
-- Pestaña "Usuario" de Empleados (2026-12-02).
-- La acción especial `users_changePwd` ahora autoriza cambiar la
-- contraseña Y la clave de autorización de otro empleado (pide código o
-- rostro al entrar a cambiarlas). Aquí solo se asegura que exista, que
-- sea especial (nSpecial = 1) y se le pone el nombre nuevo.
-- No cambia a quién está asignada. Idempotente.
-- ============================================================

INSERT INTO actions (createDate, idActionSection, name, nameHtml, description, active, nSpecial)
SELECT NOW(), S.idActionSection, 'users_changePwd', 'Cambiar contraseña y clave de autorización de un empleado', 'Autoriza cambiar la contraseña o la clave de autorización de otro empleado desde la pestaña Usuario — pide código/rostro', 1, 1
FROM actionsection AS S
WHERE S.sectionName = 'Usuarios'
AND NOT EXISTS ( SELECT 1 FROM actions WHERE name = 'users_changePwd' )
LIMIT 1;

UPDATE actions
SET nameHtml = 'Cambiar contraseña y clave de autorización de un empleado'
  , description = 'Autoriza cambiar la contraseña o la clave de autorización de otro empleado desde la pestaña Usuario — pide código/rostro'
  , nSpecial = 1
  , active = 1
WHERE name = 'users_changePwd';
