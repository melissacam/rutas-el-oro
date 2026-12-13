import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import * as argon2 from 'argon2';
import { Model, Types } from 'mongoose';
import type { Rol } from '../common/dominio';
import { ErrorApi, esClaveDuplicada } from '../common/errores';
import { Usuario, UsuarioDoc } from '../usuarios/usuario.schema';
import { LoginDto, RegistroDto } from './auth.dto';

export interface UsuarioPublico {
  id: string;
  nombre: string;
  email: string;
  rol: Rol;
}

export interface Sesion {
  accessToken: string;
  expiraEn: number;
  usuario: UsuarioPublico;
}

export const OPCIONES_ARGON2: argon2.Options = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, OPCIONES_ARGON2);
}

@Injectable()
export class AuthService {
  /** Hash de relleno para que "usuario inexistente" tarde lo mismo que "contraseña incorrecta". */
  private readonly hashRelleno: Promise<string> = hashPassword('relleno-para-tiempo-constante');

  constructor(
    @InjectModel(Usuario.name) private readonly usuarios: Model<Usuario>,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async registrar(dto: RegistroDto): Promise<Sesion> {
    try {
      const usuario = await this.usuarios.create({
        nombre: dto.nombre,
        email: dto.email,
        passwordHash: await hashPassword(dto.password),
        rol: 'VISITANTE',
      });
      return this.crearSesion(usuario);
    } catch (err) {
      if (esClaveDuplicada(err)) {
        throw ErrorApi.conflicto('EMAIL_EN_USO', 'Ya existe una cuenta con ese correo.');
      }
      throw err;
    }
  }

  async login(dto: LoginDto): Promise<Sesion> {
    const usuario = await this.usuarios.findOne({ email: dto.email }).select('+passwordHash').exec();
    const hash = usuario?.passwordHash ?? (await this.hashRelleno);
    const valida = await argon2.verify(hash, dto.password);
    if (!usuario || !valida) {
      throw new ErrorApi(HttpStatus.UNAUTHORIZED, 'CREDENCIALES_INVALIDAS', 'Correo o contraseña incorrectos.');
    }
    return this.crearSesion(usuario);
  }

  async yo(id: string): Promise<UsuarioPublico> {
    const usuario = await this.usuarios.findById(new Types.ObjectId(id)).exec();
    if (!usuario) {
      throw new ErrorApi(HttpStatus.UNAUTHORIZED, 'NO_AUTENTICADO', 'Tu sesión ya no es válida. Vuelve a iniciar sesión.');
    }
    return this.aPublico(usuario);
  }

  private async crearSesion(usuario: UsuarioDoc): Promise<Sesion> {
    const accessToken = await this.jwt.signAsync({ sub: usuario.id, rol: usuario.rol, nombre: usuario.nombre });
    return {
      accessToken,
      expiraEn: this.config.getOrThrow<number>('JWT_EXPIRES_IN_SEGUNDOS'),
      usuario: this.aPublico(usuario),
    };
  }

  private aPublico(u: UsuarioDoc): UsuarioPublico {
    return { id: u.id, nombre: u.nombre, email: u.email, rol: u.rol };
  }
}
