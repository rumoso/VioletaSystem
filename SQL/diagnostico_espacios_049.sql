-- ══════════════════════════════════════════════════════════════════════════
-- DIAGNÓSTICO — TEXTOS CON ESPACIOS SOBRANTES (analisis/049)
--
-- Solo lee. Correr antes y después de SQL/limpia_espacios_049.sql: después
-- la consulta 1 debe salir vacía y la 2 sin renglones con espacios.
-- La lista de tablas y campos es la misma de limpia_espacios_049.sql.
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

-- 1) Registros por limpiar, por tabla y campo (solo los que tienen alguno).
SELECT * FROM (
    SELECT 'Catalogo' AS tipo, 'products' AS tabla, 'barCode' AS campo, COUNT(*) AS por_limpiar FROM `products` WHERE `barCode` IS NOT NULL AND CAST(`barCode` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`barCode`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'products' AS tabla, 'name' AS campo, COUNT(*) AS por_limpiar FROM `products` WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'families' AS tabla, 'name' AS campo, COUNT(*) AS por_limpiar FROM `families` WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'families' AS tabla, 'description' AS campo, COUNT(*) AS por_limpiar FROM `families` WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'groups' AS tabla, 'name' AS campo, COUNT(*) AS por_limpiar FROM `groups` WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'groups' AS tabla, 'description' AS campo, COUNT(*) AS por_limpiar FROM `groups` WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'quality' AS tabla, 'name' AS campo, COUNT(*) AS por_limpiar FROM `quality` WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'quality' AS tabla, 'description' AS campo, COUNT(*) AS por_limpiar FROM `quality` WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'origin' AS tabla, 'name' AS campo, COUNT(*) AS por_limpiar FROM `origin` WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'origin' AS tabla, 'description' AS campo, COUNT(*) AS por_limpiar FROM `origin` WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'customers' AS tabla, 'name' AS campo, COUNT(*) AS por_limpiar FROM `customers` WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'customers' AS tabla, 'lastName' AS campo, COUNT(*) AS por_limpiar FROM `customers` WHERE `lastName` IS NOT NULL AND CAST(`lastName` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`lastName`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'customers' AS tabla, 'address' AS campo, COUNT(*) AS por_limpiar FROM `customers` WHERE `address` IS NOT NULL AND CAST(`address` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`address`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'customers' AS tabla, 'tel' AS campo, COUNT(*) AS por_limpiar FROM `customers` WHERE `tel` IS NOT NULL AND CAST(`tel` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`tel`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'customers' AS tabla, 'eMail' AS campo, COUNT(*) AS por_limpiar FROM `customers` WHERE `eMail` IS NOT NULL AND CAST(`eMail` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`eMail`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'suppliers' AS tabla, 'name' AS campo, COUNT(*) AS por_limpiar FROM `suppliers` WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'suppliers' AS tabla, 'description' AS campo, COUNT(*) AS por_limpiar FROM `suppliers` WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'sucursales' AS tabla, 'name' AS campo, COUNT(*) AS por_limpiar FROM `sucursales` WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'sucursales' AS tabla, 'description' AS campo, COUNT(*) AS por_limpiar FROM `sucursales` WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'sucursales' AS tabla, 'address' AS campo, COUNT(*) AS por_limpiar FROM `sucursales` WHERE `address` IS NOT NULL AND CAST(`address` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`address`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'users' AS tabla, 'name' AS campo, COUNT(*) AS por_limpiar FROM `users` WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'users' AS tabla, 'nombre' AS campo, COUNT(*) AS por_limpiar FROM `users` WHERE `nombre` IS NOT NULL AND CAST(`nombre` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`nombre`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'users' AS tabla, 'apellidoPaterno' AS campo, COUNT(*) AS por_limpiar FROM `users` WHERE `apellidoPaterno` IS NOT NULL AND CAST(`apellidoPaterno` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`apellidoPaterno`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'users' AS tabla, 'apellidoMaterno' AS campo, COUNT(*) AS por_limpiar FROM `users` WHERE `apellidoMaterno` IS NOT NULL AND CAST(`apellidoMaterno` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`apellidoMaterno`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'users' AS tabla, 'userName' AS campo, COUNT(*) AS por_limpiar FROM `users` WHERE `userName` IS NOT NULL AND CAST(`userName` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`userName`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'empleados' AS tabla, 'telefono' AS campo, COUNT(*) AS por_limpiar FROM `empleados` WHERE `telefono` IS NOT NULL AND CAST(`telefono` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`telefono`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'empleados' AS tabla, 'contactoEmergencia' AS campo, COUNT(*) AS por_limpiar FROM `empleados` WHERE `contactoEmergencia` IS NOT NULL AND CAST(`contactoEmergencia` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`contactoEmergencia`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'empleados' AS tabla, 'rfc' AS campo, COUNT(*) AS por_limpiar FROM `empleados` WHERE `rfc` IS NOT NULL AND CAST(`rfc` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`rfc`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'empleados' AS tabla, 'curp' AS campo, COUNT(*) AS por_limpiar FROM `empleados` WHERE `curp` IS NOT NULL AND CAST(`curp` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`curp`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'empleados' AS tabla, 'nss' AS campo, COUNT(*) AS por_limpiar FROM `empleados` WHERE `nss` IS NOT NULL AND CAST(`nss` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`nss`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'cajas' AS tabla, 'name' AS campo, COUNT(*) AS por_limpiar FROM `cajas` WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'printers' AS tabla, 'printerName' AS campo, COUNT(*) AS por_limpiar FROM `printers` WHERE `printerName` IS NOT NULL AND CAST(`printerName` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`printerName`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'forma_pago' AS tabla, 'name' AS campo, COUNT(*) AS por_limpiar FROM `forma_pago` WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'forma_pago' AS tabla, 'description' AS campo, COUNT(*) AS por_limpiar FROM `forma_pago` WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'sales_type' AS tabla, 'name' AS campo, COUNT(*) AS por_limpiar FROM `sales_type` WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'sales_type' AS tabla, 'sig' AS campo, COUNT(*) AS por_limpiar FROM `sales_type` WHERE `sig` IS NOT NULL AND CAST(`sig` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`sig`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'sales_type' AS tabla, 'description' AS campo, COUNT(*) AS por_limpiar FROM `sales_type` WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'cat_taller_servicios_externos' AS tabla, 'name' AS campo, COUNT(*) AS por_limpiar FROM `cat_taller_servicios_externos` WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'cat_taller_servicios_externos' AS tabla, 'description' AS campo, COUNT(*) AS por_limpiar FROM `cat_taller_servicios_externos` WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'constantes' AS tabla, 'sKey' AS campo, COUNT(*) AS por_limpiar FROM `constantes` WHERE `sKey` IS NOT NULL AND CAST(`sKey` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`sKey`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'constantes' AS tabla, 'sValue' AS campo, COUNT(*) AS por_limpiar FROM `constantes` WHERE `sValue` IS NOT NULL AND CAST(`sValue` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`sValue`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'constantes' AS tabla, 'sValue2' AS campo, COUNT(*) AS por_limpiar FROM `constantes` WHERE `sValue2` IS NOT NULL AND CAST(`sValue2` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`sValue2`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'constantes' AS tabla, 'sValue3' AS campo, COUNT(*) AS por_limpiar FROM `constantes` WHERE `sValue3` IS NOT NULL AND CAST(`sValue3` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`sValue3`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'constantes' AS tabla, 'sValue4' AS campo, COUNT(*) AS por_limpiar FROM `constantes` WHERE `sValue4` IS NOT NULL AND CAST(`sValue4` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`sValue4`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'nomina_conceptos' AS tabla, 'name' AS campo, COUNT(*) AS por_limpiar FROM `nomina_conceptos` WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'roles' AS tabla, 'name' AS campo, COUNT(*) AS por_limpiar FROM `roles` WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'roles' AS tabla, 'description' AS campo, COUNT(*) AS por_limpiar FROM `roles` WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'roles_tipo' AS tabla, 'clave' AS campo, COUNT(*) AS por_limpiar FROM `roles_tipo` WHERE `clave` IS NOT NULL AND CAST(`clave` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`clave`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'roles_tipo' AS tabla, 'nombre' AS campo, COUNT(*) AS por_limpiar FROM `roles_tipo` WHERE `nombre` IS NOT NULL AND CAST(`nombre` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`nombre`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'sobre_status_cat' AS tabla, 'nombre' AS campo, COUNT(*) AS por_limpiar FROM `sobre_status_cat` WHERE `nombre` IS NOT NULL AND CAST(`nombre` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`nombre`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'sobre_status_cat' AS tabla, 'description' AS campo, COUNT(*) AS por_limpiar FROM `sobre_status_cat` WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'taller_status_cat' AS tabla, 'nombre' AS campo, COUNT(*) AS por_limpiar FROM `taller_status_cat` WHERE `nombre` IS NOT NULL AND CAST(`nombre` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`nombre`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'taller_status_cat' AS tabla, 'description' AS campo, COUNT(*) AS por_limpiar FROM `taller_status_cat` WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'fxrate_type' AS tabla, 'nombre' AS campo, COUNT(*) AS por_limpiar FROM `fxrate_type` WHERE `nombre` IS NOT NULL AND CAST(`nombre` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`nombre`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'fxrate_type' AS tabla, 'descripcion' AS campo, COUNT(*) AS por_limpiar FROM `fxrate_type` WHERE `descripcion` IS NOT NULL AND CAST(`descripcion` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`descripcion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'actionsection' AS tabla, 'sectionName' AS campo, COUNT(*) AS por_limpiar FROM `actionsection` WHERE `sectionName` IS NOT NULL AND CAST(`sectionName` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`sectionName`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'actions' AS tabla, 'name' AS campo, COUNT(*) AS por_limpiar FROM `actions` WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'actions' AS tabla, 'description' AS campo, COUNT(*) AS por_limpiar FROM `actions` WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'menus' AS tabla, 'name' AS campo, COUNT(*) AS por_limpiar FROM `menus` WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'menus' AS tabla, 'description' AS campo, COUNT(*) AS por_limpiar FROM `menus` WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'physical_inventory_status' AS tabla, 'name' AS campo, COUNT(*) AS por_limpiar FROM `physical_inventory_status` WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Catalogo' AS tipo, 'comision_status' AS tabla, 'name' AS campo, COUNT(*) AS por_limpiar FROM `comision_status` WHERE `name` IS NOT NULL AND CAST(`name` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`name`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'salesdetail' AS tabla, 'descriptionTaller' AS campo, COUNT(*) AS por_limpiar FROM `salesdetail` WHERE `descriptionTaller` IS NOT NULL AND CAST(`descriptionTaller` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`descriptionTaller`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'egresos' AS tabla, 'description' AS campo, COUNT(*) AS por_limpiar FROM `egresos` WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'ingresos' AS tabla, 'description' AS campo, COUNT(*) AS por_limpiar FROM `ingresos` WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'inventarylog' AS tabla, 'description' AS campo, COUNT(*) AS por_limpiar FROM `inventarylog` WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'inventarylog' AS tabla, 'noEntrada' AS campo, COUNT(*) AS por_limpiar FROM `inventarylog` WHERE `noEntrada` IS NOT NULL AND CAST(`noEntrada` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`noEntrada`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'autorizaciones' AS tabla, 'description' AS campo, COUNT(*) AS por_limpiar FROM `autorizaciones` WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'autorizaciones2' AS tabla, 'description' AS campo, COUNT(*) AS por_limpiar FROM `autorizaciones2` WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'corte_caja_detail' AS tabla, 'observaciones' AS campo, COUNT(*) AS por_limpiar FROM `corte_caja_detail` WHERE `observaciones` IS NOT NULL AND CAST(`observaciones` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`observaciones`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'electronic_money' AS tabla, 'description' AS campo, COUNT(*) AS por_limpiar FROM `electronic_money` WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'payments' AS tabla, 'referencia' AS campo, COUNT(*) AS por_limpiar FROM `payments` WHERE `referencia` IS NOT NULL AND CAST(`referencia` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`referencia`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'payments' AS tabla, 'description' AS campo, COUNT(*) AS por_limpiar FROM `payments` WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'cons_history' AS tabla, 'description' AS campo, COUNT(*) AS por_limpiar FROM `cons_history` WHERE `description` IS NOT NULL AND CAST(`description` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`description`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'comisiones_detail' AS tabla, 'comentario' AS campo, COUNT(*) AS por_limpiar FROM `comisiones_detail` WHERE `comentario` IS NOT NULL AND CAST(`comentario` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`comentario`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'comisiones_empleados' AS tabla, 'motivoDesc' AS campo, COUNT(*) AS por_limpiar FROM `comisiones_empleados` WHERE `motivoDesc` IS NOT NULL AND CAST(`motivoDesc` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`motivoDesc`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'comisiones_track' AS tabla, 'concepto' AS campo, COUNT(*) AS por_limpiar FROM `comisiones_track` WHERE `concepto` IS NOT NULL AND CAST(`concepto` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`concepto`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'comisiones_track' AS tabla, 'referencia' AS campo, COUNT(*) AS por_limpiar FROM `comisiones_track` WHERE `referencia` IS NOT NULL AND CAST(`referencia` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`referencia`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'comisiones_track' AS tabla, 'motivoCancelacion' AS campo, COUNT(*) AS por_limpiar FROM `comisiones_track` WHERE `motivoCancelacion` IS NOT NULL AND CAST(`motivoCancelacion` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`motivoCancelacion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'physical_inventory_detail' AS tabla, 'comments' AS campo, COUNT(*) AS por_limpiar FROM `physical_inventory_detail` WHERE `comments` IS NOT NULL AND CAST(`comments` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`comments`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'sobre_taller_status_log' AS tabla, 'comments' AS campo, COUNT(*) AS por_limpiar FROM `sobre_taller_status_log` WHERE `comments` IS NOT NULL AND CAST(`comments` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`comments`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'taller' AS tabla, 'descripcion' AS campo, COUNT(*) AS por_limpiar FROM `taller` WHERE `descripcion` IS NOT NULL AND CAST(`descripcion` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`descripcion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'taller' AS tabla, 'motivoCancelacion' AS campo, COUNT(*) AS por_limpiar FROM `taller` WHERE `motivoCancelacion` IS NOT NULL AND CAST(`motivoCancelacion` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`motivoCancelacion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'taller_refacciones' AS tabla, 'descripcion' AS campo, COUNT(*) AS por_limpiar FROM `taller_refacciones` WHERE `descripcion` IS NOT NULL AND CAST(`descripcion` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`descripcion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'taller_metal_final' AS tabla, 'descripcion' AS campo, COUNT(*) AS por_limpiar FROM `taller_metal_final` WHERE `descripcion` IS NOT NULL AND CAST(`descripcion` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`descripcion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'taller_vueltas' AS tabla, 'descripcion' AS campo, COUNT(*) AS por_limpiar FROM `taller_vueltas` WHERE `descripcion` IS NOT NULL AND CAST(`descripcion` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`descripcion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'taller_vueltas' AS tabla, 'motivoReapertura' AS campo, COUNT(*) AS por_limpiar FROM `taller_vueltas` WHERE `motivoReapertura` IS NOT NULL AND CAST(`motivoReapertura` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`motivoReapertura`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'taller_firmas_status' AS tabla, 'comentario' AS campo, COUNT(*) AS por_limpiar FROM `taller_firmas_status` WHERE `comentario` IS NOT NULL AND CAST(`comentario` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`comentario`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'metal_inventario_track' AS tabla, 'referencia' AS campo, COUNT(*) AS por_limpiar FROM `metal_inventario_track` WHERE `referencia` IS NOT NULL AND CAST(`referencia` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`referencia`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'nomina' AS tabla, 'motivoCancelacion' AS campo, COUNT(*) AS por_limpiar FROM `nomina` WHERE `motivoCancelacion` IS NOT NULL AND CAST(`motivoCancelacion` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`motivoCancelacion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'nomina_recibo_detalle' AS tabla, 'conceptoDesc' AS campo, COUNT(*) AS por_limpiar FROM `nomina_recibo_detalle` WHERE `conceptoDesc` IS NOT NULL AND CAST(`conceptoDesc` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`conceptoDesc`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'nomina_recibos' AS tabla, 'nombreEmpleado' AS campo, COUNT(*) AS por_limpiar FROM `nomina_recibos` WHERE `nombreEmpleado` IS NOT NULL AND CAST(`nombreEmpleado` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`nombreEmpleado`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'nomina_recibos' AS tabla, 'motivoCancelacion' AS campo, COUNT(*) AS por_limpiar FROM `nomina_recibos` WHERE `motivoCancelacion` IS NOT NULL AND CAST(`motivoCancelacion` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`motivoCancelacion`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'timecard_marcajes' AS tabla, 'motivo' AS campo, COUNT(*) AS por_limpiar FROM `timecard_marcajes` WHERE `motivo` IS NOT NULL AND CAST(`motivo` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`motivo`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
    UNION ALL
    SELECT 'Texto libre' AS tipo, 'fxrate' AS tabla, 'referencia' AS campo, COUNT(*) AS por_limpiar FROM `fxrate` WHERE `referencia` IS NOT NULL AND CAST(`referencia` AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(`referencia`, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)
) X WHERE por_limpiar > 0 ORDER BY tipo, tabla, campo;

-- 2) Códigos de barras repetidos tras limpiar. con_espacios > 0: el choque
--    lo causa la limpieza y hay que resolverlo a mano antes del script.
--    con_espacios = 0: ya estaban repetidos (no es de este cambio).
SELECT TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(barCode, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS barCode_limpio, COUNT(*) AS productos,
       GROUP_CONCAT(CONCAT(idProduct, ':[', barCode, ']') SEPARATOR ' | ') AS detalle,
       SUM(CAST(barCode AS BINARY) <> CAST(TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(barCode, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS BINARY)) AS con_espacios
FROM products
GROUP BY barCode_limpio
HAVING COUNT(*) > 1
ORDER BY con_espacios DESC, barCode_limpio;

-- 3) Llaves únicas que chocarían al limpiar. Debe salir vacío.
SELECT 'constantes.sKey' AS llave, TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(sKey, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))) AS valor, COUNT(*) AS n FROM constantes GROUP BY valor HAVING COUNT(*) > 1
UNION ALL
SELECT 'nomina_conceptos.name', TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(name, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))), COUNT(*) FROM nomina_conceptos GROUP BY 2 HAVING COUNT(*) > 1
UNION ALL
SELECT 'roles_tipo.clave', TRIM(TRIM(BOTH '\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(clave, '\r\n', '\n'), '\r', '\n'), '[[:blank:]]+', ' '), ' ?\n ?', '\n'))), COUNT(*) FROM roles_tipo GROUP BY 2 HAVING COUNT(*) > 1;
