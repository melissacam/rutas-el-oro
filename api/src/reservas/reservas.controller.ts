import { Body, Controller, Get, Headers, HttpCode, HttpException, Param, Post, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Types } from 'mongoose';
import { Roles, UsuarioActual, UsuarioToken } from '../auth/decoradores';
import { ParseObjectIdPipe } from '../common/object-id.pipe';
import { ReservaVista } from './reserva.vista';
import { CrearReservaDto } from './reservas.dto';
import { ReservasService } from './reservas.service';

@ApiTags('Reservas')
@ApiBearerAuth()
@Controller('reservas')
export class ReservasController {
  constructor(private readonly reservas: ReservasService) {}

  /**
   * Responde exactamente el status y cuerpo que devuelve el servicio, también en repeticiones
   * (marcadas con `Idempotent-Replayed: true`). Un 409 almacenado se vuelve a lanzar tal cual.
   */
  @ApiHeader({ name: 'Idempotency-Key', required: true, description: 'UUID generado por la app para este intento' })
  @Roles('VISITANTE')
  @Post()
  async crear(
    @Body() dto: CrearReservaDto,
    @Headers('idempotency-key') key: string | undefined,
    @UsuarioActual() u: UsuarioToken,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ReservaVista> {
    const r = await this.reservas.crear(dto, key, u);
    res.setHeader('Idempotent-Replayed', String(r.repetida));
    if (r.status >= 400) throw new HttpException(r.cuerpo, r.status);
    res.status(r.status);
    return r.cuerpo as ReservaVista;
  }

  @Roles('VISITANTE')
  @Get('mias')
  mias(@UsuarioActual() u: UsuarioToken): Promise<ReservaVista[]> {
    return this.reservas.mias(u);
  }

  @Roles('VISITANTE')
  @HttpCode(200)
  @Post(':reservaId/cancelar')
  cancelar(@Param('reservaId', ParseObjectIdPipe) id: Types.ObjectId, @UsuarioActual() u: UsuarioToken): Promise<ReservaVista> {
    return this.reservas.cancelar(id, u);
  }

  @Roles('OPERADOR')
  @HttpCode(200)
  @Post(':reservaId/asistencia')
  asistencia(@Param('reservaId', ParseObjectIdPipe) id: Types.ObjectId, @UsuarioActual() u: UsuarioToken): Promise<ReservaVista> {
    return this.reservas.marcarAsistencia(id, u);
  }
}
