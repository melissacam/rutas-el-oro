import { PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsMongoId,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { BBOX_EL_ORO, CANTONES, Canton, ESTADOS_DESTINO, EstadoDestino } from '../common/dominio';
import { PaginacionQuery } from '../common/paginacion';

const recortar = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);
const MSJ_BBOX = 'Debe estar dentro de la provincia de El Oro.';

export class CoordenadasDto {
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(BBOX_EL_ORO.latMin, { message: `Latitud: ${MSJ_BBOX}` })
  @Max(BBOX_EL_ORO.latMax, { message: `Latitud: ${MSJ_BBOX}` })
  lat!: number;

  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(BBOX_EL_ORO.lngMin, { message: `Longitud: ${MSJ_BBOX}` })
  @Max(BBOX_EL_ORO.lngMax, { message: `Longitud: ${MSJ_BBOX}` })
  lng!: number;
}

export class CrearDestinoDto {
  @Transform(recortar)
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  nombre!: string;

  @Transform(recortar)
  @IsString()
  @MinLength(20, { message: 'Cuenta un poco más: la descripción necesita al menos 20 caracteres.' })
  @MaxLength(4000)
  descripcion!: string;

  @IsIn(CANTONES, { message: 'Elige uno de los 14 cantones de El Oro.' })
  canton!: Canton;

  @IsMongoId()
  categoriaId!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsUrl({ protocols: ['https', 'http'], require_protocol: true }, { each: true })
  imagenes?: string[];

  @ValidateNested()
  @Type(() => CoordenadasDto)
  coordenadas!: CoordenadasDto;
}

export class ActualizarDestinoDto extends PartialType(CrearDestinoDto) {}

/** Motivo opcional en el DTO; los servicios exigen que no esté vacío donde la regla lo pide (devolver, ocultar). */
export class MotivoDto {
  @IsOptional()
  @Transform(recortar)
  @IsString()
  @MaxLength(500)
  motivo?: string;
}

export class CatalogoQuery extends PaginacionQuery {
  @IsOptional()
  @IsIn(CANTONES)
  canton?: Canton;

  /** slug de la categoría */
  @IsOptional()
  @IsString()
  @MaxLength(60)
  categoria?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;
}

export class OperadorDestinosQuery extends PaginacionQuery {
  @IsOptional()
  @IsIn(ESTADOS_DESTINO)
  estado?: EstadoDestino;
}

export class AdminDestinosQuery extends OperadorDestinosQuery {
  @IsOptional()
  @IsIn(CANTONES)
  canton?: Canton;
}
