import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { SolicitudExtension } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { UsuarioToken } from '../auth/usuario-actual.decorator';
import { AvisosService } from '../notificaciones/avisos.service';
import { NotificacionesService } from '../notificaciones/notificaciones.service';

type Estado = 'NO_SOLICITADA' | 'PENDIENTE' | 'ACTIVA' | 'RECHAZADA';

/**
 * Extensiones (herramientas de cálculo) y sus solicitudes de activación. El estado de una
 * extensión para un usuario es el de su última solicitud; el administrador las tiene todas activas.
 */
@Injectable()
export class ExtensionesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificaciones: NotificacionesService,
    private readonly avisos: AvisosService,
  ) {}

  async listar(u: UsuarioToken) {
    const [exts, solicitudes] = await Promise.all([
      this.prisma.extension.findMany({ where: { disponible: true }, orderBy: { orden: 'asc' } }),
      this.prisma.solicitudExtension.findMany({ where: { usuarioId: u.id }, orderBy: { createdAt: 'desc' } }),
    ]);
    return exts.map((e) => {
      const ultima = solicitudes.find((s) => s.extensionId === e.id);
      const estado: Estado = u.rol === 'ADMIN' ? 'ACTIVA' : ultima ? (ultima.estado === 'APROBADA' ? 'ACTIVA' : ultima.estado) : 'NO_SOLICITADA';
      return {
        id: e.id,
        slug: e.slug,
        nombre: e.nombre,
        descripcionCorta: e.descripcionCorta,
        descripcion: e.descripcion,
        caracteristicas: e.caracteristicas,
        estado,
        solicitud: ultima ? this.solicitudDto(ultima) : null,
      };
    });
  }

  async solicitar(u: UsuarioToken, extensionId: string, comentario?: string) {
    const ext = await this.prisma.extension.findFirst({ where: { id: extensionId, disponible: true } });
    if (!ext) throw new NotFoundException('Extensión no encontrada');
    const previa = await this.prisma.solicitudExtension.findFirst({ where: { usuarioId: u.id, extensionId }, orderBy: { createdAt: 'desc' } });
    if (previa && previa.estado !== 'RECHAZADA') throw new ConflictException('Ya existe una solicitud vigente para esta extensión');
    const s = await this.prisma.solicitudExtension.create({ data: { usuarioId: u.id, extensionId, comentario: comentario || null } });
    const admins = await this.prisma.user.findMany({ where: { rol: 'ADMIN', estado: 'APROBADO' }, select: { id: true } });
    const usuario = await this.prisma.user.findUniqueOrThrow({ where: { id: u.id }, select: { nombreCompleto: true } });
    const avisos = admins.map((a) => ({
      usuarioId: a.id,
      titulo: 'Nueva solicitud de extensión',
      mensaje: `${usuario.nombreCompleto} solicitó «${ext.nombre}».`,
      enlace: '/admin/solicitudes-extensiones',
    }));
    await this.prisma.notificacion.createMany({ data: avisos.map((a) => ({ ...a, tipo: 'INFO' as const })) });
    for (const a of avisos) this.avisos.avisar(a, 'extensiones', comentario ? { detalle: [['Comentario', comentario]] } : {});
    return this.solicitudDto(s);
  }

  async listarSolicitudes() {
    const lista = await this.prisma.solicitudExtension.findMany({
      include: { usuario: { select: { nombreCompleto: true, email: true } }, extension: { select: { nombre: true } } },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });
    return lista.map((s) => ({ ...this.solicitudDto(s), usuarioNombre: s.usuario.nombreCompleto, usuarioEmail: s.usuario.email, extensionNombre: s.extension.nombre }));
  }

  async resolver(admin: UsuarioToken, id: string, aprobar: boolean, motivo?: string) {
    const s = await this.prisma.solicitudExtension.findUnique({ where: { id }, include: { extension: { select: { nombre: true } } } });
    if (!s) throw new NotFoundException('Solicitud no encontrada');
    if (!aprobar && !motivo) throw new BadRequestException('Debes indicar el motivo del rechazo');
    const aviso = {
      usuarioId: s.usuarioId,
      tipo: aprobar ? ('EXITO' as const) : ('ALERTA' as const),
      titulo: aprobar ? 'Extensión activada' : 'Solicitud de extensión rechazada',
      mensaje: aprobar ? `La extensión «${s.extension.nombre}» ya está disponible en tu menú.` : `Tu solicitud de «${s.extension.nombre}» fue rechazada: ${motivo}`,
      enlace: '/extensiones',
    };
    const r = await this.prisma.$transaction(async (tx) => {
      const act = await tx.solicitudExtension.update({
        where: { id },
        data: { estado: aprobar ? 'APROBADA' : 'RECHAZADA', motivo: aprobar ? null : motivo, resueltoPorId: admin.id, resueltoAt: new Date() },
      });
      await this.notificaciones.crear(aviso, tx);
      return act;
    });
    this.avisos.avisar(aviso, 'extensiones');
    return this.solicitudDto(r);
  }

  solicitudDto(s: SolicitudExtension) {
    return {
      id: s.id,
      usuarioId: s.usuarioId,
      extensionId: s.extensionId,
      estado: s.estado,
      comentario: s.comentario,
      motivo: s.motivo,
      createdAt: s.createdAt.toISOString(),
      resueltoAt: s.resueltoAt?.toISOString() ?? null,
    };
  }
}
