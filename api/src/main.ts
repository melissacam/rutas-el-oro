import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import type { Entorno } from './config/entorno';
import { configurarApp, PREFIJO_API } from './configurar-app';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  configurarApp(app);

  const swagger = new DocumentBuilder()
    .setTitle('Rutas de El Oro — API')
    .setDescription('Contrato de referencia: docs/openapi.yaml')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup(`${PREFIJO_API}/docs`, app, () => SwaggerModule.createDocument(app, swagger));

  const config = app.get<ConfigService<Entorno, true>>(ConfigService);
  const puerto = config.get('PORT', { infer: true });
  await app.listen(puerto);
  Logger.log(`API en http://localhost:${puerto}/${PREFIJO_API} · Swagger en /${PREFIJO_API}/docs`, 'Arranque');
}

void bootstrap();
