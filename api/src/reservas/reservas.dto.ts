import { IsInt, IsMongoId, Max, Min } from 'class-validator';

export class CrearReservaDto {
  @IsMongoId({ message: 'salidaId no es válido.' })
  salidaId!: string;

  @IsInt({ message: 'Indica cuántos cupos quieres reservar.' })
  @Min(1, { message: 'Reserva al menos 1 cupo.' })
  @Max(10, { message: 'Puedes reservar hasta 10 cupos por reserva.' })
  cupos!: number;
}
