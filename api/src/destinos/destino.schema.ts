import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { BBOX_EL_ORO, CANTONES, Canton, ESTADOS_DESTINO, EstadoDestino } from '../common/dominio';

@Schema({ _id: false })
export class Transicion {
  /** null en la creación. */
  @Prop({ type: String, enum: [...ESTADOS_DESTINO, null], default: null })
  de!: EstadoDestino | null;

  @Prop({ type: String, enum: ESTADOS_DESTINO, required: true })
  a!: EstadoDestino;

  @Prop({ type: Types.ObjectId, ref: 'Usuario', required: true })
  actorId!: Types.ObjectId;

  @Prop({ required: true })
  fecha!: Date;

  @Prop({ type: String, default: null })
  motivo!: string | null;
}
const TransicionSchema = SchemaFactory.createForClass(Transicion);

@Schema({ _id: false })
export class PuntoGeo {
  @Prop({ type: String, enum: ['Point'], required: true })
  type!: 'Point';

  /** GeoJSON exige [lng, lat]. */
  @Prop({
    type: [Number],
    required: true,
    validate: {
      validator: (c: number[]): boolean =>
        c.length === 2 &&
        c[0] >= BBOX_EL_ORO.lngMin &&
        c[0] <= BBOX_EL_ORO.lngMax &&
        c[1] >= BBOX_EL_ORO.latMin &&
        c[1] <= BBOX_EL_ORO.latMax,
      message: 'Las coordenadas deben estar dentro de la provincia de El Oro',
    },
  })
  coordinates!: [number, number];
}
const PuntoGeoSchema = SchemaFactory.createForClass(PuntoGeo);

@Schema({ collection: 'destinos', timestamps: true })
export class Destino {
  @Prop({ type: Types.ObjectId, ref: 'Usuario', required: true, immutable: true })
  operadorId!: Types.ObjectId;

  @Prop({ required: true, trim: true, minlength: 3, maxlength: 120 })
  nombre!: string;

  @Prop({ required: true, trim: true, minlength: 20, maxlength: 4000 })
  descripcion!: string;

  @Prop({ type: String, required: true, enum: CANTONES })
  canton!: Canton;

  @Prop({ type: Types.ObjectId, ref: 'Categoria', required: true })
  categoriaId!: Types.ObjectId;

  @Prop({ type: [String], default: [] })
  imagenes!: string[];

  @Prop({ type: PuntoGeoSchema, required: true })
  ubicacion!: PuntoGeo;

  @Prop({ type: String, enum: ESTADOS_DESTINO, default: 'BORRADOR' })
  estado!: EstadoDestino;

  /** Solo se agrega (auditoría de publicación). */
  @Prop({ type: [TransicionSchema], default: [] })
  historial!: Transicion[];

  /** nombre + cantón + descripción normalizados (sin tildes, minúsculas) para la búsqueda del catálogo. */
  @Prop({ required: true, select: false })
  busqueda!: string;
}

export type DestinoDoc = HydratedDocument<Destino>;
export const DestinoSchema = SchemaFactory.createForClass(Destino);

DestinoSchema.index({ ubicacion: '2dsphere' });
DestinoSchema.index({ canton: 1, estado: 1 });
DestinoSchema.index({ estado: 1, categoriaId: 1 });
DestinoSchema.index({ operadorId: 1, estado: 1 });
