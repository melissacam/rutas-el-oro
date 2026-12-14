import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Types } from 'mongoose';
import { Publico, Roles, UsuarioActual, UsuarioToken } from '../auth/decoradores';
import { ParseObjectIdPipe } from '../common/object-id.pipe';
import { Pagina, PaginacionQuery } from '../common/paginacion';
import { ResenaVista } from './resena.vista';
import { AdminResenasQuery, CrearResenaDto, EditarResenaDto, OcultarResenaDto } from './resenas.dto';
import { ResenasService } from './resenas.service';

@ApiTags('Reseñas')
@ApiBearerAuth()
@Controller()
export class ResenasController {
  constructor(private readonly resenas: ResenasService) {}

  @Publico()
  @Get('destinos/:destinoId/resenas')
  deDestino(
    @Param('destinoId', ParseObjectIdPipe) destinoId: Types.ObjectId,
    @Query() q: PaginacionQuery,
  ): Promise<Pagina<ResenaVista>> {
    return this.resenas.deDestino(destinoId, q);
  }

  /** 201 si es nueva; 200 si el mismo borrador (clientId) ya se había sincronizado. */
  @Roles('VISITANTE')
  @Post('resenas')
  async crear(
    @Body() dto: CrearResenaDto,
    @UsuarioActual() u: UsuarioToken,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ResenaVista> {
    const r = await this.resenas.crear(dto, u);
    res.status(r.status);
    return r.resena;
  }

  @Roles('VISITANTE')
  @Get('resenas/mias')
  mias(@UsuarioActual() u: UsuarioToken): Promise<ResenaVista[]> {
    return this.resenas.mias(u);
  }

  @Roles('VISITANTE')
  @Patch('resenas/:resenaId')
  editar(
    @Param('resenaId', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: EditarResenaDto,
    @UsuarioActual() u: UsuarioToken,
  ): Promise<ResenaVista> {
    return this.resenas.editar(id, dto, u);
  }

  @ApiTags('Admin')
  @Roles('ADMIN')
  @HttpCode(200)
  @Post('resenas/:resenaId/ocultar')
  ocultar(
    @Param('resenaId', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: OcultarResenaDto,
    @UsuarioActual() u: UsuarioToken,
  ): Promise<ResenaVista> {
    return this.resenas.ocultar(id, dto.motivo, u);
  }

  @ApiTags('Admin')
  @Roles('ADMIN')
  @HttpCode(200)
  @Post('resenas/:resenaId/mostrar')
  mostrar(@Param('resenaId', ParseObjectIdPipe) id: Types.ObjectId, @UsuarioActual() u: UsuarioToken): Promise<ResenaVista> {
    return this.resenas.mostrar(id, u);
  }

  @ApiTags('Admin')
  @Roles('ADMIN')
  @Get('admin/resenas')
  paraModerar(@Query() q: AdminResenasQuery): Promise<Pagina<ResenaVista>> {
    return this.resenas.paraModerar(q);
  }
}
