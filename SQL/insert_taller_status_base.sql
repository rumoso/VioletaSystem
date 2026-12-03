-- ============================================================
-- ESTATUS BASE DEL TALLER (`taller_status_cat` 1 a 6)
--
-- El flujo del taller usa estos ids fijos (1 Cotización, 2 Pedido,
-- 3 Asignado, 4 Finalizado/Mostrador, 5 Entregado, 6 Devolución). Los
-- scripts solo traían el 7 (alter_taller_cancelacion.sql) y el 8
-- (taller_encargado.sql), porque la copia de octubre ya tenía los
-- primeros seis. La producción real (respaldo del 2026-11-29) no tiene
-- la tabla: sin estos renglones no se puede crear ningún taller.
--
-- `orden` es el de la pantalla (el 8 "Encargado de taller" va en el 4).
--
-- Idempotente. Va después de la estructura y antes de
-- alter_taller_cancelacion.sql y taller_encargado.sql.
-- ============================================================

INSERT INTO taller_status_cat (idTallerStatus, createDate, nombre, orden, description, active)
SELECT T.idTallerStatus, NOW(), T.nombre, T.orden, NULL, 1
FROM (
              SELECT 1 AS idTallerStatus, 'Cotización' AS nombre, 1 AS orden
    UNION ALL SELECT 2, 'Pedido de taller',     2
    UNION ALL SELECT 3, 'Asignado',             3
    UNION ALL SELECT 4, 'Finalizado/Mostrador', 5
    UNION ALL SELECT 5, 'Entregado',            6
    UNION ALL SELECT 6, 'Devolución',           7
) AS T
WHERE NOT EXISTS ( SELECT 1 FROM taller_status_cat AS X WHERE X.idTallerStatus = T.idTallerStatus );

-- Verificación (con el 7 y el 8 de los otros scripts deben salir 8):
--   SELECT idTallerStatus, nombre, orden FROM taller_status_cat ORDER BY orden;
