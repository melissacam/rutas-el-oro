import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Types } from 'mongoose';
import { Publico, Roles, UsuarioActual, UsuarioOpcional, UsuarioToken } from '../auth/decoradores';
import { ParseObjectIdPipe } from '../common/object-id.pipe';
import { SalidaVista } from './salida.schema';
import { ActualizarSalidaDto, CrearSalidaDto, SalidasOperadorQuery } from './salidas.dto';
import { ReservaDeSalidaVista, SalidasService } from './salidas.service';

@ApiTags('Salidas')
@ApiBearerAuth()
@Controller()
export class SalidasController {
  constructor(private readonly salidas: SalidasService) {}

  @Publico()
  @Get('destinos/:destinoId/salidas')
  deDestino(
    @Param('destinoId', ParseObjectIdPipe) destinoId: Types.ObjectId,
    @UsuarioOpcional() usuario?: UsuarioToken,
  ): Promise<SalidaVista[]> {
    return this.salidas.deDestino(destinoId, usuario);
  }

  @Roles('OPERADOR')
  @Post('destinos/:destinoId/salidas')
  crear(
    @Param('destinoId', ParseObjectIdPipe) destinoId: Types.ObjectId,
    @Body() dto: CrearSalidaDto,
    @UsuarioActual() u: UsuarioToken,
  ): Promise<SalidaVista> {
    return this.salidas.crear(destinoId, dto, u);
  }

  @Publico()
  @Get('salidas/:salidaId')
  detalle(
    @Param('salidaId', ParseObjectIdPipe) id: Types.ObjectId,
    @UsuarioOpcional() usuario?: UsuarioToken,
  ): Promise<SalidaVista> {
    return this.salidas.detalle(id, usuario);
  }

  @Roles('OPERADOR')
  @Patch('salidas/:salidaId')
  actualizar(
    @Param('salidaId', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: ActualizarSalidaDto,
    @UsuarioActual() u: UsuarioToken,
  ): Promise<SalidaVista> {
    return this.salidas.actualizar(id, dto, u);
  }

  @Roles('OPERADOR')
  @HttpCode(200)
  @Post('salidas/:salidaId/cancelar')
  cancelar(@Param('salidaId', ParseObjectIdPipe) id: Types.ObjectId, @UsuarioActual() u: UsuarioToken): Promise<SalidaVista> {
    return this.salidas.cancelar(id, u);
  }

  @Roles('OPERADOR')
  @Get('salidas/:salidaId/reservas')
  reservas(
    @Param('salidaId', ParseObjectIdPipe) id: Types.ObjectId,
    @UsuarioActual() u: UsuarioToken,
  ): Promise<ReservaDeSalidaVista[]> {
    return this.salidas.reservasDeSalida(id, u);
  }

  @ApiTags('Operador')
  @Roles('OPERADOR')
  @Get('operador/salidas')
  delOperador(@Query() q: SalidasOperadorQuery, @UsuarioActual() u: UsuarioToken): Promise<SalidaVista[]> {
    return this.salidas.delOperador(u, q);
  }
}
