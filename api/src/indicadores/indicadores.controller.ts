import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decoradores';
import { IndicadoresQuery } from './indicadores.dto';
import { Indicadores, IndicadoresService } from './indicadores.service';

@ApiTags('Indicadores')
@ApiBearerAuth()
@Controller('admin/indicadores')
export class IndicadoresController {
  constructor(private readonly indicadores: IndicadoresService) {}

  @Roles('ADMIN')
  @Get()
  calcular(@Query() q: IndicadoresQuery): Promise<Indicadores> {
    return this.indicadores.calcular(q);
  }
}
