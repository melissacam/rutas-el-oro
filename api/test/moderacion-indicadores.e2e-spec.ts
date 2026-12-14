import { Types } from 'mongoose';
import type { Response } from 'supertest';
import { crearEntorno, EntornoPrueba, id } from './entorno-prueba';

const ADMIN = 'admin@rutas.ec';
const OP_B = 'operador.b@rutas.ec';
const V1 = 'visitante1@rutas.ec';
const V2 = 'visitante2@rutas.ec';

interface Ind {
  salidas: number;
  reservasPorEstado: { CONFIRMADA: number; CANCELADA: number; ASISTIDA: number };
  cuposOcupados: number;
  capacidadTotal: number;
  ocupacion: number | null;
  calificacionPromedio: number | null;
  resenasVisibles: number;
}
interface ResenaBody {
  id: string;
  visible: boolean;
  texto: string;
  calificacion: number;
  ocultamiento: { motivo: string } | null;
  destino?: { nombre: string };
}

function esperar(res: Response, status: number): Response {
  if (res.status !== status) throw new Error(`Se esperaba ${status} y llegó ${res.status}: ${JSON.stringify(res.body)}`);
  return res;
}

describe('Moderación de reseñas, calificación promedio e indicadores', () => {
  let e: EntornoPrueba;
  let resenaPuyango: string;
  let puyango: string;

  const auth = async (email: string): Promise<[string, string]> => ['Authorization', `Bearer ${await e.token(email)}`];
  const indicadores = async (query: string, email = ADMIN): Promise<Response> =>
    e.http().get(`/api/admin/indicadores${query}`).set(...(await auth(email)));
  const ocultar = async (rid: string, motivo?: string, email = ADMIN): Promise<Response> =>
    e.http().post(`/api/resenas/${rid}/ocultar`).set(...(await auth(email))).send(motivo === undefined ? {} : { motivo });
  const promedioDe = async (destinoId: string): Promise<number | null> =>
    (esperar(await e.http().get(`/api/destinos/${destinoId}`), 200).body as { calificacionPromedio: number | null }).calificacionPromedio;

  beforeAll(async () => {
    e = await crearEntorno();
    puyango = id(e.semilla.destinos, 'puyango');
    const r = await e.conn
      .collection('resenas')
      .findOne({ reservaId: new Types.ObjectId(id(e.semilla.reservas, 'puyango-a:v2:ASISTIDA')) });
    resenaPuyango = String(r?._id);
  });
  afterAll(async () => {
    await e?.cerrar();
  });

  describe('Indicadores (D5)', () => {
    it('Las Lajas: 2 salidas, 5 de 10 cupos (50 %), la cancelada no suma cupos; promedio de reseñas visibles', async () => {
      const b = esperar(await indicadores('?canton=Las%20Lajas'), 200).body as Ind;
      expect(b.salidas).toBe(2);
      expect(b.reservasPorEstado).toEqual({ CONFIRMADA: 1, CANCELADA: 1, ASISTIDA: 2 });
      expect(b.cuposOcupados).toBe(5);
      expect(b.capacidadTotal).toBe(10);
      expect(b.ocupacion).toBe(0.5);
      expect(b.calificacionPromedio).toBe(5);
      expect(b.resenasVisibles).toBe(1);
    });

    it('Portovelo cuenta el destino ARCHIVADO (su salida histórica y su reseña)', async () => {
      const b = esperar(await indicadores('?canton=Portovelo'), 200).body as Ind;
      expect(b.salidas).toBe(1);
      expect(b.ocupacion).toBe(0.2);
      expect(b.calificacionPromedio).toBe(4);
    });

    it('sin salidas en el filtro → null (Sin datos), no 0', async () => {
      const b = esperar(await indicadores('?canton=Chilla'), 200).body as Ind;
      expect(b.salidas).toBe(0);
      expect(b.ocupacion).toBeNull();
      expect(b.calificacionPromedio).toBeNull();
    });

    it('el rango de fechas filtra por fechaInicio de la salida', async () => {
      const desde = new Date(Date.now() - 15 * 86400000).toISOString();
      const b = esperar(await indicadores(`?canton=Las%20Lajas&desde=${encodeURIComponent(desde)}`), 200).body as Ind;
      expect(b.salidas).toBe(1); // solo Puyango B (hace 10 días)
      expect(b.capacidadTotal).toBe(6);
    });

    it('validaciones y permisos: desde > hasta → 422; cantón inválido → 422; visitante y operador → 403', async () => {
      const r1 = esperar(await indicadores('?desde=2026-12-10T00:00:00Z&hasta=2026-12-01T00:00:00Z'), 422);
      expect((r1.body as { detalles: { campo: string }[] }).detalles[0]?.campo).toBe('hasta');
      esperar(await indicadores('?canton=Quito'), 422);
      esperar(await indicadores('', V1), 403);
      esperar(await indicadores('', OP_B), 403);
    });
  });

  describe('Moderación', () => {
    it('el catálogo y el detalle traen calificacionPromedio de reseñas visibles', async () => {
      expect(await promedioDe(puyango)).toBe(5);
      const cat = esperar(await e.http().get('/api/destinos?canton=Las%20Lajas'), 200).body as { items: { id: string; calificacionPromedio: number | null }[] };
      expect(cat.items.find((d) => d.id === puyango)?.calificacionPromedio).toBe(5);
    });

    it('ocultar exige motivo (422 MOTIVO_REQUERIDO) y solo lo hace un ADMIN (403)', async () => {
      const r = esperar(await ocultar(resenaPuyango), 422);
      expect((r.body as { codigo: string }).codigo).toBe('MOTIVO_REQUERIDO');
      esperar(await ocultar(resenaPuyango, 'abc'), 422);
      esperar(await ocultar(resenaPuyango, 'Lenguaje ofensivo', OP_B), 403);
      esperar(await ocultar(resenaPuyango, 'Lenguaje ofensivo', V2), 403);
    });

    it('dos admins ocultan a la vez → un 200 y un 409; queda auditado una sola vez', async () => {
      const [a, b] = await Promise.all([ocultar(resenaPuyango, 'Datos personales en el texto'), ocultar(resenaPuyango, 'Spam repetido')]);
      expect([a.status, b.status].sort()).toEqual([200, 409]);
      const ok = (a.status === 200 ? a : b).body as ResenaBody;
      expect(ok.visible).toBe(false);
      expect(ok.destino?.nombre).toMatch(/Puyango/);
      const registros = await e.conn
        .collection('auditoria')
        .countDocuments({ entidad: 'Resena', entidadId: new Types.ObjectId(resenaPuyango), accion: 'OCULTAR' });
      expect(registros).toBe(1);
    });

    it('oculta: sale del listado público, del promedio y de los indicadores; el autor ve el motivo', async () => {
      const pub = esperar(await e.http().get(`/api/destinos/${puyango}/resenas`), 200).body as { total: number };
      expect(pub.total).toBe(0);
      expect(await promedioDe(puyango)).toBeNull();
      const ind = esperar(await indicadores('?canton=Las%20Lajas'), 200).body as Ind;
      expect(ind.resenasVisibles).toBe(0);
      expect(ind.calificacionPromedio).toBeNull();

      const mias = esperar(await e.http().get('/api/resenas/mias').set(...(await auth(V2))), 200).body as ResenaBody[];
      expect(mias.find((m) => m.id === resenaPuyango)?.ocultamiento?.motivo).toBeTruthy();

      const bandeja = esperar(await e.http().get('/api/admin/resenas?visible=false').set(...(await auth(ADMIN))), 200).body as {
        items: ResenaBody[];
      };
      expect(bandeja.items.map((r) => r.id)).toEqual([resenaPuyango]);
    });

    it('el autor puede editar su reseña oculta; sigue oculta', async () => {
      const r = esperar(
        await e.http().patch(`/api/resenas/${resenaPuyango}`).set(...(await auth(V2))).send({ texto: 'Texto corregido sin datos personales.' }),
        200,
      ).body as ResenaBody;
      expect(r.texto).toBe('Texto corregido sin datos personales.');
      expect(r.visible).toBe(false);
    });

    it('mostrar la devuelve al público; repetir → 409', async () => {
      const r = esperar(await e.http().post(`/api/resenas/${resenaPuyango}/mostrar`).set(...(await auth(ADMIN))), 200).body as ResenaBody;
      expect(r.visible).toBe(true);
      expect(r.ocultamiento).toBeNull();
      esperar(await e.http().post(`/api/resenas/${resenaPuyango}/mostrar`).set(...(await auth(ADMIN))), 409);
      expect(await promedioDe(puyango)).toBe(5);
      const aud = await e.conn.collection('auditoria').findOne({ entidadId: new Types.ObjectId(resenaPuyango), accion: 'MOSTRAR' });
      expect(aud?.detalle).toMatchObject({ motivoAnterior: expect.any(String) });
    });
  });

  describe('Edición', () => {
    it('solo el autor (403), sin cambios → 422, texto corto → 422, calificación actualiza el promedio', async () => {
      esperar(await e.http().patch(`/api/resenas/${resenaPuyango}`).set(...(await auth(V1))).send({ calificacion: 1 }), 403);
      esperar(await e.http().patch(`/api/resenas/${resenaPuyango}`).set(...(await auth(V2))).send({}), 422);
      esperar(await e.http().patch(`/api/resenas/${resenaPuyango}`).set(...(await auth(V2))).send({ texto: 'corto' }), 422);
      esperar(await e.http().patch(`/api/resenas/${resenaPuyango}`).set(...(await auth(V2))).send({ calificacion: 3 }), 200);
      expect(await promedioDe(puyango)).toBe(3);
    });
  });
});
