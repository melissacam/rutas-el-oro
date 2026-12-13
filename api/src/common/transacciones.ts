import type { ClientSession, Connection } from 'mongoose';

interface ErrorConEtiquetas {
  code?: unknown;
  hasErrorLabel?: (etiqueta: string) => boolean;
}

/** WriteConflict (112) o etiquetado como transitorio por el driver: un reintento puede resolverlo. */
export function esErrorTransitorio(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const e = err as ErrorConEtiquetas;
  if (e.code === 112) return true;
  return (
    typeof e.hasErrorLabel === 'function' &&
    (e.hasErrorLabel('TransientTransactionError') || e.hasErrorLabel('UnknownTransactionCommitResult'))
  );
}

/**
 * Ejecuta `fn` dentro de `session.withTransaction()`.
 * El driver reintenta el callback completo ante TransientTransactionError (p. ej. WriteConflict cuando dos
 * transacciones tocan la misma salida) y el commit ante UnknownTransactionCommitResult. Por eso `fn` debe
 * poder repetirse: volver a leer todo lo que necesite y no arrastrar estado entre intentos.
 */
export async function enTransaccion<T>(conn: Connection, fn: (session: ClientSession) => Promise<T>): Promise<T> {
  const session = await conn.startSession();
  try {
    let resultado: T | undefined;
    let asignado = false;
    await session.withTransaction(
      async () => {
        resultado = await fn(session);
        asignado = true;
      },
      { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
    );
    if (!asignado) throw new Error('La transacción terminó sin resultado');
    return resultado as T;
  } finally {
    await session.endSession();
  }
}
