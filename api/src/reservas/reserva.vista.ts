import type { Canton } from '../common/dominio';
import { aSalidaVista, SalidaLean, SalidaVista } from '../salidas/salida.schema';
import type { EstadoReserva, ReservaLean } from './reserva.schema';

export interface ReservaVista {
  id: string;
  salidaId: string;
  visitanteId: string;
  cupos: number;
  estado: EstadoReserva;
  salida?: SalidaVista;
  destino?: { id: string; nombre: string; canton: Canton };
  /** Se completa en la fase de reseñas. */
  tieneResena: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DestinoResumen {
  _id: { toString(): string };
  nombre: string;
  canton: Canton;
}

export function aReservaVista(r: ReservaLean, extra?: { salida?: SalidaLean; destino?: DestinoResumen | null }): ReservaVista {
  return {
    id: r._id.toString(),
    salidaId: r.salidaId.toString(),
    visitanteId: r.visitanteId.toString(),
    cupos: r.cupos,
    estado: r.estado,
    ...(extra?.salida ? { salida: aSalidaVista(extra.salida) } : {}),
    ...(extra?.destino
      ? { destino: { id: extra.destino._id.toString(), nombre: extra.destino.nombre, canton: extra.destino.canton } }
      : {}),
    tieneResena: false,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}
