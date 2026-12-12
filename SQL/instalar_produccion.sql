-- ══════════════════════════════════════════════════════════════
-- INSTALACIÓN EN PRODUCCIÓN: todos los scripts de datos y
-- procedimientos, en el orden ensayado (docs/instalacion-datos.md de
-- VioletaPlan).
--
-- Ensayado el 2026-11-30 sobre el respaldo real del 2026-11-29: 0
-- errores, y una segunda corrida completa no agrega ni cambia nada.
--
-- ANTES: respaldo de la base, y la ESTRUCTURA ya sincronizada con
-- Workbench (tablas, columnas, índices y llaves; ver la guía).
--
-- Cómo correrlo, DESDE ESTA CARPETA (SQL/), con el cliente de consola
-- (Workbench no entiende SOURCE):
--
--   mysql --comments --default-character-set=utf8mb4 -u <admin> -p <base> < instalar_produccion.sql
--
-- Si un script falla, el cliente se detiene ahí y dice en qué línea:
-- corregir y volver a correr este archivo completo (todo es repetible).
--
-- Antes del último (limpia_espacios_049.sql) correr
-- diagnostico_espacios_049.sql y resolver a mano los códigos de barras
-- que chocarían (consulta 2, con_espacios > 0).
-- ══════════════════════════════════════════════════════════════

SELECT 'insert_taller_status_base' AS script;
SOURCE insert_taller_status_base.sql;
SELECT 'insert_fxrate_type' AS script;
SOURCE insert_fxrate_type.sql;
SELECT 'StoreProcedures_TallerMetalClienteImagenes' AS script;
SOURCE StoreProcedures_TallerMetalClienteImagenes.sql;
SELECT 'insert_taller_menu' AS script;
SOURCE insert_taller_menu.sql;
SELECT 'taller_responsables_devolucion' AS script;
SOURCE taller_responsables_devolucion.sql;
SELECT 'StoreProcedures_Taller' AS script;
SOURCE StoreProcedures_Taller.sql;
SELECT 'insert_action_inv_delete' AS script;
SOURCE insert_action_inv_delete.sql;
SELECT 'taller_metal_costo' AS script;
SOURCE taller_metal_costo.sql;
SELECT 'insert_actions_facial' AS script;
SOURCE insert_actions_facial.sql;
SELECT 'insert_actions_metal_inventario' AS script;
SOURCE insert_actions_metal_inventario.sql;
SELECT 'insert_productos_metal' AS script;
SOURCE insert_productos_metal.sql;
SELECT 'insert_actions_catalogos' AS script;
SOURCE insert_actions_catalogos.sql;
SELECT 'insert_actions_comisiones_track' AS script;
SOURCE insert_actions_comisiones_track.sql;
SELECT 'update_comisiones_actions_special' AS script;
SOURCE update_comisiones_actions_special.sql;
SELECT 'StoreProcedures_PhysicalInventory' AS script;
SOURCE StoreProcedures_PhysicalInventory.sql;
SELECT 'insert_actions_nomina' AS script;
SOURCE insert_actions_nomina.sql;
SELECT 'alter_sales_entrega' AS script;
SOURCE alter_sales_entrega.sql;
SELECT 'insert_actions_ventas_entrega' AS script;
SOURCE insert_actions_ventas_entrega.sql;
SELECT 'nomina_sin_tipo_periodo' AS script;
SOURCE nomina_sin_tipo_periodo.sql;
SELECT 'sp_getVentasListWithPage_entrega' AS script;
SOURCE sp_getVentasListWithPage_entrega.sql;
SELECT 'alter_nomina_recibos_horas' AS script;
SOURCE alter_nomina_recibos_horas.sql;
SELECT 'insert_actions_timecard' AS script;
SOURCE insert_actions_timecard.sql;
SELECT 'sp_getUsersListWithPage_faceid' AS script;
SOURCE sp_getUsersListWithPage_faceid.sql;
SELECT 'alter_comisiones_track_auditoria' AS script;
SOURCE alter_comisiones_track_auditoria.sql;
SELECT 'alter_nomina_recibos_pago' AS script;
SOURCE alter_nomina_recibos_pago.sql;
SELECT 'insert_actions_dashboard' AS script;
SOURCE insert_actions_dashboard.sql;
SELECT 'alter_indices_dashboard' AS script;
SOURCE alter_indices_dashboard.sql;
SELECT 'alter_taller_garantia' AS script;
SOURCE alter_taller_garantia.sql;
SELECT 'insert_sales_type_taller_rapidas' AS script;
SOURCE insert_sales_type_taller_rapidas.sql;
SELECT 'insert_sales_type_garantia' AS script;
SOURCE insert_sales_type_garantia.sql;
SELECT 'StoreProcedures_MetalInventario' AS script;
SOURCE StoreProcedures_MetalInventario.sql;
SELECT 'drop_metal_inventario_triggers' AS script;
SOURCE drop_metal_inventario_triggers.sql;
SELECT 'insert_actions_taller' AS script;
SOURCE insert_actions_taller.sql;
SELECT 'users_nombre_apellidos' AS script;
SOURCE users_nombre_apellidos.sql;
SELECT 'empleados_puestos' AS script;
SOURCE empleados_puestos.sql;
SELECT 'sp_empleados_puestos' AS script;
SOURCE sp_empleados_puestos.sql;
SELECT 'insert_nomina_conceptos' AS script;
SOURCE insert_nomina_conceptos.sql;
SELECT 'insert_roles_tipo' AS script;
SOURCE insert_roles_tipo.sql;
SELECT 'insert_actions_sucursales' AS script;
SOURCE insert_actions_sucursales.sql;
SELECT 'alter_taller_cancelacion' AS script;
SOURCE alter_taller_cancelacion.sql;
SELECT 'alter_taller_utilidad' AS script;
SOURCE alter_taller_utilidad.sql;
SELECT 'alter_sales_utilidad' AS script;
SOURCE alter_sales_utilidad.sql;
SELECT 'alter_sales_comision' AS script;
SOURCE alter_sales_comision.sql;
SELECT 'sp_getVentasListWithPage_talleres_viejos' AS script;
SOURCE sp_getVentasListWithPage_talleres_viejos.sql;
SELECT 'taller_comisiones' AS script;
SOURCE taller_comisiones.sql;
SELECT 'taller_encargado' AS script;
SOURCE taller_encargado.sql;
SELECT 'insert_action_taller_encabezado' AS script;
SOURCE insert_action_taller_encabezado.sql;
SELECT 'insert_actionsconf_tall_delete_vacio' AS script;
SOURCE insert_actionsconf_tall_delete_vacio.sql;
SELECT 'sync_prod_datos' AS script;
SOURCE sync_prod_datos.sql;
SELECT 'sync_prod_procedimientos' AS script;
SOURCE sync_prod_procedimientos.sql;
SELECT 'fix_definer_sps' AS script;
SOURCE fix_definer_sps.sql;
SELECT 'constantes' AS script;
SOURCE constantes.sql;
SELECT 'face_bitacora_evidencia' AS script;
SOURCE face_bitacora_evidencia.sql;
SELECT 'face_prueba_de_vida' AS script;
SOURCE face_prueba_de_vida.sql;
SELECT 'face_mejoras_042' AS script;
SOURCE face_mejoras_042.sql;
SELECT 'alter_metal_inventario_track_firma' AS script;
SOURCE alter_metal_inventario_track_firma.sql;
SELECT 'alter_products_bSalable' AS script;
SOURCE alter_products_bSalable.sql;
SELECT 'alter_taller_interno' AS script;
SOURCE alter_taller_interno.sql;
SELECT 'insert_actions_metal_alta_traspaso' AS script;
SOURCE insert_actions_metal_alta_traspaso.sql;
SELECT 'actions_seccion_inventario_metal' AS script;
SOURCE actions_seccion_inventario_metal.sql;
SELECT 'insert_actions_metal_recibir' AS script;
SOURCE insert_actions_metal_recibir.sql;
SELECT 'insert_actions_taller_reabrir_garantia' AS script;
SOURCE insert_actions_taller_reabrir_garantia.sql;
SELECT 'sp_getRepPagos_vendedor' AS script;
SOURCE sp_getRepPagos_vendedor.sql;
SELECT 'taller_refacciones_inventario' AS script;
SOURCE taller_refacciones_inventario.sql;
SELECT 'taller_vueltas' AS script;
SOURCE taller_vueltas.sql;
SELECT 'StoreProcedures_TallerConsultas' AS script;
SOURCE StoreProcedures_TallerConsultas.sql;
SELECT 'sp_metal_reasignacion' AS script;
SOURCE sp_metal_reasignacion.sql;
SELECT 'menus_iconos_ligeros' AS script;
SOURCE menus_iconos_ligeros.sql;
SELECT 'menus_visitas' AS script;
SOURCE menus_visitas.sql;
SELECT 'sp_fechas_047' AS script;
SOURCE sp_fechas_047.sql;
SELECT 'sp_utilidad_047' AS script;
SOURCE sp_utilidad_047.sql;
SELECT 'sp_inventario_negativo' AS script;
SOURCE sp_inventario_negativo.sql;
SELECT 'menus_color_iconos' AS script;
SOURCE menus_color_iconos.sql;
SELECT 'relacion_grupo' AS script;
SOURCE relacion_grupo.sql;
SELECT 'menus_iconos_datos' AS script;
SOURCE menus_iconos_datos.sql;
SELECT 'relacion_grupo_carga_inicial' AS script;
SOURCE relacion_grupo_carga_inicial.sql;
SELECT 'alter_nomina_ajuste_horas' AS script;
SOURCE alter_nomina_ajuste_horas.sql;
SELECT 'alter_taller_trabajo_interno' AS script;
SOURCE alter_taller_trabajo_interno.sql;
SELECT 'insert_trabajo_interno_datos' AS script;
SOURCE insert_trabajo_interno_datos.sql;
SELECT 'asignar_puesto_empleado' AS script;
SOURCE asignar_puesto_empleado.sql;
SELECT 'insert_actions_permisos_056' AS script;
SOURCE insert_actions_permisos_056.sql;
SELECT 'insert_actions_cortecaja_059' AS script;
SOURCE insert_actions_cortecaja_059.sql;
SELECT 'update_menu_rep_pagos_057' AS script;
SOURCE update_menu_rep_pagos_057.sql;
SELECT 'limpia_espacios_049' AS script;
SOURCE limpia_espacios_049.sql;
SELECT 'update_action_users_changePwd' AS script;
SOURCE update_action_users_changePwd.sql;
SELECT 'insert_actions_timecard_062' AS script;
SOURCE insert_actions_timecard_062.sql;
SELECT 'insert_menu_rep_asistencia_062' AS script;
SOURCE insert_menu_rep_asistencia_062.sql;
SELECT 'alter_nomina_aprobacion_054' AS script;
SOURCE alter_nomina_aprobacion_054.sql;
SELECT 'insert_actions_nomina_054' AS script;
SOURCE insert_actions_nomina_054.sql;
SELECT 'alter_inventario_fisico_063' AS script;
SOURCE alter_inventario_fisico_063.sql;
SELECT 'insert_actions_ventas_cerrada_064' AS script;
SOURCE insert_actions_ventas_cerrada_064.sql;
SELECT 'alter_empleados_comida_065' AS script;
SOURCE alter_empleados_comida_065.sql;
SELECT 'alter_horarios_comida_dia_065' AS script;
SOURCE alter_horarios_comida_dia_065.sql;
