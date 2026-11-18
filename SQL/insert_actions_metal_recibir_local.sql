-- ============================================================
-- ASIGNACIÓN DE tall_MetalInvRecibir — SOLO LOCAL (pruebas)
--
-- En producción se asigna desde la pantalla de Puestos. Aquí se da a
-- todos los puestos activos de tipo TECNICO (roles.idTipoRol = 2, el
-- mismo criterio del combo de técnicos `cbxGetTecnicosCombo`), para
-- poder probar la firma de recibido sin pasar por la pantalla.
--
-- Correr DESPUÉS de insert_actions_metal_recibir.sql.
-- Idempotente.
-- ============================================================

INSERT INTO actionsconf (createDate, relationType, idRelation, idAction, active)
SELECT NOW(), 'R', R.idRol, A.idAction, 1
FROM roles AS R
CROSS JOIN actions AS A
WHERE R.idTipoRol = 2
  AND R.active = 1
  AND A.name = 'tall_MetalInvRecibir'
  AND NOT EXISTS (
      SELECT 1 FROM actionsconf AS AC
      WHERE AC.relationType = 'R' AND AC.idRelation = R.idRol AND AC.idAction = A.idAction
  );

SELECT A.name AS accion, R.name AS puesto, AC.active
FROM actions AS A
INNER JOIN actionsconf AS AC ON AC.idAction = A.idAction AND AC.relationType = 'R'
INNER JOIN roles AS R ON R.idRol = AC.idRelation
WHERE A.name = 'tall_MetalInvRecibir'
ORDER BY R.name;
