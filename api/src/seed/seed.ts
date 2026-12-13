/**
 * npm run seed — idempotente: borra las colecciones de la demo y las vuelve a crear.
 * Lee MONGODB_URI de api/.env. Se niega a correr con NODE_ENV=production.
 */
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import mongoose, { Types } from 'mongoose';
import { Auditoria, AuditoriaSchema } from '../auditoria/auditoria.schema';
import { hashPassword } from '../auth/auth.service';
import { Categoria, CategoriaSchema } from '../categorias/categoria.schema';
import { Destino, DestinoSchema } from '../destinos/destino.schema';
import { textoBusqueda } from '../destinos/destino.vista';
import { ClaveIdempotencia, ClaveIdempotenciaSchema } from '../reservas/clave-idempotencia.schema';
import { Resena, ResenaSchema } from '../resenas/resena.schema';
import { Reserva, ReservaSchema } from '../reservas/reserva.schema';
import { Salida, SalidaSchema } from '../salidas/salida.schema';
import { Usuario, UsuarioSchema } from '../usuarios/usuario.schema';
import { caminoHasta, CATEGORIAS, DESTINOS, PASSWORD_DEMO, RESENAS, SALIDAS, USUARIOS } from './datos';

const HORA_MS = 3600 * 1000;
const DIA_MS = 24 * HORA_MS;

export interface ResultadoSemilla {
  usuarios: Record<string, Types.ObjectId>;
  categorias: Record<string, Types.ObjectId>;
  destinos: Record<string, Types.ObjectId>;
  salidas: Record<string, Types.ObjectId>;
  /** clave "<salida>:<visitante>:<estado>" → id de la reserva */
  reservas: Record<string, Types.ObjectId>;
  resenas: number;
}

/** El tipo se infiere de conn.model(): Mongoose 9 añade el virtual `id`, que no casa con un Model<T> escrito a mano. */
export function modelos(conn: mongoose.Connection) {
  return {
    usuarios: conn.model(Usuario.name, UsuarioSchema),
    categorias: conn.model(Categoria.name, CategoriaSchema),
    destinos: conn.model(Destino.name, DestinoSchema),
    salidas: conn.model(Salida.name, SalidaSchema),
    reservas: conn.model(Reserva.name, ReservaSchema),
    resenas: conn.model(Resena.name, ResenaSchema),
    claves: conn.model(ClaveIdempotencia.name, ClaveIdempotenciaSchema),
    auditoria: conn.model(Auditoria.name, AuditoriaSchema),
  };
}
export type ModelosSemilla = ReturnType<typeof modelos>;

/** Exportada para reutilizarla en pruebas. */
export async function sembrar(m: ModelosSemilla): Promise<ResultadoSemilla> {
  // Limpieza total de la demo (idempotente) y creación de los índices declarados en los esquemas.
  await Promise.all([
    m.usuarios.deleteMany({}),
    m.categorias.deleteMany({}),
    m.destinos.deleteMany({}),
    m.salidas.deleteMany({}),
    m.reservas.deleteMany({}),
    m.resenas.deleteMany({}),
    m.claves.deleteMany({}),
    m.auditoria.deleteMany({}),
  ]);
  await Promise.all([
    m.usuarios.syncIndexes(),
    m.categorias.syncIndexes(),
    m.destinos.syncIndexes(),
    m.salidas.syncIndexes(),
    m.reservas.syncIndexes(),
    m.resenas.syncIndexes(),
    m.claves.syncIndexes(),
    m.auditoria.syncIndexes(),
  ]);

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

  const ahora = Date.now();
  const salidas: Record<string, Types.ObjectId> = {};
  const reservas: Record<string, Types.ObjectId> = {};
  for (const s of SALIDAS) {
    const destinoId = destinos[s.destino];
    const destino = DESTINOS.find((d) => d.clave === s.destino);
    const operadorId = destino ? usuarios[destino.operador] : undefined;
    if (!destinoId || !operadorId) throw new Error(`Semilla incoherente en la salida ${s.clave}`);

    const ocupados = s.reservas.filter((r) => r.estado !== 'CANCELADA').reduce((acc, r) => acc + r.cupos, 0);
    if (ocupados > s.capacidad) throw new Error(`La salida ${s.clave} tiene más cupos reservados que capacidad`);

    const salida = await m.salidas.create({
      destinoId,
      operadorId,
      fechaInicio: new Date(ahora + s.inicio),
      cierreReservas: new Date(ahora + s.cierre),
      capacidad: s.capacidad,
      cuposDisponibles: s.capacidad - ocupados,
      estado: 'PROGRAMADA',
    });
    salidas[s.clave] = salida._id;

    for (const r of s.reservas) {
      const visitanteId = usuarios[r.visitante];
      if (!visitanteId) throw new Error(`Visitante ${r.visitante} inexistente`);
      const reserva = await m.reservas.create({
        salidaId: salida._id,
        visitanteId,
        cupos: r.cupos,
        estado: r.estado,
        idempotencyKey: randomUUID(),
        canceladaEn: r.estado === 'CANCELADA' ? new Date(ahora + s.cierre - DIA_MS) : null,
        asistidaEn: r.estado === 'ASISTIDA' ? new Date(ahora + s.inicio + HORA_MS) : null,
      });
      reservas[`${s.clave}:${r.visitante}:${r.estado}`] = reserva._id;
      const resena = RESENAS.find((x) => x.salida === s.clave && x.visitante === r.visitante);
      if (resena) {
        if (r.estado !== 'ASISTIDA') throw new Error(`Reseña de semilla sobre una reserva no ASISTIDA (${s.clave})`);
        await m.resenas.create({
          reservaId: reserva._id,
          clientId: randomUUID(),
          visitanteId,
          destinoId,
          salidaId: salida._id,
          calificacion: resena.calificacion,
          texto: resena.texto,
        });
      }
    }
  }

  return { usuarios, categorias, destinos, salidas, reservas, resenas: RESENAS.length };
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
    console.log(`  salidas:    ${Object.keys(r.salidas).length}`);
    console.log(`  reservas:   ${Object.keys(r.reservas).length}`);
    console.log(`  reseñas:    ${r.resenas}`);
    console.log('  escenarios de la demo:');
    for (const s of SALIDAS) console.log(`    · ${s.clave.padEnd(24)} ${s.proposito}`);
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
