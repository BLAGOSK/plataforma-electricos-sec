import { BadRequestException, Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Prisma } from '@prisma/client';
import type { Request } from 'express';
import { z } from 'zod';
import { origenSolicitud } from '../../common/request';
import { ZodPipe } from '../../common/zod.pipe';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../storage/storage.service';
import { JwtGuard, Roles } from '../auth/jwt.guard';
import { UsuarioActual, type UsuarioToken } from '../auth/usuario-actual.decorator';
import { CON_CERTIFICADO, usuarioDto } from '../auth/usuario.dto';
import { AvisosService } from '../notificaciones/avisos.service';

const ESTADOS = ['PENDIENTE', 'APROBADO', 'RECHAZADO', 'SUSPENDIDO'] as const;

const filtrosSchema = z.object({
  q: z.string().trim().max(100).optional(),
  estado: z.enum(ESTADOS).optional(),
  rol: z.enum(['ELECTRICO', 'ADMIN', 'ASESOR']).optional(),
});

const estadoSchema = z
  .object({ estado: z.enum(ESTADOS), motivo: z.string().trim().max(500).optional() })
  .refine((d) => !(d.estado === 'RECHAZADO' || d.estado === 'SUSPENDIDO') || !!d.motivo, { message: 'Debes indicar el motivo', path: ['motivo'] });

/** Validación de cuentas por el administrador (aprobar, rechazar, suspender). */
@ApiTags('administración')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Roles('ADMIN')
@Controller('admin/usuarios')
export class AdminUsuariosController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly avisos: AvisosService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Lista usuarios con filtros' })
  async listar(@Query(new ZodPipe(filtrosSchema)) f: z.infer<typeof filtrosSchema>) {
    const where: Prisma.UserWhereInput = {
      estado: f.estado,
      rol: f.rol,
      ...(f.q && {
        OR: [
          { nombreCompleto: { contains: f.q, mode: 'insensitive' } },
          { email: { contains: f.q, mode: 'insensitive' } },
          { rut: { contains: f.q.replace(/\./g, '') } },
          { licenciaSecNumero: { contains: f.q, mode: 'insensitive' } },
        ],
      }),
    };
    const usuarios = await this.prisma.user.findMany({ where, include: CON_CERTIFICADO, orderBy: { createdAt: 'desc' }, take: 500 });
    return usuarios.map((u) => usuarioDto(u));
  }

  @Get('conteo')
  @ApiOperation({ summary: 'Cantidad de usuarios por estado' })
  async conteo() {
    const grupos = await this.prisma.user.groupBy({ by: ['estado'], _count: true });
    return Object.fromEntries(ESTADOS.map((e) => [e, grupos.find((g) => g.estado === e)?._count ?? 0]));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalle de un usuario con URL temporal del certificado SEC' })
  async obtener(@Param('id', ParseUUIDPipe) id: string) {
    const u = await this.prisma.user.findUnique({ where: { id }, include: CON_CERTIFICADO });
    if (!u) throw new NotFoundException('Usuario no encontrado');
    const cert = u.certificados[0];
    const url = cert ? (await this.storage.urlDescarga(cert.objectKey, cert.nombreOriginal, true).catch(() => null))?.url : undefined;
    return usuarioDto(u, url ?? undefined);
  }

  @Patch(':id/estado')
  @ApiOperation({ summary: 'Aprueba, rechaza o suspende una cuenta' })
  async cambiarEstado(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(estadoSchema)) d: z.infer<typeof estadoSchema>,
    @UsuarioActual() admin: UsuarioToken,
    @Req() req: Request,
  ) {
    const u = await this.prisma.user.findUnique({ where: { id } });
    if (!u) throw new NotFoundException('Usuario no encontrado');
    if (u.rol === 'ADMIN') throw new BadRequestException('No se puede cambiar el estado de un administrador');

    const { ip, userAgent } = origenSolicitud(req);
    const [actualizado] = await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id },
        data: { estado: d.estado, motivoRechazo: d.estado === 'APROBADO' ? null : (d.motivo ?? null), estadoActualizadoAt: new Date() },
        include: CON_CERTIFICADO,
      }),
      this.prisma.auditLog.create({
        data: { usuarioId: admin.id, accion: `USUARIO_${d.estado}`, entidad: 'User', entidadId: id, detalle: { anterior: u.estado, motivo: d.motivo ?? null }, ip, userAgent },
      }),
      ...(d.estado === 'APROBADO'
        ? [
            this.prisma.notificacion.create({
              data: { usuarioId: id, tipo: 'EXITO', titulo: '¡Tu cuenta fue aprobada!', mensaje: 'Ya puedes usar todas las funcionalidades de la plataforma.', enlace: '/' },
            }),
          ]
        : []),
      // Una cuenta suspendida o rechazada pierde sus sesiones abiertas.
      ...(d.estado === 'SUSPENDIDO' || d.estado === 'RECHAZADO'
        ? [this.prisma.refreshToken.updateMany({ where: { usuarioId: id, revokedAt: null }, data: { revokedAt: new Date() } })]
        : []),
    ]);
    if (d.estado !== u.estado) this.avisos.avisar(avisoEstado(id, d.estado, d.motivo), 'cuenta');
    return usuarioDto(actualizado as typeof actualizado);
  }
}

function avisoEstado(usuarioId: string, estado: string, motivo?: string) {
  switch (estado) {
    case 'APROBADO':
      return { usuarioId, titulo: '¡Tu cuenta fue aprobada!', mensaje: 'Validamos tu certificado SEC. Ya puedes usar todas las funcionalidades de la plataforma.', enlace: '/' };
    case 'RECHAZADO':
      return { usuarioId, titulo: 'Tu solicitud de cuenta fue rechazada', mensaje: `Motivo: ${motivo ?? 'sin detalle'}. Puedes volver a registrarte con los antecedentes corregidos.`, enlace: '/pendiente-validacion' };
    case 'SUSPENDIDO':
      return { usuarioId, titulo: 'Tu cuenta fue suspendida', mensaje: `Motivo: ${motivo ?? 'sin detalle'}. Si crees que es un error, contacta al administrador.`, enlace: '/pendiente-validacion' };
    default:
      return { usuarioId, titulo: 'Tu cuenta está pendiente de validación', mensaje: 'Un administrador revisará tus antecedentes.', enlace: '/pendiente-validacion' };
  }
}
