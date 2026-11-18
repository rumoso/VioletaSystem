-- ============================================================
-- INVENTARIO DE METAL: PERMISOS SEPARADOS POR OPERACIÓN
--
-- Hasta ahora una sola acción (`tall_MetalInvTransferir`) dejaba hacer
-- los tres movimientos manuales del inventario de metal. Se separan
-- para poder decidir QUIÉN da de alta metal en la sucursal y QUIÉN se
-- lo entrega a los técnicos:
--
--   tall_MetalInvAltaSucursal    Entrada a sucursal (compra/reposición)
--   tall_MetalInvTraspasoTecnico Traspaso sucursal → técnico
--   tall_MetalInvTransferir      (la que ya existía) queda SOLO para la
--                                devolución técnico → sucursal
--
-- Las dos nuevas son permiso normal (nSpecial = 0): las valida la
-- pantalla y también el servidor (`addMetalInventarioMovimiento`).
--
-- Se asignan al puesto Admin, que es quien tenía la acción anterior,
-- para que nadie pierda lo que ya podía hacer. A los demás puestos se
-- les da desde la pantalla de roles.
--
-- Idempotente.
-- ============================================================

INSERT INTO actions (createDate, idActionSection, name, nameHtml, description, active, nSpecial)
SELECT NOW(), S.idActionSection, 'tall_MetalInvAltaSucursal', 'Dar de alta metal en la sucursal', 'Permite registrar entradas de metal (oro fino, plata y demás) al inventario de la sucursal', 1, 0
FROM actionsection AS S
WHERE S.sectionName = 'Taller'
AND NOT EXISTS ( SELECT 1 FROM actions WHERE name = 'tall_MetalInvAltaSucursal' )
LIMIT 1;

INSERT INTO actions (createDate, idActionSection, name, nameHtml, description, active, nSpecial)
SELECT NOW(), S.idActionSection, 'tall_MetalInvTraspasoTecnico', 'Traspasar metal a técnicos', 'Permite traspasar metal del inventario de la sucursal a un técnico', 1, 0
FROM actionsection AS S
WHERE S.sectionName = 'Taller'
AND NOT EXISTS ( SELECT 1 FROM actions WHERE name = 'tall_MetalInvTraspasoTecnico' )
LIMIT 1;

-- La acción anterior ya solo cubre la devolución del técnico.
UPDATE actions
SET nameHtml = 'Devolver metal de técnico a sucursal',
    description = 'Permite registrar la devolución de metal de un técnico al inventario de la sucursal'
WHERE name = 'tall_MetalInvTransferir';

INSERT INTO actionsconf (createDate, relationType, idRelation, idAction, active)
SELECT NOW(), 'R', R.idRol, A.idAction, 1
FROM roles AS R
CROSS JOIN actions AS A
WHERE R.name = 'Admin'
  AND A.name IN ('tall_MetalInvAltaSucursal', 'tall_MetalInvTraspasoTecnico')
  AND NOT EXISTS (
      SELECT 1 FROM actionsconf AS AC
      WHERE AC.relationType = 'R' AND AC.idRelation = R.idRol AND AC.idAction = A.idAction
  );

SELECT A.name AS accion, A.nameHtml, A.nSpecial, R.name AS puesto, AC.active
FROM actions AS A
LEFT JOIN actionsconf AS AC ON AC.idAction = A.idAction AND AC.relationType = 'R'
LEFT JOIN roles AS R ON R.idRol = AC.idRelation
WHERE A.name IN ('tall_MetalInvAltaSucursal', 'tall_MetalInvTraspasoTecnico', 'tall_MetalInvTransferir')
ORDER BY A.name, R.name;
