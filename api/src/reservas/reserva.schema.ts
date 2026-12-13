import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export const ESTADOS_RESERVA = ['CONFIRMADA', 'CANCELADA', 'ASISTIDA'] as const;
export type EstadoReserva = (typeof ESTADOS_RESERVA)[number];
export const ESTADOS_ACTIVOS: EstadoReserva[] = ['CONFIRMADA', 'ASISTIDA'];

@Schema({ collection: 'reservas', timestamps: true })
export class Reserva {
  @Prop({ type: Types.ObjectId, ref: 'Salida', required: true, immutable: true })
  salidaId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Usuario', required: true, immutable: true })
  visitanteId!: Types.ObjectId;

  @Prop({ required: true, min: 1, max: 10, immutable: true })
  cupos!: number;

  @Prop({ type: String, enum: ESTADOS_RESERVA, default: 'CONFIRMADA' })
  estado!: EstadoReserva;

  /** Idempotency-Key con la que se creó (UUID generado en la app). */
  @Prop({ required: true, immutable: true })
  idempotencyKey!: string;

  @Prop({ type: Date, default: null })
  canceladaEn!: Date | null;

  @Prop({ type: Date, default: null })
  asistidaEn!: Date | null;
}

export type ReservaDoc = HydratedDocument<Reserva>;
export const ReservaSchema = SchemaFactory.createForClass(Reserva);

ReservaSchema.index({ salidaId: 1, estado: 1 });
ReservaSchema.index({ visitanteId: 1, createdAt: -1 });
/** Red de seguridad: aunque fallara la tabla de claves, una clave nunca crea dos reservas. */
ReservaSchema.index({ visitanteId: 1, idempotencyKey: 1 }, { unique: true });

export interface ReservaLean {
  _id: Types.ObjectId;
  salidaId: Types.ObjectId;
  visitanteId: Types.ObjectId;
  cupos: number;
  estado: EstadoReserva;
  idempotencyKey: string;
  canceladaEn: Date | null;
  asistidaEn: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
