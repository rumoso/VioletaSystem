-- ============================================================
-- ASISTENCIA: MARCAJES INTOCABLES Y COMENTARIOS DE RH
-- (analisis/062-marcajes-intocables-y-comentarios-de-rh.md)
--
-- 1. Acción nueva `timecard_Comentar` ("Comentar asistencia"), NO
--    especial: comentar no altera nada.
-- 2. Se le da a quien hoy tiene `timecard_CapturarManual` (por puesto o
--    directo), para que RH no se quede sin herramienta.
-- 3. `timecard_CapturarManual` se desactiva, igual que sus asignaciones:
--    ya nadie captura ni corrige marcajes a mano.
--
-- Aplica en LOCAL y PRODUCCIÓN. Idempotente. Correr con
-- --default-character-set=utf8mb4.
-- ============================================================

-- ── 1. Acción nueva ──
INSERT INTO actions (createDate, idActionSection, name, nameHtml, description, active, nSpecial)
SELECT NOW(), S.idActionSection, 'timecard_Comentar', 'Comentar asistencia',
       'Agregar comentarios de RH al día de un empleado en Asistencia (no cambia marcajes ni horas; no se editan ni se borran)', 1, 0
FROM actionsection AS S
WHERE S.sectionName = 'Personal'
AND NOT EXISTS ( SELECT 1 FROM ( SELECT idAction FROM actions WHERE name = 'timecard_Comentar' ) AS X )
LIMIT 1;

-- ── 2. Quien capturaba a mano, ahora comenta ──
INSERT INTO actionsconf (createDate, relationType, idRelation, idAction, active)
SELECT DISTINCT NOW(), AC.relationType, AC.idRelation, AN.idAction, 1
FROM actionsconf AS AC
INNER JOIN actions AS AM ON AM.idAction = AC.idAction AND AM.name = 'timecard_CapturarManual'
CROSS JOIN actions AS AN
WHERE AN.name = 'timecard_Comentar'
  AND AC.active = 1
  AND NOT EXISTS ( SELECT 1 FROM ( SELECT relationType, idRelation, idAction FROM actionsconf WHERE active = 1 ) AS X
                   WHERE X.relationType = AC.relationType AND X.idRelation = AC.idRelation AND X.idAction = AN.idAction );

-- ── 3. Fuera la captura manual ──
UPDATE actionsconf AS AC
INNER JOIN actions AS A ON A.idAction = AC.idAction
SET AC.active = 0
WHERE A.name = 'timecard_CapturarManual' AND AC.active = 1;

UPDATE actions
SET active = 0
  , description = 'RETIRADA (analisis/062): los marcajes ya no se capturan ni se corrigen a mano'
WHERE name = 'timecard_CapturarManual' AND active = 1;

-- Confirmación:
--
--   SELECT A.name, A.active, AC.relationType, AC.idRelation, AC.active
--   FROM actions A LEFT JOIN actionsconf AC ON AC.idAction = A.idAction
--   WHERE A.name IN ('timecard_Comentar', 'timecard_CapturarManual');
