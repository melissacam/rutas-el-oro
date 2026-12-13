import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Types } from 'mongoose';
import { Publico, Roles, UsuarioActual, UsuarioOpcional, UsuarioToken } from '../auth/decoradores';
import { ParseObjectIdPipe } from '../common/object-id.pipe';
import { Pagina } from '../common/paginacion';
import { DestinoVista } from './destino.vista';
import {
  ActualizarDestinoDto,
  AdminDestinosQuery,
  CatalogoQuery,
  CrearDestinoDto,
  MotivoDto,
  OperadorDestinosQuery,
} from './destinos.dto';
import { DestinosService } from './destinos.service';

@ApiTags('Catálogo')
@ApiBearerAuth()
@Controller()
export class DestinosController {
  constructor(private readonly destinos: DestinosService) {}

  @Publico()
  @Get('destinos')
  catalogo(@Query() q: CatalogoQuery): Promise<Pagina<DestinoVista>> {
    return this.destinos.catalogo(q);
  }

  @Publico()
  @Get('destinos/:destinoId')
  detalle(
    @Param('destinoId', ParseObjectIdPipe) id: Types.ObjectId,
    @UsuarioOpcional() usuario?: UsuarioToken,
  ): Promise<DestinoVista> {
    return this.destinos.detalle(id, usuario);
  }

  @ApiTags('Operador')
  @Roles('OPERADOR')
  @Post('destinos')
  crear(@Body() dto: CrearDestinoDto, @UsuarioActual() u: UsuarioToken): Promise<DestinoVista> {
    return this.destinos.crear(dto, u);
  }

  @ApiTags('Operador')
  @Roles('OPERADOR')
  @Patch('destinos/:destinoId')
  actualizar(
    @Param('destinoId', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: ActualizarDestinoDto,
    @UsuarioActual() u: UsuarioToken,
  ): Promise<DestinoVista> {
    return this.destinos.actualizar(id, dto, u);
  }

  @ApiTags('Operador')
  @Roles('OPERADOR')
  @HttpCode(200)
  @Post('destinos/:destinoId/enviar-revision')
  enviarARevision(
    @Param('destinoId', ParseObjectIdPipe) id: Types.ObjectId,
    @UsuarioActual() u: UsuarioToken,
  ): Promise<DestinoVista> {
    return this.destinos.enviarARevision(id, u);
  }

  @ApiTags('Admin')
  @Roles('ADMIN')
  @HttpCode(200)
  @Post('destinos/:destinoId/publicar')
  publicar(@Param('destinoId', ParseObjectIdPipe) id: Types.ObjectId, @UsuarioActual() u: UsuarioToken): Promise<DestinoVista> {
    return this.destinos.publicar(id, u);
  }

  @ApiTags('Admin')
  @Roles('ADMIN')
  @HttpCode(200)
  @Post('destinos/:destinoId/devolver')
  devolver(
    @Param('destinoId', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: MotivoDto,
    @UsuarioActual() u: UsuarioToken,
  ): Promise<DestinoVista> {
    return this.destinos.devolverABorrador(id, u, dto.motivo);
  }

  @ApiTags('Admin')
  @Roles('ADMIN')
  @HttpCode(200)
  @Post('destinos/:destinoId/archivar')
  archivar(
    @Param('destinoId', ParseObjectIdPipe) id: Types.ObjectId,
    @Body() dto: MotivoDto,
    @UsuarioActual() u: UsuarioToken,
  ): Promise<DestinoVista> {
    return this.destinos.archivar(id, u, dto.motivo);
  }

  @ApiTags('Operador')
  @Roles('OPERADOR')
  @Get('operador/destinos')
  misDestinos(@Query() q: OperadorDestinosQuery, @UsuarioActual() u: UsuarioToken): Promise<Pagina<DestinoVista>> {
    return this.destinos.listarDelOperador(u, q);
  }

  @ApiTags('Admin')
  @Roles('ADMIN')
  @Get('admin/destinos')
  bandejaAdmin(@Query() q: AdminDestinosQuery): Promise<Pagina<DestinoVista>> {
    return this.destinos.listarAdmin(q);
  }
}
