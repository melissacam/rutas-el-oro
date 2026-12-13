import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export const ESTADOS_SALIDA = ['PROGRAMADA', 'CANCELADA'] as const;
export type EstadoSalida = (typeof ESTADOS_SALIDA)[number];

@Schema({ collection: 'salidas', timestamps: true })
export class Salida {
  @Prop({ type: Types.ObjectId, ref: 'Destino', required: true, immutable: true })
  destinoId!: Types.ObjectId;

  /** Copia del dueño del destino: la propiedad se comprueba en una sola consulta. */
  @Prop({ type: Types.ObjectId, ref: 'Usuario', required: true, immutable: true })
  operadorId!: Types.ObjectId;

  @Prop({ required: true })
  fechaInicio!: Date;

  /** Siempre anterior a fechaInicio (lo valida el servicio). */
  @Prop({ required: true })
  cierreReservas!: Date;

  @Prop({ required: true, min: 1, max: 200 })
  capacidad!: number;

  /** Fuente de verdad del aforo. Solo cambia con $inc atómicos dentro de transacciones. */
  @Prop({ required: true, min: 0 })
  cuposDisponibles!: number;

  @Prop({ type: String, enum: ESTADOS_SALIDA, default: 'PROGRAMADA' })
  estado!: EstadoSalida;
}

export type SalidaDoc = HydratedDocument<Salida>;
export const SalidaSchema = SchemaFactory.createForClass(Salida);

SalidaSchema.index({ destinoId: 1, fechaInicio: 1 });
SalidaSchema.index({ operadorId: 1, fechaInicio: 1 });

export interface SalidaLean {
  _id: Types.ObjectId;
  destinoId: Types.ObjectId;
  operadorId: Types.ObjectId;
  fechaInicio: Date;
  cierreReservas: Date;
  capacidad: number;
  cuposDisponibles: number;
  estado: EstadoSalida;
}

export interface SalidaVista {
  id: string;
  destinoId: string;
  operadorId: string;
  fechaInicio: string;
  cierreReservas: string;
  capacidad: number;
  cuposDisponibles: number;
  estado: EstadoSalida;
  /** Calculado: PROGRAMADA, antes del cierre y con cupos. */
  abiertaAReservas: boolean;
}

export function aSalidaVista(s: SalidaLean, ahora = new Date()): SalidaVista {
  return {
    id: s._id.toString(),
    destinoId: s.destinoId.toString(),
    operadorId: s.operadorId.toString(),
    fechaInicio: s.fechaInicio.toISOString(),
    cierreReservas: s.cierreReservas.toISOString(),
    capacidad: s.capacidad,
    cuposDisponibles: s.cuposDisponibles,
    estado: s.estado,
    abiertaAReservas: s.estado === 'PROGRAMADA' && s.cierreReservas > ahora && s.cuposDisponibles > 0,
  };
}
