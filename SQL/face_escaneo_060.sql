-- ============================================================
-- analisis/060: Escaneo de Face ID traído de RH.
-- Constantes de la calidad del registro. Solo datos: si ya existen
-- no se tocan.
-- ============================================================

-- Quien las crea: el primer usuario con rol Admin (igual que 042).
SET @idAdmin = ( SELECT RC.idUser FROM rolesconfig AS RC INNER JOIN roles AS R ON R.idRol = RC.idRol WHERE R.name = 'Admin' ORDER BY RC.idUser LIMIT 1 );

INSERT INTO constantes (createDate, active, idCreateUser, sKey, sValue, sValue2)
SELECT NOW(), 1, @idAdmin, 'FACIAL_CALIDAD_MINIMA', '0.6', 'Face ID: confianza mínima de la detección del rostro (0.3 a 0.99) para registrar un Face ID. Mayor = registros de mejor calidad. Fuera de rango se usa 0.6'
FROM DUAL
WHERE @idAdmin IS NOT NULL AND NOT EXISTS ( SELECT 1 FROM constantes WHERE sKey = 'FACIAL_CALIDAD_MINIMA' );

INSERT INTO constantes (createDate, active, idCreateUser, sKey, sValue, sValue2)
SELECT NOW(), 1, @idAdmin, 'FACIAL_TOMAS_REGISTRO', '5', 'Face ID: tomas del rostro (3 a 12) que exige el registro de un Face ID. Fuera de rango se usa 5'
FROM DUAL
WHERE @idAdmin IS NOT NULL AND NOT EXISTS ( SELECT 1 FROM constantes WHERE sKey = 'FACIAL_TOMAS_REGISTRO' );

-- Rollback (por llave):
-- DELETE C FROM constantes C JOIN (SELECT idConstante FROM constantes WHERE sKey IN ('FACIAL_CALIDAD_MINIMA','FACIAL_TOMAS_REGISTRO')) X ON X.idConstante = C.idConstante;
