import { Types } from 'mongoose';
import { crearEntorno, EntornoPrueba, id } from './entorno-prueba';

const OP_A = 'operador.a@rutas.ec';
const OP_B = 'operador.b@rutas.ec';
const ADMIN = 'admin@rutas.ec';
const VISITANTE = 'visitante1@rutas.ec';

interface DestinoRes {
  id: string;
  estado: string;
  nombre: string;
  historial?: { de: string | null; a: string; actorId: string; fecha: string; motivo: string | null }[];
}

describe('Destinos: propiedad, roles y publicación', () => {
  let e: EntornoPrueba;
  let categoriaId: string;

  const bearer = async (email: string): Promise<[string, string]> => ['Authorization', `Bearer ${await e.token(email)}`];

  /** Crea un destino de operador A en BORRADOR y devuelve su id. */
  const crearBorradorA = async (nombre = 'Cascada de Manuel'): Promise<string> => {
    const res = await e
      .http()
      .post('/api/destinos')
      .set(...(await bearer(OP_A)))
      .send({
        nombre,
        descripcion: 'Cascada de varios saltos rodeada de bosque húmedo en las alturas de Zaruma.',
        canton: 'Zaruma',
        categoriaId,
        coordenadas: { lat: -3.66, lng: -79.58 },
      })
      .expect(201);
    return (res.body as DestinoRes).id;
  };

  const enCatalogo = async (destinoId: string): Promise<boolean> => {
    const res = await e.http().get('/api/destinos?limit=50').expect(200);
    return (res.body.items as DestinoRes[]).some((d) => d.id === destinoId);
  };

  beforeAll(async () => {
    e = await crearEntorno();
    categoriaId = id(e.semilla.categorias, 'naturaleza-y-bosque');
  });
  afterAll(async () => {
    await e?.cerrar();
  });

  // ─────────────── Prueba obligatoria 1: propiedad ───────────────
  describe('Propiedad (prueba obligatoria 1)', () => {
    it('operador B edita un destino de A → 403 NO_PROPIETARIO y el destino NO cambia', async () => {
      const destinoA = await crearBorradorA('Mirador de A');
      const antes = await e.conn.collection('destinos').findOne({ _id: new Types.ObjectId(destinoA) });

      const res = await e
        .http()
        .patch(`/api/destinos/${destinoA}`)
        .set(...(await bearer(OP_B)))
        .send({ nombre: 'Hackeado por B', descripcion: 'Descripción cambiada por otro operador, no debería guardarse.' })
        .expect(403);
      expect(res.body.codigo).toBe('NO_PROPIETARIO');

      const despues = await e.conn.collection('destinos').findOne({ _id: new Types.ObjectId(destinoA) });
      expect(despues).toEqual(antes); // documento idéntico, incluido updatedAt
    });

    it('operador B tampoco puede enviar a revisión el destino de A (403) y su estado no cambia', async () => {
      const destinoA = await crearBorradorA('Sendero de A');
      await e
        .http()
        .post(`/api/destinos/${destinoA}/enviar-revision`)
        .set(...(await bearer(OP_B)))
        .expect(403);
      const d = await e.conn.collection('destinos').findOne({ _id: new Types.ObjectId(destinoA) });
      expect(d?.estado).toBe('BORRADOR');
    });

    it('operador B no ve el borrador de A en el detalle (404) ni en su lista', async () => {
      const destinoA = await crearBorradorA('Borrador privado de A');
      await e
        .http()
        .get(`/api/destinos/${destinoA}`)
        .set(...(await bearer(OP_B)))
        .expect(404);
      const lista = await e
        .http()
        .get('/api/operador/destinos?limit=50')
        .set(...(await bearer(OP_B)))
        .expect(200);
      expect((lista.body.items as DestinoRes[]).map((d) => d.id)).not.toContain(destinoA);
    });

    it('el operadorId del cuerpo se ignora: no se puede crear un destino a nombre de otro', async () => {
      const res = await e
        .http()
        .post('/api/destinos')
        .set(...(await bearer(OP_B)))
        .send({
          operadorId: id(e.semilla.usuarios, 'opA'),
          nombre: 'Intento de suplantación',
          descripcion: 'Este cuerpo trae un operadorId ajeno, que no está permitido.',
          canton: 'Pasaje',
          categoriaId,
          coordenadas: { lat: -3.33, lng: -79.81 },
        })
        .expect(422); // forbidNonWhitelisted: operadorId no es un campo aceptado
      expect(res.body.codigo).toBe('VALIDACION');
    });
  });

  // ─────────────── Roles ───────────────
  describe('Roles', () => {
    it('sin token no se puede crear (401); un visitante tampoco (403 ROL_INSUFICIENTE)', async () => {
      await e.http().post('/api/destinos').send({}).expect(401);
      const res = await e
        .http()
        .post('/api/destinos')
        .set(...(await bearer(VISITANTE)))
        .send({})
        .expect(403);
      expect(res.body.codigo).toBe('ROL_INSUFICIENTE');
    });

    it('un operador no puede publicar, ni siquiera su propio destino (403)', async () => {
      const destinoA = await crearBorradorA('Autopublicación');
      await e
        .http()
        .post(`/api/destinos/${destinoA}/enviar-revision`)
        .set(...(await bearer(OP_A)))
        .expect(200);
      await e
        .http()
        .post(`/api/destinos/${destinoA}/publicar`)
        .set(...(await bearer(OP_A)))
        .expect(403);
    });

    it('la bandeja de admin rechaza a operadores (403)', async () => {
      await e
        .http()
        .get('/api/admin/destinos')
        .set(...(await bearer(OP_A)))
        .expect(403);
    });
  });

  // ─────────────── Validación ───────────────
  describe('Validación', () => {
    it('coordenadas fuera de El Oro (Guayaquil) → 422 con el campo señalado', async () => {
      const res = await e
        .http()
        .post('/api/destinos')
        .set(...(await bearer(OP_A)))
        .send({
          nombre: 'Malecón 2000',
          descripcion: 'Esto está en Guayaquil, fuera de la provincia de El Oro.',
          canton: 'Machala',
          categoriaId,
          coordenadas: { lat: -2.19, lng: -79.88 },
        })
        .expect(422);
      expect((res.body.detalles as { campo: string }[]).map((d) => d.campo)).toContain('coordenadas.lat');
    });

    it('la Isla Santa Clara (lng −80.44) sí es válida', async () => {
      await e
        .http()
        .post('/api/destinos')
        .set(...(await bearer(OP_A)))
        .send({
          nombre: 'Isla Santa Clara',
          descripcion: 'Refugio de vida silvestre con colonias de piqueros y fragatas.',
          canton: 'Machala',
          categoriaId,
          coordenadas: { lat: -3.17, lng: -80.44 },
        })
        .expect(201);
    });

    it('cantón que no es de El Oro → 422', async () => {
      await e
        .http()
        .post('/api/destinos')
        .set(...(await bearer(OP_A)))
        .send({
          nombre: 'Montañita',
          descripcion: 'Playa de Santa Elena, no pertenece a la provincia.',
          canton: 'Montañita',
          categoriaId,
          coordenadas: { lat: -3.3, lng: -79.9 },
        })
        .expect(422);
    });
  });

  // ─────────────── Publicación ───────────────
  describe('Flujo de publicación', () => {
    it('BORRADOR y EN_REVISION no aparecen en el catálogo; PUBLICADO sí; ARCHIVADO desaparece pero conserva historial', async () => {
      const d = await crearBorradorA('Ruta del cacao fino');
      expect(await enCatalogo(d)).toBe(false);
      await e.http().get(`/api/destinos/${d}`).expect(404); // anónimo no ve borradores

      await e
        .http()
        .post(`/api/destinos/${d}/enviar-revision`)
        .set(...(await bearer(OP_A)))
        .expect(200);
      expect(await enCatalogo(d)).toBe(false); // en revisión: fuera del catálogo

      const bandeja = await e
        .http()
        .get('/api/admin/destinos?estado=EN_REVISION&limit=50')
        .set(...(await bearer(ADMIN)))
        .expect(200);
      expect((bandeja.body.items as DestinoRes[]).map((x) => x.id)).toContain(d);

      await e
        .http()
        .post(`/api/destinos/${d}/publicar`)
        .set(...(await bearer(ADMIN)))
        .expect(200);
      expect(await enCatalogo(d)).toBe(true);
      const publico = await e.http().get(`/api/destinos/${d}`).expect(200);
      expect(publico.body).not.toHaveProperty('historial'); // el público no ve la auditoría

      await e
        .http()
        .post(`/api/destinos/${d}/archivar`)
        .set(...(await bearer(ADMIN)))
        .send({ motivo: 'Temporada cerrada' })
        .expect(200);
      expect(await enCatalogo(d)).toBe(false);

      const delDueno = await e
        .http()
        .get(`/api/destinos/${d}`)
        .set(...(await bearer(OP_A)))
        .expect(200);
      const historial = (delDueno.body as DestinoRes).historial ?? [];
      expect(historial.map((h) => h.a)).toEqual(['BORRADOR', 'EN_REVISION', 'PUBLICADO', 'ARCHIVADO']);
    });

    it('devolver a borrador exige motivo (422 MOTIVO_REQUERIDO) y registra actor, fecha y motivo', async () => {
      const d = await crearBorradorA('Ruta para devolver');
      await e
        .http()
        .post(`/api/destinos/${d}/enviar-revision`)
        .set(...(await bearer(OP_A)))
        .expect(200);

      const sinMotivo = await e
        .http()
        .post(`/api/destinos/${d}/devolver`)
        .set(...(await bearer(ADMIN)))
        .send({ motivo: '   ' })
        .expect(422);
      expect(sinMotivo.body.codigo).toBe('MOTIVO_REQUERIDO');

      const res = await e
        .http()
        .post(`/api/destinos/${d}/devolver`)
        .set(...(await bearer(ADMIN)))
        .send({ motivo: 'Faltan fotos del sendero' })
        .expect(200);
      const ultimo = ((res.body as DestinoRes).historial ?? []).at(-1);
      expect(res.body.estado).toBe('BORRADOR');
      expect(ultimo).toMatchObject({
        de: 'EN_REVISION',
        a: 'BORRADOR',
        actorId: id(e.semilla.usuarios, 'admin'),
        motivo: 'Faltan fotos del sendero',
      });
      expect(Date.now() - new Date(ultimo?.fecha ?? 0).getTime()).toBeLessThan(60000);
    });

    it('el operador solo edita en BORRADOR: en revisión → 409 DESTINO_NO_EDITABLE', async () => {
      const d = await crearBorradorA('Ruta bloqueada');
      await e
        .http()
        .patch(`/api/destinos/${d}`)
        .set(...(await bearer(OP_A)))
        .send({ nombre: 'Ruta bloqueada (editada)' })
        .expect(200);
      await e
        .http()
        .post(`/api/destinos/${d}/enviar-revision`)
        .set(...(await bearer(OP_A)))
        .expect(200);
      const res = await e
        .http()
        .patch(`/api/destinos/${d}`)
        .set(...(await bearer(OP_A)))
        .send({ nombre: 'Cambio tardío' })
        .expect(409);
      expect(res.body.codigo).toBe('DESTINO_NO_EDITABLE');
    });

    it('transición inválida (publicar un BORRADOR) → 409 TRANSICION_INVALIDA', async () => {
      const d = await crearBorradorA('Ruta sin revisar');
      const res = await e
        .http()
        .post(`/api/destinos/${d}/publicar`)
        .set(...(await bearer(ADMIN)))
        .expect(409);
      expect(res.body.codigo).toBe('TRANSICION_INVALIDA');
    });

    it('dos admins publicando a la vez: exactamente una transición, una entrada en el historial', async () => {
      const d = await crearBorradorA('Ruta disputada');
      await e
        .http()
        .post(`/api/destinos/${d}/enviar-revision`)
        .set(...(await bearer(OP_A)))
        .expect(200);
      const auth = await bearer(ADMIN);
      const respuestas = await Promise.all([
        e.http().post(`/api/destinos/${d}/publicar`).set(...auth),
        e.http().post(`/api/destinos/${d}/publicar`).set(...auth),
      ]);
      expect(respuestas.map((r) => r.status).sort()).toEqual([200, 409]);
      const doc = await e.conn.collection('destinos').findOne({ _id: new Types.ObjectId(d) });
      expect((doc?.historial as { a: string }[]).filter((h) => h.a === 'PUBLICADO')).toHaveLength(1);
    });
  });

  // ─────────────── Catálogo ───────────────
  describe('Catálogo', () => {
    it('la semilla expone solo los 5 destinos publicados, con filtros combinados y búsqueda sin tildes', async () => {
      const todos = await e.http().get('/api/destinos?limit=50').expect(200);
      const nombresSemilla = (todos.body.items as DestinoRes[]).map((d) => d.nombre);
      expect(nombresSemilla).toEqual(
        expect.arrayContaining([
          'Isla Jambelí',
          'Puerto Bolívar',
          'Centro histórico de Zaruma',
          'Bosque Petrificado de Puyango',
          'Reserva Buenaventura',
        ]),
      );
      expect(nombresSemilla).not.toContain('Mina El Sexmo'); // EN_REVISION
      expect(nombresSemilla).not.toContain('Museo Magner Turner'); // ARCHIVADO
      expect(nombresSemilla).not.toContain('Reserva Ecológica Arenillas'); // BORRADOR

      const filtrado = await e.http().get('/api/destinos?canton=Piñas&categoria=naturaleza-y-bosque').expect(200);
      expect((filtrado.body.items as DestinoRes[]).map((d) => d.nombre)).toEqual(['Reserva Buenaventura']);

      const busqueda = await e.http().get('/api/destinos?q=jambeli').expect(200);
      expect((busqueda.body.items as DestinoRes[]).map((d) => d.nombre)).toEqual(['Isla Jambelí']);
    });

    it('paginación: limit y hayMas', async () => {
      const res = await e.http().get('/api/destinos?limit=2&page=1').expect(200);
      expect(res.body.items).toHaveLength(2);
      expect(res.body.hayMas).toBe(true);
    });

    it('id mal formado → 404 sin detalles internos', async () => {
      const res = await e.http().get('/api/destinos/no-es-un-id').expect(404);
      expect(res.body.codigo).toBe('NO_ENCONTRADO');
    });
  });
});
