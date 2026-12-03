-- ============================================================
-- PUESTO "EMPLEADO" PARA TODOS, MENOS EL ADMIN
-- (configuración de instalación, 2026-11-30)
--
-- Todo usuario ACTIVO recibe el puesto de sistema "Empleado" (idRol 7,
-- tipo EMPLEADO = 3; el Back lo usa por id: ID_ROL_EMPLEADO), además de
-- los puestos que ya tenga. Quedan fuera:
--   - quien tiene el puesto "Admin" (cuentas de administración y la de
--     "Sistema automático"). Si un Admin YA tiene "Empleado", se respeta;
--   - los usuarios inactivos (bajas).
--
-- Qué implica tener "Empleado": entra a asistencia, al checador y a las
-- nóminas nuevas. Sus datos laborales (sueldo base, horario…) NO se
-- crean aquí: la pantalla de Empleados lo muestra como "pendiente de
-- configurar" hasta capturarlos (analisis/050).
--
-- Aplica en LOCAL y PRODUCCIÓN, una vez al instalar. Idempotente: solo
-- agrega a quien no lo tenga. OJO: si se vuelve a correr después,
-- también se lo daría a usuarios nuevos sin puesto Admin.
-- ============================================================

INSERT INTO rolesconfig ( createDate, idUser, idRol )
SELECT NOW(), U.idUser, 7
FROM users AS U
WHERE U.active = 1
  AND EXISTS ( SELECT 1 FROM roles AS R7 WHERE R7.idRol = 7 AND R7.name = 'Empleado' )
  AND NOT EXISTS ( SELECT 1 FROM rolesconfig AS RC
                   WHERE RC.idUser = U.idUser AND RC.idRol = 7 )
  AND NOT EXISTS ( SELECT 1 FROM rolesconfig AS RC
                   INNER JOIN roles AS R ON R.idRol = RC.idRol
                   WHERE RC.idUser = U.idUser AND R.name = 'Admin' );

-- Confirmación (quién NO quedó como Empleado, y por qué):
--
--   SELECT U.idUser, U.name, U.active,
--          ( SELECT GROUP_CONCAT(R.name) FROM rolesconfig RC INNER JOIN roles R ON R.idRol = RC.idRol WHERE RC.idUser = U.idUser ) AS puestos
--   FROM users U
--   WHERE NOT EXISTS ( SELECT 1 FROM rolesconfig RC WHERE RC.idUser = U.idUser AND RC.idRol = 7 )
--   ORDER BY U.active DESC, U.name;
