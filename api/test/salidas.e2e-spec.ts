import { randomUUID } from 'node:crypto';
import { Types } from 'mongoose';
import { crearEntorno, EntornoPrueba, id } from './entorno-prueba';

const OP_A = 'operador.a@rutas.ec';
const OP_B = 'operador.b@rutas.ec';
const V1 = 'visitante1@rutas.ec';
const DIA = 24 * 3600 * 1000;

interface SalidaRes {
  id: string;
  capacidad: number;
  cuposDisponibles: number;
  estado: string;
  fechaInicio: string;
}

const fechas = (inicioDias: number, cierreDias: number): { fechaInicio: string; cierreReservas: string } => ({
  fechaInicio: new Date(Date.now() + inicioDias * DIA).toISOString(),
  cierreReservas: new Date(Date.now() + cierreDias * DIA).toISOString(),
});

describe('Salidas: propiedad, fechas y restricciones con reservas activas', () => {
  let e: EntornoPrueba;
  const auth = async (email: string): Promise<[string, string]> => ['Authorization', `Bearer ${await e.token(email)}`];

  const crear = async (destino: string, email: string, body: object) =>
    e
      .http()
      .post(`/api/destinos/${id(e.semilla.destinos, destino)}/salidas`)
      .set(...(await auth(email)))
      .send(body);

  const salidaDoc = (salidaId: string) => e.conn.collection('salidas').findOne({ _id: new Types.ObjectId(salidaId) });

  beforeAll(async () => {
    e = await crearEntorno();
  });
  afterAll(async () => {
    await e?.cerrar();
  });

  describe('Crear', () => {
    it('el operador programa salidas en su destino PUBLICADO (D7) con cuposDisponibles = capacidad', async () => {
      const res = await crear('jambeli', OP_A, { ...fechas(8, 7), capacidad: 9 });
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ capacidad: 9, cuposDisponibles: 9, estado: 'PROGRAMADA', abiertaAReservas: true });
    });

    it('también en un destino EN_REVISION', async () => {
      await crear('el-sexmo', OP_A, { ...fechas(8, 7), capacidad: 5 }).then((r) => expect(r.status).toBe(201));
    });

    it('operador B no programa en un destino de A (403)', async () => {
      const res = await crear('jambeli', OP_B, { ...fechas(8, 7), capacidad: 5 });
      expect(res.status).toBe(403);
      expect(res.body.codigo).toBe('NO_PROPIETARIO');
    });

    it('destino ARCHIVADO → 409', async () => {
      const res = await crear('magner-turner', OP_B, { ...fechas(8, 7), capacidad: 5 });
      expect(res.status).toBe(409);
    });

    it('cierre de reservas igual o posterior al inicio, o fechas pasadas → 422 con el campo', async () => {
      const malCierre = await crear('jambeli', OP_A, { ...fechas(8, 8), capacidad: 5 });
      expect(malCierre.status).toBe(422);
      expect((malCierre.body.detalles as { campo: string }[]).map((d) => d.campo)).toContain('cierreReservas');
      const pasada = await crear('jambeli', OP_A, { ...fechas(-1, -2), capacidad: 5 });
      expect(pasada.status).toBe(422);
    });
  });

  describe('Editar (RF04: con reservas activas no cambian fecha ni capacidad)', () => {
    it('sin reservas: cambia la capacidad y los cupos libres se igualan', async () => {
      const s = (await crear('jambeli', OP_A, { ...fechas(8, 7), capacidad: 5 })).body as SalidaRes;
      const res = await e
        .http()
        .patch(`/api/salidas/${s.id}`)
        .set(...(await auth(OP_A)))
        .send({ capacidad: 12 })
        .expect(200);
      expect(res.body).toMatchObject({ capacidad: 12, cuposDisponibles: 12 });
    });

    it('con reservas activas: cambiar capacidad o fecha → 409 SALIDA_CON_RESERVAS y la salida no cambia', async () => {
      const salida = id(e.semilla.salidas, 'jambeli-quincena');
      await e
        .http()
        .post('/api/reservas')
        .set(...(await auth(V1)))
        .set('Idempotency-Key', randomUUID())
        .send({ salidaId: salida, cupos: 2 })
        .expect(201);
      const antes = await salidaDoc(salida);

      const cap = await e
        .http()
        .patch(`/api/salidas/${salida}`)
        .set(...(await auth(OP_A)))
        .send({ capacidad: 30 })
        .expect(409);
      expect(cap.body.codigo).toBe('SALIDA_CON_RESERVAS');
      await e
        .http()
        .patch(`/api/salidas/${salida}`)
        .set(...(await auth(OP_A)))
        .send(fechas(16, 15))
        .expect(409);
      expect(await salidaDoc(salida)).toEqual(antes);
    });

    it('operador B no edita una salida de A (403) y no cambia', async () => {
      const salida = id(e.semilla.salidas, 'puerto-bolivar-tarde');
      const antes = await salidaDoc(salida);
      await e
        .http()
        .patch(`/api/salidas/${salida}`)
        .set(...(await auth(OP_B)))
        .send({ capacidad: 1 })
        .expect(403);
      expect(await salidaDoc(salida)).toEqual(antes);
    });

    it('carrera entre editar capacidad y reservar: el aforo queda coherente (cupos = capacidad − reservados)', async () => {
      for (let i = 0; i < 5; i++) {
        const s = (await crear('jambeli', OP_A, { ...fechas(9, 8), capacidad: 4 })).body as SalidaRes;
        await e.token(V1);
        await e.token(OP_A);
        const [reserva, edicion] = await Promise.all([
          e
            .http()
            .post('/api/reservas')
            .set(...(await auth(V1)))
            .set('Idempotency-Key', randomUUID())
            .send({ salidaId: s.id, cupos: 3 }),
          e
            .http()
            .patch(`/api/salidas/${s.id}`)
            .set(...(await auth(OP_A)))
            .send({ capacidad: 2 }),
        ]);
        expect([200, 409]).toContain(edicion.status);
        expect([201, 409]).toContain(reserva.status);
        expect(reserva.status === 201 && edicion.status === 200).toBe(false); // nunca ambos

        const doc = await salidaDoc(s.id);
        const reservados = await e.conn
          .collection('reservas')
          .aggregate<{ total: number }>([
            { $match: { salidaId: new Types.ObjectId(s.id), estado: { $in: ['CONFIRMADA', 'ASISTIDA'] } } },
            { $group: { _id: null, total: { $sum: '$cupos' } } },
          ])
          .toArray();
        expect(Number(doc?.cuposDisponibles)).toBe(Number(doc?.capacidad) - (reservados[0]?.total ?? 0));
        expect(Number(doc?.cuposDisponibles)).toBeGreaterThanOrEqual(0);
      }
    });
  });

  describe('Cancelar salida y consulta pública', () => {
    it('sin reservas se cancela; después no admite reservas (409 SALIDA_NO_DISPONIBLE)', async () => {
      const s = (await crear('jambeli', OP_A, { ...fechas(8, 7), capacidad: 5 })).body as SalidaRes;
      const res = await e
        .http()
        .post(`/api/salidas/${s.id}/cancelar`)
        .set(...(await auth(OP_A)))
        .expect(200);
      expect(res.body.estado).toBe('CANCELADA');
      const intento = await e
        .http()
        .post('/api/reservas')
        .set(...(await auth(V1)))
        .set('Idempotency-Key', randomUUID())
        .send({ salidaId: s.id, cupos: 1 })
        .expect(409);
      expect(intento.body.codigo).toBe('SALIDA_NO_DISPONIBLE');
    });

    it('con reservas activas no se puede cancelar (409 SALIDA_CON_RESERVAS)', async () => {
      const res = await e
        .http()
        .post(`/api/salidas/${id(e.semilla.salidas, 'zaruma-proxima')}/cancelar`)
        .set(...(await auth(OP_A)))
        .expect(409);
      expect(res.body.codigo).toBe('SALIDA_CON_RESERVAS');
    });

    it('el público ve solo próximas salidas PROGRAMADA de destinos publicados; el dueño ve todas', async () => {
      const zaruma = id(e.semilla.destinos, 'zaruma');
      const publico = await e.http().get(`/api/destinos/${zaruma}/salidas`).expect(200);
      const ids = (publico.body as SalidaRes[]).map((s) => s.id);
      expect(ids).toContain(id(e.semilla.salidas, 'zaruma-proxima'));
      expect(ids).not.toContain(id(e.semilla.salidas, 'zaruma-en-curso')); // ya empezó

      const dueno = await e
        .http()
        .get(`/api/destinos/${zaruma}/salidas`)
        .set(...(await auth(OP_A)))
        .expect(200);
      expect((dueno.body as SalidaRes[]).map((s) => s.id)).toContain(id(e.semilla.salidas, 'zaruma-en-curso'));

      await e.http().get(`/api/destinos/${id(e.semilla.destinos, 'el-sexmo')}/salidas`).expect(404); // no publicado
    });
  });
});
