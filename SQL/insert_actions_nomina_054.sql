-- ============================================================
-- NÓMINA: PERMISOS Y MENÚ PARA APROBAR Y PAGAR EN CAJA
-- (analisis/054-aprobar-nomina-recibo-por-recibo.md)
--
-- 1. `nomina_Aprobar` (SÚPER ESPECIAL, con candado): aprobar un recibo,
--    uno por uno, con código o rostro. Se asigna a los puestos CEO y
--    Admin (si ya existía la asignación apagada, se reactiva).
-- 2. `caja_PagarNomina` (normal): pagar nóminas en caja. Se asigna a los
--    puestos Cajero y CEO (decisión de Rubén, 2026-12-07); si ya existía
--    la asignación apagada, se reactiva.
-- 3. `nomina_Pagar` sigue normal; ahora es "Registrar pago de nómina por
--    transferencia". No se asigna ni se quita a nadie.
-- 4. Menú "Pago de nóminas" (`pagoNominas`) en Ventas, junto a Cortes de
--    Caja y Egresos. Lo ven los puestos y usuarios que tengan
--    `caja_PagarNomina` (Cajero y CEO de entrada): si se asigna a alguien
--    más después, se da el menú desde Permisos o se vuelve a correr este
--    script.
--
-- Aplica en LOCAL y PRODUCCIÓN. Idempotente. Correr con
-- --default-character-set=utf8mb4.
-- ============================================================

-- ── 1. nomina_Aprobar ──
INSERT INTO actions (createDate, idActionSection, name, nameHtml, description, active, nSpecial)
SELECT NOW(), S.idActionSection, 'nomina_Aprobar', 'Aprobar recibo de nómina',
       'Aprueba un recibo, uno por uno. REQUIERE CÓDIGO DE AUTORIZACIÓN o rostro.', 1, 1
FROM actionsection AS S
WHERE S.sectionName = 'Personal'
AND NOT EXISTS ( SELECT 1 FROM ( SELECT idAction FROM actions WHERE name = 'nomina_Aprobar' ) AS X )
LIMIT 1;

UPDATE actions
SET active = 1, nSpecial = 1
  , nameHtml = 'Aprobar recibo de nómina'
  , description = 'Aprueba un recibo, uno por uno. REQUIERE CÓDIGO DE AUTORIZACIÓN o rostro.'
WHERE name = 'nomina_Aprobar' AND idAction > 0;

-- Reactiva una asignación apagada de CEO / Admin…
UPDATE actionsconf AS AC
INNER JOIN actions AS A ON A.idAction = AC.idAction AND A.name = 'nomina_Aprobar'
INNER JOIN roles AS R ON R.idRol = AC.idRelation AND R.name IN ('CEO', 'Admin')
SET AC.active = 1
WHERE AC.relationType = 'R' AND AC.active = 0
AND NOT EXISTS ( SELECT 1 FROM ( SELECT relationType, idRelation, idAction FROM actionsconf WHERE active = 1 ) AS X
                 WHERE X.relationType = 'R' AND X.idRelation = AC.idRelation AND X.idAction = AC.idAction );

-- …y crea la que falte.
INSERT INTO actionsconf (createDate, relationType, idRelation, idAction, active)
SELECT NOW(), 'R', R.idRol, A.idAction, 1
FROM roles AS R
CROSS JOIN actions AS A
WHERE R.name IN ('CEO', 'Admin') AND A.name = 'nomina_Aprobar'
AND NOT EXISTS ( SELECT 1 FROM ( SELECT relationType, idRelation, idAction FROM actionsconf ) AS X
                 WHERE X.relationType = 'R' AND X.idRelation = R.idRol AND X.idAction = A.idAction );

-- ── 2. caja_PagarNomina ──
INSERT INTO actions (createDate, idActionSection, name, nameHtml, description, active, nSpecial)
SELECT NOW(), S.idActionSection, 'caja_PagarNomina', 'Pagar nóminas en caja',
       'Entregar en caja el pago en efectivo de un recibo de nómina aprobado (con la firma del empleado y la del cajero). Genera un egreso.', 1, 0
FROM actionsection AS S
WHERE S.sectionName = 'Ventas'
AND NOT EXISTS ( SELECT 1 FROM ( SELECT idAction FROM actions WHERE name = 'caja_PagarNomina' ) AS X )
LIMIT 1;

-- Cajero y CEO pagan nóminas en caja (Rubén, 2026-12-07). Reactiva una
-- asignación apagada…
UPDATE actionsconf AS AC
INNER JOIN actions AS A ON A.idAction = AC.idAction AND A.name = 'caja_PagarNomina'
INNER JOIN roles AS R ON R.idRol = AC.idRelation AND R.name IN ('Cajero', 'CEO')
SET AC.active = 1
WHERE AC.relationType = 'R' AND AC.active = 0
AND NOT EXISTS ( SELECT 1 FROM ( SELECT relationType, idRelation, idAction FROM actionsconf WHERE active = 1 ) AS X
                 WHERE X.relationType = 'R' AND X.idRelation = AC.idRelation AND X.idAction = AC.idAction );

-- …y crea la que falte.
INSERT INTO actionsconf (createDate, relationType, idRelation, idAction, active)
SELECT NOW(), 'R', R.idRol, A.idAction, 1
FROM roles AS R
CROSS JOIN actions AS A
WHERE R.name IN ('Cajero', 'CEO') AND A.name = 'caja_PagarNomina'
AND NOT EXISTS ( SELECT 1 FROM ( SELECT relationType, idRelation, idAction FROM actionsconf ) AS X
                 WHERE X.relationType = 'R' AND X.idRelation = R.idRol AND X.idAction = A.idAction );

-- ── 3. nomina_Pagar: ahora solo transferencias ──
UPDATE actions
SET nameHtml = 'Registrar pago de nómina por transferencia'
  , description = 'Marcar como pagado un recibo aprobado que se pagó por transferencia (con referencia y firma del empleado). El efectivo se paga en caja.'
WHERE name = 'nomina_Pagar' AND idAction > 0;

-- ── 4. Menú "Pago de nóminas", hijo de "Ventas" ──
INSERT INTO menus (createDate, idMenuPadre, lugar, name, description, icon, color, linkCat, linkList, imgDash, imgDashSize, idAplication, active)
SELECT NOW(), M.idMenu
     , ( SELECT IFNULL( MAX( CAST( H.lugar AS UNSIGNED ) ), 0 ) + 1 FROM ( SELECT idMenuPadre, lugar FROM menus ) AS H WHERE H.idMenuPadre = M.idMenu )
     , 'Pago de nóminas', 'Entregar en caja los recibos de nómina aprobados en efectivo'
     , 'payments', NULL, NULL, 'pagoNominas', NULL, NULL, 1, 1
FROM menus AS M
WHERE M.name = 'Ventas' AND M.idMenuPadre = 0
AND NOT EXISTS ( SELECT 1 FROM ( SELECT idMenu FROM menus WHERE linkList = 'pagoNominas' ) AS X )
LIMIT 1;

-- Permiso de menú para quien tenga caja_PagarNomina (por puesto o
-- directo). El id de menupermisos no es autoincremental: consecutivo del
-- usuario 1 en ids_by_user, igual que insert_menu_rep_asistencia_062.
SET @seq = IFNULL(( SELECT idRelation FROM ids_by_user WHERE idUser = 1 ), 0);
SET @idMenuPago = ( SELECT idMenu FROM menus WHERE linkList = 'pagoNominas' LIMIT 1 );

INSERT INTO menupermisos (idMenuPermiso, createDate, typeRelation, idRelation, idMenu, active)
SELECT CONCAT( 1, @seq := @seq + 1 ), NOW(), P.typeRelation, P.idRelation, @idMenuPago, 1
FROM (
    SELECT DISTINCT AC.relationType AS typeRelation, AC.idRelation
    FROM actionsconf AS AC
    INNER JOIN actions AS A ON A.idAction = AC.idAction AND A.name = 'caja_PagarNomina' AND A.active = 1
    WHERE AC.active = 1
) AS P
WHERE @idMenuPago IS NOT NULL
  AND NOT EXISTS ( SELECT 1 FROM ( SELECT typeRelation, idRelation, idMenu FROM menupermisos WHERE active = 1 ) AS X
                   WHERE X.typeRelation = P.typeRelation AND X.idRelation = P.idRelation AND X.idMenu = @idMenuPago );

INSERT INTO ids_by_user (createDate, idRelation, idUser)
SELECT NOW(), @seq, 1
WHERE NOT EXISTS ( SELECT 1 FROM ( SELECT idUser FROM ids_by_user WHERE idUser = 1 ) AS X );

UPDATE ids_by_user SET idRelation = @seq WHERE keyx > 0 AND idUser = 1 AND idRelation < @seq;

-- Confirmación:
--
--   SELECT A.name, A.nameHtml, A.nSpecial, A.active, AC.relationType, AC.idRelation, AC.active
--   FROM actions A LEFT JOIN actionsconf AC ON AC.idAction = A.idAction
--   WHERE A.name IN ('nomina_Aprobar', 'caja_PagarNomina', 'nomina_Pagar');
--
--   SELECT M.idMenu, M.name, M.lugar, MP.typeRelation, MP.idRelation
--   FROM menus M LEFT JOIN menupermisos MP ON MP.idMenu = M.idMenu AND MP.active = 1
--   WHERE M.linkList = 'pagoNominas';
