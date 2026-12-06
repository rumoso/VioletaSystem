# Copilot Instructions - VioletaSystem

## Objetivo
Estas instrucciones definen cómo debe colaborar GitHub Copilot en este repositorio para mantener consistencia técnica y funcional entre `Back/`, `Front/` y `SQL/`.

## Contexto del proyecto
- Backend: Node.js + Express + Sequelize ORM. Entry point: `Back/app.js` y `Back/models/server.js`.
  - Capas: `Back/routes` -> `Back/controllers` -> `Back/models`.
  - Middlewares en `Back/middlewares`; logs en `Back/logs/`.
- Frontend: Angular 17+ con Angular Material. Módulo principal: `Front/src/app/protected/protected.module.ts`.
  - Servicios API bajo `Front/src/app/protected/services`.
  - Páginas bajo `Front/src/app/protected/pages`.
- Base de datos: MySQL. Motor de diseño: MySQL Workbench (`.mwb`). Scripts en `SQL/`.
  - El proyecto usa Stored Procedures para reportes y listados complejos.
- Entorno local adicional: `BackProdLocal/` (no modificar sin requerimiento explícito).

## Reglas generales
1. Aplicar cambios mínimos y enfocados al requerimiento solicitado.
2. No renombrar archivos, rutas o símbolos públicos salvo que sea estrictamente necesario.
3. No modificar código no relacionado con la tarea.
4. Respetar patrones ya existentes del módulo afectado.
5. Evitar dependencias nuevas si ya existe solución equivalente en el proyecto.
6. No incluir secretos, credenciales ni datos sensibles en código, logs o commits.
7. No versionar binarios ni archivos generados: `Back/uploads/`, `*.log`, `~$*`, `*.bak` deben estar en `.gitignore`.

## Backend (`Back/`)
- Mantener la separación por capas existente: `routes` -> `controllers` -> `models`.
- Reusar middlewares existentes antes de crear nuevos (`validar-jwt.js`, `validar-roles.js`, `validar-campos.js`).
- Validar entradas con `express-validator` siguiendo el patrón actual del módulo.
- Mantener respuestas consistentes: `{ status: 0, message, data? }` éxito, `{ status: 1, message }` no exitoso, `{ status: 2, message: 'Sucedió un error inesperado', data: error }` en catch.
- Manejo de errores: usar `try/catch` con respuesta `500` y log en `Back/logs/`.
- Uploads de archivos: usar `Back/middlewares/multer-config.js`, y poner `limpiarTextos` después del upload (multer arma el body después del middleware global).
- Textos sin espacios sobrantes (analisis/049): el middleware global `limpiar-textos.js` ya limpia todo `req.body`/`req.query`. No agregar `trim()` por pantalla. Un campo que deba llegar tal cual (contraseña, token, imagen) va en `LLAVES_SIN_LIMPIAR` de `Back/helpers/limpiarTexto.js` **y** de `Front/src/app/protected/utils/limpiar-texto.util.ts`.
- Al agregar endpoints:
  - Crear/actualizar ruta en `Back/routes`.
  - Registrar el router en `Back/models/server.js`.
  - Mantener nombres descriptivos en español/inglés según el módulo existente.

## Frontend (`Front/`)
- Seguir estructura Angular existente (módulos, servicios, componentes por feature).
- Módulo principal: `protected.module.ts`; registrar aquí cualquier componente/modal nuevo.
- Importar componentes de Angular Material desde `material.module.ts`; no importar directamente en módulos de feature.
- Mantener consistencia con servicios de API actuales (`protected/services`): usar `HttpClient` con tipado fuerte.
- Evitar lógica de negocio compleja en templates; moverla a componentes/servicios.
- Formularios: usar `ReactiveFormsModule` con validaciones en el componente, no en template.
- Textos: `LimpiarTextosInterceptor` y `LimpiarTextoDirective` (analisis/049) limpian espacios solos; un campo de texto que deba conservarlos lleva el atributo `sinLimpiar`.
- Reusar componentes y modales existentes cuando sea posible.
- No introducir cambios visuales globales fuera del alcance pedido.

## Combos (autocompletes) — regla obligatoria
Todo combo de búsqueda (`mat-autocomplete` que consulta al Back) se comporta igual en todo el sistema. **Ya aplicada en los 64 combos del sistema** (`VioletaPlan/analisis/046`, `tareas/046`); todo combo nuevo sigue el mismo patrón. Ejemplos: `sales/mdl/taller` (vendedor, cliente, producto, técnico, servicio externo) y, en el Back, `fn_responderCombo` en cualquier `cbxGet…Combo`. Los SP de combo quedaron sin uso en `Back/` (ver `VioletaPlan/docs/arquitectura.md`).

**Consulta (Back, `Back/helpers/busquedaCombo.js` → `fn_ejecutarCombo`):** consulta directa sobre `dbConnection` (no SP nuevo). Recibe `sSelect`, `sFrom`, `sWhere` (filtro propio del combo), `sTexto` (expresión con el texto que ve el usuario), `sDesempate`, `bPorPalabras` y `body` (`search`, `start`, `limit`). Regresa la página y, en la primera página de un combo paginado, el total. La respuesta agrega `total`: `{ status, message, data, total }`.

**Tipo de búsqueda según el catálogo:**
- **Por palabras con relevancia (`bPorPalabras: true`)**, para catálogos cuyo texto tiene varias palabras: clientes, vendedores, técnicos, empleados, productos y proveedores.
  1. Lo escrito se separa en palabras (máx. 6) y cada una se busca en cualquier parte del texto, en cualquier orden.
  2. Basta con que coincida una palabra para aparecer, pero sale primero el que coincide con más palabras.
  3. A igual número de palabras pesa más la frase completa tal cual (palabras juntas y en orden) y la palabra al inicio de una palabra del texto ("more" en MORENO) que a media palabra.
  4. El empate lo decide el orden propio del combo (normalmente el registro más nuevo: `id DESC`).
- **Simple (`bPorPalabras: false`)**, para catálogos de una sola palabra o frase corta: grupos, familias, calidad, origen, sucursales, tipos de venta, estatus, formas de pago, servicios externos, cajas, impresoras, puestos. El texto tal cual, en cualquier parte, con el orden propio del combo.
- En ambas, mayúsculas y acentos no importan (colación `*_general_ci`) y `%` y `_` escritos por el usuario se buscan literales.

**Paginación (scroll infinito), en TODOS los combos sin importar el tipo de búsqueda:**
1. El endpoint acepta `start` y `limit` opcionales (`limit` entre 1 y 50). Sin ellos regresa los mismos registros que antes (compatibilidad con pantallas no migradas).
2. El Front pide páginas de **10** y se detiene en **100** resultados por búsqueda.
3. Front: el estado vive en `ComboPaginado` (`Front/src/app/protected/utils/combo-paginado.ts`). El panel lleva la directiva `appCbxPaginado (cargarMas)="oCbx.fn_cargarMas()" (paginaVisible)="oCbx.iPaginaVisible = $event"` (`Front/src/app/components/directives/cbx-paginado.directive.ts`).
4. **Pie fijo** al final del desplegable: `<mat-option *ngIf="oCbx.bConPie" disabled class="cbx-pie">` con `oCbx.sEstado` a la izquierda ("Cargando más…" / "Escribe para afinar la búsqueda…") y `oCbx.sConteo` a la derecha ("Pág. 2 de 124 · 20 de 1,234": página que se está viendo, páginas totales, cargados y total).
5. Escribir reinicia desde la página 1 con la espera de 500 ms; ningún combo consulta en cada letra. Si la pantalla ya tiene `debounceTime(500)` (`CBXskeyup`/`comboBoxKeyUp`), su `_Search()` llama `oCbx.fn_buscar( texto )`. Si el input busca en `(input)` sin espera, debe llamar `oCbx.fn_buscarDespues( texto )`, que espera los 500 ms él mismo. Una respuesta vieja que llega tarde se descarta.
6. **Solo se consulta si el texto cambió.** El `_Search()` de la pantalla llama `oCbx.fn_buscar( this.<form>.<campo>Desc )`, **siempre con el texto**. Así las teclas que no escriben (flechas para moverse en el desplegable, Enter, Shift, Tab) no lanzan otra consulta ni regresan la lista a la página 1, aunque el `(keyup)` de la pantalla las deje pasar. Vaciar el combo (`= []` o `fn_limpiar()`) permite que la siguiente búsqueda vaya aunque el texto sea el mismo.
7. La página nueva se agrega al final y el usuario se queda donde iba (scroll y opción marcada con ↓). Material vuelve a marcar la primera opción cada vez que cambian las opciones (`autoActiveFirstOption`) y la directiva lo deshace. No reemplazar la lista ni quitar la directiva para "arreglar" el brinco.

**Al elegir una opción (sin "[object Object]"):**
8. Las opciones guardan el registro completo (`[value]="item"`), así que **todo** `<mat-autocomplete>` lleva `[displayWith]` con el texto que debe quedar en el input: `readonly fn_txtCliente = fn_textoCombo('name');` (`Front/src/app/protected/utils/combo-texto.util.ts`) y `[displayWith]="fn_txtCliente"`. Sin él, Material escribe el objeto en el input. Si el combo no deja texto al elegir (agrega a una lista y limpia), `fn_textoCombo('')`.
9. El manejador de `(optionSelected)` asigna id y texto **en línea**, sin `setTimeout`: el retraso es lo que dejaba ver "[object Object]". Solo el enfoque al siguiente campo puede ir diferido (`nextInputFocus`).

10. **El `(focus)` del input NUNCA limpia la selección**, solo busca (`(focus)="cbxX_Search()"`). Material regresa el foco al input justo después de elegir con el mouse; un `_Clear()` en el `(focus)` borra lo recién elegido y el texto se queda visible con el id en 0 (pasó en el tipo de venta y en los combos de producto, 2026-12-03). Limpian el clic en el input (`_Clear(); _Search()`) y la X. Al escribir, el `_Search_Escribiendo()` pone el id en 0 sin borrar el texto.

Las listas desplegables fijas (`mat-select`, ej. kilates) no aplican.

## Listados (pantallas con tabla y filtros) — regla obligatoria
Todo filtro de texto libre de un listado busca igual en todo el sistema (`VioletaPlan/analisis/061`, `tareas/061`; aplicada en los 21 filtros del inventario del análisis). Todo listado o filtro nuevo sigue el mismo patrón.

**Back (`Back/helpers/busquedaListado.js`), consulta directa sobre `dbConnection` (no SP nuevo):**
- **Códigos** (código de barras, folios, número de pago, corte o entrada): `fn_busquedaCodigo( sExpr, texto, 'prefijo' )`. Por contenido: `11252` trae `11252`, `778911252`, `LLOOI-11252`, `112520`. Orden: idéntico → empieza con → contiene; a igual nivel, el más corto.
- **Textos** (nombres, descripciones): `fn_busquedaPalabras( sExpr, texto, 'prefijo' )`. La regla de los combos: palabras (máx. 6) en cualquier orden, basta una, sale primero el que coincide con más; pesa la frase completa y la palabra al inicio (el **espacio y el guion** cuentan como inicio: CADENA en "ORO-CADENA").
- `sExpr` es **el texto que ve el usuario**: Productos e Inventario buscan en `CONCAT(G.name,'-',P.name)`; si el filtro abarca varios campos, `CONCAT_WS(' ', a, b, c)` (cuenta la coincidencia en cualquiera).
- Cada filtro lleva **su propio prefijo** de parámetros (dos filtros conviven en la misma consulta). `fn_combinarBusquedas([...])` da el `WHERE` (el renglón cumple **todos** los filtros) y los parámetros; `fn_ordenListado([...], 'orden propio')` suma las relevancias y después pone el orden de siempre.
- **Sin texto en ningún filtro, el listado sale exactamente como antes** (`1 = 1` y solo el orden propio).
- El `COUNT(*)` usa **el mismo `WHERE`** y se calcula en **todas** las páginas: el "x de y" cuadra con lo que se ve. Si el listado tiene totales o encabezado (Inventario por sucursal, dinero electrónico de Clientes, resumen del Reporte de Pagos), **comparten la misma función de filtro**.
- Todo va como parámetro (nunca texto pegado al SQL). Mayúsculas y acentos no importan (`*_general_ci`); `%`, `_` y `\` del usuario se buscan literales.
- Fechas opcionales: si el filtro de fecha está vacío, no se agrega la condición (MySQL no deja comparar un `DATETIME` contra `''` aunque el `OR` lo descarte).

**Front:** los filtros que trabajan sobre una lista ya cargada usan `fn_filtrarPorPalabras( lista, texto, item => texto que ve el usuario )` de `Front/src/app/protected/utils/busqueda-palabras.ts` (misma regla; orden estable).

**Lo que NO cambia:**
- **Los lectores de código siguen exactos.** Escanear o teclear un código para capturar un producto trae ese y solo ese: `getProductByBarCode` (venta nueva, devolución a inventario, kardex, alta de producto) y `verifyPhysicalInventoryDetail`. Nunca usar el helper de listados ahí.
- Los combos tienen su propia regla (sección "Combos").
- Una acción "en bloque con estos filtros" no puede firmar más de lo que se ve: la firma en bloque de Verificación de entradas solo procede si todo el filtro es de un mismo número de entrada, y se firma ese número exacto.

## Permisos — regla obligatoria (Rubén, 2026-12-03)
- **Cada vez que se entra a una pantalla o se recarga con F5, el Front vuelve a pedir al Back los permisos de acciones y el menú.** Un permiso dado o quitado se nota al cambiar de pantalla; **nunca** debe hacer falta cerrar sesión.
- Lo hace `permisosGuard` (`Front/src/app/auth/guards/permisos.guard.ts`), puesto como `canActivateChild` en la ruta padre de `protected-routing.module.ts`. Llama a `AuthService.fn_refrescarPermisos()`, que actualiza `localStorage.oActions` y `AuthService.menu$` (de ahí pinta el menú lateral `MainComponent`). Toda pantalla nueva va como hija de esa ruta y queda cubierta sola. **No quitar el guard ni volver a guardar los permisos "una sola vez al iniciar sesión" por rendimiento.**
- En las pantallas se consulta con `authServ.hasPermissionAction('...')` en el momento (getter o al usarlo); no copiar la lista de permisos a una variable propia que se quede vieja.
- En el Back, todo permiso se valida con **las dos banderas** `actions.active = 1` y `actionsconf.active = 1` (la pantalla de permisos quita poniendo `actionsconf.active = 0`). La autorización con código, con rostro y las validaciones internas usan `fn_idAccionDeUsuario` (`Back/controllers/authorizationActionsController.js`); el procedimiento `authorizationAction` quedó sin uso.

## SQL (`SQL/`)
- Motor: MySQL. Herramienta de diseño: MySQL Workbench.
- Scripts nuevos deben ser idempotentes: usar `IF NOT EXISTS`, `IF EXISTS`, `INSERT IGNORE` o `ON DUPLICATE KEY UPDATE` según aplique.
- Stored Procedures: el proyecto los usa para listados y reportes complejos; seguir el patrón existente en `SQL/StoreProcedures_*.sql`.
- Mantener nombres de archivos descriptivos y orientados al cambio funcional.
- Si un cambio requiere migración + ajuste en backend, mantener ambos en la misma entrega.
- Incluir script de rollback cuando se eliminen o alteren objetos críticos.

## Calidad y validación
- Si se modifica backend, ejecutar validaciones/lint/tests disponibles de `Back/`.
- Si se modifica frontend, ejecutar validaciones/lint/tests disponibles de `Front/`.
- Priorizar pruebas cercanas al cambio antes de pruebas globales.
- Si no hay tests, validar al menos compilación o ejecución mínima del módulo modificado.

## Git y commits
- Usar mensajes de commit claros y orientados a negocio/técnica.
- Formato sugerido:
  - `feat: ...` para funcionalidad nueva
  - `fix: ...` para correcciones
  - `refactor: ...` para reorganización sin cambio funcional
  - `chore: ...` para tareas operativas
- Incluir en la descripción del commit qué se versiona y en qué capas impacta (Back/Front/SQL).

## Qué evitar
- No crear features “extra” no solicitadas.
- No cambiar estilos globales o arquitectura completa sin requerimiento explícito.
- No agregar comentarios innecesarios en el código.
- No romper compatibilidad de endpoints o contratos de servicio existentes.

## Convención de respuesta de Copilot
- Responder de forma breve, accionable y en español.
- Indicar claramente:
  1. Qué se cambió.
  2. Dónde se cambió.
  3. Cómo validar.
  4. Riesgos o pendientes.

## Prioridad en caso de conflicto
1. Requerimiento del usuario actual.
2. Estas instrucciones de repositorio.
3. Convenciones implícitas del código existente.
