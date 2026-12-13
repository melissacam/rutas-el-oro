/** Valores del dominio compartidos por esquemas, DTOs y semilla. */

export const ROLES = ['VISITANTE', 'OPERADOR', 'ADMIN'] as const;
export type Rol = (typeof ROLES)[number];

export const CANTONES = [
  'Machala',
  'Arenillas',
  'Atahualpa',
  'Balsas',
  'Chilla',
  'El Guabo',
  'Huaquillas',
  'Las Lajas',
  'Marcabelí',
  'Pasaje',
  'Piñas',
  'Portovelo',
  'Santa Rosa',
  'Zaruma',
] as const;
export type Canton = (typeof CANTONES)[number];

export const ESTADOS_DESTINO = ['BORRADOR', 'EN_REVISION', 'PUBLICADO', 'ARCHIVADO'] as const;
export type EstadoDestino = (typeof ESTADOS_DESTINO)[number];

/**
 * Caja aproximada de la provincia de El Oro.
 * Incluye el archipiélago de Jambelí y la Isla Santa Clara (≈ −80.44).
 */
export const BBOX_EL_ORO = {
  latMin: -4.1,
  latMax: -2.95,
  lngMin: -80.5,
  lngMax: -79.3,
} as const;

/** Minúsculas y sin tildes, para búsquedas que ignoren acentos ("pinas" encuentra "Piñas"). */
export function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function escaparRegex(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
