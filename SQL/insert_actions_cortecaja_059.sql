-- ============================================================
-- INGRESO REAL EN LA CONSULTA DE CORTES (analisis/059-ingreso-real-en-consulta-de-cortes.md)
--
-- Acción nueva:
--   cortecaja_VerIngresoReal — ver ingreso total, egresos, ingresos
--   manuales e ingreso real de todos los cortes en la consulta de
--   Cortes de caja, y el Balance del periodo / Movimientos de caja del
--   Reporte de Pagos / Ingresos (analisis/057).
--
-- Es información delicada: queda ESPECIAL (nSpecial = 1, con candado)
-- y recién instalada solo la tiene el puesto CEO. El CEO la asigna a
-- quien quiera desde las pantallas de permisos.
--
-- El detalle de un corte NO usa este permiso: el cajero lo necesita
-- para cuadrar su caja.
--
-- Aplica en LOCAL y PRODUCCIÓN. Idempotente. Correr con
-- --default-character-set=utf8mb4.
-- ============================================================

-- ── 1. Acción ──
INSERT INTO actions (createDate, idActionSection, name, nameHtml, description, active, nSpecial)
SELECT NOW(), S.idActionSection, 'cortecaja_VerIngresoReal', 'Ver ingreso real en cortes de caja',
       'Ver el ingreso total, egresos, ingresos manuales e ingreso real de todos los cortes en la consulta de Cortes de caja, y el balance y los movimientos de caja del Reporte de Pagos / Ingresos', 1, 1
FROM actionsection AS S
WHERE S.sectionName = 'Ventas'
AND NOT EXISTS ( SELECT 1 FROM ( SELECT idAction FROM actions WHERE name = 'cortecaja_VerIngresoReal' ) AS X )
LIMIT 1;

UPDATE actions SET nSpecial = 1 WHERE name = 'cortecaja_VerIngresoReal';

-- ── 2. Solo el CEO ──
INSERT INTO actionsconf (createDate, relationType, idRelation, idAction, active)
SELECT NOW(), 'R', R.idRol, A.idAction, 1
FROM roles AS R CROSS JOIN actions AS A
WHERE R.name = 'CEO'
  AND A.name = 'cortecaja_VerIngresoReal'
  AND NOT EXISTS ( SELECT 1 FROM actionsconf AS AC
                   WHERE AC.relationType = 'R' AND AC.idRelation = R.idRol AND AC.idAction = A.idAction AND AC.active = 1 );

-- Confirmación:
--
--   SELECT A.name, A.nSpecial, AC.relationType, IFNULL(R.name, U.name) AS quien
--   FROM actions A
--   LEFT JOIN actionsconf AC ON AC.idAction = A.idAction AND AC.active = 1
--   LEFT JOIN roles R ON AC.relationType = 'R' AND R.idRol = AC.idRelation
--   LEFT JOIN users U ON AC.relationType = 'U' AND U.idUser = AC.idRelation
--   WHERE A.name = 'cortecaja_VerIngresoReal';
