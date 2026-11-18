-- ============================================================
-- INVENTARIO DE METAL: FIRMA DE RECIBIDO DEL TÉCNICO
--
--   tall_MetalInvRecibir  Firmar de recibido metal
--
-- En el traspaso sucursal → técnico ("Movimiento manual de
-- inventario"), el técnico que recibe firma con su código o su rostro
-- (modal ActionAuthorizationComponent). Solo deja pasar a quien tenga
-- esta acción; el servidor (`addMetalInventarioMovimiento`) vuelve a
-- revisar que la tenga y que sea exactamente el técnico destino.
--
-- nSpecial = 0, igual que las firmas de taller (tall_FirmaAsignado y
-- demás). nSpecial no interviene al autorizar (ni `authorizationAction`
-- por código ni `authorizationActionByFace` por rostro lo miran); solo
-- limita quién puede ASIGNAR la acción en la pantalla de Puestos (las
-- especiales solo Admin/CEO). Al ser una firma que cada técnico debe
-- tener, se deja normal para que la asigne quien administra puestos.
--
-- NO se asigna a ningún puesto aquí: se da al puesto de los técnicos
-- desde la pantalla de Puestos (en Local: insert_actions_metal_recibir_local.sql).
--
-- Idempotente.
-- ============================================================

-- Sección: "Inventario de metal" (la crea actions_seccion_inventario_metal.sql,
-- donde viven las demás tall_MetalInv*). Si ese script aún no se corrió,
-- nace en "Taller" y el UPDATE de abajo la mueve al volver a correr este.
-- Desde consola, con --default-character-set=utf8mb4.
SET @idSeccionRecibir = COALESCE(
    ( SELECT idActionSection FROM actionsection WHERE sectionName = 'Inventario de metal' LIMIT 1 ),
    ( SELECT idActionSection FROM actionsection WHERE sectionName = 'Taller' LIMIT 1 )
);

INSERT INTO actions (createDate, idActionSection, name, nameHtml, description, active, nSpecial)
SELECT NOW(), @idSeccionRecibir, 'tall_MetalInvRecibir', 'Firmar de recibido metal', 'Permite al técnico firmar de recibido (código o rostro) el metal que le traspasa la sucursal', 1, 0
FROM DUAL
WHERE @idSeccionRecibir IS NOT NULL
AND NOT EXISTS ( SELECT 1 FROM actions WHERE name = 'tall_MetalInvRecibir' );

UPDATE actions
SET idActionSection = @idSeccionRecibir
WHERE @idSeccionRecibir IS NOT NULL
  AND name = 'tall_MetalInvRecibir';

SELECT A.name AS accion, A.nameHtml, A.nSpecial, A.active, S.sectionName AS seccion
FROM actions AS A
LEFT JOIN actionsection AS S ON S.idActionSection = A.idActionSection
WHERE A.name = 'tall_MetalInvRecibir';
