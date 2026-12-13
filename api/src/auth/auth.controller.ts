import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import { LoginDto, RegistroDto } from './auth.dto';
import { AuthService, Sesion, UsuarioPublico } from './auth.service';
import { Publico, UsuarioActual, UsuarioToken } from './decoradores';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Publico()
  @Post('registro')
  registrar(@Body() dto: RegistroDto): Promise<Sesion> {
    return this.auth.registrar(dto);
  }

  /** Límite por IP (LOGIN_RATE_LIMIT intentos cada LOGIN_RATE_TTL_MS) contra fuerza bruta. */
  @Publico()
  @UseGuards(ThrottlerGuard)
  @HttpCode(200)
  @Post('login')
  login(@Body() dto: LoginDto): Promise<Sesion> {
    return this.auth.login(dto);
  }

  @ApiBearerAuth()
  @Get('yo')
  yo(@UsuarioActual() usuario: UsuarioToken): Promise<UsuarioPublico> {
    return this.auth.yo(usuario.id);
  }
}
