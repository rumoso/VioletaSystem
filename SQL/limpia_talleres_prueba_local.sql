-- ============================================================
-- LIMPIEZA DE TALLERES DE PRUEBA — SOLO LOCAL / DESARROLLO
-- (analisis/044-metal-de-taller-sucursal-y-tecnico.md)
--
-- *** NO SE CORRE EN PRODUCCIÓN. *** Borra datos sin regreso.
--
-- Borra TODOS los folios hechos en la pantalla nueva de Taller (los que
-- tienen renglón en `taller`: cotizaciones, pedidos, rápidas, garantías
-- y borradores internos) con todo lo que cuelga de ellos:
--
--   - secciones y sus _log, fotos, firmas, vueltas, responsables
--   - destajos y comisiones (`taller_comisiones`, `comisiones_track`)
--   - su nota de venta (`sales`, `salesdetail`)
--   - sus pagos y abonos (`payments`) y lo que apunta a esos pagos
--     (`corte_caja_ingresos`, `payments_canceled`,
--     `comisiones_pagos_detail`): los cortes de caja de prueba pierden
--     esos renglones de detalle
--   - sus movimientos de metal; al final `metal_inventario` se rehace
--     desde el kardex que queda
--
-- NO toca: talleres del modelo viejo (notas tipo 5 sin renglón en
-- `taller`), movimientos manuales de metal, existencias ni kardex de
-- productos (lo que descontaron las refacciones se queda descontado),
-- contadores de folios (la numeración sigue donde iba), ni los archivos
-- de fotos en disco.
--
-- Antes de correr: respaldo de las tablas afectadas.
-- Desde consola, con --default-character-set=utf8mb4.
-- Se puede correr más de una vez.
-- ============================================================

START TRANSACTION;

DROP TEMPORARY TABLE IF EXISTS tmp_044_taller;
CREATE TEMPORARY TABLE tmp_044_taller ( idTaller BIGINT PRIMARY KEY, idSale VARCHAR(100), INDEX ( idSale ) )
SELECT idTaller, idSale FROM taller;

DROP TEMPORARY TABLE IF EXISTS tmp_044_pagos;
CREATE TEMPORARY TABLE tmp_044_pagos ( idPayment VARCHAR(100) PRIMARY KEY )
SELECT DISTINCT P.idPayment
FROM payments AS P
INNER JOIN tmp_044_taller AS T ON T.idSale = P.idRelation;

SELECT ( SELECT COUNT(*) FROM tmp_044_taller ) AS talleres_a_borrar,
       ( SELECT COUNT(*) FROM tmp_044_pagos ) AS pagos_a_borrar;

-- Fotos (las del metal del cliente van por idMetalCliente con idTaller = 0)
-- (una sentencia por condición: MySQL no deja usar dos veces una tabla
-- temporal en la misma consulta)
DELETE I FROM taller_metal_cliente_img AS I INNER JOIN tmp_044_taller AS T ON T.idTaller = I.idTaller;
DELETE I FROM taller_metal_cliente_img AS I
INNER JOIN taller_metal_cliente AS MC ON MC.idMetalCliente = I.idMetalCliente
INNER JOIN tmp_044_taller AS T ON T.idTaller = MC.idTaller
WHERE IFNULL(I.idMetalCliente, 0) > 0;
DELETE I FROM taller_metal_cliente_img AS I
INNER JOIN taller_metal_cliente_log AS ML ON ML.idMetalCliente = I.idMetalCliente
INNER JOIN tmp_044_taller AS T ON T.idTaller = ML.idTaller
WHERE IFNULL(I.idMetalCliente, 0) > 0;

-- Primero los _log, luego las secciones, luego lo demás del folio
DELETE X FROM taller_refacciones_log         AS X INNER JOIN tmp_044_taller AS T ON T.idTaller = X.idTaller;
DELETE X FROM taller_servicios_externos_log  AS X INNER JOIN tmp_044_taller AS T ON T.idTaller = X.idTaller;
DELETE X FROM taller_mano_obra_log           AS X INNER JOIN tmp_044_taller AS T ON T.idTaller = X.idTaller;
DELETE X FROM taller_metal_agranel_log       AS X INNER JOIN tmp_044_taller AS T ON T.idTaller = X.idTaller;
DELETE X FROM taller_metal_cliente_log       AS X INNER JOIN tmp_044_taller AS T ON T.idTaller = X.idTaller;
DELETE X FROM taller_metal_final_log         AS X INNER JOIN tmp_044_taller AS T ON T.idTaller = X.idTaller;

DELETE X FROM taller_refacciones             AS X INNER JOIN tmp_044_taller AS T ON T.idTaller = X.idTaller;
DELETE X FROM taller_servicios_externos      AS X INNER JOIN tmp_044_taller AS T ON T.idTaller = X.idTaller;
DELETE X FROM taller_mano_obra               AS X INNER JOIN tmp_044_taller AS T ON T.idTaller = X.idTaller;
DELETE X FROM taller_metal_agranel           AS X INNER JOIN tmp_044_taller AS T ON T.idTaller = X.idTaller;
DELETE X FROM taller_metal_cliente           AS X INNER JOIN tmp_044_taller AS T ON T.idTaller = X.idTaller;
DELETE X FROM taller_metal_final             AS X INNER JOIN tmp_044_taller AS T ON T.idTaller = X.idTaller;

DELETE X FROM taller_firmas_status           AS X INNER JOIN tmp_044_taller AS T ON T.idTaller = X.idTaller;
DELETE X FROM taller_vueltas                 AS X INNER JOIN tmp_044_taller AS T ON T.idTaller = X.idTaller;
DELETE X FROM taller_comisiones              AS X INNER JOIN tmp_044_taller AS T ON T.idTaller = X.idTaller;
DELETE X FROM taller_responsables_devolucion AS X INNER JOIN tmp_044_taller AS T ON T.idTaller = X.idTaller;

-- Destajos y comisiones de venta de esos folios
DELETE C FROM comisiones_track AS C INNER JOIN tmp_044_taller AS T ON T.idTaller = C.idTaller;
DELETE C FROM comisiones_track AS C INNER JOIN tmp_044_taller AS T ON T.idSale = C.idSale;

-- Movimientos de metal de esos folios
DELETE M FROM metal_inventario_track AS M INNER JOIN tmp_044_taller AS T ON T.idTaller = M.idTaller;

-- Pagos y lo que apunta a ellos
DELETE X FROM corte_caja_ingresos     AS X INNER JOIN tmp_044_pagos AS P ON P.idPayment = X.idPayment;
DELETE X FROM payments_canceled       AS X INNER JOIN tmp_044_pagos AS P ON P.idPayment = X.idPayment;
DELETE X FROM comisiones_pagos_detail AS X INNER JOIN tmp_044_pagos AS P ON P.idPayment = X.idPayment;
DELETE X FROM payments                AS X INNER JOIN tmp_044_pagos AS P ON P.idPayment = X.idPayment;

-- Lo demás que cuelga de la nota
DELETE X FROM sobre_taller_status_log AS X INNER JOIN tmp_044_taller AS T ON T.idSale = X.idSale;
DELETE X FROM sobre_taller_status     AS X INNER JOIN tmp_044_taller AS T ON T.idSale = X.idSale;
DELETE X FROM cons_history            AS X INNER JOIN tmp_044_taller AS T ON T.idSale = X.idSale;
DELETE X FROM autorizaciones          AS X INNER JOIN tmp_044_taller AS T ON T.idSale = X.idRelation;
DELETE X FROM electronic_money        AS X INNER JOIN tmp_044_taller AS T ON T.idSale = X.idRelation;

-- El folio y su nota
DELETE X FROM taller      AS X INNER JOIN tmp_044_taller AS T ON T.idTaller = X.idTaller;
DELETE X FROM salesdetail AS X INNER JOIN tmp_044_taller AS T ON T.idSale = X.idSale;
DELETE X FROM sales       AS X INNER JOIN tmp_044_taller AS T ON T.idSale = X.idSale;

-- Saldos de metal: se rehacen desde el kardex que queda.
-- Sucursal: siempre en fino, sobre el producto fino de cada metal.
-- Técnico: gramos del kilataje/ley de cada producto.
DELETE FROM metal_inventario;

INSERT INTO metal_inventario ( createDate, updateDate, tipoPropietario, idPropietario, idProduct, gramos )
SELECT NOW(), NOW(), 'SUCURSAL', R.idPropietario, PF.idProduct, ROUND( R.gramosFino, 2 )
FROM (
    SELECT M.idPropietario, M.tipoMetal, SUM( M.gramosFino ) AS gramosFino
    FROM (
        SELECT T.idDestino AS idPropietario,
               CASE WHEN P.barCode LIKE 'METAL-ORO-%' THEN 'oro' ELSE 'plata' END AS tipoMetal,
               T.gramosFino
        FROM metal_inventario_track AS T INNER JOIN products AS P ON P.idProduct = T.idProduct
        WHERE T.tipoDestino = 'SUCURSAL'
        UNION ALL
        SELECT T.idOrigen,
               CASE WHEN P.barCode LIKE 'METAL-ORO-%' THEN 'oro' ELSE 'plata' END,
               -T.gramosFino
        FROM metal_inventario_track AS T INNER JOIN products AS P ON P.idProduct = T.idProduct
        WHERE T.tipoOrigen = 'SUCURSAL'
    ) AS M
    GROUP BY M.idPropietario, M.tipoMetal
) AS R
INNER JOIN products AS PF
    ON PF.barCode = CASE WHEN R.tipoMetal = 'oro' THEN 'METAL-ORO-24' ELSE 'METAL-PLATA-1000' END;

INSERT INTO metal_inventario ( createDate, updateDate, tipoPropietario, idPropietario, idProduct, gramos )
SELECT NOW(), NOW(), 'TECNICO', M.idPropietario, M.idProduct, ROUND( SUM( M.gramos ), 2 )
FROM (
    SELECT T.idDestino AS idPropietario, T.idProduct, T.gramos
    FROM metal_inventario_track AS T WHERE T.tipoDestino = 'TECNICO'
    UNION ALL
    SELECT T.idOrigen, T.idProduct, -T.gramos
    FROM metal_inventario_track AS T WHERE T.tipoOrigen = 'TECNICO'
) AS M
GROUP BY M.idPropietario, M.idProduct
HAVING ROUND( SUM( M.gramos ), 2 ) <> 0;

COMMIT;

DROP TEMPORARY TABLE IF EXISTS tmp_044_taller;
DROP TEMPORARY TABLE IF EXISTS tmp_044_pagos;

SELECT ( SELECT COUNT(*) FROM taller ) AS talleres_restantes,
       ( SELECT COUNT(*) FROM metal_inventario_track ) AS movimientos_metal;

SELECT MI.tipoPropietario, MI.idPropietario, P.name AS producto, MI.gramos
FROM metal_inventario AS MI INNER JOIN products AS P ON P.idProduct = MI.idProduct;
