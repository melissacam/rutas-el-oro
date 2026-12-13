import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { API_URL } from './config';
import { SesionService } from './sesion.service';

/**
 * - Agrega `Authorization: Bearer` solo a peticiones hacia nuestra API (nunca a los tiles del mapa u otros hosts).
 * - Un 401 en una ruta protegida significa token vencido o revocado: se cierra la sesión y se pide ingresar.
 *   El 401 del propio login (credenciales inválidas) se deja pasar para mostrarlo en el formulario.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const api = inject(API_URL);
  const sesion = inject(SesionService);
  if (!req.url.startsWith(api)) return next(req);

  const token = sesion.token;
  const conToken = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(conToken).pipe(
    catchError((e: unknown) => {
      if (e instanceof HttpErrorResponse && e.status === 401 && token && !req.url.includes('/auth/')) {
        void sesion.expirada();
      }
      return throwError(() => e);
    }),
  );
};
