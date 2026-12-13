import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

const recortar = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const email = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

/** Registro público: no acepta `rol` (forbidNonWhitelisted → 422). Siempre crea VISITANTE. */
export class RegistroDto {
  @Transform(recortar)
  @IsString()
  @MinLength(2, { message: 'El nombre debe tener al menos 2 caracteres.' })
  @MaxLength(80)
  nombre!: string;

  @Transform(email)
  @IsEmail({}, { message: 'Ingresa un correo válido.' })
  email!: string;

  /** Máx. 72: límite práctico compartido con bcrypt; con argon2 evita hashes de cadenas enormes. */
  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres.' })
  @MaxLength(72)
  password!: string;
}

export class LoginDto {
  @Transform(email)
  @IsEmail({}, { message: 'Ingresa un correo válido.' })
  email!: string;

  @IsString()
  @MaxLength(72)
  password!: string;
}
