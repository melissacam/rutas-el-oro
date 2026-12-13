import { HttpException, HttpStatus } from '@nestjs/common';

/** Códigos estables que la app usa para decidir (ver docs/openapi.yaml → Error.codigo). */
export type CodigoError =
  | 'VALIDACION'
  | 'NO_AUTENTICADO'
  | 'CREDENCIALES_INVALIDAS'
  | 'ROL_INSUFICIENTE'
  | 'NO_PROPIETARIO'
  | 'NO_ENCONTRADO'
  | 'EMAIL_EN_USO'
  | 'TRANSICION_INVALIDA'
  | 'DESTINO_NO_EDITABLE'
  | 'SIN_CUPOS'
  | 'EN_PROCESO'
  | 'RESERVAS_CERRADAS'
  | 'SALIDA_NO_DISPONIBLE'
  | 'SALIDA_CON_RESERVAS'
  | 'SALIDA_NO_INICIADA'
  | 'IDEMPOTENCY_KEY_REQUERIDA'
  | 'IDEMPOTENCY_KEY_REUTILIZADA'
  | 'NO_ELEGIBLE'
  | 'RESENA_YA_EXISTE'
  | 'MOTIVO_REQUERIDO'
  | 'DEMASIADAS_SOLICITUDES'
  | 'ERROR_INTERNO';

export interface DetalleError {
  campo: string;
  mensaje: string;
}

export interface CuerpoError {
  statusCode: number;
  codigo: CodigoError;
  mensaje: string;
  detalles?: DetalleError[];
}

/** Excepción de negocio con código estable. El filtro global la serializa tal cual. */
export class ErrorApi extends HttpException {
  constructor(status: HttpStatus, codigo: CodigoError, mensaje: string, detalles?: DetalleError[]) {
    const cuerpo: CuerpoError = { statusCode: status, codigo, mensaje, ...(detalles ? { detalles } : {}) };
    super(cuerpo, status);
  }

  static noEncontrado(mensaje = 'No encontramos lo que buscas.'): ErrorApi {
    return new ErrorApi(HttpStatus.NOT_FOUND, 'NO_ENCONTRADO', mensaje);
  }

  static noPropietario(mensaje = 'Este recurso pertenece a otra cuenta.'): ErrorApi {
    return new ErrorApi(HttpStatus.FORBIDDEN, 'NO_PROPIETARIO', mensaje);
  }

  static conflicto(codigo: CodigoError, mensaje: string): ErrorApi {
    return new ErrorApi(HttpStatus.CONFLICT, codigo, mensaje);
  }

  static validacion(codigo: CodigoError, mensaje: string, detalles?: DetalleError[]): ErrorApi {
    return new ErrorApi(HttpStatus.UNPROCESSABLE_ENTITY, codigo, mensaje, detalles);
  }
}

/** Error E11000 de índice único de MongoDB. */
export function esClaveDuplicada(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && (err as { code: unknown }).code === 11000;
}
