import { randomUUID } from 'node:crypto';
import { Types } from 'mongoose';
import type { Response } from 'supertest';
import { PASSWORD_DEMO } from '../src/seed/datos';
import { crearEntorno, EntornoPrueba, id } from './entorno-prueba';

const OP_A = 'operador.a@rutas.ec';
const OP_B = 'operador.b@rutas.ec';
const V1 = 'visitante1@rutas.ec';
const V2 = 'visitante2@rutas.ec';
const DIA = 24 * 3600 * 1000;

/** Afirma el status y devuelve la respuesta (con el cuerpo en el mensaje si falla). */
function esperar(res: Response, status: number): Response {
  if (res.status !== status) {
    throw new Error(`Se esperaba ${status} y llegó ${res.status}: ${JSON.stringify(res.body)}`);
  }
  return res;
}

describe('Reservas: aforo, idempotencia, cancelación y asistencia', () => {
  let e: EntornoPrueba;

  const auth = async (email: string): Promise<[string, string]> => ['Authorization', `Bearer ${await e.token(email)}`];

  const reservar = async (email: string, salidaId: string, cupos: number, key: string = randomUUID()): Promise<Response> =>
    e
      .http()
      .post('/api/reservas')
      .set(...(await auth(email)))
      .set('Idempotency-Key', key)
      .send({ salidaId, cupos });

  const cupos = async (salidaId: string): Promise<number> => {
    const s = await e.conn.collection('salidas').findOne({ _id: new Types.ObjectId(salidaId) });
    return Number(s?.cuposDisponibles);
  };

  const reservasActivas = async (salidaId: string): Promise<number> =>
    e.conn
      .collection('reservas')
      .countDocuments({ salidaId: new Types.ObjectId(salidaId), estado: { $in: ['CONFIRMADA', 'ASISTIDA'] } });

  /** Nueva salida futura de Isla Jambelí (operador A, PUBLICADO). */
  const nuevaSalida = async (capacidad: number): Promise<string> => {
    const res = await e
      .http()
      .post(`/api/destinos/${id(e.semilla.destinos, 'jambeli')}/salidas`)
      .set(...(await auth(OP_A)))
      .send({
        fechaInicio: new Date(Date.now() + 20 * DIA).toISOString(),
        cierreReservas: new Date(Date.now() + 19 * DIA).toISOString(),
        capacidad,
      })
      .expect(201);
    return (res.body as { id: string }).id;
  };

  /** Registra un visitante nuevo y devuelve su correo (su token queda en caché vía login). */
  let contador = 0;
  const nuevoVisitante = async (): Promise<string> => {
    const email = `turista${++contador}@correo.ec`;
    await e.http().post('/api/auth/registro').send({ nombre: `Turista ${contador}`, email, password: PASSWORD_DEMO }).expect(201);
    return email;
  };

  beforeAll(async () => {
    e = await crearEntorno();
  });
  afterAll(async () => {
    await e?.cerrar();
  });

  // ─────────────── Prueba obligatoria 2 ───────────────
  describe('Último cupo (prueba obligatoria 2)', () => {
    it('dos POST /reservas simultáneos con claves distintas sobre 1 cupo → exactamente un 201 y un 409; cupos = 0', async () => {
      const salida = id(e.semilla.salidas, 'jambeli-ultimo-cupo');
      expect(await cupos(salida)).toBe(1);
      const otro = await nuevoVisitante();
      await e.token(otro);
      await e.token(V1);

      const [a, b] = await Promise.all([reservar(V1, salida, 1), reservar(otro, salida, 1)]);

      expect([a.status, b.status].sort()).toEqual([201, 409]);
      const perdedor = a.status === 409 ? a : b;
      expect(perdedor.body.codigo).toBe('SIN_CUPOS');
      expect(await cupos(salida)).toBe(0);
      expect(await reservasActivas(salida)).toBe(2); // la de visitante2 de la semilla + la ganadora
    });

    it('estrés: 10 peticiones simultáneas por 1 cupo sobre una salida de capacidad 3 → 3 × 201, 7 × 409, ningún 500', async () => {
      const salida = await nuevaSalida(3);
      await e.token(V1);
      const respuestas = await Promise.all(Array.from({ length: 10 }, () => reservar(V1, salida, 1)));
      const estados = respuestas.map((r) => r.status);

      expect(estados.filter((s) => s === 201)).toHaveLength(3);
      expect(estados.filter((s) => s === 409)).toHaveLength(7);
      expect(estados.some((s) => s >= 500)).toBe(false);
      expect(respuestas.filter((r) => r.status === 409).every((r) => r.body.codigo === 'SIN_CUPOS')).toBe(true);
      expect(await cupos(salida)).toBe(0);
      expect(await reservasActivas(salida)).toBe(3);
    });
  });

  // ─────────────── Prueba obligatoria 3 ───────────────
  describe('Cancelación repetida (prueba obligatoria 3)', () => {
    it('cancelar una reserva de 2 cupos dos veces libera exactamente 2', async () => {
      const salida = await nuevaSalida(5);
      const r = await reservar(V1, salida, 2).then((x) => esperar(x, 201));
      expect(await cupos(salida)).toBe(3);

      const primera = await e
        .http()
        .post(`/api/reservas/${r.body.id}/cancelar`)
        .set(...(await auth(V1)))
        .expect(200);
      expect(primera.body.estado).toBe('CANCELADA');
      expect(await cupos(salida)).toBe(5);

      const segunda = await e
        .http()
        .post(`/api/reservas/${r.body.id}/cancelar`)
        .set(...(await auth(V1)))
        .expect(409);
      expect(segunda.body.codigo).toBe('TRANSICION_INVALIDA');
      expect(await cupos(salida)).toBe(5); // no se liberaron otros 2
    });

    it('dos cancelaciones simultáneas: una 200 y una 409; los cupos se liberan una sola vez', async () => {
      const salida = await nuevaSalida(5);
      const r = await reservar(V1, salida, 2).then((x) => esperar(x, 201));
      const a = await auth(V1);
      const res = await Promise.all([
        e.http().post(`/api/reservas/${r.body.id}/cancelar`).set(...a),
        e.http().post(`/api/reservas/${r.body.id}/cancelar`).set(...a),
      ]);
      expect(res.map((x) => x.status).sort()).toEqual([200, 409]);
      expect(await cupos(salida)).toBe(5);
    });

    it('otro visitante no puede cancelar una reserva ajena (403) y nada cambia', async () => {
      const salida = await nuevaSalida(5);
      const r = await reservar(V1, salida, 2).then((x) => esperar(x, 201));
      const res = await e
        .http()
        .post(`/api/reservas/${r.body.id}/cancelar`)
        .set(...(await auth(V2)))
        .expect(403);
      expect(res.body.codigo).toBe('NO_PROPIETARIO');
      expect(await cupos(salida)).toBe(3);
    });

    it('después del cierre de reservas no se puede cancelar (409 RESERVAS_CERRADAS)', async () => {
      const reserva = id(e.semilla.reservas, 'zaruma-en-curso:v2:CONFIRMADA');
      const res = await e
        .http()
        .post(`/api/reservas/${reserva}/cancelar`)
        .set(...(await auth(V2)))
        .expect(409);
      expect(res.body.codigo).toBe('RESERVAS_CERRADAS');
    });
  });

  // ─────────────── Idempotencia ───────────────
  describe('Idempotencia (Idempotency-Key)', () => {
    it('misma clave y mismo cuerpo → exactamente la misma respuesta, 1 sola reserva y cupos descontados una vez', async () => {
      const salida = await nuevaSalida(6);
      const key = randomUUID();
      const r1 = await reservar(V1, salida, 2, key);
      const r2 = await reservar(V1, salida, 2, key);

      expect(r1.status).toBe(201);
      expect(r2.status).toBe(201);
      expect(r2.body).toEqual(r1.body);
      expect(r1.headers['idempotent-replayed']).toBe('false');
      expect(r2.headers['idempotent-replayed']).toBe('true');
      expect(await e.conn.collection('reservas').countDocuments({ idempotencyKey: key })).toBe(1);
      expect(await cupos(salida)).toBe(4);
    });

    it('misma clave con otro cuerpo → 422 IDEMPOTENCY_KEY_REUTILIZADA y no se crea nada', async () => {
      const salida = await nuevaSalida(6);
      const key = randomUUID();
      await reservar(V1, salida, 1, key).then((x) => esperar(x, 201));
      const res = await reservar(V1, salida, 3, key);
      expect(res.status).toBe(422);
      expect(res.body.codigo).toBe('IDEMPOTENCY_KEY_REUTILIZADA');
      expect(await cupos(salida)).toBe(5);
    });

    it('la misma clave enviada 5 veces a la vez → 1 sola reserva; las respuestas son el 201 original o 409 EN_PROCESO', async () => {
      const salida = await nuevaSalida(6);
      const key = randomUUID();
      await e.token(V1);
      const res = await Promise.all(Array.from({ length: 5 }, () => reservar(V1, salida, 1, key)));

      for (const r of res) {
        expect(r.status === 201 || (r.status === 409 && r.body.codigo === 'EN_PROCESO')).toBe(true);
      }
      const ids = new Set(res.filter((r) => r.status === 201).map((r) => r.body.id as string));
      expect(ids.size).toBe(1);
      expect(await e.conn.collection('reservas').countDocuments({ idempotencyKey: key })).toBe(1);
      expect(await cupos(salida)).toBe(5);
    });

    it('un 409 SIN_CUPOS queda registrado: repetir la clave devuelve el mismo 409 aunque luego se libere un cupo', async () => {
      const salida = await nuevaSalida(1);
      const ocupante = await reservar(V2, salida, 1).then((x) => esperar(x, 201));
      const key = randomUUID();
      const primero = await reservar(V1, salida, 1, key).then((x) => esperar(x, 409));

      await e
        .http()
        .post(`/api/reservas/${ocupante.body.id}/cancelar`)
        .set(...(await auth(V2)))
        .expect(200);
      expect(await cupos(salida)).toBe(1);

      const repetido = await reservar(V1, salida, 1, key).then((x) => esperar(x, 409));
      expect(repetido.body).toEqual(primero.body);
      expect(repetido.headers['idempotent-replayed']).toBe('true');

      await reservar(V1, salida, 1).then((x) => esperar(x, 201)); // con una clave nueva sí entra
    });

    it('la clave es por usuario: dos visitantes con el mismo UUID obtienen cada uno su reserva', async () => {
      const salida = await nuevaSalida(6);
      const key = randomUUID();
      await reservar(V1, salida, 1, key).then((x) => esperar(x, 201));
      await reservar(V2, salida, 1, key).then((x) => esperar(x, 201));
      expect(await cupos(salida)).toBe(4);
    });

    it('sin Idempotency-Key o con un valor que no es UUID → 400 IDEMPOTENCY_KEY_REQUERIDA', async () => {
      const salida = await nuevaSalida(6);
      const sinClave = await e
        .http()
        .post('/api/reservas')
        .set(...(await auth(V1)))
        .send({ salidaId: salida, cupos: 1 })
        .expect(400);
      expect(sinClave.body.codigo).toBe('IDEMPOTENCY_KEY_REQUERIDA');
      await reservar(V1, salida, 1, 'no-es-uuid').then((x) => esperar(x, 400));
      expect(await cupos(salida)).toBe(6);
    });
  });

  // ─────────────── Reglas de reserva ───────────────
  describe('Reglas de reserva', () => {
    it('salida con reservas cerradas → 409 RESERVAS_CERRADAS', async () => {
      const res = await reservar(V1, id(e.semilla.salidas, 'zaruma-en-curso'), 1).then((x) => esperar(x, 409));
      expect(res.body.codigo).toBe('RESERVAS_CERRADAS');
    });

    it('destino no publicado (EN_REVISION) → 409 SALIDA_NO_DISPONIBLE', async () => {
      const res = await reservar(V1, id(e.semilla.salidas, 'sexmo-en-revision'), 1).then((x) => esperar(x, 409));
      expect(res.body.codigo).toBe('SALIDA_NO_DISPONIBLE');
    });

    it('un operador no puede reservar (403 ROL_INSUFICIENTE)', async () => {
      const res = await reservar(OP_A, id(e.semilla.salidas, 'jambeli-quincena'), 1).then((x) => esperar(x, 403));
      expect(res.body.codigo).toBe('ROL_INSUFICIENTE');
    });

    it('cupos fuera de 1..10 → 422; salida inexistente → 404', async () => {
      const salida = id(e.semilla.salidas, 'jambeli-quincena');
      await reservar(V1, salida, 0).then((x) => esperar(x, 422));
      await reservar(V1, salida, 11).then((x) => esperar(x, 422));
      await reservar(V1, new Types.ObjectId().toString(), 1).then((x) => esperar(x, 404));
    });

    it('mis reservas: cada visitante ve solo las suyas, con salida y destino', async () => {
      const res = await e
        .http()
        .get('/api/reservas/mias')
        .set(...(await auth(V1)))
        .expect(200);
      const lista = res.body as { visitanteId: string; destino?: { nombre: string } }[];
      expect(lista.length).toBeGreaterThan(0);
      expect(lista.every((r) => r.visitanteId === id(e.semilla.usuarios, 'v1'))).toBe(true);
      expect(lista.map((r) => r.destino?.nombre)).toContain('Bosque Petrificado de Puyango');
    });
  });

  // ─────────────── Asistencia ───────────────
  describe('Asistencia', () => {
    const reservaEnCurso = (): string => id(e.semilla.reservas, 'zaruma-en-curso:v1:CONFIRMADA');

    it('operador B no marca asistencia en una salida de A (403) y un visitante tampoco (403)', async () => {
      await e
        .http()
        .post(`/api/reservas/${reservaEnCurso()}/asistencia`)
        .set(...(await auth(OP_B)))
        .expect(403);
      await e
        .http()
        .post(`/api/reservas/${reservaEnCurso()}/asistencia`)
        .set(...(await auth(V1)))
        .expect(403);
    });

    it('antes de fechaInicio → 409 SALIDA_NO_INICIADA', async () => {
      const futura = id(e.semilla.reservas, 'zaruma-proxima:v1:CONFIRMADA');
      const res = await e
        .http()
        .post(`/api/reservas/${futura}/asistencia`)
        .set(...(await auth(OP_A)))
        .expect(409);
      expect(res.body.codigo).toBe('SALIDA_NO_INICIADA');
    });

    it('el operador dueño marca ASISTIDA después del inicio; repetir → 409 y queda auditado una vez', async () => {
      const r = await e
        .http()
        .post(`/api/reservas/${reservaEnCurso()}/asistencia`)
        .set(...(await auth(OP_A)))
        .expect(200);
      expect(r.body.estado).toBe('ASISTIDA');
      await e
        .http()
        .post(`/api/reservas/${reservaEnCurso()}/asistencia`)
        .set(...(await auth(OP_A)))
        .expect(409);
      const auditorias = await e.conn
        .collection('auditoria')
        .countDocuments({ entidadId: new Types.ObjectId(reservaEnCurso()), accion: 'ASISTENCIA' });
      expect(auditorias).toBe(1);
    });

    it('no se marca asistencia sobre una reserva CANCELADA (409)', async () => {
      const cancelada = id(e.semilla.reservas, 'puyango-b:v1:CANCELADA');
      await e
        .http()
        .post(`/api/reservas/${cancelada}/asistencia`)
        .set(...(await auth(OP_B)))
        .expect(409);
    });

    it('la lista de reservas de una salida es solo para su operador', async () => {
      const salida = id(e.semilla.salidas, 'zaruma-en-curso');
      const res = await e
        .http()
        .get(`/api/salidas/${salida}/reservas`)
        .set(...(await auth(OP_A)))
        .expect(200);
      expect((res.body as { visitante: { nombre: string } }[]).map((r) => r.visitante.nombre)).toEqual(
        expect.arrayContaining(['Daniela Ramírez', 'Jorge Aguilar']),
      );
      await e
        .http()
        .get(`/api/salidas/${salida}/reservas`)
        .set(...(await auth(OP_B)))
        .expect(403);
    });
  });
});
