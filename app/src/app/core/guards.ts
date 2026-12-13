import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { Rol } from './modelos';
import { SesionService } from './sesion.service';

/**
 * Guards de UX: ocultan pantallas que el rol no puede usar. La seguridad real está en la API
 * (rol + propiedad en cada operación); aunque alguien fuerce la ruta, la API responde 401/403.
 */
export function conRol(...roles: Rol[]): CanMatchFn {
  return (_ruta, segmentos) => {
    const sesion = inject(SesionService);
    const router = inject(Router);
    const rol = sesion.rol();
    if (rol && roles.includes(rol)) return true;
    if (!rol) {
      const volver = '/' + segmentos.map((s) => s.path).join('/');
      return router.createUrlTree(['/ingresar'], { queryParams: { volver } });
    }
    return router.parseUrl(sesion.inicio(rol));
  };
}

/** Pantallas de ingreso/registro: si ya hay sesión, se va al inicio de su rol. */
export const soloInvitado: CanMatchFn = () => {
  const sesion = inject(SesionService);
  return sesion.autenticado() ? inject(Router).parseUrl(sesion.inicio()) : true;
};
