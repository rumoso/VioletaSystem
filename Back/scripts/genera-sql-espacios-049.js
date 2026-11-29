// Generador de SQL/diagnostico_espacios_049.sql y SQL/limpia_espacios_049.sql
// Uso (desde Back/): node scripts/genera-sql-espacios-049.js ../SQL
// Para agregar o quitar campos, se editan CATALOGOS / TEXTOS y se regenera.
const fs = require('fs');
const path = require('path');
const sDir = process.argv[2];

const CATALOGOS = {
  products: ['barCode', 'name'], families: ['name', 'description'], groups: ['name', 'description'],
  quality: ['name', 'description'], origin: ['name', 'description'],
  customers: ['name', 'lastName', 'address', 'tel', 'eMail'], suppliers: ['name', 'description'],
  sucursales: ['name', 'description', 'address'],
  users: ['name', 'nombre', 'apellidoPaterno', 'apellidoMaterno', 'userName'],
  empleados: ['telefono', 'contactoEmergencia', 'rfc', 'curp', 'nss'],
  cajas: ['name'], printers: ['printerName'], forma_pago: ['name', 'description'],
  sales_type: ['name', 'sig', 'description'], cat_taller_servicios_externos: ['name', 'description'],
  constantes: ['sKey', 'sValue', 'sValue2', 'sValue3', 'sValue4'], nomina_conceptos: ['name'],
  roles: ['name', 'description'], roles_tipo: ['clave', 'nombre'],
  sobre_status_cat: ['nombre', 'description'], taller_status_cat: ['nombre', 'description'],
  fxrate_type: ['nombre', 'descripcion'], actionsection: ['sectionName'], actions: ['name', 'description'],
  menus: ['name', 'description'], physical_inventory_status: ['name'], comision_status: ['name']
};
const TEXTOS = {
  salesdetail: ['descriptionTaller'], egresos: ['description'], ingresos: ['description'],
  inventarylog: ['description', 'noEntrada'], autorizaciones: ['description'], autorizaciones2: ['description'],
  corte_caja_detail: ['observaciones'], electronic_money: ['description'], payments: ['referencia', 'description'],
  cons_history: ['description'], comisiones_detail: ['comentario'], comisiones_empleados: ['motivoDesc'],
  comisiones_track: ['concepto', 'referencia', 'motivoCancelacion'], physical_inventory_detail: ['comments'],
  sobre_taller_status_log: ['comments'], taller: ['descripcion', 'motivoCancelacion'],
  taller_refacciones: ['descripcion'], taller_metal_final: ['descripcion'],
  taller_vueltas: ['descripcion', 'motivoReapertura'], taller_firmas_status: ['comentario'],
  metal_inventario_track: ['referencia'], nomina: ['motivoCancelacion'],
  nomina_recibo_detalle: ['conceptoDesc'], nomina_recibos: ['nombreEmpleado', 'motivoCancelacion'],
  timecard_marcajes: ['motivo'], fxrate: ['referencia']
};

const E = (c) => `TRIM(TRIM(BOTH '\\n' FROM REGEXP_REPLACE(REGEXP_REPLACE(REPLACE(REPLACE(${c}, '\\r\\n', '\\n'), '\\r', '\\n'), '[[:blank:]]+', ' '), ' ?\\n ?', '\\n')))`;
const q = (c) => '`' + c + '`';
const SUCIO = (c) => `${q(c)} IS NOT NULL AND CAST(${q(c)} AS BINARY) <> CAST(${E(q(c))} AS BINARY)`;
const todas = [
  ...Object.entries(CATALOGOS).map(([t, cs]) => [t, cs, 'Catalogo']),
  ...Object.entries(TEXTOS).map(([t, cs]) => [t, cs, 'Texto libre'])
];

const REGLA = `-- Regla (la misma que Back/helpers/limpiarTexto.js y el Front):
--   - fuera espacios al inicio y al final;
--   - espacios repetidos (también tabuladores y espacios no separables)
--     -> uno solo;
--   - con saltos de línea: cada renglón se limpia, se respetan los saltos
--     y se quitan los renglones vacíos del inicio y del final.
-- No se tocan contraseñas, códigos de autorización, descriptores, fotos,
-- nameHtml, preferencias, ni el texto de los tickets (printticketsuc),
-- donde los espacios alinean la impresión.
-- Ojo: no usar \\h en el patrón; en MySQL se come la letra H.`;

let d = `-- ══════════════════════════════════════════════════════════════════════════
-- DIAGNÓSTICO — TEXTOS CON ESPACIOS SOBRANTES (analisis/049)
--
-- Solo lee. Correr antes y después de SQL/limpia_espacios_049.sql: después
-- la consulta 1 debe salir vacía y la 2 sin renglones con espacios.
-- La lista de tablas y campos es la misma de limpia_espacios_049.sql.
--
${REGLA}
-- ══════════════════════════════════════════════════════════════════════════

-- 1) Registros por limpiar, por tabla y campo (solo los que tienen alguno).
SELECT * FROM (
`;
d += todas.flatMap(([t, cs, tipo]) => cs.map((c) =>
  `    SELECT '${tipo}' AS tipo, '${t}' AS tabla, '${c}' AS campo, COUNT(*) AS por_limpiar FROM ${q(t)} WHERE ${SUCIO(c)}`
)).join('\n    UNION ALL\n');
d += `
) X WHERE por_limpiar > 0 ORDER BY tipo, tabla, campo;

-- 2) Códigos de barras repetidos tras limpiar. con_espacios > 0: el choque
--    lo causa la limpieza y hay que resolverlo a mano antes del script.
--    con_espacios = 0: ya estaban repetidos (no es de este cambio).
SELECT ${E('barCode')} AS barCode_limpio, COUNT(*) AS productos,
       GROUP_CONCAT(CONCAT(idProduct, ':[', barCode, ']') SEPARATOR ' | ') AS detalle,
       SUM(CAST(barCode AS BINARY) <> CAST(${E('barCode')} AS BINARY)) AS con_espacios
FROM products
GROUP BY barCode_limpio
HAVING COUNT(*) > 1
ORDER BY con_espacios DESC, barCode_limpio;

-- 3) Llaves únicas que chocarían al limpiar. Debe salir vacío.
SELECT 'constantes.sKey' AS llave, ${E('sKey')} AS valor, COUNT(*) AS n FROM constantes GROUP BY valor HAVING COUNT(*) > 1
UNION ALL
SELECT 'nomina_conceptos.name', ${E('name')}, COUNT(*) FROM nomina_conceptos GROUP BY 2 HAVING COUNT(*) > 1
UNION ALL
SELECT 'roles_tipo.clave', ${E('clave')}, COUNT(*) FROM roles_tipo GROUP BY 2 HAVING COUNT(*) > 1;
`;

const EP = E('P.barCode');
let l = `-- ══════════════════════════════════════════════════════════════════════════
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
${REGLA}
-- ══════════════════════════════════════════════════════════════════════════

SET SQL_SAFE_UPDATES = 0;

-- 0) Códigos de barras: solo los que NO chocarían con otro producto.
UPDATE products P
LEFT JOIN products O ON O.idProduct <> P.idProduct AND CAST(O.barCode AS BINARY) = CAST(${EP} AS BINARY)
SET P.barCode = ${EP}
WHERE P.barCode IS NOT NULL
  AND CAST(P.barCode AS BINARY) <> CAST(${EP} AS BINARY)
  AND O.idProduct IS NULL;

`;
for (const [t, cs, tipo] of todas) {
  const aCols = cs.filter((c) => !(t === 'products' && c === 'barCode'));
  if (!aCols.length) continue;
  l += `-- ${tipo}: ${t}\n`;
  for (const c of aCols) l += `UPDATE ${q(t)} SET ${q(c)} = ${E(q(c))} WHERE ${SUCIO(c)};\n`;
  l += '\n';
}
l += 'SET SQL_SAFE_UPDATES = 1;\n';

fs.writeFileSync(path.join(sDir, 'diagnostico_espacios_049.sql'), d);
fs.writeFileSync(path.join(sDir, 'limpia_espacios_049.sql'), l);
console.log(todas.reduce((a, [, cs]) => a + cs.length, 0), 'campos');
