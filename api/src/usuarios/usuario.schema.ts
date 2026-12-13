import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { ROLES, Rol } from '../common/dominio';

@Schema({ collection: 'usuarios', timestamps: true })
export class Usuario {
  @Prop({ required: true, trim: true, minlength: 2, maxlength: 80 })
  nombre!: string;

  @Prop({ required: true, lowercase: true, trim: true, unique: true })
  email!: string;

  /** argon2id. `select: false`: nunca sale en una consulta salvo que se pida explícitamente. */
  @Prop({ required: true, select: false })
  passwordHash!: string;

  @Prop({ type: String, required: true, enum: ROLES, default: 'VISITANTE' })
  rol!: Rol;
}

export type UsuarioDoc = HydratedDocument<Usuario>;
export const UsuarioSchema = SchemaFactory.createForClass(Usuario);
