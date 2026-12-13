import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Auditoria, AuditoriaSchema } from '../auditoria/auditoria.schema';
import { Categoria, CategoriaSchema } from '../categorias/categoria.schema';
import { Destino, DestinoSchema } from '../destinos/destino.schema';
import { ClaveIdempotencia, ClaveIdempotenciaSchema } from '../reservas/clave-idempotencia.schema';
import { Reserva, ReservaSchema } from '../reservas/reserva.schema';
import { Resena, ResenaSchema } from '../resenas/resena.schema';
import { Salida, SalidaSchema } from '../salidas/salida.schema';
import { Usuario, UsuarioSchema } from '../usuarios/usuario.schema';

/** Todos los modelos en un único lugar: los servicios de cada dominio los inyectan con @InjectModel. */
export const MODELOS = [
  { name: Usuario.name, schema: UsuarioSchema },
  { name: Categoria.name, schema: CategoriaSchema },
  { name: Destino.name, schema: DestinoSchema },
  { name: Salida.name, schema: SalidaSchema },
  { name: Reserva.name, schema: ReservaSchema },
  { name: Resena.name, schema: ResenaSchema },
  { name: ClaveIdempotencia.name, schema: ClaveIdempotenciaSchema },
  { name: Auditoria.name, schema: AuditoriaSchema },
];

@Global()
@Module({
  imports: [MongooseModule.forFeature(MODELOS)],
  exports: [MongooseModule],
})
export class PersistenciaModule {}
