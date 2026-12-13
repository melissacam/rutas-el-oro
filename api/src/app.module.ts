import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import { ThrottlerModule } from '@nestjs/throttler';
import * as os from 'node:os';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { GuardAcceso } from './auth/guard-acceso';
import { Categoria, CategoriaSchema } from './categorias/categoria.schema';
import { CategoriasController } from './categorias/categorias.controller';
import { Entorno, validarEntorno } from './config/entorno';
import { Destino, DestinoSchema } from './destinos/destino.schema';
import { DestinosController } from './destinos/destinos.controller';
import { DestinosService } from './destinos/destinos.service';
import { Usuario, UsuarioSchema } from './usuarios/usuario.schema';

type Config = ConfigService<Entorno, true>;

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validarEntorno,
      // En pruebas no se lee .env: así es imposible que un test toque la base de Atlas.
      ignoreEnvFile: process.env.NODE_ENV === 'test',
    }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: Config) => ({
        uri: config.get('MONGODB_URI', { infer: true }),
        // En desarrollo y pruebas Mongoose crea los índices declarados; en producción se crean con `npm run seed`.
        autoIndex: config.get('NODE_ENV', { infer: true }) !== 'production',
        // El driver 7 carga `os` con import() dinámico, que falla dentro de Jest (NODE-7832):
        // el handshake sale sin metadatos y el servidor rechaza la conexión. Pasarlo explícito es inocuo fuera de Jest.
        runtimeAdapters: { os },
      }),
    }),
    MongooseModule.forFeature([
      { name: Usuario.name, schema: UsuarioSchema },
      { name: Categoria.name, schema: CategoriaSchema },
      { name: Destino.name, schema: DestinoSchema },
    ]),
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: Config) => ({
        secret: config.get('JWT_SECRET', { infer: true }),
        signOptions: { expiresIn: config.get('JWT_EXPIRES_IN_SEGUNDOS', { infer: true }), algorithm: 'HS256' },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: Config) => [
        {
          name: 'login',
          limit: config.get('LOGIN_RATE_LIMIT', { infer: true }),
          ttl: config.get('LOGIN_RATE_TTL_MS', { infer: true }),
        },
      ],
    }),
  ],
  controllers: [AuthController, CategoriasController, DestinosController],
  providers: [AuthService, DestinosService, { provide: APP_GUARD, useClass: GuardAcceso }],
})
export class AppModule {}
