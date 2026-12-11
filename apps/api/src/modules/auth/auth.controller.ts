import { BadRequestException, Body, Controller, Get, HttpCode, HttpException, Inject, Param, Post, Query, Req, Res, ServiceUnavailableException, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { origenSolicitud } from '../../common/request';
import { ENV } from '../../config/config.module';
import type { Env } from '../../config/env';
import { ZodPipe } from '../../common/zod.pipe';
import { PrismaService } from '../../prisma/prisma.service';
import { loginSchema, recuperarSchema, registroSchema, restablecerSchema, verificarCorreoSchema, type LoginDto, type RegistroDto } from './auth.schemas';
import { AuthService, type ArchivoSubido } from './auth.service';
import { CookieSesion } from './cookie-sesion';
import { CorreoCuentaService } from './correo-cuenta.service';
import { JwtGuard, PermitirNoAprobado } from './jwt.guard';
import { OAuthService, PROVEEDORES, type Proveedor } from './oauth.service';
import { UsuarioActual, type UsuarioToken } from './usuario-actual.decorator';
import { CON_CERTIFICADO, usuarioDto } from './usuario.dto';

/** Límite de intentos por IP en los endpoints sensibles (por minuto). */
const LIMITE = { default: { limit: 10, ttl: 60_000 } };
/** Envío de correos: más estricto para no usarse como spam. */
const LIMITE_CORREO = { default: { limit: 5, ttl: 60_000 } };

/** Cookie con el estado firmado del ingreso con Google/Microsoft (10 min, solo para el retorno). */
const COOKIE_OAUTH = 'sec_oauth';
const RUTA_OAUTH = '/api/auth/oauth';

function proveedorValido(p: string): Proveedor {
  if (!(PROVEEDORES as readonly string[]).includes(p)) throw new BadRequestException('Proveedor de ingreso desconocido');
  return p as Proveedor;
}

@ApiTags('autenticación')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly prisma: PrismaService,
    private readonly cookie: CookieSesion,
    private readonly correoCuenta: CorreoCuentaService,
    private readonly oauth: OAuthService,
    @Inject(ENV) private readonly env: Env,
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
    const externa = datos.oauth ? await this.oauth.leerRegistro(datos.oauth) : undefined;
    const sesion = await this.auth.registrar(
      datos,
      certificado,
      origenSolicitud(req),
      externa && { proveedor: this.oauth.enumDe(externa.proveedor), sub: externa.sub, email: externa.email, verificado: externa.verificado },
    );
    if (!externa?.verificado) void this.correoCuenta.enviarVerificacion({ id: sesion.usuario.id, email: sesion.usuario.email, nombreCompleto: sesion.usuario.nombreCompleto }).catch(() => undefined);
    return this.cookie.responder(res, sesion);
  }

  // ─────────────── Google / Microsoft ───────────────

  @Get('oauth/proveedores')
  @ApiOperation({ summary: 'Proveedores de ingreso habilitados (google, microsoft)' })
  proveedores() {
    return this.oauth.activos();
  }

  @Get('oauth/registro')
  @Throttle(LIMITE)
  @ApiOperation({ summary: 'Datos de la cuenta externa para completar el registro (nombre, correo, proveedor)' })
  async datosRegistro(@Query('token') token: string) {
    const r = await this.oauth.leerRegistro(String(token ?? ''));
    return { proveedor: r.proveedor, email: r.email, nombre: r.nombre, verificado: r.verificado };
  }

  @Get('oauth/:proveedor')
  @Throttle(LIMITE)
  @ApiOperation({ summary: 'Redirige a Google o Microsoft para ingresar' })
  async iniciarOAuth(@Param('proveedor') p: string, @Res() res: Response) {
    try {
      const { url, estado } = await this.oauth.iniciar(proveedorValido(p));
      res.cookie(COOKIE_OAUTH, estado, this.opcionesCookieOAuth(10 * 60_000));
      res.redirect(302, url);
    } catch (e) {
      res.redirect(302, this.urlWeb('/login', { error_oauth: mensajeDe(e) }));
    }
  }

  @Get('oauth/:proveedor/callback')
  @Throttle(LIMITE)
  @ApiOperation({ summary: 'Retorno de Google o Microsoft: inicia sesión o lleva a completar el registro' })
  async callbackOAuth(
    @Param('proveedor') p: string,
    @Query() q: { code?: string; state?: string; error?: string },
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const estado = (req.cookies as Record<string, string> | undefined)?.[COOKIE_OAUTH];
    res.clearCookie(COOKIE_OAUTH, this.opcionesCookieOAuth());
    try {
      const r = await this.oauth.completar(proveedorValido(p), { code: str(q.code), state: str(q.state), error: str(q.error) }, estado, origenSolicitud(req));
      if (r.tipo === 'registro') return res.redirect(302, this.urlWeb('/registro', { oauth: r.token }));
      this.cookie.responder(res, r.sesion);
      res.redirect(302, this.urlWeb('/oauth/completar', {}));
    } catch (e) {
      res.redirect(302, this.urlWeb('/login', { error_oauth: mensajeDe(e) }));
    }
  }

  private urlWeb(ruta: string, params: Record<string, string>): string {
    const u = new URL(ruta, this.env.WEB_URL);
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
    return u.toString();
  }

  private opcionesCookieOAuth(maxAge?: number) {
    return { httpOnly: true, secure: this.env.COOKIE_SECURE, sameSite: 'lax' as const, path: RUTA_OAUTH, ...(maxAge ? { maxAge } : {}) };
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

const str = (v: unknown) => (typeof v === 'string' ? v : undefined);

function mensajeDe(e: unknown): string {
  return e instanceof HttpException ? String((e.getResponse() as { message?: unknown }).message ?? e.message) : 'No se pudo completar el ingreso. Inténtalo de nuevo';
}
