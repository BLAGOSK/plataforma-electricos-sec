import { Inject, Injectable, Logger } from '@nestjs/common';
import { ENV } from '../../config/config.module';
import type { Env } from '../../config/env';
import { MailService } from '../../mail/mail.service';
import { correoAviso, type AdjuntoCorreo, type Correo } from '../../mail/plantillas';
import { PrismaService } from '../../prisma/prisma.service';
import { EventosService, type TemaEvento } from '../eventos/eventos.service';
import type { NuevaNotificacion } from './notificaciones.service';
import { leerPreferencias, type Preferencias } from './preferencias';

/**
 * Categoría del aviso por correo. «cuenta» se envía siempre; las demás respetan las preferencias
 * del usuario (Configuración → Notificaciones).
 */
export type CategoriaCorreo = 'cuenta' | 'proyectos' | 'asesorias' | 'extensiones' | 'novedades';

const PREFERENCIA: Record<Exclude<CategoriaCorreo, 'cuenta'>, keyof Preferencias> = {
  proyectos: 'emailProyectos',
  asesorias: 'emailAsesorias',
  extensiones: 'emailExtensiones',
  novedades: 'emailNovedades',
};

/** Vistas de la web que se recargan en tiempo real junto con la campana de notificaciones. */
const TEMA: Record<CategoriaCorreo, TemaEvento> = {
  cuenta: 'usuarios',
  proyectos: 'proyectos',
  asesorias: 'asesorias',
  extensiones: 'extensiones',
  novedades: 'notificaciones',
};

export interface ExtraCorreo {
  detalle?: [string, string][];
  adjuntos?: AdjuntoCorreo[];
}

/**
 * Avisos por correo de las notificaciones de la plataforma. Se envían en segundo plano, después de
 * guardar los datos (llamar fuera de la transacción): un fallo de correo nunca revierte la operación.
 */
@Injectable()
export class AvisosService {
  private readonly logger = new Logger(AvisosService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly eventos: EventosService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Envía por correo una notificación ya creada, si el usuario lo permite. */
  avisar(n: Pick<NuevaNotificacion, 'usuarioId' | 'titulo' | 'mensaje' | 'enlace'>, categoria: CategoriaCorreo, extra: ExtraCorreo = {}): void {
    // La notificación ya está guardada: la campana y la vista relacionada se actualizan al instante
    this.eventos.emitir([n.usuarioId], { temas: ['notificaciones', TEMA[categoria]] });
    void this.enviarAviso(n, categoria, extra).catch((e) => this.logger.error(`Aviso por correo: ${(e as Error).message}`));
  }

  /** Envía un correo a una dirección sin cuenta asociada (o sin preferencias), en segundo plano. */
  enviarA(email: string, correo: Correo): void {
    void this.mail.enviar(email, correo);
  }

  url(ruta: string): string {
    return `${this.env.WEB_URL.replace(/\/$/, '')}${ruta}`;
  }

  /** Fecha y hora legibles en la zona horaria de la plataforma (p. ej. «lunes 15 de diciembre, 10:00»). */
  fechaHora(d: Date): string {
    const fecha = new Intl.DateTimeFormat('es-CL', { timeZone: this.env.ZONA_HORARIA, weekday: 'long', day: 'numeric', month: 'long' })
      .format(d)
      .replace(',', '');
    const hora = new Intl.DateTimeFormat('es-CL', { timeZone: this.env.ZONA_HORARIA, hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
    return `${fecha}, ${hora} h`;
  }

  async enviarAviso(n: Pick<NuevaNotificacion, 'usuarioId' | 'titulo' | 'mensaje' | 'enlace'>, categoria: CategoriaCorreo, extra: ExtraCorreo = {}): Promise<boolean> {
    const u = await this.prisma.user.findUnique({
      where: { id: n.usuarioId },
      select: { email: true, nombreCompleto: true, estado: true, preferenciasNotificacion: true },
    });
    if (!u || u.estado === 'SUSPENDIDO') return false;
    if (categoria !== 'cuenta' && !leerPreferencias(u.preferenciasNotificacion)[PREFERENCIA[categoria]]) return false;
    const correo = correoAviso(u.nombreCompleto, n.titulo, n.mensaje, n.enlace ? this.url(n.enlace) : null, extra.detalle);
    return this.mail.enviar(u.email, { ...correo, adjuntos: extra.adjuntos });
  }
}
