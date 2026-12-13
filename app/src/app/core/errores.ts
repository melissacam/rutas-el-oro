import { HttpErrorResponse } from '@angular/common/http';

export interface DetalleCampo {
  campo: string;
  mensaje: string;
}

/** Error normalizado de la app: siempre trae un mensaje legible en español. */
export class ErrorApp extends Error {
  constructor(
    readonly status: number,
    readonly codigo: string,
    mensaje: string,
    readonly detalles: DetalleCampo[] = [],
  ) {
    super(mensaje);
    this.name = 'ErrorApp';
  }

  /** status 0 = no llegó respuesta (sin red, servidor caído, CORS). */
  get esDeRed(): boolean {
    return this.status === 0;
  }

  /** Errores que conviene reintentar más tarde (red o servidor). */
  get esTransitorio(): boolean {
    return this.status === 0 || this.status >= 500;
  }

  detalleDe(campo: string): string | null {
    return this.detalles.find((d) => d.campo === campo || d.campo.startsWith(`${campo}.`))?.mensaje ?? null;
  }
}

interface CuerpoError {
  codigo?: unknown;
  mensaje?: unknown;
  detalles?: unknown;
}

function esDetalle(x: unknown): x is DetalleCampo {
  return typeof x === 'object' && x !== null && typeof (x as DetalleCampo).campo === 'string' && typeof (x as DetalleCampo).mensaje === 'string';
}

const MENSAJES_RESPALDO: Record<number, string> = {
  0: 'No pudimos conectar con el servidor. Revisa tu señal e inténtalo de nuevo.',
  401: 'Tu sesión terminó. Vuelve a ingresar.',
  403: 'No tienes permiso para hacer esto.',
  404: 'No encontramos lo que buscas.',
  429: 'Demasiados intentos seguidos. Espera un momento.',
};

export function aErrorApp(e: unknown): ErrorApp {
  if (e instanceof ErrorApp) return e;
  if (e instanceof HttpErrorResponse) {
    const cuerpo: CuerpoError = typeof e.error === 'object' && e.error !== null ? (e.error as CuerpoError) : {};
    const codigo = typeof cuerpo.codigo === 'string' ? cuerpo.codigo : e.status === 0 ? 'SIN_RED' : 'ERROR_HTTP';
    const mensaje =
      typeof cuerpo.mensaje === 'string'
        ? cuerpo.mensaje
        : MENSAJES_RESPALDO[e.status] ?? 'Algo salió mal en el servidor. Inténtalo en unos minutos.';
    const detalles = Array.isArray(cuerpo.detalles) ? cuerpo.detalles.filter(esDetalle) : [];
    return new ErrorApp(e.status, codigo, mensaje, detalles);
  }
  return new ErrorApp(-1, 'DESCONOCIDO', 'Ocurrió un error inesperado.');
}
