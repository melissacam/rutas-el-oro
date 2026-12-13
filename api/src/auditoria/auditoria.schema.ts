import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export const ENTIDADES_AUDITADAS = ['Reserva', 'Salida', 'Resena'] as const;
export type EntidadAuditada = (typeof ENTIDADES_AUDITADAS)[number];

/** Registro de solo-agregar. Se escribe en la MISMA transacción que el cambio que describe. */
@Schema({ collection: 'auditoria', versionKey: false })
export class Auditoria {
  @Prop({ type: String, enum: ENTIDADES_AUDITADAS, required: true })
  entidad!: EntidadAuditada;

  @Prop({ type: Types.ObjectId, required: true })
  entidadId!: Types.ObjectId;

  @Prop({ required: true })
  accion!: string;

  @Prop({ type: Types.ObjectId, ref: 'Usuario', required: true })
  actorId!: Types.ObjectId;

  @Prop({ required: true, default: () => new Date() })
  fecha!: Date;

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  detalle!: Record<string, unknown>;
}

export type AuditoriaDoc = HydratedDocument<Auditoria>;
export const AuditoriaSchema = SchemaFactory.createForClass(Auditoria);
AuditoriaSchema.index({ entidad: 1, entidadId: 1, fecha: -1 });
