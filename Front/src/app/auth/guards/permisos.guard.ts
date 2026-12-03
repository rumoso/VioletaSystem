import { inject } from '@angular/core';
import { CanActivateChildFn } from '@angular/router';
import { AuthService } from '../services/auth.service';

// REGLA (Rubén, 2026-12-03): antes de abrir CUALQUIER pantalla del sistema
// (navegar desde el menú, un acceso rápido, un clic del panel o recargar
// con F5) se vuelven a pedir al Back los permisos de acciones y el menú.
// Así un permiso dado o quitado se nota al cambiar de pantalla, sin cerrar
// sesión. Se espera la respuesta antes de abrir la pantalla para que su
// ngOnInit ya lea la lista nueva.
//
// Va en la ruta padre de las pantallas protegidas (protected-routing),
// como canActivateChild: toda pantalla nueva queda cubierta sin hacer nada.
// Nunca bloquea: si el Back no responde se queda la lista anterior.
export const permisosGuard: CanActivateChildFn = async () => {
  await inject( AuthService ).fn_refrescarPermisos();
  return true;
};
