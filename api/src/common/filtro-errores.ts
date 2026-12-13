import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { Response } from 'express';
import { CodigoError, CuerpoError } from './errores';

const CODIGO_POR_STATUS: Partial<Record<number, CodigoError>> = {
  400: 'VALIDACION',
  401: 'NO_AUTENTICADO',
  403: 'ROL_INSUFICIENTE',
  404: 'NO_ENCONTRADO',
  409: 'TRANSICION_INVALIDA',
  422: 'VALIDACION',
  429: 'DEMASIADAS_SOLICITUDES',
};

const MENSAJE_POR_STATUS: Partial<Record<number, string>> = {
  401: 'Inicia sesión para continuar.',
  403: 'Tu cuenta no tiene permiso para esta acción.',
  404: 'No encontramos lo que buscas.',
  429: 'Demasiados intentos. Espera un minuto y vuelve a probar.',
};

function esCuerpoError(valor: unknown): valor is CuerpoError {
  return typeof valor === 'object' && valor !== null && 'codigo' in valor && 'mensaje' in valor;
}

/**
 * Todas las respuestas de error salen con el mismo formato { statusCode, codigo, mensaje, detalles? }.
 * Lo que no es HttpException se registra y se devuelve como 500 genérico (sin filtrar detalles internos).
 */
@Catch()
export class FiltroErrores implements ExceptionFilter {
  private readonly logger = new Logger('Errores');

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const cuerpo = this.construir(exception);
    if (cuerpo.statusCode >= 500) {
      this.logger.error(exception instanceof Error ? exception.stack ?? exception.message : String(exception));
    }
    res.status(cuerpo.statusCode).json(cuerpo);
  }

  private construir(exception: unknown): CuerpoError {
    if (exception instanceof ThrottlerException) {
      return { statusCode: 429, codigo: 'DEMASIADAS_SOLICITUDES', mensaje: MENSAJE_POR_STATUS[429] ?? '' };
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const respuesta = exception.getResponse();
      if (esCuerpoError(respuesta)) {
        return { ...respuesta, statusCode: status };
      }
      const mensajeNest =
        typeof respuesta === 'string'
          ? respuesta
          : typeof respuesta === 'object' && respuesta !== null && 'message' in respuesta
            ? String((respuesta as { message: unknown }).message)
            : exception.message;
      return {
        statusCode: status,
        codigo: CODIGO_POR_STATUS[status] ?? (status >= 500 ? 'ERROR_INTERNO' : 'VALIDACION'),
        mensaje: MENSAJE_POR_STATUS[status] ?? mensajeNest,
      };
    }
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      codigo: 'ERROR_INTERNO',
      mensaje: 'Algo salió mal de nuestro lado. Intenta de nuevo en un momento.',
    };
  }
}
