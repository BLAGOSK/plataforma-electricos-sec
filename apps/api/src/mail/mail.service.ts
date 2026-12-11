import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';
import type { Correo } from './plantillas';

/**
 * Envío de correos por SMTP (Mailpit en desarrollo; cualquier proveedor SMTP en producción).
 * Un fallo de envío se registra pero no interrumpe la operación que lo originó.
 */
@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private transporte!: Transporter;

  constructor(@Inject(ENV) private readonly env: Env) {}

  onModuleInit() {
    this.transporte = createTransport({
      host: this.env.SMTP_HOST,
      port: this.env.SMTP_PORT,
      secure: this.env.SMTP_SECURE,
      auth: this.env.SMTP_USER ? { user: this.env.SMTP_USER, pass: this.env.SMTP_PASS ?? '' } : undefined,
    });
  }

  /** Envía el correo y devuelve si el servidor SMTP lo aceptó. */
  async enviar(para: string, correo: Correo): Promise<boolean> {
    try {
      await this.transporte.sendMail({
        from: this.env.MAIL_FROM,
        to: para,
        subject: correo.asunto,
        html: correo.html,
        text: correo.texto,
        attachments: correo.adjuntos?.map((a) => ({ filename: a.nombre, content: a.contenido, contentType: a.tipo })),
      });
      return true;
    } catch (e) {
      this.logger.error(`No se pudo enviar "${correo.asunto}": ${(e as Error).message}`);
      return false;
    }
  }
}
