-- ══════════════════════════════════════════════════════════════════════════
-- LIMPIEZA — TEXTOS CON ESPACIOS SOBRANTES (analisis/049)
--
-- Antes de correr:
--   1. Respaldo de la base.
--   2. SQL/diagnostico_espacios_049.sql: en la consulta 2, resolver a mano
--      cada código con con_espacios > 0. Este script NO fusiona ni borra
--      productos: un código que chocaría se queda sin limpiar (paso 0) y
--      vuelve a salir en el diagnóstico.
--
-- Idempotente: cada UPDATE solo toca los registros que no cumplen la regla.
-- La lista de tablas y campos es la misma del diagnóstico.
--
-- Regla (la misma que Back/helpers/limpiarTexto.js y el Front):
--   - fuera espacios al inicio y al final;
--   - espacios repetidos (también tabuladores y espacios no separables)
--     -> uno solo;
--   - con saltos de línea: cada renglón se limpia, se respetan los saltos
--     y se quitan los renglones vacíos del inicio y del final.
-- No se tocan contraseñas, códigos de autorización, descriptores, fotos,
-- nameHtml, preferencias, ni el texto de los tickets (printticketsuc),
-- donde los espacios alinean la impresión.
-- Ojo: no usar \h en el patrón; en MySQL se come la letra H.
-- ══════════════════════════════════════════════════════════════════════════

SET SQL_SAFE_UPDATES = 0;

-- 0) Códigos de barras: solo los que NO chocarían con otro producto.
UPDATE products P
LEFT JOIN products O ON O.idProduct <> P.idProduct AND CAST(O.barCode AS BINARY) = CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(P.barCode, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
SET P.barCode = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(P.barCode, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n')))
WHERE P.barCode IS NOT NULL
  AND CAST(P.barCode AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(P.barCode, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
  AND O.idProduct IS NULL;

-- Catalogo: products
UPDATE `products` SET `name` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: families
UPDATE `families` SET `name` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `families` SET `description` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: groups
UPDATE `groups` SET `name` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `groups` SET `description` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: quality
UPDATE `quality` SET `name` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `quality` SET `description` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: origin
UPDATE `origin` SET `name` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `origin` SET `description` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: customers
UPDATE `customers` SET `name` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `customers` SET `lastName` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`lastName`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `lastName` IS NOT NULL AND CAST(`lastName` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`lastName`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `customers` SET `address` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`address`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `address` IS NOT NULL AND CAST(`address` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`address`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `customers` SET `tel` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`tel`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `tel` IS NOT NULL AND CAST(`tel` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`tel`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `customers` SET `eMail` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`eMail`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `eMail` IS NOT NULL AND CAST(`eMail` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`eMail`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: suppliers
UPDATE `suppliers` SET `name` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `suppliers` SET `description` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: sucursales
UPDATE `sucursales` SET `name` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `sucursales` SET `description` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `sucursales` SET `address` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`address`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `address` IS NOT NULL AND CAST(`address` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`address`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: users
UPDATE `users` SET `name` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `users` SET `nombre` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`nombre`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `nombre` IS NOT NULL AND CAST(`nombre` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`nombre`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `users` SET `apellidoPaterno` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`apellidoPaterno`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `apellidoPaterno` IS NOT NULL AND CAST(`apellidoPaterno` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`apellidoPaterno`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `users` SET `apellidoMaterno` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`apellidoMaterno`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `apellidoMaterno` IS NOT NULL AND CAST(`apellidoMaterno` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`apellidoMaterno`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `users` SET `userName` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`userName`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `userName` IS NOT NULL AND CAST(`userName` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`userName`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: empleados
UPDATE `empleados` SET `telefono` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`telefono`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `telefono` IS NOT NULL AND CAST(`telefono` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`telefono`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `empleados` SET `contactoEmergencia` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`contactoEmergencia`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `contactoEmergencia` IS NOT NULL AND CAST(`contactoEmergencia` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`contactoEmergencia`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `empleados` SET `rfc` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`rfc`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `rfc` IS NOT NULL AND CAST(`rfc` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`rfc`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `empleados` SET `curp` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`curp`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `curp` IS NOT NULL AND CAST(`curp` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`curp`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `empleados` SET `nss` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`nss`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `nss` IS NOT NULL AND CAST(`nss` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`nss`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: cajas
UPDATE `cajas` SET `name` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: printers
UPDATE `printers` SET `printerName` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`printerName`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `printerName` IS NOT NULL AND CAST(`printerName` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`printerName`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: forma_pago
UPDATE `forma_pago` SET `name` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `forma_pago` SET `description` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: sales_type
UPDATE `sales_type` SET `name` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `sales_type` SET `sig` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`sig`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `sig` IS NOT NULL AND CAST(`sig` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`sig`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `sales_type` SET `description` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: cat_taller_servicios_externos
UPDATE `cat_taller_servicios_externos` SET `name` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `cat_taller_servicios_externos` SET `description` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: constantes
UPDATE `constantes` SET `sKey` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`sKey`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `sKey` IS NOT NULL AND CAST(`sKey` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`sKey`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `constantes` SET `sValue` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`sValue`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `sValue` IS NOT NULL AND CAST(`sValue` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`sValue`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `constantes` SET `sValue2` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`sValue2`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `sValue2` IS NOT NULL AND CAST(`sValue2` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`sValue2`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `constantes` SET `sValue3` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`sValue3`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `sValue3` IS NOT NULL AND CAST(`sValue3` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`sValue3`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `constantes` SET `sValue4` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`sValue4`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `sValue4` IS NOT NULL AND CAST(`sValue4` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`sValue4`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: nomina_conceptos
UPDATE `nomina_conceptos` SET `name` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: roles
UPDATE `roles` SET `name` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `roles` SET `description` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: roles_tipo
UPDATE `roles_tipo` SET `clave` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`clave`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `clave` IS NOT NULL AND CAST(`clave` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`clave`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `roles_tipo` SET `nombre` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`nombre`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `nombre` IS NOT NULL AND CAST(`nombre` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`nombre`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: sobre_status_cat
UPDATE `sobre_status_cat` SET `nombre` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`nombre`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `nombre` IS NOT NULL AND CAST(`nombre` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`nombre`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `sobre_status_cat` SET `description` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: taller_status_cat
UPDATE `taller_status_cat` SET `nombre` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`nombre`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `nombre` IS NOT NULL AND CAST(`nombre` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`nombre`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `taller_status_cat` SET `description` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: fxrate_type
UPDATE `fxrate_type` SET `nombre` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`nombre`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `nombre` IS NOT NULL AND CAST(`nombre` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`nombre`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `fxrate_type` SET `descripcion` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`descripcion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `descripcion` IS NOT NULL AND CAST(`descripcion` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`descripcion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: actionsection
UPDATE `actionsection` SET `sectionName` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`sectionName`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `sectionName` IS NOT NULL AND CAST(`sectionName` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`sectionName`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: actions
UPDATE `actions` SET `name` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `actions` SET `description` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: menus
UPDATE `menus` SET `name` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `menus` SET `description` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: physical_inventory_status
UPDATE `physical_inventory_status` SET `name` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Catalogo: comision_status
UPDATE `comision_status` SET `name` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: salesdetail
UPDATE `salesdetail` SET `descriptionTaller` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`descriptionTaller`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `descriptionTaller` IS NOT NULL AND CAST(`descriptionTaller` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`descriptionTaller`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: egresos
UPDATE `egresos` SET `description` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: ingresos
UPDATE `ingresos` SET `description` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: inventarylog
UPDATE `inventarylog` SET `description` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `inventarylog` SET `noEntrada` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`noEntrada`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `noEntrada` IS NOT NULL AND CAST(`noEntrada` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`noEntrada`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: autorizaciones
UPDATE `autorizaciones` SET `description` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: autorizaciones2
UPDATE `autorizaciones2` SET `description` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: corte_caja_detail
UPDATE `corte_caja_detail` SET `observaciones` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`observaciones`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `observaciones` IS NOT NULL AND CAST(`observaciones` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`observaciones`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: electronic_money
UPDATE `electronic_money` SET `description` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: payments
UPDATE `payments` SET `referencia` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`referencia`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `referencia` IS NOT NULL AND CAST(`referencia` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`referencia`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `payments` SET `description` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: cons_history
UPDATE `cons_history` SET `description` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: comisiones_detail
UPDATE `comisiones_detail` SET `comentario` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`comentario`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `comentario` IS NOT NULL AND CAST(`comentario` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`comentario`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: comisiones_empleados
UPDATE `comisiones_empleados` SET `motivoDesc` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`motivoDesc`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `motivoDesc` IS NOT NULL AND CAST(`motivoDesc` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`motivoDesc`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: comisiones_track
UPDATE `comisiones_track` SET `concepto` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`concepto`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `concepto` IS NOT NULL AND CAST(`concepto` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`concepto`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `comisiones_track` SET `referencia` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`referencia`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `referencia` IS NOT NULL AND CAST(`referencia` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`referencia`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `comisiones_track` SET `motivoCancelacion` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`motivoCancelacion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `motivoCancelacion` IS NOT NULL AND CAST(`motivoCancelacion` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`motivoCancelacion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: physical_inventory_detail
UPDATE `physical_inventory_detail` SET `comments` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`comments`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `comments` IS NOT NULL AND CAST(`comments` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`comments`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: sobre_taller_status_log
UPDATE `sobre_taller_status_log` SET `comments` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`comments`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `comments` IS NOT NULL AND CAST(`comments` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`comments`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: taller
UPDATE `taller` SET `descripcion` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`descripcion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `descripcion` IS NOT NULL AND CAST(`descripcion` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`descripcion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `taller` SET `motivoCancelacion` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`motivoCancelacion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `motivoCancelacion` IS NOT NULL AND CAST(`motivoCancelacion` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`motivoCancelacion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: taller_refacciones
UPDATE `taller_refacciones` SET `descripcion` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`descripcion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `descripcion` IS NOT NULL AND CAST(`descripcion` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`descripcion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: taller_metal_final
UPDATE `taller_metal_final` SET `descripcion` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`descripcion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `descripcion` IS NOT NULL AND CAST(`descripcion` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`descripcion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: taller_vueltas
UPDATE `taller_vueltas` SET `descripcion` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`descripcion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `descripcion` IS NOT NULL AND CAST(`descripcion` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`descripcion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `taller_vueltas` SET `motivoReapertura` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`motivoReapertura`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `motivoReapertura` IS NOT NULL AND CAST(`motivoReapertura` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`motivoReapertura`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: taller_firmas_status
UPDATE `taller_firmas_status` SET `comentario` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`comentario`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `comentario` IS NOT NULL AND CAST(`comentario` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`comentario`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: metal_inventario_track
UPDATE `metal_inventario_track` SET `referencia` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`referencia`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `referencia` IS NOT NULL AND CAST(`referencia` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`referencia`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: nomina
UPDATE `nomina` SET `motivoCancelacion` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`motivoCancelacion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `motivoCancelacion` IS NOT NULL AND CAST(`motivoCancelacion` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`motivoCancelacion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: nomina_recibo_detalle
UPDATE `nomina_recibo_detalle` SET `conceptoDesc` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`conceptoDesc`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `conceptoDesc` IS NOT NULL AND CAST(`conceptoDesc` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`conceptoDesc`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: nomina_recibos
UPDATE `nomina_recibos` SET `nombreEmpleado` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`nombreEmpleado`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `nombreEmpleado` IS NOT NULL AND CAST(`nombreEmpleado` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`nombreEmpleado`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);
UPDATE `nomina_recibos` SET `motivoCancelacion` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`motivoCancelacion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `motivoCancelacion` IS NOT NULL AND CAST(`motivoCancelacion` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`motivoCancelacion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: timecard_marcajes
UPDATE `timecard_marcajes` SET `motivo` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`motivo`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `motivo` IS NOT NULL AND CAST(`motivo` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`motivo`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

-- Texto libre: fxrate
UPDATE `fxrate` SET `referencia` = TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`referencia`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) WHERE `referencia` IS NOT NULL AND CAST(`referencia` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`referencia`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY);

SET SQL_SAFE_UPDATES = 1;
