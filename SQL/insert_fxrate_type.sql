-- ============================================================
-- CATÁLOGO DE TIPOS DE CAMBIO (`fxrate_type`)
--
-- La pantalla de Tipos de Cambio arma sus renglones con este catálogo
-- (uno por tipo activo) y busca la última cotización en `fxrate` por
-- `referencia = fxrate_type.nombre`. El taller cotiza el metal por
-- `referencia IN ('<kilates> Kilates', '<ley> Ley')`. Sin estos
-- renglones la pantalla sale vacía y el metal del taller no se puede
-- capturar ("No se encontró precio para este kilataje").
--
-- En Local la tabla se llenó desde la pantalla en febrero de 2026 y
-- nunca estuvo en un script. La producción real (respaldo del
-- 2026-11-29) no tiene la tabla; su `fxrate` solo trae 'Dólares' y
-- 'Gramo'. 'Dólares' se escribe igual aquí para que su historial se
-- siga viendo.
--
-- Mismos ids que en Local: los kilatajes apuntan a Oro Fino (1) y las
-- leyes a Plata Fina (3) por `idFxRateTypeOrigin`.
--
-- Idempotente: no duplica ni por id ni por nombre. Desde consola con
-- --default-character-set=utf8mb4. Va después de la estructura.
-- ============================================================

INSERT INTO fxrate_type (idFxRateType, createDate, nombre, descripcion, active, idFxRateTypeOrigin, base, medicion)
SELECT T.idFxRateType, NOW(), T.nombre, T.descripcion, 1, T.idFxRateTypeOrigin, T.base, T.medicion
FROM (
              SELECT  1 AS idFxRateType, 'Oro Fino'   AS nombre, 'Oro Fino'                       AS descripcion, NULL AS idFxRateTypeOrigin, 24.00   AS base, 1.00    AS medicion
    UNION ALL SELECT  2, 'Dólares',    'Dólares',                        0,    NULL,    NULL
    UNION ALL SELECT  3, 'Plata Fina', 'Tpo de cambio de la Plata pura', NULL, 1000.00, 1.00
    UNION ALL SELECT  6, '8 Kilates',  'Es para el oro de 8 Kilates',    1,    NULL,    8.00
    UNION ALL SELECT  8, '10 Kilates', '',                               1,    NULL,    10.00
    UNION ALL SELECT  9, '12 Kilates', '',                               1,    NULL,    12.00
    UNION ALL SELECT 10, '14 Kilates', '',                               1,    NULL,    14.00
    UNION ALL SELECT 11, '16 Kilates', '',                               1,    NULL,    16.00
    UNION ALL SELECT 12, '18 Kilates', '',                               1,    NULL,    18.00
    UNION ALL SELECT 13, '20 Kilates', '',                               1,    NULL,    20.00
    UNION ALL SELECT 14, '22 Kilates', '',                               1,    NULL,    22.00
    UNION ALL SELECT 15, '24 Kilates', '',                               1,    NULL,    24.00
    UNION ALL SELECT 16, '1000 Ley',   '',                               3,    NULL,    1000.00
    UNION ALL SELECT 17, '925 Ley',    '',                               3,    NULL,    925.00
    UNION ALL SELECT 18, '720 Ley',    '',                               3,    NULL,    720.00
) AS T
WHERE NOT EXISTS ( SELECT 1 FROM fxrate_type AS X WHERE X.idFxRateType = T.idFxRateType OR X.nombre = T.nombre );

-- Verificación: deben salir 15
--   SELECT COUNT(*) FROM fxrate_type WHERE active = 1;
--
-- Después, en la pantalla de Tipos de Cambio, capturar costo y venta
-- del día de Oro Fino, Plata Fina, los kilatajes y las leyes.
