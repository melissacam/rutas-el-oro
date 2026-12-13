import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import { FiltroErrores } from './common/filtro-errores';
import { crearPipeValidacion } from './common/validacion';
import type { Entorno } from './config/entorno';

export const PREFIJO_API = 'api';

/** Configuración HTTP compartida por main.ts y las pruebas e2e. */
export function configurarApp(app: INestApplication): void {
  const config = app.get<ConfigService<Entorno, true>>(ConfigService);
  const origenes = config.get('CORS_ORIGINS', { infer: true });

  app.setGlobalPrefix(PREFIJO_API);
  app.use(helmet());
  app.enableCors({
    // Lista blanca explícita: sin comodín "*".
    origin: (origen: string | undefined, cb: (err: Error | null, permitir?: boolean) => void) => {
      // Sin Origin = app nativa, curl o Supertest: CORS no aplica (la autorización la hace el JWT).
      cb(null, !origen || origenes.includes(origen));
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key'],
    exposedHeaders: ['Idempotent-Replayed'],
    maxAge: 600,
  });
  app.useGlobalPipes(crearPipeValidacion());
  app.useGlobalFilters(new FiltroErrores());
}
