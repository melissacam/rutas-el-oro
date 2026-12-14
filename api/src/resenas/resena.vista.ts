import type { ResenaLean } from './resena.schema';

export interface ResenaVista {
  id: string;
  clientId: string;
  reservaId: string;
  destinoId: string;
  /** Nombre visible del visitante. */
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

/**
 * `conModeracion`: solo el autor y el admin ven el motivo de ocultamiento.
 * El listado público nunca incluye reseñas ocultas.
 */
export function aResenaVista(r: ResenaLean, autor: string, conModeracion: boolean): ResenaVista {
  return {
    id: r._id.toString(),
    clientId: r.clientId,
    reservaId: r.reservaId.toString(),
    destinoId: r.destinoId.toString(),
    autor,
    calificacion: r.calificacion,
    texto: r.texto,
    visible: r.visible,
    ocultamiento:
      conModeracion && r.ocultamiento
        ? { actorId: r.ocultamiento.actorId.toString(), fecha: r.ocultamiento.fecha.toISOString(), motivo: r.ocultamiento.motivo }
        : null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}
