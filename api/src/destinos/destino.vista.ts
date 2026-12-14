import { Types } from 'mongoose';
import { aCategoriaVista, CategoriaLean, CategoriaVista } from '../categorias/categoria.schema';
import { Canton, EstadoDestino, normalizarTexto } from '../common/dominio';

export interface TransicionLean {
  de: EstadoDestino | null;
  a: EstadoDestino;
  actorId: Types.ObjectId;
  fecha: Date;
  motivo: string | null;
}

/** Destino leído con .lean() y la categoría poblada. */
export interface DestinoLean {
  _id: Types.ObjectId;
  operadorId: Types.ObjectId;
  nombre: string;
  descripcion: string;
  canton: Canton;
  categoriaId: CategoriaLean | null;
  imagenes: string[];
  ubicacion: { type: 'Point'; coordinates: [number, number] };
  estado: EstadoDestino;
  historial: TransicionLean[];
  createdAt: Date;
  updatedAt: Date;
}

export interface TransicionVista {
  de: EstadoDestino | null;
  a: EstadoDestino;
  actorId: string;
  fecha: string;
  motivo: string | null;
}

export interface DestinoVista {
  id: string;
  operadorId: string;
  nombre: string;
  descripcion: string;
  canton: Canton;
  categoria: CategoriaVista | null;
  imagenes: string[];
  coordenadas: { lat: number; lng: number };
  estado: EstadoDestino;
  /** Promedio de reseñas visibles, calculado al leer; null = "Sin datos". */
  calificacionPromedio: number | null;
  historial?: TransicionVista[];
  createdAt: string;
  updatedAt: string;
}

export function aDestinoVista(d: DestinoLean, incluirHistorial: boolean, calificacionPromedio: number | null = null): DestinoVista {
  const [lng, lat] = d.ubicacion.coordinates;
  return {
    id: d._id.toString(),
    operadorId: d.operadorId.toString(),
    nombre: d.nombre,
    descripcion: d.descripcion,
    canton: d.canton,
    categoria: d.categoriaId ? aCategoriaVista(d.categoriaId) : null,
    imagenes: d.imagenes,
    coordenadas: { lat, lng },
    estado: d.estado,
    calificacionPromedio,
    ...(incluirHistorial
      ? {
          historial: d.historial.map((h) => ({
            de: h.de,
            a: h.a,
            actorId: h.actorId.toString(),
            fecha: h.fecha.toISOString(),
            motivo: h.motivo,
          })),
        }
      : {}),
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  };
}

export function textoBusqueda(nombre: string, canton: string, descripcion: string): string {
  return normalizarTexto(`${nombre} ${canton} ${descripcion}`);
}
