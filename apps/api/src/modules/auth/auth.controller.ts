import { BadRequestException, Body, Controller, Get, HttpCode, Post, Req, Res, ServiceUnavailableException, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { origenSolicitud } from '../../common/request';
import { ZodPipe } from '../../common/zod.pipe';
import { PrismaService } from '../../prisma/prisma.service';
import { loginSchema, recuperarSchema, registroSchema, restablecerSchema, verificarCorreoSchema, type LoginDto, type RegistroDto } from './auth.schemas';
import { AuthService, type ArchivoSubido } from './auth.service';
import { CookieSesion } from './cookie-sesion';
import { CorreoCuentaService } from './correo-cuenta.service';
import { JwtGuard, PermitirNoAprobado } from './jwt.guard';
import { UsuarioActual, type UsuarioToken } from './usuario-actual.decorator';
import { CON_CERTIFICADO, usuarioDto } from './usuario.dto';

/** Límite de intentos por IP en los endpoints sensibles (por minuto). */
const LIMITE = { default: { limit: 10, ttl: 60_000 } };
/** Envío de correos: más estricto para no usarse como spam. */
const LIMITE_CORREO = { default: { limit: 5, ttl: 60_000 } };

@ApiTags('autenticación')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly prisma: PrismaService,
    private readonly cookie: CookieSesion,
    private readonly correoCuenta: CorreoCuentaService,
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
    const sesion = await this.auth.registrar(datos, certificado, origenSolicitud(req));
    void this.correoCuenta.enviarVerificacion({ id: sesion.usuario.id, email: sesion.usuario.email, nombreCompleto: sesion.usuario.nombreCompleto }).catch(() => undefined);
    return this.cookie.responder(res, sesion);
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

  @Post('recuperar')
  @HttpCode(204)
  @Throttle(LIMITE_CORREO)
  @ApiOperation({ summary: 'Envía un enlace para restablecer la contraseña (responde igual exista o no la cuenta)' })
  recuperar(@Body(new ZodPipe(recuperarSchema)) { email }: z.infer<typeof recuperarSchema>) {
    this.correoCuenta.solicitarRecuperacion(email);
  }

  @Post('restablecer')
  @HttpCode(204)
  @Throttle(LIMITE)
  @ApiOperation({ summary: 'Define una contraseña nueva con el enlace recibido por correo y cierra todas las sesiones' })
  async restablecer(@Body(new ZodPipe(restablecerSchema)) { token, password }: z.infer<typeof restablecerSchema>) {
    await this.correoCuenta.restablecer(token, password);
  }

  @Post('verificar-correo')
  @HttpCode(200)
  @Throttle(LIMITE)
  @ApiOperation({ summary: 'Confirma el correo con el enlace recibido' })
  verificarCorreo(@Body(new ZodPipe(verificarCorreoSchema)) { token }: z.infer<typeof verificarCorreoSchema>) {
    return this.correoCuenta.verificar(token);
  }

  @Post('reenviar-verificacion')
  @HttpCode(204)
  @UseGuards(JwtGuard)
  @PermitirNoAprobado()
  @Throttle(LIMITE_CORREO)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Reenvía el enlace de verificación al correo del usuario en sesión' })
  async reenviarVerificacion(@UsuarioActual() u: UsuarioToken) {
    const usuario = await this.prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    if (usuario.emailVerificadoAt) throw new BadRequestException('Tu correo ya está verificado');
    if (!(await this.correoCuenta.enviarVerificacion(usuario))) {
      throw new ServiceUnavailableException('No pudimos enviar el correo. Inténtalo de nuevo en unos minutos');
    }
  }
}
