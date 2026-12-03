-- ============================================================
-- TRABAJO INTERNO DE TALLER — datos (analisis/052-trabajo-interno-de-taller.md)
--
-- Aplica en LOCAL y PRODUCCIÓN, después de alter_taller_trabajo_interno.sql.
-- Idempotente: todo con WHERE NOT EXISTS.
--
-- 1. Tipo de folio 'TALLI' en `sales_type` (serie TALLI1-1, ...). A
--    diferencia de la rápida, el folio de un trabajo interno CONSERVA
--    este tipo en `sales.idSaleType` (no pasa a 5): así el cobro, la
--    consulta de ventas, el panel y los reportes, que reconocen un taller
--    por el 5, lo dejan fuera solos. `active = 0` para que no salga en
--    los combos de tipo de venta. El contador lo crea solo
--    `getIDs_BySucursal` al pedir el primer folio. El código lo resuelve
--    por `sig`, nunca por número.
-- 2. Cliente "VIOLETA INTERNO": el cliente de todos los trabajos
--    internos. Se identifica por nombre.
-- 3. Constante `conf_VioletaInterno` = idCustomer de ese cliente. El ID
--    no es el mismo en Local que en producción, por eso se toma con
--    subconsulta y el Back lo lee de aquí.
-- 4. Tipo de puesto 5 'ENCARGADO_SUCURSAL': firma al crear un trabajo
--    interno y es quien lo acepta para pasarlo a mostrador. El encargado
--    de una sucursal es quien tiene este tipo de puesto Y la sucursal del
--    folio (mismo criterio que ENCARGADO_TALLER = 4).
-- 5. Acciones:
--    - tall_CrearInterno: ver y usar el botón "Taller interno".
--    - tall_FirmarComoEncargadoSucursal (especial, código o rostro):
--      firmar o aceptar en lugar del encargado de la sucursal.
--    Admin y CEO las reciben aquí.
-- 6. Puesto "Encargado de sucursal" con el tipo 5, y su permiso de
--    `tall_FirmarComoEncargadoSucursal` (2026-11-30). Sin el puesto,
--    ninguna sucursal tiene encargado y solo Admin o CEO pueden firmar.
--    QUIÉN lo ocupa se elige en Puestos, y esa persona necesita además
--    la sucursal asignada.
-- ============================================================

-- ── 1. Tipo de folio ──
INSERT INTO sales_type (createDate, name, sig, description, active)
SELECT NOW(), 'Taller interno', 'TALLI', 'Trabajo interno de taller para la joyeria: no es venta, no se cobra', 0
FROM DUAL
WHERE NOT EXISTS ( SELECT 1 FROM sales_type WHERE sig = 'TALLI' );

-- ── 2. Cliente ──
INSERT INTO customers (createDate, name, lastName, address, tel, eMail, active)
SELECT NOW(), 'VIOLETA', 'INTERNO', '', '', '', 1
FROM DUAL
WHERE NOT EXISTS ( SELECT 1 FROM ( SELECT idCustomer FROM customers WHERE name = 'VIOLETA' AND lastName = 'INTERNO' ) AS X );

-- ── 3. Constante ──
SET @idAdmin = ( SELECT RC.idUser FROM rolesconfig AS RC INNER JOIN roles AS R ON R.idRol = RC.idRol WHERE R.name = 'Admin' ORDER BY RC.idUser LIMIT 1 );
SET @idClienteInterno = ( SELECT idCustomer FROM customers WHERE name = 'VIOLETA' AND lastName = 'INTERNO' ORDER BY idCustomer LIMIT 1 );

INSERT INTO constantes (createDate, active, idCreateUser, sKey, sValue, sValue2)
SELECT NOW(), 1, @idAdmin, 'conf_VioletaInterno', CAST(@idClienteInterno AS CHAR),
       'Taller: idCustomer del cliente de los trabajos internos (VIOLETA INTERNO)'
FROM DUAL
WHERE @idAdmin IS NOT NULL AND @idClienteInterno IS NOT NULL
AND NOT EXISTS ( SELECT 1 FROM constantes WHERE sKey = 'conf_VioletaInterno' );

-- ── 4. Tipo de puesto ──
INSERT INTO `roles_tipo` (`idTipoRol`, `clave`, `nombre`, `active`)
SELECT 5, 'ENCARGADO_SUCURSAL', 'Encargados de sucursal', 1
FROM DUAL
WHERE NOT EXISTS ( SELECT 1 FROM `roles_tipo` WHERE `idTipoRol` = 5 );

-- ── 5. Acciones ──
INSERT INTO actions (createDate, idActionSection, name, nameHtml, description, active, nSpecial)
SELECT NOW(), S.idActionSection, 'tall_CrearInterno', 'Crear trabajo interno',
       'Permite crear un trabajo interno de taller (para la joyeria, sin cobro)', 1, 0
FROM actionsection AS S
WHERE S.sectionName = 'Taller'
AND NOT EXISTS ( SELECT 1 FROM ( SELECT idAction FROM actions WHERE name = 'tall_CrearInterno' ) AS X )
LIMIT 1;

INSERT INTO actions (createDate, idActionSection, name, nameHtml, description, active, nSpecial)
SELECT NOW(), S.idActionSection, 'tall_FirmarComoEncargadoSucursal', 'Firmar como encargado de sucursal',
       'Autorizacion especial para firmar y aceptar un trabajo interno en lugar del encargado de la sucursal', 1, 1
FROM actionsection AS S
WHERE S.sectionName = 'Taller'
AND NOT EXISTS ( SELECT 1 FROM ( SELECT idAction FROM actions WHERE name = 'tall_FirmarComoEncargadoSucursal' ) AS X )
LIMIT 1;

UPDATE actions SET nSpecial = 1 WHERE name = 'tall_FirmarComoEncargadoSucursal';

-- Admin y CEO, como las demás acciones de taller.
INSERT INTO actionsconf (createDate, relationType, idRelation, idAction, active)
SELECT NOW(), 'R', R.idRol, A.idAction, 1
FROM roles R CROSS JOIN actions A
WHERE R.name IN ('Admin', 'CEO') AND A.name IN ('tall_CrearInterno', 'tall_FirmarComoEncargadoSucursal')
  AND NOT EXISTS ( SELECT 1 FROM actionsconf AC WHERE AC.relationType = 'R' AND AC.idRelation = R.idRol AND AC.idAction = A.idAction );

-- ── 6. Puesto "Encargado de sucursal" ──
-- Mismo patrón que "Encargado de taller" (taller_encargado.sql): el id
-- sale de getIDKeyByUserWithOUT, como cuando se crea desde la pantalla de
-- Puestos, y se busca por NOMBRE para no duplicarlo. Si ya existía (por
-- ejemplo creado a mano), solo se le asegura el tipo.
DROP PROCEDURE IF EXISTS `tmp_insert_puesto_encargado_sucursal`;

DELIMITER $$

CREATE PROCEDURE `tmp_insert_puesto_encargado_sucursal`()
BEGIN

    DECLARE v_idUserC BIGINT;

    IF NOT EXISTS ( SELECT 1 FROM roles WHERE name = 'Encargado de sucursal' ) THEN
        SET v_idUserC = ( SELECT MIN(idUser) FROM users );
        CALL getIDKeyByUserWithOUT( v_idUserC, @idNewEncargadoSucursal );
        INSERT INTO roles ( idRol, createDate, name, description, idTipoRol, bSistema, active )
        VALUES ( @idNewEncargadoSucursal, NOW(), 'Encargado de sucursal',
                 'Firma al crear un trabajo interno de taller y lo acepta para pasarlo a mostrador.', 5, 0, 1 );
    ELSE
        UPDATE roles SET idTipoRol = 5 WHERE name = 'Encargado de sucursal';
    END IF;

END$$

DELIMITER ;

CALL `tmp_insert_puesto_encargado_sucursal`();
DROP PROCEDURE IF EXISTS `tmp_insert_puesto_encargado_sucursal`;

-- El encargado firma con su código o rostro, y el modal de autorización
-- solo acepta a quien tenga la acción: por eso va al puesto. (Al de
-- taller, `tall_AceptarComoEncargado`, se le da desde Puestos.)
INSERT INTO actionsconf (createDate, relationType, idRelation, idAction, active)
SELECT NOW(), 'R', R.idRol, A.idAction, 1
FROM roles R CROSS JOIN actions A
WHERE R.name = 'Encargado de sucursal' AND A.name = 'tall_FirmarComoEncargadoSucursal'
  AND NOT EXISTS ( SELECT 1 FROM actionsconf AC WHERE AC.relationType = 'R' AND AC.idRelation = R.idRol AND AC.idAction = A.idAction );

-- Confirmación:
--
--   SELECT idSaleType, sig, name, active FROM sales_type WHERE sig = 'TALLI';
--   SELECT idCustomer, name, lastName FROM customers WHERE name = 'VIOLETA' AND lastName = 'INTERNO';
--   SELECT sKey, sValue FROM constantes WHERE sKey = 'conf_VioletaInterno';
--   SELECT * FROM roles_tipo WHERE idTipoRol = 5;
--   SELECT name, nSpecial FROM actions WHERE name IN ('tall_CrearInterno', 'tall_FirmarComoEncargadoSucursal');
--   SELECT idRol, name, idTipoRol, active FROM roles WHERE name = 'Encargado de sucursal';
--   SELECT R.name, A.name FROM actionsconf AC INNER JOIN roles R ON R.idRol = AC.idRelation AND AC.relationType = 'R'
--     INNER JOIN actions A ON A.idAction = AC.idAction WHERE R.name = 'Encargado de sucursal' AND AC.active = 1;
