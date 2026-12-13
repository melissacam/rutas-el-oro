import { crearEntorno, EntornoPrueba } from './entorno-prueba';

describe('Auth', () => {
  let e: EntornoPrueba;

  beforeAll(async () => {
    e = await crearEntorno();
  });
  afterAll(async () => {
    await e?.cerrar();
  });

  it('registra siempre como VISITANTE y devuelve un token usable', async () => {
    const res = await e
      .http()
      .post('/api/auth/registro')
      .send({ nombre: 'Ana Prueba', email: 'Ana.Prueba@Correo.ec', password: 'clave-segura-1' })
      .expect(201);
    expect(res.body.usuario).toMatchObject({ email: 'ana.prueba@correo.ec', rol: 'VISITANTE' });
    expect(res.body).not.toHaveProperty('usuario.passwordHash');

    const yo = await e.http().get('/api/auth/yo').set('Authorization', `Bearer ${res.body.accessToken}`).expect(200);
    expect(yo.body.rol).toBe('VISITANTE');
  });

  it('rechaza un intento de registrarse como ADMIN (422) y no crea la cuenta', async () => {
    const res = await e
      .http()
      .post('/api/auth/registro')
      .send({ nombre: 'Colado', email: 'colado@correo.ec', password: 'clave-segura-1', rol: 'ADMIN' })
      .expect(422);
    expect(res.body.codigo).toBe('VALIDACION');
    expect(await e.conn.collection('usuarios').countDocuments({ email: 'colado@correo.ec' })).toBe(0);
  });

  it('email repetido → 409 EMAIL_EN_USO', async () => {
    const res = await e
      .http()
      .post('/api/auth/registro')
      .send({ nombre: 'Otra', email: 'visitante1@rutas.ec', password: 'clave-segura-1' })
      .expect(409);
    expect(res.body.codigo).toBe('EMAIL_EN_USO');
  });

  it('guarda la contraseña como hash argon2id', async () => {
    const u = await e.conn.collection('usuarios').findOne({ email: 'visitante1@rutas.ec' });
    expect(String(u?.passwordHash)).toMatch(/^\$argon2id\$/);
  });

  it('login con contraseña incorrecta → 401 CREDENCIALES_INVALIDAS (mismo mensaje si el correo no existe)', async () => {
    const mala = await e.http().post('/api/auth/login').send({ email: 'visitante1@rutas.ec', password: 'incorrecta' }).expect(401);
    const inexistente = await e.http().post('/api/auth/login').send({ email: 'nadie@rutas.ec', password: 'incorrecta' }).expect(401);
    expect(mala.body.codigo).toBe('CREDENCIALES_INVALIDAS');
    expect(inexistente.body.mensaje).toBe(mala.body.mensaje);
  });

  it('ruta protegida sin token o con token alterado → 401', async () => {
    await e.http().get('/api/auth/yo').expect(401);
    const token = await e.token('visitante1@rutas.ec');
    const alterado = `${token.slice(0, -2)}xx`;
    const res = await e.http().get('/api/auth/yo').set('Authorization', `Bearer ${alterado}`).expect(401);
    expect(res.body.codigo).toBe('NO_AUTENTICADO');
  });
});
