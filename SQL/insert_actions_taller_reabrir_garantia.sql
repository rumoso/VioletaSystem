-- ============================================================
-- REABRIR UNA GARANTÍA ENTREGADA (analisis/034-reabrir-garantia-entregada.md)
--
-- Acción especial (código o rostro al momento) para reabrir una
-- garantía que ya se entregó: el folio regresa a Pedido de taller en una
-- vuelta nueva. Es aparte de `tall_DesbloquearTaller` a propósito:
-- reabrir algo que el cliente ya se llevó es más delicado que
-- desbloquear algo que sigue en mostrador, y se tiene que poder dar por
-- separado.
--
-- Aplica en LOCAL y PRODUCCIÓN. Idempotente. La asignación a puestos se
-- hace desde la pantalla de Puestos.
-- ============================================================

INSERT INTO actions (createDate, idActionSection, name, nameHtml, description, active, nSpecial)
SELECT NOW(), S.idActionSection, 'tall_ReabrirGarantia', 'Reabrir garantía entregada',
       'Autorización especial para reabrir una garantía ya entregada en una vuelta nueva del mismo folio', 1, 1
FROM actionsection AS S
WHERE S.sectionName = 'Taller'
AND NOT EXISTS ( SELECT 1 FROM ( SELECT idAction FROM actions WHERE name = 'tall_ReabrirGarantia' ) AS X )
LIMIT 1;

UPDATE actions SET nSpecial = 1 WHERE name = 'tall_ReabrirGarantia';
