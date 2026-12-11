import { createHash, randomBytes } from 'node:crypto';
import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import type { User } from '@prisma/client';
import * as argon2 from 'argon2';
import { ENV } from '../../config/config.module';
import type { Env } from '../../config/env';
import { MailService } from '../../mail/mail.service';
import { correoPasswordCambiada, correoRecuperacion, correoVerificacion } from '../../mail/plantillas';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthService } from './auth.service';

export const MINUTOS_RECUPERACION = 60;
export const HORAS_VERIFICACION = 48;

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');
const nuevoToken = () => randomBytes(32).toString('base64url');

/**
 * Recuperación de contraseña y verificación de correo con enlaces de un solo uso.
 * Solo se guarda el hash del token; el token en claro viaja únicamente en el correo.
 */
@Injectable()
export class CorreoCuentaService {
  private readonly logger = new Logger(CorreoCuentaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly auth: AuthService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /**
   * Envía el enlace de recuperación si el correo pertenece a una cuenta. Se procesa en segundo
   * plano para que la respuesta (siempre la misma) no revele si la cuenta existe.
   */
  solicitarRecuperacion(email: string): void {
    void this.procesarRecuperacion(email).catch((e) => this.logger.error(`Recuperación de contraseña: ${(e as Error).message}`));
  }

  /** Devuelve una promesa para las pruebas; el controlador no la espera. */
  async procesarRecuperacion(email: string): Promise<void> {
    const usuario = await this.prisma.user.findUnique({ where: { email } });
    if (!usuario) return;
    const token = nuevoToken();
    await this.prisma.$transaction([
      // Un enlace nuevo invalida los anteriores
      this.prisma.passwordResetToken.updateMany({ where: { usuarioId: usuario.id, usedAt: null }, data: { usedAt: new Date() } }),
      this.prisma.passwordResetToken.create({
        data: { usuarioId: usuario.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + MINUTOS_RECUPERACION * 60_000) },
      }),
    ]);
    await this.mail.enviar(usuario.email, correoRecuperacion(usuario.nombreCompleto, this.enlace('/restablecer', token), MINUTOS_RECUPERACION));
  }

  /** Cambia la contraseña con un enlace vigente y cierra todas las sesiones. */
  async restablecer(token: string, password: string): Promise<void> {
    const registro = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash: sha256(token) }, include: { usuario: true } });
    if (!registro || registro.usedAt || registro.expiresAt <= new Date()) {
      throw new BadRequestException('El enlace no es válido o ya venció. Solicita uno nuevo');
    }
    // Uso condicional: si dos solicitudes compiten, solo una cambia la contraseña.
    const { count } = await this.prisma.passwordResetToken.updateMany({ where: { id: registro.id, usedAt: null }, data: { usedAt: new Date() } });
    if (count === 0) throw new BadRequestException('El enlace no es válido o ya venció. Solicita uno nuevo');

    const u = registro.usuario;
    await this.prisma.user.update({
      where: { id: u.id },
      data: {
        passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
        // Abrir el enlace demuestra que el correo es suyo
        emailVerificadoAt: u.emailVerificadoAt ?? new Date(),
      },
    });
    await this.auth.cerrarTodas(u.id);
    await this.mail.enviar(u.email, correoPasswordCambiada(u.nombreCompleto));
  }

  /** Envía (o reenvía) el enlace para confirmar el correo actual del usuario. */
  async enviarVerificacion(usuario: Pick<User, 'id' | 'email' | 'nombreCompleto'>): Promise<boolean> {
    const token = nuevoToken();
    await this.prisma.$transaction([
      this.prisma.verificacionEmail.updateMany({ where: { usuarioId: usuario.id, usedAt: null }, data: { usedAt: new Date() } }),
      this.prisma.verificacionEmail.create({
        data: { usuarioId: usuario.id, email: usuario.email, tokenHash: sha256(token), expiresAt: new Date(Date.now() + HORAS_VERIFICACION * 3_600_000) },
      }),
    ]);
    return this.mail.enviar(usuario.email, correoVerificacion(usuario.nombreCompleto, this.enlace('/verificar-correo', token), HORAS_VERIFICACION));
  }

  /** Marca el correo como verificado. Devuelve el correo confirmado. */
  async verificar(token: string): Promise<{ email: string }> {
    const registro = await this.prisma.verificacionEmail.findUnique({ where: { tokenHash: sha256(token) }, include: { usuario: true } });
    const invalido = new BadRequestException('El enlace no es válido o ya venció. Pide uno nuevo desde tu cuenta');
    if (!registro || registro.expiresAt <= new Date()) throw invalido;
    // El usuario cambió su correo después de recibir el enlace
    if (registro.email !== registro.usuario.email) throw invalido;
    if (registro.usedAt) {
      // Abrir dos veces el mismo enlace no es un error si el correo ya quedó verificado
      if (registro.usuario.emailVerificadoAt) return { email: registro.email };
      throw invalido;
    }
    await this.prisma.$transaction([
      this.prisma.verificacionEmail.update({ where: { id: registro.id }, data: { usedAt: new Date() } }),
      this.prisma.user.update({ where: { id: registro.usuarioId }, data: { emailVerificadoAt: new Date() } }),
    ]);
    return { email: registro.email };
  }

  private enlace(ruta: string, token: string): string {
    return `${this.env.WEB_URL.replace(/\/$/, '')}${ruta}?token=${encodeURIComponent(token)}`;
  }
}
