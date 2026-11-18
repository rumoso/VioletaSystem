-- ============================================================
-- ASIGNACIÓN DE tall_ReabrirGarantia (analisis/034) — SOLO LOCAL (pruebas)
--
-- En producción se decide en la pantalla de Puestos. Aquí se copia el
-- criterio de `tall_DesbloquearTaller`, la acción más parecida, para
-- poder probar sin pasar por la pantalla.
--
-- Correr DESPUÉS de insert_actions_taller_reabrir_garantia.sql.
-- Idempotente.
-- ============================================================

INSERT INTO actionsconf (createDate, relationType, idRelation, idAction, active)
SELECT NOW(), AC.relationType, AC.idRelation, ANUEVA.idAction, 1
FROM actionsconf AS AC
INNER JOIN actions AS AVIEJA ON AVIEJA.idAction = AC.idAction AND AVIEJA.name = 'tall_DesbloquearTaller'
INNER JOIN actions AS ANUEVA ON ANUEVA.name = 'tall_ReabrirGarantia'
WHERE AC.active = 1
AND NOT EXISTS (
    SELECT 1 FROM ( SELECT relationType, idRelation, idAction FROM actionsconf ) AS X
    WHERE X.relationType = AC.relationType AND X.idRelation = AC.idRelation AND X.idAction = ANUEVA.idAction
);
