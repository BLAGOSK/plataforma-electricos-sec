import { Body, Controller, Get, HttpCode, Post, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { origenSolicitud } from '../../common/request';
import { ZodPipe } from '../../common/zod.pipe';
import { PrismaService } from '../../prisma/prisma.service';
import { loginSchema, registroSchema, type LoginDto, type RegistroDto } from './auth.schemas';
import { AuthService, type ArchivoSubido } from './auth.service';
import { CookieSesion } from './cookie-sesion';
import { JwtGuard, PermitirNoAprobado } from './jwt.guard';
import { UsuarioActual, type UsuarioToken } from './usuario-actual.decorator';
import { CON_CERTIFICADO, usuarioDto } from './usuario.dto';

/** Límite de intentos por IP en los endpoints sensibles (por minuto). */
const LIMITE = { default: { limit: 10, ttl: 60_000 } };

@ApiTags('autenticación')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly prisma: PrismaService,
    private readonly cookie: CookieSesion,
  ) {}

  @Post('registro')
  @Throttle(LIMITE)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Crea una cuenta (queda pendiente de validación) e inicia sesión' })
  @UseInterceptors(FileInterceptor('certificado', { limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  async registro(
    @Body(new ZodPipe(registroSchema)) datos: RegistroDto,
    @UploadedFile() certificado: ArchivoSubido | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.cookie.responder(res, await this.auth.registrar(datos, certificado, origenSolicitud(req)));
  }

  @Post('login')
  @HttpCode(200)
  @Throttle(LIMITE)
  @ApiOperation({ summary: 'Inicia sesión con RUT o correo' })
  async login(@Body(new ZodPipe(loginSchema)) datos: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.cookie.responder(res, await this.auth.login(datos, origenSolicitud(req)));
  }

  @Post('refresh')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Renueva la sesión con la cookie HttpOnly de refresco (rota el token)' })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.cookie.exigirCsrf(req);
    try {
      return this.cookie.responder(res, await this.auth.refrescar(this.cookie.leer(req), origenSolicitud(req)));
    } catch (e) {
      this.cookie.borrar(res);
      throw e;
    }
  }

  @Post('logout')
  @HttpCode(204)
  @ApiOperation({ summary: 'Cierra la sesión de este equipo' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.cookie.exigirCsrf(req);
    await this.auth.cerrarSesion(this.cookie.leer(req));
    this.cookie.borrar(res);
  }

  @Get('me')
  @UseGuards(JwtGuard)
  @PermitirNoAprobado()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Usuario en sesión' })
  async me(@UsuarioActual() u: UsuarioToken) {
    return usuarioDto(await this.prisma.user.findUniqueOrThrow({ where: { id: u.id }, include: CON_CERTIFICADO }));
  }

}
