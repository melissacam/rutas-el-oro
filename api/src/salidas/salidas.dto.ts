import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsInt, IsOptional, Max, Min } from 'class-validator';

export class CrearSalidaDto {
  @Type(() => Date)
  @IsDate({ message: 'fechaInicio debe ser una fecha ISO 8601.' })
  fechaInicio!: Date;

  @Type(() => Date)
  @IsDate({ message: 'cierreReservas debe ser una fecha ISO 8601.' })
  cierreReservas!: Date;

  @IsInt()
  @Min(1)
  @Max(200)
  capacidad!: number;
}

export class ActualizarSalidaDto extends PartialType(CrearSalidaDto) {}

export class SalidasOperadorQuery {
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  desde?: Date;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  hasta?: Date;
}
