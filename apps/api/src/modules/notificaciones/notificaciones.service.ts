import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma, TipoNotificacion } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { EventosService } from '../eventos/eventos.service';

export interface NuevaNotificacion {
  usuarioId: string;
  tipo: TipoNotificacion;
  titulo: string;
  mensaje: string;
  enlace?: string;
}

const LIMITE = 50;

@Injectable()
export class NotificacionesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventos: EventosService,
  ) {}

  async listar(usuarioId: string) {
    const lista = await this.prisma.notificacion.findMany({ where: { usuarioId }, orderBy: { createdAt: 'desc' }, take: LIMITE });
    return lista.map((n) => ({ id: n.id, tipo: n.tipo, titulo: n.titulo, mensaje: n.mensaje, enlace: n.enlace, leida: n.leida, createdAt: n.createdAt.toISOString() }));
  }

  async marcarLeida(usuarioId: string, id: string) {
    const r = await this.prisma.notificacion.updateMany({ where: { id, usuarioId }, data: { leida: true } });
    if (r.count === 0) throw new NotFoundException('Notificación no encontrada');
  }

  async marcarTodasLeidas(usuarioId: string) {
    await this.prisma.notificacion.updateMany({ where: { usuarioId, leida: false }, data: { leida: true } });
  }

  /** Para otros módulos; acepta una transacción en curso. */
  async crear(n: NuevaNotificacion, tx?: Prisma.TransactionClient) {
    const creada = await (tx ?? this.prisma).notificacion.create({ data: { ...n, enlace: n.enlace ?? null } });
    // Dentro de una transacción el aviso en tiempo real lo emite quien la confirma (AvisosService/eventos)
    if (!tx) this.eventos.emitir([n.usuarioId], { temas: ['notificaciones'] });
    return creada;
  }
}
