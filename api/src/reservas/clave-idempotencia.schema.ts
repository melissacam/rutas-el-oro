import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

/** 48 h: suficiente para reintentos desde zonas con conectividad intermitente. */
export const TTL_CLAVE_SEGUNDOS = 48 * 3600;

@Schema({ collection: 'claves_idempotencia', timestamps: { createdAt: true, updatedAt: false } })
export class ClaveIdempotencia {
  @Prop({ type: Types.ObjectId, ref: 'Usuario', required: true })
  usuarioId!: Types.ObjectId;

  @Prop({ required: true })
  key!: string;

  @Prop({ required: true })
  ruta!: string;

  /** SHA-256 del cuerpo normalizado: misma clave con otro cuerpo → 422. */
  @Prop({ required: true })
  requestHash!: string;

  @Prop({ required: true })
  status!: number;

  /** Cuerpo JSON exacto que se respondió la primera vez. */
  @Prop({ type: MongooseSchema.Types.Mixed, required: true })
  respuesta!: unknown;

  createdAt!: Date;
}

export type ClaveIdempotenciaDoc = HydratedDocument<ClaveIdempotencia>;
export const ClaveIdempotenciaSchema = SchemaFactory.createForClass(ClaveIdempotencia);

ClaveIdempotenciaSchema.index({ usuarioId: 1, key: 1 }, { unique: true });
ClaveIdempotenciaSchema.index({ createdAt: 1 }, { expireAfterSeconds: TTL_CLAVE_SEGUNDOS });

export interface ClaveLean {
  usuarioId: Types.ObjectId;
  key: string;
  requestHash: string;
  status: number;
  respuesta: unknown;
}
