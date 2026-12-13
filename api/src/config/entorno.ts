/**
 * Valida las variables de entorno al arrancar: si falta algo, la API no levanta
 * (mejor fallar al inicio que conectar a una base equivocada o firmar JWT con un secreto vacío).
 */
export interface Entorno {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  MONGODB_URI: string;
  JWT_SECRET: string;
  JWT_EXPIRES_IN_SEGUNDOS: number;
  CORS_ORIGINS: string[];
  LOGIN_RATE_LIMIT: number;
  LOGIN_RATE_TTL_MS: number;
}

const UNIDADES: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };

export function duracionASegundos(valor: string): number {
  const m = /^(\d+)\s*([smhd]?)$/.exec(valor.trim());
  if (!m) throw new Error(`Duración inválida: "${valor}" (usa p. ej. 3600, 15m, 12h, 1d)`);
  return Number(m[1]) * (UNIDADES[m[2] || 's'] ?? 1);
}

function entero(nombre: string, valor: string | undefined, porDefecto: number): number {
  if (valor === undefined || valor === '') return porDefecto;
  const n = Number(valor);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`${nombre} debe ser un entero positivo`);
  return n;
}

export function validarEntorno(raw: Record<string, unknown>): Entorno {
  const s = (k: string): string | undefined => (typeof raw[k] === 'string' ? (raw[k] as string) : undefined);
  const errores: string[] = [];

  const nodeEnv = s('NODE_ENV') ?? 'development';
  if (!['development', 'test', 'production'].includes(nodeEnv)) errores.push('NODE_ENV inválido');

  const uri = s('MONGODB_URI') ?? '';
  if (!/^mongodb(\+srv)?:\/\//.test(uri)) errores.push('MONGODB_URI falta o no es una cadena mongodb://');

  const secreto = s('JWT_SECRET') ?? '';
  if (secreto.length < 32) errores.push('JWT_SECRET falta o tiene menos de 32 caracteres');

  if (errores.length) {
    throw new Error(`Variables de entorno inválidas:\n - ${errores.join('\n - ')}`);
  }

  return {
    NODE_ENV: nodeEnv as Entorno['NODE_ENV'],
    PORT: entero('PORT', s('PORT'), 3000),
    MONGODB_URI: uri,
    JWT_SECRET: secreto,
    JWT_EXPIRES_IN_SEGUNDOS: duracionASegundos(s('JWT_EXPIRES_IN') ?? '1d'),
    CORS_ORIGINS: (s('CORS_ORIGINS') ?? 'http://localhost:8100')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
    LOGIN_RATE_LIMIT: entero('LOGIN_RATE_LIMIT', s('LOGIN_RATE_LIMIT'), 5),
    LOGIN_RATE_TTL_MS: entero('LOGIN_RATE_TTL_MS', s('LOGIN_RATE_TTL_MS'), 60000),
  };
}
