import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

@Schema({ _id: false })
export class Ocultamiento {
  @Prop({ type: Types.ObjectId, ref: 'Usuario', required: true })
  actorId!: Types.ObjectId;

  @Prop({ type: Date, required: true })
  fecha!: Date;

  @Prop({ required: true, trim: true, minlength: 5, maxlength: 500 })
  motivo!: string;
}
const OcultamientoSchema = SchemaFactory.createForClass(Ocultamiento);

@Schema({ collection: 'resenas', timestamps: true })
export class Resena {
  /** Una reseña por reserva: el índice único lo garantiza aunque lleguen dos borradores a la vez. */
  @Prop({ type: Types.ObjectId, ref: 'Reserva', required: true, immutable: true })
  reservaId!: Types.ObjectId;

  /** UUID que la app genera al crear el borrador: identifica los reenvíos de la cola. */
  @Prop({ required: true, immutable: true })
  clientId!: string;

  @Prop({ type: Types.ObjectId, ref: 'Usuario', required: true, immutable: true })
  visitanteId!: Types.ObjectId;

  /** Copias (no cambian): listar por destino y calcular indicadores sin joins. */
  @Prop({ type: Types.ObjectId, ref: 'Destino', required: true, immutable: true })
  destinoId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Salida', required: true, immutable: true })
  salidaId!: Types.ObjectId;

  @Prop({ required: true, min: 1, max: 5 })
  calificacion!: number;

  @Prop({ required: true, trim: true, minlength: 10, maxlength: 1000 })
  texto!: string;

  @Prop({ default: true })
  visible!: boolean;

  @Prop({ type: OcultamientoSchema, default: null })
  ocultamiento!: Ocultamiento | null;
}

export type ResenaDoc = HydratedDocument<Resena>;
export const ResenaSchema = SchemaFactory.createForClass(Resena);

ResenaSchema.index({ reservaId: 1 }, { unique: true });
ResenaSchema.index({ visitanteId: 1, clientId: 1 }, { unique: true });
ResenaSchema.index({ destinoId: 1, visible: 1, createdAt: -1 });
ResenaSchema.index({ salidaId: 1, visible: 1 });

export interface ResenaLean {
  _id: Types.ObjectId;
  reservaId: Types.ObjectId;
  clientId: string;
  visitanteId: Types.ObjectId;
  destinoId: Types.ObjectId;
  salidaId: Types.ObjectId;
  calificacion: number;
  texto: string;
  visible: boolean;
  ocultamiento: { actorId: Types.ObjectId; fecha: Date; motivo: string } | null;
  createdAt: Date;
  updatedAt: Date;
}
