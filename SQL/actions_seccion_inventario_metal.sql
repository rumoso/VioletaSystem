-- ============================================================
-- PERMISOS: SECCIÓN "Inventario de metal"
--
-- Los permisos del inventario de metal estaban revueltos en la sección
-- "Taller". Se pasan a una sección propia en la pantalla de permisos de
-- puestos y usuarios:
--
--   tall_MetalInvVer              Ver inventario de metal
--   tall_MetalInvAltaSucursal     Dar de alta metal en la sucursal
--   tall_MetalInvTraspasoTecnico  Traspasar metal a técnicos
--   tall_MetalInvTransferir       Devolver metal de técnico a sucursal
--
-- Solo cambia DÓNDE se ven. No cambian los nombres de las acciones ni
-- quién las tiene asignadas: el sistema las valida por nombre.
--
-- Los permisos del metal de la orden de taller (metal a granel, activo
-- del cliente) se quedan en "Taller".
--
-- Correr después de `insert_actions_metal_inventario.sql` y de
-- `insert_actions_metal_alta_traspaso.sql`.
-- Desde consola, con --default-character-set=utf8mb4.
-- Idempotente.
-- ============================================================

-- `idActionSection` no es autoincremental: se toma el siguiente.
INSERT INTO actionsection (idActionSection, sectionName, iLugar, active)
SELECT ( SELECT IFNULL(MAX(S.idActionSection), 0) + 1 FROM actionsection AS S ), 'Inventario de metal', 1.50, 1
FROM DUAL
WHERE NOT EXISTS ( SELECT 1 FROM actionsection WHERE sectionName = 'Inventario de metal' );

SET @idSeccionMetal = ( SELECT idActionSection FROM actionsection WHERE sectionName = 'Inventario de metal' LIMIT 1 );

UPDATE actions
SET idActionSection = @idSeccionMetal
WHERE @idSeccionMetal IS NOT NULL
  AND name IN ('tall_MetalInvVer', 'tall_MetalInvAltaSucursal', 'tall_MetalInvTraspasoTecnico', 'tall_MetalInvTransferir');

SELECT S.sectionName AS seccion, A.name AS accion, A.nameHtml, A.nSpecial
FROM actions AS A
INNER JOIN actionsection AS S ON S.idActionSection = A.idActionSection
WHERE A.name LIKE 'tall_MetalInv%'
ORDER BY A.idAction;

-- Para deshacerlo:
-- UPDATE actions SET idActionSection = ( SELECT idActionSection FROM actionsection WHERE sectionName = 'Taller' LIMIT 1 ) WHERE name LIKE 'tall_MetalInv%';
-- DELETE FROM actionsection WHERE sectionName = 'Inventario de metal';
