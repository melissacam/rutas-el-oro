import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

@Schema({ collection: 'categorias', timestamps: true })
export class Categoria {
  @Prop({ required: true, trim: true })
  nombre!: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  slug!: string;

  /** Clave del icono SVG propio de la app (ola, manglar, lingote, cacao, cerro, brujula…). */
  @Prop({ required: true })
  icono!: string;
}

export type CategoriaDoc = HydratedDocument<Categoria>;
export const CategoriaSchema = SchemaFactory.createForClass(Categoria);

export interface CategoriaLean {
  _id: Types.ObjectId;
  nombre: string;
  slug: string;
  icono: string;
}

export interface CategoriaVista {
  id: string;
  nombre: string;
  slug: string;
  icono: string;
}

export function aCategoriaVista(c: CategoriaLean): CategoriaVista {
  return { id: c._id.toString(), nombre: c.nombre, slug: c.slug, icono: c.icono };
}
