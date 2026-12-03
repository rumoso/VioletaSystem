-- ============================================================
-- REPORTE DE ASISTENCIA (analisis/062-marcajes-intocables-y-comentarios-de-rh.md)
--
-- Pantalla nueva en la sección Reportes: día por día, marcajes, horas,
-- retardos/faltas/incompletos y los comentarios de RH, con Excel.
-- Se da a los mismos puestos y usuarios que hoy ven Asistencia.
--
-- Aplica en LOCAL y PRODUCCIÓN. Idempotente. Correr con
-- --default-character-set=utf8mb4.
-- ============================================================

-- ── 1. Menú, hijo de "Reportes" (después del último reporte) ──
INSERT INTO menus (createDate, idMenuPadre, lugar, name, description, icon, color, linkCat, linkList, imgDash, imgDashSize, idAplication, active)
SELECT NOW(), M.idMenu
     , ( SELECT IFNULL( MAX( CAST( H.lugar AS UNSIGNED ) ), 0 ) + 1 FROM ( SELECT idMenuPadre, lugar FROM menus ) AS H WHERE H.idMenuPadre = M.idMenu )
     , 'Reporte de Asistencia', 'Asistencia día por día, con horas, retardos, faltas y comentarios de RH'
     , 'event_note', NULL, NULL, 'rep_asistencia', NULL, NULL, 1, 1
FROM menus AS M
WHERE M.name = 'Reportes' AND M.idMenuPadre = 0
AND NOT EXISTS ( SELECT 1 FROM ( SELECT idMenu FROM menus WHERE linkList = 'rep_asistencia' ) AS X )
LIMIT 1;

-- ── 2. Permiso de menú: quien ve Asistencia ve el reporte ──
-- El id de menupermisos no es autoincremental: sigue el esquema del
-- sistema (usuario + consecutivo, el de getIDKeyByUserWithOUT). Se toma
-- el consecutivo del usuario 1 y se avanza, igual que sync_prod_datos.
SET @seq = IFNULL(( SELECT idRelation FROM ids_by_user WHERE idUser = 1 ), 0);
SET @idMenuRep = ( SELECT idMenu FROM menus WHERE linkList = 'rep_asistencia' LIMIT 1 );

INSERT INTO menupermisos (idMenuPermiso, createDate, typeRelation, idRelation, idMenu, active)
SELECT CONCAT( 1, @seq := @seq + 1 ), NOW(), P.typeRelation, P.idRelation, @idMenuRep, 1
FROM (
    SELECT DISTINCT MP.typeRelation, MP.idRelation
    FROM menupermisos AS MP
    INNER JOIN menus AS M ON M.idMenu = MP.idMenu AND M.linkList = 'timecardList'
    WHERE MP.active = 1
) AS P
WHERE @idMenuRep IS NOT NULL
  AND NOT EXISTS ( SELECT 1 FROM ( SELECT typeRelation, idRelation, idMenu FROM menupermisos WHERE active = 1 ) AS X
                   WHERE X.typeRelation = P.typeRelation AND X.idRelation = P.idRelation AND X.idMenu = @idMenuRep );

INSERT INTO ids_by_user (createDate, idRelation, idUser)
SELECT NOW(), @seq, 1
WHERE NOT EXISTS ( SELECT 1 FROM ( SELECT idUser FROM ids_by_user WHERE idUser = 1 ) AS X );

UPDATE ids_by_user SET idRelation = @seq WHERE keyx > 0 AND idUser = 1 AND idRelation < @seq;

-- Confirmación:
--
--   SELECT M.idMenu, M.name, M.lugar, MP.typeRelation, MP.idRelation
--   FROM menus M LEFT JOIN menupermisos MP ON MP.idMenu = M.idMenu AND MP.active = 1
--   WHERE M.linkList = 'rep_asistencia';
