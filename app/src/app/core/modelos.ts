/** Tipos que reflejan las vistas de la API (docs/openapi.yaml). Fechas en ISO 8601. */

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

/** Mismo bounding box que valida la API (incluye Isla Santa Clara). */
export const BBOX_EL_ORO = { latMin: -4.1, latMax: -2.95, lngMin: -80.5, lngMax: -79.3 } as const;
export const CENTRO_EL_ORO: Coordenadas = { lat: -3.5, lng: -79.85 };

export type Rol = 'VISITANTE' | 'OPERADOR' | 'ADMIN';
export type EstadoDestino = 'BORRADOR' | 'EN_REVISION' | 'PUBLICADO' | 'ARCHIVADO';
export type EstadoSalida = 'PROGRAMADA' | 'CANCELADA';
export type EstadoReserva = 'CONFIRMADA' | 'CANCELADA' | 'ASISTIDA';

export interface Usuario {
  id: string;
  nombre: string;
  email: string;
  rol: Rol;
}

export interface Sesion {
  accessToken: string;
  /** segundos de vida del token */
  expiraEn: number;
  usuario: Usuario;
}

export interface Coordenadas {
  lat: number;
  lng: number;
}

export interface Categoria {
  id: string;
  nombre: string;
  slug: string;
  icono: string;
}

export interface Transicion {
  de: EstadoDestino | null;
  a: EstadoDestino;
  actorId: string;
  fecha: string;
  motivo: string | null;
}

export interface Destino {
  id: string;
  operadorId: string;
  nombre: string;
  descripcion: string;
  canton: Canton;
  categoria: Categoria | null;
  imagenes: string[];
  coordenadas: Coordenadas;
  estado: EstadoDestino;
  calificacionPromedio: number | null;
  historial?: Transicion[];
  createdAt: string;
  updatedAt: string;
}

export interface Pagina<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  hayMas: boolean;
}

export interface Salida {
  id: string;
  destinoId: string;
  operadorId: string;
  fechaInicio: string;
  cierreReservas: string;
  capacidad: number;
  cuposDisponibles: number;
  estado: EstadoSalida;
  abiertaAReservas: boolean;
}

export interface Reserva {
  id: string;
  salidaId: string;
  visitanteId: string;
  cupos: number;
  estado: EstadoReserva;
  salida?: Salida;
  destino?: { id: string; nombre: string; canton: Canton };
  tieneResena: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ReservaDeSalida {
  id: string;
  visitante: { id: string; nombre: string };
  cupos: number;
  estado: EstadoReserva;
  createdAt: string;
}

export interface Resena {
  id: string;
  clientId: string;
  reservaId: string;
  destinoId: string;
  autor: string;
  /** Solo en la bandeja de moderación. */
  destino?: { id: string; nombre: string };
  calificacion: number;
  texto: string;
  visible: boolean;
  ocultamiento: { actorId: string; fecha: string; motivo: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface Indicadores {
  filtros: { canton: Canton | null; desde: string | null; hasta: string | null };
  salidas: number;
  reservasPorEstado: Record<EstadoReserva, number>;
  cuposOcupados: number;
  capacidadTotal: number;
  /** 0–1; null = "Sin datos". */
  ocupacion: number | null;
  calificacionPromedio: number | null;
  resenasVisibles: number;
}

export interface FiltrosIndicadores {
  canton: Canton | null;
  /** YYYY-MM-DD (día local de Guayaquil) o null. */
  desde: string | null;
  hasta: string | null;
}

export interface ResenaEntrada {
  clientId: string;
  reservaId: string;
  calificacion: number;
  texto: string;
}

export interface DestinoEntrada {
  nombre: string;
  descripcion: string;
  canton: Canton;
  categoriaId: string;
  imagenes: string[];
  coordenadas: Coordenadas;
}

export interface SalidaEntrada {
  fechaInicio: string;
  cierreReservas: string;
  capacidad: number;
}

export interface FiltrosCatalogo {
  canton: Canton | null;
  categoria: string | null;
  q: string;
}

export function dentroDeElOro(c: Coordenadas): boolean {
  return (
    Number.isFinite(c.lat) &&
    Number.isFinite(c.lng) &&
    c.lat >= BBOX_EL_ORO.latMin &&
    c.lat <= BBOX_EL_ORO.latMax &&
    c.lng >= BBOX_EL_ORO.lngMin &&
    c.lng <= BBOX_EL_ORO.lngMax
  );
}
