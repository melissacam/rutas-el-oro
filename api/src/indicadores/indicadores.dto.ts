import { IsIn, IsISO8601, IsOptional } from 'class-validator';
import { CANTONES, Canton } from '../common/dominio';

export class IndicadoresQuery {
  @IsOptional()
  @IsIn(CANTONES, { message: 'Elige uno de los 14 cantones de El Oro.' })
  canton?: Canton;

  @IsOptional()
  @IsISO8601({ strict: true }, { message: 'desde debe ser una fecha ISO 8601.' })
  desde?: string;

  @IsOptional()
  @IsISO8601({ strict: true }, { message: 'hasta debe ser una fecha ISO 8601.' })
  hasta?: string;
}
