import { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';
import { configurarApp } from '../src/configurar-app';
import { PASSWORD_DEMO } from '../src/seed/datos';
import { modelos, ResultadoSemilla, sembrar } from '../src/seed/seed';

export interface EntornoPrueba {
  app: INestApplication<App>;
  http: () => ReturnType<typeof request>;
  conn: Connection;
  semilla: ResultadoSemilla;
  token: (email: string) => Promise<string>;
  cerrar: () => Promise<void>;
}

/**
 * Levanta la API completa contra un replica set en memoria (necesario para las transacciones)
 * y carga la misma semilla de `npm run seed`.
 */
export async function crearEntorno(): Promise<EntornoPrueba> {
  const replset = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  process.env.MONGODB_URI = replset.getUri('rutas_el_oro_test');

  // Import dinámico: ConfigModule.forRoot() valida el entorno al cargarse AppModule,
  // así que debe cargarse DESPUÉS de fijar MONGODB_URI (Jest aísla el registro de módulos por archivo).
  const { AppModule } = await import('../src/app.module');
  const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = modulo.createNestApplication<INestApplication<App>>();
  configurarApp(app);
  await app.init();

  const conn = app.get<Connection>(getConnectionToken());
  const semilla = await sembrar(modelos(conn));

  const http = (): ReturnType<typeof request> => request(app.getHttpServer());
  const cache = new Map<string, string>();
  const token = async (email: string): Promise<string> => {
    const guardado = cache.get(email);
    if (guardado) return guardado;
    const res = await http().post('/api/auth/login').send({ email, password: PASSWORD_DEMO }).expect(200);
    const body = res.body as { accessToken: string };
    cache.set(email, body.accessToken);
    return body.accessToken;
  };

  return {
    app,
    http,
    conn,
    semilla,
    token,
    cerrar: async () => {
      await app.close();
      await replset.stop();
    },
  };
}

export function id(semilla: Record<string, { toString(): string }>, clave: string): string {
  const v = semilla[clave];
  if (!v) throw new Error(`No existe "${clave}" en la semilla`);
  return v.toString();
}
