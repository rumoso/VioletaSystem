-- ============================================================
-- REPORTE DE PAGOS / INGRESOS (analisis/057-reporte-de-pagos-e-ingresos.md)
--
-- El Reporte de Pagos pasa a llamarse "Reporte de Pagos / Ingresos":
-- con el switch "Solo ingreso" deja fuera el dinero electrónico.
--
-- Aplica en LOCAL y PRODUCCIÓN. Idempotente. Correr con
-- --default-character-set=utf8mb4.
-- ============================================================

UPDATE menus
SET name = 'Reporte de Pagos / Ingresos'
  , description = 'Pagos recibidos y el ingreso real a la empresa (sin dinero electrónico)'
WHERE linkList = 'rep_pagos'
  AND name <> 'Reporte de Pagos / Ingresos';

-- Confirmación:
--
--   SELECT idMenu, name, linkList FROM menus WHERE linkList = 'rep_pagos';
