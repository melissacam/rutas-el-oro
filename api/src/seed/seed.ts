/**
 * npm run seed — idempotente: borra las colecciones de la demo y las vuelve a crear.
 * Lee MONGODB_URI de api/.env. Se niega a correr con NODE_ENV=production.
 */
import 'dotenv/config';
import mongoose, { Types } from 'mongoose';
import { hashPassword } from '../auth/auth.service';
import { Categoria, CategoriaSchema } from '../categorias/categoria.schema';
import { Destino, DestinoSchema } from '../destinos/destino.schema';
import { textoBusqueda } from '../destinos/destino.vista';
import { Usuario, UsuarioSchema } from '../usuarios/usuario.schema';
import { caminoHasta, CATEGORIAS, DESTINOS, PASSWORD_DEMO, USUARIOS } from './datos';

export interface ResultadoSemilla {
  usuarios: Record<string, Types.ObjectId>;
  categorias: Record<string, Types.ObjectId>;
  destinos: Record<string, Types.ObjectId>;
}

/** El tipo se infiere de conn.model(): Mongoose 9 añade el virtual `id`, que no casa con un Model<T> escrito a mano. */
export function modelos(conn: mongoose.Connection) {
  return {
    usuarios: conn.model(Usuario.name, UsuarioSchema),
    categorias: conn.model(Categoria.name, CategoriaSchema),
    destinos: conn.model(Destino.name, DestinoSchema),
  };
}
export type ModelosSemilla = ReturnType<typeof modelos>;

/** Exportada para reutilizarla en pruebas. */
export async function sembrar(m: ModelosSemilla): Promise<ResultadoSemilla> {
  await Promise.all([m.usuarios.deleteMany({}), m.categorias.deleteMany({}), m.destinos.deleteMany({})]);
  await Promise.all([m.usuarios.syncIndexes(), m.categorias.syncIndexes(), m.destinos.syncIndexes()]);

  const hash = await hashPassword(PASSWORD_DEMO);
  const usuarios: Record<string, Types.ObjectId> = {};
  for (const u of USUARIOS) {
    const doc = await m.usuarios.create({ nombre: u.nombre, email: u.email, rol: u.rol, passwordHash: hash });
    usuarios[u.clave] = doc._id;
  }

  const categorias: Record<string, Types.ObjectId> = {};
  for (const c of CATEGORIAS) {
    const doc = await m.categorias.create(c);
    categorias[c.slug] = doc._id;
  }

  const destinos: Record<string, Types.ObjectId> = {};
  const base = Date.now() - 30 * 86400000; // historial hace ~30 días
  for (const d of DESTINOS) {
    const operadorId = usuarios[d.operador];
    const adminId = usuarios.admin;
    const categoriaId = categorias[d.categoria];
    if (!operadorId || !adminId || !categoriaId) throw new Error(`Semilla incoherente en ${d.clave}`);

    const camino = caminoHasta(d.estado);
    const historial = camino.map((estado, i) => ({
      de: i === 0 ? null : camino[i - 1],
      a: estado,
      // el operador crea y envía a revisión; el admin publica y archiva
      actorId: estado === 'BORRADOR' || estado === 'EN_REVISION' ? operadorId : adminId,
      fecha: new Date(base + i * 86400000),
      motivo: i === camino.length - 1 ? (d.motivo ?? null) : null,
    }));

    const doc = await m.destinos.create({
      operadorId,
      nombre: d.nombre,
      descripcion: d.descripcion,
      canton: d.canton,
      categoriaId,
      imagenes: [],
      ubicacion: { type: 'Point', coordinates: [d.lng, d.lat] },
      estado: d.estado,
      historial,
      busqueda: textoBusqueda(d.nombre, d.canton, d.descripcion),
    });
    destinos[d.clave] = doc._id;
  }

  return { usuarios, categorias, destinos };
}

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('La semilla borra datos: no se ejecuta con NODE_ENV=production.');
  }
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('Falta MONGODB_URI (revisa api/.env).');

  const conn = await mongoose.createConnection(uri).asPromise();
  try {
    const r = await sembrar(modelos(conn));
    console.log(`Semilla lista en la base "${conn.name}":`);
    console.log(`  usuarios:   ${Object.keys(r.usuarios).length}`);
    console.log(`  categorías: ${Object.keys(r.categorias).length}`);
    console.log(`  destinos:   ${Object.keys(r.destinos).length}`);
    console.log(`  contraseña de todas las cuentas de prueba: ${PASSWORD_DEMO}`);
  } finally {
    await conn.close();
  }
}

if (require.main === module) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
