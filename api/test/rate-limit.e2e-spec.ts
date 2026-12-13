import { crearEntorno, EntornoPrueba } from './entorno-prueba';

describe('Límite de intentos en login', () => {
  let e: EntornoPrueba;

  beforeAll(async () => {
    process.env.LOGIN_RATE_LIMIT = '3'; // este archivo usa su propio registro de módulos: no afecta a los demás
    e = await crearEntorno();
  });
  afterAll(async () => {
    await e?.cerrar();
  });

  it('al 4.º intento en la ventana responde 429 DEMASIADAS_SOLICITUDES, aunque la contraseña sea correcta', async () => {
    const intento = () =>
      e.http().post('/api/auth/login').send({ email: 'visitante2@rutas.ec', password: 'incorrecta' });
    for (let i = 0; i < 3; i++) await intento().expect(401);

    const bloqueado = await e
      .http()
      .post('/api/auth/login')
      .send({ email: 'visitante2@rutas.ec', password: 'RutasElOro2026!' })
      .expect(429);
    expect(bloqueado.body.codigo).toBe('DEMASIADAS_SOLICITUDES');
  });

  it('el límite solo aplica al login: el catálogo sigue respondiendo', async () => {
    await e.http().get('/api/destinos').expect(200);
  });
});
