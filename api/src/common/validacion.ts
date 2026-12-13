import { ValidationError, ValidationPipe } from '@nestjs/common';
import { DetalleError, ErrorApi } from './errores';

function aplanar(errores: ValidationError[], prefijo = ''): DetalleError[] {
  return errores.flatMap((e) => {
    const campo = prefijo ? `${prefijo}.${e.property}` : e.property;
    const propios = Object.values(e.constraints ?? {}).map((mensaje) => ({ campo, mensaje }));
    return [...propios, ...aplanar(e.children ?? [], campo)];
  });
}

/**
 * - whitelist + forbidNonWhitelisted: un campo no declarado (p. ej. `rol` en el registro) es un error, no se ignora.
 * - transform: convierte query strings a number/boolean según el DTO.
 * - Responde 422 VALIDACION con el detalle por campo.
 */
export function crearPipeValidacion(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: false },
    exceptionFactory: (errores) =>
      ErrorApi.validacion('VALIDACION', 'Revisa los datos marcados.', aplanar(errores)),
  });
}
