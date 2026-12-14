import { Transform } from 'class-transformer';
import { IsBoolean, IsInt, IsMongoId, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';
import { PaginacionQuery } from '../common/paginacion';

const recortar = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);

export class CrearResenaDto {
  @IsUUID('4', { message: 'clientId debe ser un UUID v4 generado por la app.' })
  clientId!: string;

  @IsMongoId({ message: 'reservaId no es válido.' })
  reservaId!: string;

  @IsInt({ message: 'Elige de 1 a 5 pepitas.' })
  @Min(1, { message: 'Elige de 1 a 5 pepitas.' })
  @Max(5, { message: 'Elige de 1 a 5 pepitas.' })
  calificacion!: number;

  @Transform(recortar)
  @IsString({ message: 'Escribe tu reseña.' })
  @MinLength(10, { message: 'Cuéntanos un poco más: al menos 10 caracteres.' })
  @MaxLength(1000, { message: 'La reseña admite hasta 1000 caracteres.' })
  texto!: string;
}

export class EditarResenaDto {
  @IsOptional()
  @IsInt({ message: 'Elige de 1 a 5 pepitas.' })
  @Min(1, { message: 'Elige de 1 a 5 pepitas.' })
  @Max(5, { message: 'Elige de 1 a 5 pepitas.' })
  calificacion?: number;

  @IsOptional()
  @Transform(recortar)
  @IsString({ message: 'Escribe tu reseña.' })
  @MinLength(10, { message: 'Cuéntanos un poco más: al menos 10 caracteres.' })
  @MaxLength(1000, { message: 'La reseña admite hasta 1000 caracteres.' })
  texto?: string;
}

/** El mínimo de 5 caracteres lo valida el servicio para responder MOTIVO_REQUERIDO (igual que "devolver"). */
export class OcultarResenaDto {
  @IsOptional()
  @Transform(recortar)
  @IsString()
  @MaxLength(500, { message: 'El motivo admite hasta 500 caracteres.' })
  motivo?: string;
}

export class AdminResenasQuery extends PaginacionQuery {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean({ message: 'visible debe ser true o false.' })
  visible?: boolean;
}
