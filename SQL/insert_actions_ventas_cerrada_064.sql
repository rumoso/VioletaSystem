-- ============================================================
-- VENTAS: PERMISO ESPECIAL PARA MODIFICAR UNA VENTA CERRADA
-- (analisis/064-venta-cerrada-no-se-modifica-sin-permiso-especial.md)
--
-- `ventas_ModificarVentaCerrada` (SÚPER ESPECIAL, con candado): quitar un
-- producto de una venta ya pagada completa. Se asigna a los puestos CEO
-- y Admin (si ya existía la asignación apagada, se reactiva).
-- El permiso normal `ventas_CancelarSaleDetail` no cambia: sigue
-- sirviendo para ventas con pendiente.
--
-- Aplica en LOCAL y PRODUCCIÓN. Idempotente. Correr con
-- --default-character-set=utf8mb4.
-- ============================================================

INSERT INTO actions (createDate, idActionSection, name, nameHtml, description, active, nSpecial)
SELECT NOW(), S.idActionSection, 'ventas_ModificarVentaCerrada', 'Quitar producto de una venta ya pagada',
       'Quitar un producto de una venta cerrada (pagada completa). REQUIERE CÓDIGO DE AUTORIZACIÓN o rostro.', 1, 1
FROM actionsection AS S
WHERE S.sectionName = 'Ventas'
AND NOT EXISTS ( SELECT 1 FROM ( SELECT idAction FROM actions WHERE name = 'ventas_ModificarVentaCerrada' ) AS X )
LIMIT 1;

UPDATE actions
SET active = 1, nSpecial = 1
  , nameHtml = 'Quitar producto de una venta ya pagada'
  , description = 'Quitar un producto de una venta cerrada (pagada completa). REQUIERE CÓDIGO DE AUTORIZACIÓN o rostro.'
WHERE name = 'ventas_ModificarVentaCerrada' AND idAction > 0;

-- Reactiva una asignación apagada de CEO / Admin…
UPDATE actionsconf AS AC
INNER JOIN actions AS A ON A.idAction = AC.idAction AND A.name = 'ventas_ModificarVentaCerrada'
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
WHERE R.name IN ('CEO', 'Admin') AND A.name = 'ventas_ModificarVentaCerrada'
AND NOT EXISTS ( SELECT 1 FROM ( SELECT relationType, idRelation, idAction FROM actionsconf ) AS X
                 WHERE X.relationType = 'R' AND X.idRelation = R.idRol AND X.idAction = A.idAction );

-- Confirmación:
--
--   SELECT A.name, A.nameHtml, A.nSpecial, A.active, R.name AS puesto, AC.active
--   FROM actions A
--   LEFT JOIN actionsconf AC ON AC.idAction = A.idAction AND AC.relationType = 'R'
--   LEFT JOIN roles R ON R.idRol = AC.idRelation
--   WHERE A.name = 'ventas_ModificarVentaCerrada';
