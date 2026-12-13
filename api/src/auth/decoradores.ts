import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import type { Rol } from '../common/dominio';

/** Datos del usuario tomados del JWT ya verificado. */
export interface UsuarioToken {
  id: string;
  rol: Rol;
  nombre: string;
}

export interface RequestConUsuario extends Request {
  usuario?: UsuarioToken;
}

export const CLAVE_PUBLICO = 'acceso:publico';
export const CLAVE_ROLES = 'acceso:roles';

/** Ruta accesible sin token. Si llega un token válido, igual se adjunta el usuario (p. ej. el dueño ve su borrador). */
export const Publico = (): MethodDecorator & ClassDecorator => SetMetadata(CLAVE_PUBLICO, true);

/** Roles permitidos. Sin este decorador basta con estar autenticado. */
export const Roles = (...roles: Rol[]): MethodDecorator & ClassDecorator => SetMetadata(CLAVE_ROLES, roles);

/** Usuario autenticado (obligatorio). */
export const UsuarioActual = createParamDecorator((_: unknown, ctx: ExecutionContext): UsuarioToken => {
  const req = ctx.switchToHttp().getRequest<RequestConUsuario>();
  if (!req.usuario) {
    throw new Error('UsuarioActual usado en una ruta sin autenticación');
  }
  return req.usuario;
});

/** Usuario si vino un token válido; undefined en rutas públicas sin sesión. */
export const UsuarioOpcional = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): UsuarioToken | undefined =>
    ctx.switchToHttp().getRequest<RequestConUsuario>().usuario,
);
