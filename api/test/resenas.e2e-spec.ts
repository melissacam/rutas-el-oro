import { randomUUID } from 'node:crypto';
import { Types } from 'mongoose';
import type { Response } from 'supertest';
import { crearEntorno, EntornoPrueba, id } from './entorno-prueba';

const OP_A = 'operador.a@rutas.ec';
const V1 = 'visitante1@rutas.ec';
const V2 = 'visitante2@rutas.ec';

interface ResenaBody {
  id: string;
  clientId: string;
  reservaId: string;
  autor: string;
  visible: boolean;
  ocultamiento: unknown;
}
interface ErrorBody {
  codigo: string;
  mensaje: string;
  detalles?: { campo: string; mensaje: string }[];
}

function esperar(res: Response, status: number): Response {
  if (res.status !== status) {
    throw new Error(`Se esperaba ${status} y llegó ${res.status}: ${JSON.stringify(res.body)}`);
  }
  return res;
}

describe('Reseñas: idempotencia por clientId antes que elegibilidad (D6)', () => {
  let e: EntornoPrueba;
  let reservaV1: string;
  let reservaV2: string;
  let reservaConfirmadaV1: string;

  const auth = async (email: string): Promise<[string, string]> => ['Authorization', `Bearer ${await e.token(email)}`];
  const enviar = async (
    email: string,
    cuerpo: { clientId: string; reservaId: string; calificacion?: number; texto?: string },
  ): Promise<Response> =>
    e
      .http()
      .post('/api/resenas')
      .set(...(await auth(email)))
      .send({ calificacion: 5, texto: 'Excelente salida, muy bien organizada.', ...cuerpo });
  const contar = (reservaId: string): Promise<number> =>
    e.conn.collection('resenas').countDocuments({ reservaId: new Types.ObjectId(reservaId) });

  beforeAll(async () => {
    e = await crearEntorno();
    reservaV1 = id(e.semilla.reservas, 'puyango-a:v1:ASISTIDA');
    reservaV2 = id(e.semilla.reservas, 'puyango-a:v2:ASISTIDA');
    reservaConfirmadaV1 = id(e.semilla.reservas, 'zaruma-proxima:v1:CONFIRMADA');
  });
  afterAll(async () => {
    await e?.cerrar();
  });

  it('reserva CONFIRMADA → 422 NO_ELEGIBLE con motivo legible', async () => {
    const res = esperar(await enviar(V1, { clientId: randomUUID(), reservaId: reservaConfirmadaV1 }), 422);
    const body = res.body as ErrorBody;
    expect(body.codigo).toBe('NO_ELEGIBLE');
    expect(body.mensaje).toMatch(/asistencia/);
  });

  it('reserva de otra cuenta → 422 NO_ELEGIBLE sin revelar que existe', async () => {
    const res = esperar(await enviar(V1, { clientId: randomUUID(), reservaId: reservaV2 }), 422);
    expect((res.body as ErrorBody).codigo).toBe('NO_ELEGIBLE');
    expect((res.body as ErrorBody).mensaje).toMatch(/en tu cuenta/);
  });

  it('texto corto → 422 VALIDACION con detalle del campo', async () => {
    const res = esperar(await enviar(V1, { clientId: randomUUID(), reservaId: reservaV1, texto: 'corta' }), 422);
    const body = res.body as ErrorBody;
    expect(body.codigo).toBe('VALIDACION');
    expect(body.detalles?.some((d) => d.campo === 'texto')).toBe(true);
  });

  it('un OPERADOR no puede reseñar (403)', async () => {
    esperar(await enviar(OP_A, { clientId: randomUUID(), reservaId: reservaV1 }), 403);
  });

  it('dos envíos simultáneos del mismo borrador → un 201 y un 200 con la misma reseña; queda 1 documento', async () => {
    const clientId = randomUUID();
    const [a, b] = await Promise.all([enviar(V1, { clientId, reservaId: reservaV1 }), enviar(V1, { clientId, reservaId: reservaV1 })]);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    expect((a.body as ResenaBody).id).toBe((b.body as ResenaBody).id);
    expect(await contar(reservaV1)).toBe(1);

    // Reenvío posterior desde la cola → 200 con la existente
    const otra = esperar(await enviar(V1, { clientId, reservaId: reservaV1 }), 200);
    expect((otra.body as ResenaBody).id).toBe((a.body as ResenaBody).id);
    expect((otra.body as ResenaBody).autor).toBe('Daniela Ramírez');
  });

  it('otro borrador (clientId distinto) para la misma reserva → 409 RESENA_YA_EXISTE', async () => {
    const res = esperar(await enviar(V1, { clientId: randomUUID(), reservaId: reservaV1 }), 409);
    expect((res.body as ErrorBody).codigo).toBe('RESENA_YA_EXISTE');
    expect(await contar(reservaV1)).toBe(1);
  });

  it('la idempotencia va antes que la elegibilidad: si la reserva cambia después, el reenvío sigue siendo 200', async () => {
    const r = await e.conn.collection('resenas').findOne({ reservaId: new Types.ObjectId(reservaV1) });
    await e.conn.collection('reservas').updateOne({ _id: new Types.ObjectId(reservaV1) }, { $set: { estado: 'CANCELADA' } });
    try {
      const res = esperar(await enviar(V1, { clientId: String(r?.clientId), reservaId: reservaV1 }), 200);
      expect((res.body as ResenaBody).id).toBe(String(r?._id));
    } finally {
      await e.conn.collection('reservas').updateOne({ _id: new Types.ObjectId(reservaV1) }, { $set: { estado: 'ASISTIDA' } });
    }
  });

  it('Mis reservas marca tieneResena; Mis reseñas la lista', async () => {
    const reservas = esperar(await e.http().get('/api/reservas/mias').set(...(await auth(V1))), 200).body as {
      id: string;
      tieneResena: boolean;
    }[];
    expect(reservas.find((r) => r.id === reservaV1)?.tieneResena).toBe(true);
    expect(reservas.find((r) => r.id === reservaConfirmadaV1)?.tieneResena).toBe(false);

    const mias = esperar(await e.http().get('/api/resenas/mias').set(...(await auth(V1))), 200).body as ResenaBody[];
    expect(mias.map((m) => m.reservaId)).toEqual([reservaV1]);
  });

  it('el listado público solo muestra reseñas visibles y sin datos de moderación', async () => {
    const destino = id(e.semilla.destinos, 'puyango');
    const antes = esperar(await e.http().get(`/api/destinos/${destino}/resenas`), 200).body as { items: ResenaBody[]; total: number };
    expect(antes.total).toBe(2); // la sembrada de visitante2 + la de visitante1
    expect(antes.items.every((r) => r.ocultamiento === null)).toBe(true);

    await e.conn.collection('resenas').updateOne(
      { reservaId: new Types.ObjectId(reservaV2) },
      { $set: { visible: false, ocultamiento: { actorId: new Types.ObjectId(), fecha: new Date(), motivo: 'Prueba' } } },
    );
    const despues = esperar(await e.http().get(`/api/destinos/${destino}/resenas`), 200).body as { items: ResenaBody[]; total: number };
    expect(despues.total).toBe(1);

    // El autor sí ve la suya oculta, con el motivo
    const mias = esperar(await e.http().get('/api/resenas/mias').set(...(await auth(V2))), 200).body as ResenaBody[];
    const oculta = mias.find((m) => m.reservaId === reservaV2);
    expect(oculta?.visible).toBe(false);
    expect(oculta?.ocultamiento).toMatchObject({ motivo: 'Prueba' });
  });
});
