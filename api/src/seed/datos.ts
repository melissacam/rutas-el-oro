import type { Canton, EstadoDestino, Rol } from '../common/dominio';

/**
 * Contraseña común de las cuentas de prueba (documentada en el README).
 * Solo para la demo: en la base se guarda únicamente su hash argon2id.
 */
export const PASSWORD_DEMO = 'RutasElOro2026!';

export interface UsuarioSemilla {
  clave: string;
  nombre: string;
  email: string;
  rol: Rol;
}

export const USUARIOS: UsuarioSemilla[] = [
  { clave: 'admin', nombre: 'Administración Rutas de El Oro', email: 'admin@rutas.ec', rol: 'ADMIN' },
  { clave: 'opA', nombre: 'Manglares y Costa Tours', email: 'operador.a@rutas.ec', rol: 'OPERADOR' },
  { clave: 'opB', nombre: 'Ruta del Oro Expediciones', email: 'operador.b@rutas.ec', rol: 'OPERADOR' },
  { clave: 'v1', nombre: 'Daniela Ramírez', email: 'visitante1@rutas.ec', rol: 'VISITANTE' },
  { clave: 'v2', nombre: 'Jorge Aguilar', email: 'visitante2@rutas.ec', rol: 'VISITANTE' },
];

export const CATEGORIAS = [
  { nombre: 'Playa y manglar', slug: 'playa-y-manglar', icono: 'manglar' },
  { nombre: 'Patrimonio', slug: 'patrimonio', icono: 'balcon' },
  { nombre: 'Naturaleza y bosque', slug: 'naturaleza-y-bosque', icono: 'hoja' },
  { nombre: 'Minería y oro', slug: 'mineria-y-oro', icono: 'lingote' },
  { nombre: 'Gastronomía', slug: 'gastronomia', icono: 'cacao' },
  { nombre: 'Aventura', slug: 'aventura', icono: 'cerro' },
] as const;

export type SlugCategoria = (typeof CATEGORIAS)[number]['slug'];

export interface DestinoSemilla {
  clave: string;
  operador: 'opA' | 'opB';
  nombre: string;
  canton: Canton;
  categoria: SlugCategoria;
  /** WGS84, tomadas de OpenStreetMap/Nominatim (consulta del 13-dic-2026). Deben caer dentro de BBOX_EL_ORO. */
  lat: number;
  lng: number;
  estado: EstadoDestino;
  /** Motivo de la última transición, si aplica. */
  motivo?: string;
  descripcion: string;
}

export const DESTINOS: DestinoSemilla[] = [
  {
    clave: 'jambeli',
    operador: 'opA',
    nombre: 'Isla Jambelí',
    canton: 'Santa Rosa',
    categoria: 'playa-y-manglar',
    lat: -3.2425,
    lng: -80.0492,
    estado: 'PUBLICADO',
    descripcion:
      'Playa de mar abierto en el archipiélago de Jambelí. Se llega en lancha desde Puerto Bolívar ' +
      'cruzando canales de manglar; en el trayecto se ven garzas, fragatas y, con suerte, delfines. ' +
      'Ideal para pasar el día con comida de mar en las cabañas de la orilla.',
  },
  {
    clave: 'puerto-bolivar',
    operador: 'opA',
    nombre: 'Puerto Bolívar',
    canton: 'Machala',
    categoria: 'gastronomia',
    lat: -3.2682,
    lng: -79.9994,
    estado: 'PUBLICADO',
    descripcion:
      'El puerto marítimo de Machala y punto de partida hacia las islas. Su malecón concentra ' +
      'marisquerías donde el ceviche de concha y el encocado son la carta de presentación. ' +
      'Al atardecer salen recorridos cortos por el estero.',
  },
  {
    clave: 'zaruma',
    operador: 'opA',
    nombre: 'Centro histórico de Zaruma',
    canton: 'Zaruma',
    categoria: 'patrimonio',
    lat: -3.693,
    lng: -79.6104,
    estado: 'PUBLICADO',
    descripcion:
      'Casas de madera con balcones y portales sobre calles empinadas que suben a la iglesia ' +
      'matriz. Es uno de los conjuntos patrimoniales mejor conservados del sur del país; el café ' +
      'de altura y el tigrillo se prueban en la plaza.',
  },
  {
    clave: 'el-sexmo',
    operador: 'opA',
    nombre: 'Mina El Sexmo',
    canton: 'Zaruma',
    categoria: 'mineria-y-oro',
    lat: -3.6883,
    lng: -79.6135,
    estado: 'EN_REVISION',
    descripcion:
      'Túnel minero de la época colonial adaptado como museo. Con casco y guía se recorren ' +
      'galerías donde se explica cómo se extraía y procesaba el oro que dio fama a Zaruma.',
  },
  {
    clave: 'magner-turner',
    operador: 'opB',
    nombre: 'Museo Magner Turner',
    canton: 'Portovelo',
    categoria: 'mineria-y-oro',
    lat: -3.7152,
    lng: -79.6172,
    estado: 'ARCHIVADO',
    motivo: 'Cerrado temporalmente por remodelación del edificio.',
    descripcion:
      'Museo de minería en Portovelo, la antigua sede de la compañía minera estadounidense SADCO. ' +
      'Exhibe maquinaria, minerales y fotografías del campamento que marcó la historia del oro en El Oro.',
  },
  {
    clave: 'puyango',
    operador: 'opB',
    nombre: 'Bosque Petrificado de Puyango',
    canton: 'Las Lajas',
    categoria: 'naturaleza-y-bosque',
    lat: -3.879,
    lng: -80.0921,
    estado: 'PUBLICADO',
    descripcion:
      'Troncos fosilizados de araucarias de millones de años en medio de un bosque seco. ' +
      'Senderos señalizados llevan a los ejemplares más grandes y al río Puyango; hay fósiles ' +
      'marinos que muestran que la zona estuvo bajo el mar.',
  },
  {
    clave: 'arenillas',
    operador: 'opB',
    nombre: 'Reserva Ecológica Arenillas',
    canton: 'Arenillas',
    categoria: 'aventura',
    lat: -3.5395,
    lng: -80.1478,
    estado: 'BORRADOR',
    descripcion:
      'Bosque seco tropical protegido entre Arenillas y Huaquillas. Rutas en bicicleta y a pie ' +
      'para observar ceibos, aves endémicas y, en el borde costero, el manglar.',
  },
  {
    clave: 'buenaventura',
    operador: 'opB',
    nombre: 'Reserva Buenaventura',
    canton: 'Piñas',
    categoria: 'naturaleza-y-bosque',
    lat: -3.6602,
    lng: -79.7697,
    estado: 'PUBLICADO',
    descripcion:
      'Bosque nublado de las estribaciones andinas, refugio del perico de El Oro. Comederos de ' +
      'colibríes, senderos entre helechos y miradores sobre el valle; recomendable llevar abrigo.',
  },
];

/** Camino de estados que recorre cada destino hasta su estado final (para un historial coherente). */
export function caminoHasta(final: EstadoDestino): EstadoDestino[] {
  switch (final) {
    case 'BORRADOR':
      return ['BORRADOR'];
    case 'EN_REVISION':
      return ['BORRADOR', 'EN_REVISION'];
    case 'PUBLICADO':
      return ['BORRADOR', 'EN_REVISION', 'PUBLICADO'];
    case 'ARCHIVADO':
      return ['BORRADOR', 'EN_REVISION', 'PUBLICADO', 'ARCHIVADO'];
  }
}

// ─────────────────────────── Salidas y reservas ───────────────────────────

const HORA = 3600 * 1000;
const DIA = 24 * HORA;

export type EstadoReservaSemilla = 'CONFIRMADA' | 'CANCELADA' | 'ASISTIDA';

export interface ReservaSemilla {
  visitante: 'v1' | 'v2';
  cupos: number;
  estado: EstadoReservaSemilla;
}

export interface SalidaSemilla {
  clave: string;
  destino: string;
  /** Desplazamientos en ms respecto al momento en que corre la semilla. */
  inicio: number;
  cierre: number;
  capacidad: number;
  /** Para qué sirve en la demo (se imprime al sembrar). */
  proposito: string;
  reservas: ReservaSemilla[];
}

/**
 * cuposDisponibles se calcula: capacidad − Σ cupos de reservas CONFIRMADA/ASISTIDA.
 * Puyango (Las Lajas) es el ÚNICO destino del cantón: sus dos salidas suman capacidad 10 y 5 cupos
 * activos → ocupación 50 % (la reserva CANCELADA no cuenta).
 */
export const SALIDAS: SalidaSemilla[] = [
  {
    clave: 'jambeli-ultimo-cupo',
    destino: 'jambeli',
    inicio: 7 * DIA,
    cierre: 6 * DIA,
    capacidad: 6,
    proposito: 'Demo 409: queda 1 solo cupo',
    reservas: [{ visitante: 'v2', cupos: 5, estado: 'CONFIRMADA' }],
  },
  {
    clave: 'zaruma-en-curso',
    destino: 'zaruma',
    inicio: -2 * HORA,
    cierre: -1 * DIA,
    capacidad: 10,
    proposito: 'Ya empezó: el operador A registra asistencia',
    reservas: [
      { visitante: 'v1', cupos: 2, estado: 'CONFIRMADA' },
      { visitante: 'v2', cupos: 3, estado: 'CONFIRMADA' },
    ],
  },
  {
    clave: 'puyango-a',
    destino: 'puyango',
    inicio: -20 * DIA,
    cierre: -21 * DIA,
    capacidad: 4,
    proposito: 'Indicadores (cap. 4) + reserva ASISTIDA de visitante1 para la reseña offline',
    reservas: [
      { visitante: 'v1', cupos: 2, estado: 'ASISTIDA' },
      { visitante: 'v2', cupos: 1, estado: 'ASISTIDA' },
    ],
  },
  {
    clave: 'puyango-b',
    destino: 'puyango',
    inicio: -10 * DIA,
    cierre: -11 * DIA,
    capacidad: 6,
    proposito: 'Indicadores (cap. 6): 2 confirmados + 1 cancelado que no cuenta',
    reservas: [
      { visitante: 'v2', cupos: 2, estado: 'CONFIRMADA' },
      { visitante: 'v1', cupos: 1, estado: 'CANCELADA' },
    ],
  },
  {
    clave: 'zaruma-proxima',
    destino: 'zaruma',
    inicio: 5 * DIA,
    cierre: 4 * DIA,
    capacidad: 10,
    proposito: 'visitante1 puede cancelar (libera 2 cupos una sola vez)',
    reservas: [{ visitante: 'v1', cupos: 2, estado: 'CONFIRMADA' }],
  },
  {
    clave: 'puerto-bolivar-tarde',
    destino: 'puerto-bolivar',
    inicio: 3 * DIA,
    cierre: 2 * DIA,
    capacidad: 12,
    proposito: 'Salida normal con cupos',
    reservas: [],
  },
  {
    clave: 'buenaventura-colibries',
    destino: 'buenaventura',
    inicio: 10 * DIA,
    cierre: 9 * DIA,
    capacidad: 8,
    proposito: 'Salida normal (operador B)',
    reservas: [],
  },
  {
    clave: 'jambeli-quincena',
    destino: 'jambeli',
    inicio: 14 * DIA,
    cierre: 13 * DIA,
    capacidad: 15,
    proposito: 'Salida normal con cupos',
    reservas: [],
  },
  {
    clave: 'sexmo-en-revision',
    destino: 'el-sexmo',
    inicio: 12 * DIA,
    cierre: 11 * DIA,
    capacidad: 10,
    proposito: 'Destino EN_REVISION: no admite reservas (409 SALIDA_NO_DISPONIBLE)',
    reservas: [],
  },
  {
    clave: 'magner-historica',
    destino: 'magner-turner',
    inicio: -60 * DIA,
    cierre: -61 * DIA,
    capacidad: 20,
    proposito: 'Destino ARCHIVADO: conserva salidas y reservas (cuenta en indicadores de Portovelo)',
    reservas: [{ visitante: 'v2', cupos: 4, estado: 'ASISTIDA' }],
  },
];

// ─────────────────────────── Reseñas ───────────────────────────

export interface ResenaSemilla {
  salida: string;
  visitante: 'v1' | 'v2';
  calificacion: number;
  texto: string;
}

/**
 * Solo visitante2 tiene reseñas sembradas. La reserva ASISTIDA de visitante1 en puyango-a queda
 * sin reseña a propósito: es la que se usa para demostrar la cola sin conexión.
 */
export const RESENAS: ResenaSemilla[] = [
  {
    salida: 'puyango-a',
    visitante: 'v2',
    calificacion: 5,
    texto: 'El guía explicó muy bien cómo se formaron los troncos petrificados. Lleven agua y gorra.',
  },
  {
    salida: 'magner-historica',
    visitante: 'v2',
    calificacion: 4,
    texto: 'Recorrido corto pero interesante por la historia minera de Portovelo.',
  },
];
