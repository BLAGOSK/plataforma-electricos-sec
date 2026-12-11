import { BadRequestException, ForbiddenException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { errorTipoArchivo } from '@electricos/shared';
import type { Prisma } from '@prisma/client';
import { ENV } from '../../config/config.module';
import type { Env } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService, type ArchivoGuardado } from '../../storage/storage.service';
import type { ArchivoSubido } from '../auth/auth.service';
import type { UsuarioToken } from '../auth/usuario-actual.decorator';
import { EventosService } from '../eventos/eventos.service';
import { AvisosService } from '../notificaciones/avisos.service';
import { NotificacionesService } from '../notificaciones/notificaciones.service';
import { ProyectosService } from '../proyectos/proyectos.service';
import type { IniciarConversacionDto } from './asesorias.schemas';

export const MAX_ADJUNTOS = 5;
const MAX_MENSAJES = 300;
const TTL_URL_SEG = 3600;

const INCLUIR_MENSAJE = { adjuntos: true } satisfies Prisma.MensajeInclude;
type MensajeCompleto = Prisma.MensajeGetPayload<{ include: typeof INCLUIR_MENSAJE }>;

const INCLUIR_CONV = {
  asesor: { select: { nombre: true, usuarioId: true } },
  usuario: { select: { nombreCompleto: true } },
  proyecto: { select: { nombre: true } },
  solicitud: { select: { id: true, estado: true } },
  mensajes: { orderBy: { createdAt: 'desc' }, take: 1, include: INCLUIR_MENSAJE },
} satisfies Prisma.ConversacionInclude;
type ConversacionCompleta = Prisma.ConversacionGetPayload<{ include: typeof INCLUIR_CONV }>;

export interface NuevoMensaje {
  conversacionId: string;
  autorId: string;
  deAsesor: boolean;
  texto: string;
  adjuntos?: ArchivoGuardado[];
}

/**
 * Chat entre un usuario y un asesor. Cada conversación tiene dos lados: el usuario que la inició
 * y la cuenta vinculada al perfil del asesor. Las respuestas del asesor las escribe esa cuenta.
 */
@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly proyectos: ProyectosService,
    private readonly notificaciones: NotificacionesService,
    private readonly avisos: AvisosService,
    private readonly eventos: EventosService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async listar(u: UsuarioToken) {
    const lista = await this.prisma.conversacion.findMany({
      where: { OR: [{ usuarioId: u.id }, { asesor: { usuarioId: u.id } }] },
      include: INCLUIR_CONV,
      orderBy: { actualizadaAt: 'desc' },
      take: 200,
    });
    return Promise.all(lista.map((c) => this.dto(u, c)));
  }

  async obtener(u: UsuarioToken, id: string) {
    return this.dto(u, await this.cargar(u, id));
  }

  async mensajes(u: UsuarioToken, id: string) {
    await this.cargar(u, id);
    const lista = await this.prisma.mensaje.findMany({ where: { conversacionId: id }, include: INCLUIR_MENSAJE, orderBy: { createdAt: 'desc' }, take: MAX_MENSAJES });
    return Promise.all(lista.reverse().map((m) => this.mensajeDto(m)));
  }

  async enviar(u: UsuarioToken, id: string, texto: string, archivos: ArchivoSubido[] = []) {
    const conv = await this.cargar(u, id);
    if (!texto && archivos.length === 0) throw new BadRequestException('Escribe un mensaje o adjunta un archivo');
    const deAsesor = this.esAsesor(u, conv);
    const guardados = await this.subirAdjuntos(id, archivos);
    try {
      const mensaje = await this.prisma.$transaction((tx) => this.crearMensaje(tx, { conversacionId: id, autorId: u.id, deAsesor, texto, adjuntos: guardados }));
      // Ambas partes (y sus otras pestañas) ven el mensaje al instante
      this.eventos.emitir([conv.usuarioId, conv.asesor.usuarioId], { temas: ['chat'], datos: { conversacionId: id } });
      // Aviso solo con el primer mensaje sin leer, para no llenar la campana en una conversación activa
      const destinatario = deAsesor ? conv.usuarioId : conv.asesor.usuarioId;
      const pendientes = deAsesor ? conv.noLeidosUsuario : conv.noLeidosAsesor;
      if (destinatario && pendientes === 0) {
        const aviso = {
          usuarioId: destinatario,
          titulo: 'Nuevo mensaje',
          mensaje: `${deAsesor ? conv.asesor.nombre : conv.usuario.nombreCompleto} te escribió: «${conv.asunto}».`,
          enlace: `/asesorias/chat/${id}`,
        };
        await this.notificaciones.crear({ ...aviso, tipo: 'INFO' });
        const vista = texto.length > 300 ? `${texto.slice(0, 300)}…` : texto;
        this.avisos.avisar(aviso, 'asesorias', { detalle: [['Mensaje', vista || `${archivos.length} archivo(s) adjunto(s)`]] });
      }
      return this.mensajeDto(mensaje);
    } catch (e) {
      await this.borrarArchivos(guardados);
      throw e;
    }
  }

  async marcarLeida(u: UsuarioToken, id: string) {
    const conv = await this.cargar(u, id);
    await this.prisma.conversacion.update({ where: { id }, data: this.esAsesor(u, conv) ? { noLeidosAsesor: 0 } : { noLeidosUsuario: 0 } });
  }

  /** Devuelve la conversación existente con el asesor (para ese proyecto) o crea una nueva. */
  async iniciar(u: UsuarioToken, d: IniciarConversacionDto) {
    const asesor = await this.prisma.asesor.findFirst({ where: { id: d.asesorId, activo: true } });
    if (!asesor) throw new NotFoundException('Asesor no encontrado');
    if (asesor.usuarioId === u.id) throw new BadRequestException('No puedes iniciar una conversación contigo mismo');
    if (d.proyectoId) await this.proyectos.cargar(u, d.proyectoId);
    const existente = await this.prisma.conversacion.findFirst({ where: { usuarioId: u.id, asesorId: asesor.id, proyectoId: d.proyectoId }, include: INCLUIR_CONV });
    if (existente) return this.dto(u, existente);
    const conv = await this.prisma.conversacion.create({
      data: { usuarioId: u.id, asesorId: asesor.id, proyectoId: d.proyectoId, asunto: d.asunto },
      include: INCLUIR_CONV,
    });
    return this.dto(u, conv);
  }

  // ---- Uso interno (solicitudes de asesoría) ----

  async crearMensaje(tx: Prisma.TransactionClient, m: NuevoMensaje): Promise<MensajeCompleto> {
    const mensaje = await tx.mensaje.create({
      data: {
        conversacionId: m.conversacionId,
        autorId: m.autorId,
        deAsesor: m.deAsesor,
        texto: m.texto,
        adjuntos: { create: (m.adjuntos ?? []).map((a) => ({ ...a })) },
      },
      include: INCLUIR_MENSAJE,
    });
    await tx.conversacion.update({
      where: { id: m.conversacionId },
      data: { actualizadaAt: mensaje.createdAt, ...(m.deAsesor ? { noLeidosUsuario: { increment: 1 } } : { noLeidosAsesor: { increment: 1 } }) },
    });
    return mensaje;
  }

  async subirAdjuntos(conversacionId: string, archivos: ArchivoSubido[]): Promise<ArchivoGuardado[]> {
    if (archivos.length > MAX_ADJUNTOS) throw new BadRequestException(`Puedes adjuntar hasta ${MAX_ADJUNTOS} archivos por mensaje`);
    for (const a of archivos) {
      const error = errorTipoArchivo(a.originalname, a.mimetype);
      if (error) throw new BadRequestException(`${a.originalname}: ${error}`);
      if (a.size > this.env.MAX_UPLOAD_MB * 1024 * 1024) throw new BadRequestException(`${a.originalname} supera ${this.env.MAX_UPLOAD_MB} MB`);
    }
    const guardados: ArchivoGuardado[] = [];
    try {
      for (const a of archivos) guardados.push(await this.storage.guardar(`chat/${conversacionId}`, a.buffer, a.originalname, a.mimetype));
    } catch (e) {
      await this.borrarArchivos(guardados);
      throw e;
    }
    return guardados;
  }

  async borrarArchivos(archivos: ArchivoGuardado[]) {
    for (const a of archivos) await this.storage.eliminar(a.objectKey).catch((e: Error) => this.logger.warn(`No se pudo borrar ${a.objectKey}: ${e.message}`));
  }

  async mensajeDto(m: MensajeCompleto) {
    return {
      id: m.id,
      conversacionId: m.conversacionId,
      autor: m.deAsesor ? ('ASESOR' as const) : ('USUARIO' as const),
      texto: m.texto,
      createdAt: m.createdAt.toISOString(),
      adjuntos: await Promise.all(
        m.adjuntos.map(async (a) => ({
          id: a.id,
          nombreOriginal: a.nombreOriginal,
          mimeType: a.mimeType,
          tamano: a.tamano,
          url: (await this.storage.urlDescarga(a.objectKey, a.nombreOriginal, true, TTL_URL_SEG).catch(() => null))?.url ?? null,
        })),
      ),
    };
  }

  private async cargar(u: UsuarioToken, id: string): Promise<ConversacionCompleta> {
    const conv = await this.prisma.conversacion.findFirst({
      where: { id, OR: [{ usuarioId: u.id }, { asesor: { usuarioId: u.id } }] },
      include: INCLUIR_CONV,
    });
    if (!conv) throw new NotFoundException('Conversación no encontrada');
    return conv;
  }

  /** Lado desde el que participa el usuario (una cuenta no puede estar en ambos lados). */
  private esAsesor(u: UsuarioToken, c: { usuarioId: string; asesor: { usuarioId: string | null } }): boolean {
    if (c.usuarioId === u.id) return false;
    if (c.asesor.usuarioId === u.id) return true;
    throw new ForbiddenException();
  }

  private async dto(u: UsuarioToken, c: ConversacionCompleta) {
    const comoAsesor = this.esAsesor(u, c);
    const ultimo = c.mensajes[0];
    return {
      id: c.id,
      usuarioId: c.usuarioId,
      asesorId: c.asesorId,
      proyectoId: c.proyectoId,
      proyectoNombre: c.proyecto?.nombre ?? null,
      asunto: c.asunto,
      noLeidos: comoAsesor ? c.noLeidosAsesor : c.noLeidosUsuario,
      actualizadaAt: c.actualizadaAt.toISOString(),
      comoAsesor,
      asesorNombre: c.asesor.nombre,
      usuarioNombre: c.usuario.nombreCompleto,
      /** El asesor no tiene cuenta vinculada: nadie responderá por ahora */
      asesorSinCuenta: !c.asesor.usuarioId,
      solicitud: c.solicitud,
      ultimoMensaje: ultimo ? await this.mensajeDto(ultimo) : null,
    };
  }
}
