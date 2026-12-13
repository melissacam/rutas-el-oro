import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ROLES, Rol } from '../common/dominio';
import { ErrorApi } from '../common/errores';
import { CLAVE_PUBLICO, CLAVE_ROLES, RequestConUsuario, UsuarioToken } from './decoradores';

interface PayloadJwt {
  sub: string;
  rol: Rol;
  nombre: string;
}

function esPayload(p: unknown): p is PayloadJwt {
  if (typeof p !== 'object' || p === null) return false;
  const o = p as Record<string, unknown>;
  return typeof o.sub === 'string' && typeof o.nombre === 'string' && ROLES.includes(o.rol as Rol);
}

/**
 * Guard global. Toda ruta exige JWT salvo @Publico(); luego comprueba @Roles().
 * Es la barrera real de seguridad: los guards de la app Ionic solo mejoran la experiencia.
 * La PROPIEDAD (¿este destino es tuyo?) se verifica en cada servicio, con datos de la base.
 */
@Injectable()
export class GuardAcceso implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<RequestConUsuario>();
    const objetivos = [ctx.getHandler(), ctx.getClass()];
    const publico = this.reflector.getAllAndOverride<boolean | undefined>(CLAVE_PUBLICO, objetivos) ?? false;

    req.usuario = await this.leerToken(req);

    if (publico) return true;
    if (!req.usuario) {
      throw new ErrorApi(HttpStatus.UNAUTHORIZED, 'NO_AUTENTICADO', 'Inicia sesión para continuar.');
    }

    const roles = this.reflector.getAllAndOverride<Rol[] | undefined>(CLAVE_ROLES, objetivos);
    if (roles && !roles.includes(req.usuario.rol)) {
      throw new ErrorApi(HttpStatus.FORBIDDEN, 'ROL_INSUFICIENTE', 'Tu cuenta no tiene permiso para esta acción.');
    }
    return true;
  }

  private async leerToken(req: RequestConUsuario): Promise<UsuarioToken | undefined> {
    const [tipo, token] = (req.headers.authorization ?? '').split(' ');
    if (tipo !== 'Bearer' || !token) return undefined;
    try {
      const payload: unknown = await this.jwt.verifyAsync(token);
      return esPayload(payload) ? { id: payload.sub, rol: payload.rol, nombre: payload.nombre } : undefined;
    } catch {
      return undefined; // token vencido o alterado → se trata como sin sesión
    }
  }
}
