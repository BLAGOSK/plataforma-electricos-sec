import { BadRequestException, Body, ConflictException, Controller, Get, HttpCode, Param, Patch, Post, Put, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Prisma } from '@prisma/client';
import * as argon2 from 'argon2';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { origenSolicitud } from '../../common/request';
import { ZodPipe } from '../../common/zod.pipe';
import { MailService } from '../../mail/mail.service';
import { correoPasswordCambiada } from '../../mail/plantillas';
import { PrismaService } from '../../prisma/prisma.service';
import { emailSchema, passwordSchema } from '../auth/auth.schemas';
import { AuthService } from '../auth/auth.service';
import { CookieSesion } from '../auth/cookie-sesion';
import { CorreoCuentaService } from '../auth/correo-cuenta.service';
import { JwtGuard } from '../auth/jwt.guard';
import { UsuarioActual, type UsuarioToken } from '../auth/usuario-actual.decorator';
import { CON_CERTIFICADO, usuarioDto } from '../auth/usuario.dto';

const opcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || null);

const perfilSchema = z.object({
  nombre: z.string().trim().min(1, 'Ingresa tu nombre').max(120),
  email: emailSchema,
  telefono: opcional(30),
  comuna: opcional(80),
});

const passwordCambioSchema = z.object({
  actual: z.string().min(1, 'Ingresa tu contraseña actual').max(128),
  nueva: passwordSchema,
});

const preferenciasSchema = z.object({
  emailProyectos: z.boolean(),
  emailAsesorias: z.boolean(),
  emailExtensiones: z.boolean(),
  emailNovedades: z.boolean(),
  appMensajes: z.boolean(),
  appRecordatorios: z.boolean(),
});

const PREFERENCIAS_DEFECTO: z.infer<typeof preferenciasSchema> = {
  emailProyectos: true,
  emailAsesorias: true,
  emailExtensiones: true,
  emailNovedades: false,
  appMensajes: true,
  appRecordatorios: true,
};

const campo = z.string().max(300).default('');
/** Datos del instalador, proyecto y documento que se recuerdan para los próximos informes. */
const encabezadoSchema = z.object({
  instalador: z.object({ nombre: campo, rut: campo, licenciaNumero: campo, licenciaClase: campo, email: campo, telefono: campo, empresa: campo }),
  proyecto: z.object({ nombre: campo, codigo: campo, direccion: campo, comuna: campo, region: campo, propietario: campo, rutPropietario: campo }),
  documento: z.object({ numero: campo, revision: campo, fecha: campo, observaciones: z.string().max(2000).default('') }),
});

const CLAVE_LISTADO = /^[a-z0-9][a-z0-9:._-]{0,79}$/;
const MAX_BYTES_LISTADO = 2_000_000;
const listadoSchema = z
  .object({ items: z.array(z.object({ id: z.string().min(1).max(100) }).passthrough()).max(2000) })
  .refine((l) => JSON.stringify(l).length <= MAX_BYTES_LISTADO, { message: 'El listado es demasiado grande para guardarse' });

function validarClave(clave: string): string {
  if (!CLAVE_LISTADO.test(clave)) throw new BadRequestException('Clave de listado inválida');
  return clave;
}

@ApiTags('mi cuenta')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller('usuarios/me')
export class UsuariosController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly cookie: CookieSesion,
    private readonly correoCuenta: CorreoCuentaService,
    private readonly mail: MailService,
  ) {}

  @Patch()
  @ApiOperation({ summary: 'Actualiza el perfil' })
  async actualizarPerfil(@UsuarioActual() u: UsuarioToken, @Body(new ZodPipe(perfilSchema)) datos: z.infer<typeof perfilSchema>) {
    const otro = await this.prisma.user.findFirst({ where: { email: datos.email, id: { not: u.id } }, select: { id: true } });
    if (otro) throw new ConflictException('El correo ya está en uso por otra cuenta');
    const anterior = await this.prisma.user.findUniqueOrThrow({ where: { id: u.id }, select: { email: true } });
    const cambiaCorreo = anterior.email !== datos.email;
    const actualizado = await this.prisma.user.update({
      where: { id: u.id },
      data: {
        nombreCompleto: datos.nombre,
        email: datos.email,
        telefono: datos.telefono,
        comuna: datos.comuna,
        // Un correo nuevo debe confirmarse otra vez
        ...(cambiaCorreo ? { emailVerificadoAt: null } : {}),
      },
      include: CON_CERTIFICADO,
    });
    if (cambiaCorreo) void this.correoCuenta.enviarVerificacion(actualizado).catch(() => undefined);
    return usuarioDto(actualizado);
  }

  @Post('password')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Cambia la contraseña y cierra las sesiones de los demás equipos' })
  async cambiarPassword(
    @UsuarioActual() u: UsuarioToken,
    @Body(new ZodPipe(passwordCambioSchema)) datos: z.infer<typeof passwordCambioSchema>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const usuario = await this.prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    if (!(await argon2.verify(usuario.passwordHash, datos.actual).catch(() => false))) throw new UnauthorizedException('La contraseña actual no es correcta');
    const actualizado = await this.prisma.user.update({ where: { id: u.id }, data: { passwordHash: await argon2.hash(datos.nueva, { type: argon2.argon2id }) } });
    await this.auth.cerrarTodas(u.id);
    void this.mail.enviar(actualizado.email, correoPasswordCambiada(actualizado.nombreCompleto));
    return this.cookie.responder(res, await this.auth.emitirSesion(actualizado, origenSolicitud(req)));
  }

  @Get('preferencias')
  @ApiOperation({ summary: 'Preferencias de notificación' })
  async preferencias(@UsuarioActual() u: UsuarioToken) {
    const { preferenciasNotificacion } = await this.prisma.user.findUniqueOrThrow({ where: { id: u.id }, select: { preferenciasNotificacion: true } });
    return { ...PREFERENCIAS_DEFECTO, ...((preferenciasNotificacion as object | null) ?? {}) };
  }

  @Put('preferencias')
  @ApiOperation({ summary: 'Guarda las preferencias de notificación' })
  async guardarPreferencias(@UsuarioActual() u: UsuarioToken, @Body(new ZodPipe(preferenciasSchema)) prefs: z.infer<typeof preferenciasSchema>) {
    await this.prisma.user.update({ where: { id: u.id }, data: { preferenciasNotificacion: prefs } });
    return prefs;
  }

  @Get('encabezado-informe')
  @ApiOperation({ summary: 'Últimos datos del instalador y del proyecto usados en los informes' })
  async encabezado(@UsuarioActual() u: UsuarioToken) {
    const { encabezadoInforme } = await this.prisma.user.findUniqueOrThrow({ where: { id: u.id }, select: { encabezadoInforme: true } });
    return encabezadoInforme ?? null;
  }

  @Put('encabezado-informe')
  @ApiOperation({ summary: 'Recuerda los datos del instalador y del proyecto para los próximos informes' })
  async guardarEncabezado(@UsuarioActual() u: UsuarioToken, @Body(new ZodPipe(encabezadoSchema)) e: z.infer<typeof encabezadoSchema>) {
    await this.prisma.user.update({ where: { id: u.id }, data: { encabezadoInforme: e as Prisma.InputJsonValue } });
    return e;
  }

  @Get('listados/:clave')
  @ApiOperation({ summary: 'Listado de trabajo de una extensión (circuitos, tableros…)' })
  async listado(@UsuarioActual() u: UsuarioToken, @Param('clave') clave: string) {
    const l = await this.prisma.listadoUsuario.findUnique({ where: { usuarioId_clave: { usuarioId: u.id, clave: validarClave(clave) } } });
    return l ? { items: (l.datos as { items: unknown[] }).items, actualizadoAt: l.updatedAt.toISOString() } : { items: [], actualizadoAt: null };
  }

  @Put('listados/:clave')
  @ApiOperation({ summary: 'Reemplaza el listado de trabajo de una extensión' })
  async guardarListado(@UsuarioActual() u: UsuarioToken, @Param('clave') clave: string, @Body(new ZodPipe(listadoSchema)) l: z.infer<typeof listadoSchema>) {
    const datos = { items: l.items } as Prisma.InputJsonValue;
    const r = await this.prisma.listadoUsuario.upsert({
      where: { usuarioId_clave: { usuarioId: u.id, clave: validarClave(clave) } },
      create: { usuarioId: u.id, clave, datos },
      update: { datos },
    });
    return { items: l.items, actualizadoAt: r.updatedAt.toISOString() };
  }
}
