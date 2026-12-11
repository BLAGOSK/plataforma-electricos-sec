import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { normalizarRut } from '@electricos/shared';
import type { RolOrganizacion } from '@prisma/client';
import { correoInvitacionSinCuenta } from '../../mail/plantillas';
import { PrismaService } from '../../prisma/prisma.service';
import { AvisosService } from '../notificaciones/avisos.service';
import type { InvitacionDto, OrganizacionDto } from './organizaciones.schemas';

/** Jerarquía de roles: un usuario solo gestiona a quienes tienen un rol menor que el suyo. */
const NIVEL: Record<RolOrganizacion, number> = { PROPIETARIO: 3, ADMINISTRADOR: 2, MIEMBRO: 1 };
const DIAS_INVITACION = 14;

/**
 * Empresas (organizaciones) con varios usuarios.
 * - PROPIETARIO: todo, incluido eliminar la empresa y nombrar otros propietarios.
 * - ADMINISTRADOR: edita los datos de la empresa, invita y gestiona miembros.
 * - MIEMBRO: ve la empresa y los cálculos compartidos con ella.
 * Siempre debe quedar al menos un propietario.
 */
@Injectable()
export class OrganizacionesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly avisos: AvisosService,
  ) {}

  async listar(usuarioId: string) {
    const membresias = await this.prisma.miembroOrganizacion.findMany({
      where: { usuarioId },
      include: { organizacion: { include: { _count: { select: { miembros: true, memorias: { where: { eliminadoAt: null } } } } } } },
      orderBy: { organizacion: { nombre: 'asc' } },
    });
    return membresias.map((m) => ({
      id: m.organizacion.id,
      nombre: m.organizacion.nombre,
      rut: m.organizacion.rut,
      rol: m.rol,
      miembros: m.organizacion._count.miembros,
      calculos: m.organizacion._count.memorias,
      desde: m.createdAt.toISOString(),
    }));
  }

  async crear(usuarioId: string, d: OrganizacionDto) {
    const rut = d.rut ? normalizarRut(d.rut) : null;
    if (rut && (await this.prisma.organizacion.findUnique({ where: { rut } }))) throw new ConflictException('Ya existe una empresa registrada con este RUT');
    const org = await this.prisma.organizacion.create({
      data: { nombre: d.nombre, rut, miembros: { create: { usuarioId, rol: 'PROPIETARIO' } } },
    });
    return this.obtener(usuarioId, org.id);
  }

  async obtener(usuarioId: string, id: string) {
    const rol = await this.exigirRol(usuarioId, id, 'MIEMBRO');
    const org = await this.prisma.organizacion.findUniqueOrThrow({
      where: { id },
      include: {
        miembros: { include: { usuario: { select: { id: true, nombreCompleto: true, email: true, rut: true, licenciaSecClase: true } } }, orderBy: { createdAt: 'asc' } },
        invitaciones: { where: { expiresAt: { gt: new Date() } }, include: { invitadoPor: { select: { nombreCompleto: true } } }, orderBy: { createdAt: 'desc' } },
        _count: { select: { memorias: { where: { eliminadoAt: null } } } },
      },
    });
    const gestiona = NIVEL[rol] >= NIVEL.ADMINISTRADOR;
    return {
      id: org.id,
      nombre: org.nombre,
      rut: org.rut,
      rol,
      calculos: org._count.memorias,
      createdAt: org.createdAt.toISOString(),
      miembros: org.miembros
        .sort((a, b) => NIVEL[b.rol] - NIVEL[a.rol] || a.usuario.nombreCompleto.localeCompare(b.usuario.nombreCompleto, 'es'))
        .map((m) => ({
          usuarioId: m.usuarioId,
          nombre: m.usuario.nombreCompleto,
          email: m.usuario.email,
          rut: m.usuario.rut,
          licenciaClase: m.usuario.licenciaSecClase,
          rol: m.rol,
          desde: m.createdAt.toISOString(),
        })),
      // Solo quien gestiona la empresa ve las invitaciones pendientes
      invitaciones: gestiona
        ? org.invitaciones.map((i) => ({ id: i.id, email: i.email, rol: i.rol, expiraEn: i.expiresAt.toISOString(), invitadoPor: i.invitadoPor?.nombreCompleto ?? null }))
        : [],
    };
  }

  async actualizar(usuarioId: string, id: string, d: OrganizacionDto) {
    await this.exigirRol(usuarioId, id, 'ADMINISTRADOR');
    const rut = d.rut ? normalizarRut(d.rut) : null;
    if (rut) {
      const otra = await this.prisma.organizacion.findUnique({ where: { rut } });
      if (otra && otra.id !== id) throw new ConflictException('Ya existe una empresa registrada con este RUT');
    }
    await this.prisma.organizacion.update({ where: { id }, data: { nombre: d.nombre, rut } });
    return this.obtener(usuarioId, id);
  }

  /** Los cálculos compartidos vuelven a ser solo de sus autores (no se borran). */
  async eliminar(usuarioId: string, id: string) {
    await this.exigirRol(usuarioId, id, 'PROPIETARIO');
    await this.prisma.organizacion.delete({ where: { id } });
  }

  async invitar(usuarioId: string, id: string, d: InvitacionDto) {
    const rol = await this.exigirRol(usuarioId, id, 'ADMINISTRADOR');
    if (NIVEL[d.rol] > NIVEL[rol]) throw new ForbiddenException('No puedes invitar con un rol mayor que el tuyo');
    const yaMiembro = await this.prisma.miembroOrganizacion.findFirst({ where: { organizacionId: id, usuario: { email: d.email } } });
    if (yaMiembro) throw new ConflictException('Esa persona ya es miembro de la empresa');

    const expiresAt = new Date(Date.now() + DIAS_INVITACION * 86_400_000);
    const inv = await this.prisma.invitacionOrganizacion.upsert({
      where: { organizacionId_email: { organizacionId: id, email: d.email } },
      create: { organizacionId: id, email: d.email, rol: d.rol, invitadoPorId: usuarioId, expiresAt },
      update: { rol: d.rol, invitadoPorId: usuarioId, expiresAt },
      include: { organizacion: { select: { nombre: true } }, invitadoPor: { select: { nombreCompleto: true } } },
    });
    const invitado = await this.prisma.user.findUnique({ where: { email: d.email }, select: { id: true } });
    const quien = inv.invitadoPor?.nombreCompleto ?? 'Un miembro';
    if (invitado) {
      const aviso = {
        usuarioId: invitado.id,
        titulo: 'Te invitaron a una empresa',
        mensaje: `${quien} te invitó a unirte a «${inv.organizacion.nombre}». Acepta la invitación en la sección Empresas.`,
        enlace: '/empresas',
      };
      await this.prisma.notificacion.create({ data: { ...aviso, tipo: 'INFO' } });
      this.avisos.avisar(aviso, 'cuenta');
    } else {
      const registro = this.avisos.url(`/registro?email=${encodeURIComponent(d.email)}`);
      this.avisos.enviarA(d.email, correoInvitacionSinCuenta(inv.organizacion.nombre, quien, registro, DIAS_INVITACION));
    }
    return { id: inv.id, email: inv.email, rol: inv.rol, expiraEn: inv.expiresAt.toISOString(), usuarioRegistrado: !!invitado };
  }

  async cancelarInvitacion(usuarioId: string, id: string, invitacionId: string) {
    await this.exigirRol(usuarioId, id, 'ADMINISTRADOR');
    const { count } = await this.prisma.invitacionOrganizacion.deleteMany({ where: { id: invitacionId, organizacionId: id } });
    if (!count) throw new NotFoundException('Invitación no encontrada');
  }

  async cambiarRol(usuarioId: string, id: string, objetivoId: string, nuevo: RolOrganizacion) {
    const rol = await this.exigirRol(usuarioId, id, 'ADMINISTRADOR');
    const objetivo = await this.miembro(id, objetivoId);
    if (objetivoId === usuarioId && rol !== 'PROPIETARIO') throw new ForbiddenException('No puedes cambiar tu propio rol');
    if (rol !== 'PROPIETARIO' && (NIVEL[objetivo.rol] >= NIVEL[rol] || NIVEL[nuevo] >= NIVEL[rol])) {
      throw new ForbiddenException('Solo un propietario puede gestionar administradores y propietarios');
    }
    if (objetivo.rol === 'PROPIETARIO' && nuevo !== 'PROPIETARIO') await this.exigirOtroPropietario(id, objetivoId);
    await this.prisma.miembroOrganizacion.update({ where: { organizacionId_usuarioId: { organizacionId: id, usuarioId: objetivoId } }, data: { rol: nuevo } });
    return this.obtener(usuarioId, id);
  }

  /** Quitar a un miembro o salir de la empresa (objetivoId = usuarioId). */
  async quitarMiembro(usuarioId: string, id: string, objetivoId: string) {
    const rol = await this.exigirRol(usuarioId, id, 'MIEMBRO');
    const objetivo = await this.miembro(id, objetivoId);
    if (objetivoId !== usuarioId) {
      if (NIVEL[rol] < NIVEL.ADMINISTRADOR) throw new ForbiddenException('No tienes permisos para quitar miembros');
      if (rol !== 'PROPIETARIO' && NIVEL[objetivo.rol] >= NIVEL[rol]) throw new ForbiddenException('Solo un propietario puede quitar administradores y propietarios');
    }
    if (objetivo.rol === 'PROPIETARIO') await this.exigirOtroPropietario(id, objetivoId);
    await this.prisma.$transaction([
      this.prisma.miembroOrganizacion.delete({ where: { organizacionId_usuarioId: { organizacionId: id, usuarioId: objetivoId } } }),
      // Sus proyectos dejan de estar compartidos con la empresa (no se borran)
      this.prisma.proyecto.updateMany({ where: { organizacionId: id, propietarioId: objetivoId }, data: { organizacionId: null } }),
    ]);
  }

  // ─────────────── Invitaciones recibidas ───────────────

  async invitacionesRecibidas(usuarioId: string) {
    const { email } = await this.prisma.user.findUniqueOrThrow({ where: { id: usuarioId }, select: { email: true } });
    const invs = await this.prisma.invitacionOrganizacion.findMany({
      where: { email, expiresAt: { gt: new Date() }, organizacion: { miembros: { none: { usuarioId } } } },
      include: { organizacion: { select: { id: true, nombre: true } }, invitadoPor: { select: { nombreCompleto: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return invs.map((i) => ({
      id: i.id,
      organizacion: i.organizacion,
      rol: i.rol,
      invitadoPor: i.invitadoPor?.nombreCompleto ?? null,
      expiraEn: i.expiresAt.toISOString(),
    }));
  }

  async responderInvitacion(usuarioId: string, invitacionId: string, aceptar: boolean) {
    const { email } = await this.prisma.user.findUniqueOrThrow({ where: { id: usuarioId }, select: { email: true } });
    const inv = await this.prisma.invitacionOrganizacion.findFirst({ where: { id: invitacionId, email } });
    if (!inv) throw new NotFoundException('Invitación no encontrada');
    if (inv.expiresAt <= new Date()) throw new BadRequestException('La invitación expiró. Pide que te inviten de nuevo');
    await this.prisma.$transaction([
      ...(aceptar
        ? [
            this.prisma.miembroOrganizacion.upsert({
              where: { organizacionId_usuarioId: { organizacionId: inv.organizacionId, usuarioId } },
              create: { organizacionId: inv.organizacionId, usuarioId, rol: inv.rol },
              update: {},
            }),
          ]
        : []),
      this.prisma.invitacionOrganizacion.delete({ where: { id: inv.id } }),
    ]);
    return aceptar ? { organizacionId: inv.organizacionId } : null;
  }

  // ─────────────── Ayudas ───────────────

  /** Rol del usuario en la organización; 404 si no es miembro (no revela que existe). */
  async exigirRol(usuarioId: string, organizacionId: string, minimo: RolOrganizacion): Promise<RolOrganizacion> {
    const m = await this.prisma.miembroOrganizacion.findUnique({ where: { organizacionId_usuarioId: { organizacionId, usuarioId } } });
    if (!m) throw new NotFoundException('Empresa no encontrada');
    if (NIVEL[m.rol] < NIVEL[minimo]) throw new ForbiddenException('No tienes permisos para esta acción en la empresa');
    return m.rol;
  }

  private async miembro(organizacionId: string, usuarioId: string) {
    const m = await this.prisma.miembroOrganizacion.findUnique({ where: { organizacionId_usuarioId: { organizacionId, usuarioId } } });
    if (!m) throw new NotFoundException('Miembro no encontrado');
    return m;
  }

  private async exigirOtroPropietario(organizacionId: string, excepto: string) {
    const otros = await this.prisma.miembroOrganizacion.count({ where: { organizacionId, rol: 'PROPIETARIO', usuarioId: { not: excepto } } });
    if (!otros) throw new BadRequestException('La empresa debe tener al menos un propietario. Nombra a otro propietario antes');
  }
}
