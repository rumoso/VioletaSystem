-- Iconos ligeros del menú (analisis/047 de VioletaPlan, T20).
--
-- Los GIF animados del menú pesaban de 90 KB a 2.1 MB cada uno y se ven a
-- 80-100 px: el dashboard y la barra de accesos bajaban ~6.5 MB. Las
-- versiones "-ligero" pesan menos de 30 KB y ya están en
-- Front/src/assets/img/icons (los originales se quedan ahí).
--
-- Idempotente: solo cambia los que todavía apuntan al GIF original.
-- Para regresar: el mismo UPDATE con los nombres al revés.

UPDATE menus SET imgDash = 'assets/img/icons/cajaRegistradora-ligero.gif'  WHERE imgDash = 'assets/img/icons/cajaRegistradora.gif';
UPDATE menus SET imgDash = 'assets/img/icons/customers-ligero.gif'         WHERE imgDash = 'assets/img/icons/customers.gif';
UPDATE menus SET imgDash = 'assets/img/icons/users-ligero.gif'             WHERE imgDash = 'assets/img/icons/users.gif';
UPDATE menus SET imgDash = 'assets/img/icons/currencyIco-ligero.gif'       WHERE imgDash = 'assets/img/icons/currencyIco.gif';
UPDATE menus SET imgDash = 'assets/img/icons/reporteInventario-ligero.gif' WHERE imgDash = 'assets/img/icons/reporteInventario.gif';
UPDATE menus SET imgDash = 'assets/img/icons/corteCaja-ligero.gif'         WHERE imgDash = 'assets/img/icons/corteCaja.gif';
UPDATE menus SET imgDash = 'assets/img/icons/tallerIco-ligero.gif'         WHERE imgDash = 'assets/img/icons/tallerIco.gif';
