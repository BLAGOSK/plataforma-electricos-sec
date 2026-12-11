import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { normalizarRut } from '@electricos/shared';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { UsuarioToken } from '../auth/usuario-actual.decorator';
import { AvisosService } from '../notificaciones/avisos.service';
import type { EstadoDto, FiltrosProyectosDto, ProyectoDto } from './proyectos.schemas';

const INCLUIR = {
  tipoTE: { select: { id: true, codigo: true, nombre: true, documentosRequeridos: { where: { obligatorio: true }, select: { id: true } } } },
  propietario: { select: { nombreCompleto: true } },
  organizacion: { select: { id: true, nombre: true, miembros: { select: { usuarioId: true, rol: true } } } },
  requisitos: { select: { requisitoId: true } },
  documentos: { select: { documentoRequeridoId: true } },
} satisfies Prisma.ProyectoInclude;

export type ProyectoCompleto = Prisma.ProyectoGetPayload<{ include: typeof INCLUIR }>;

export const ETIQUETA_ESTADO: Record<string, string> = {
  BORRADOR: 'Borrador',
  EN_DESARROLLO: 'En desarrollo',
  LISTO_PARA_DECLARAR: 'Listo para declarar',
  DECLARADO: 'Declarado',
};

/**
 * Quién gestiona un proyecto (compartir con la empresa y eliminar): su propietario, el administrador
 * de la plataforma o un administrador/propietario de la empresa con la que está compartido.
 */
export function puedeGestionar(u: UsuarioToken, p: ProyectoCompleto): boolean {
  if (u.rol === 'ADMIN' || p.propietarioId === u.id) return true;
  const rol = p.organizacion?.miembros.find((m) => m.usuarioId === u.id)?.rol;
  return rol === 'PROPIETARIO' || rol === 'ADMINISTRADOR';
}

export function proyectoDto(p: ProyectoCompleto, u?: UsuarioToken) {
  const requeridos = p.tipoTE.documentosRequeridos.map((d) => d.id);
  const cargados = new Set(p.documentos.map((d) => d.documentoRequeridoId).filter(Boolean));
  return {
    id: p.id,
    codigo: p.codigo,
    propietarioId: p.propietarioId,
    propietarioNombre: p.propietario.nombreCompleto,
    organizacion: p.organizacion ? { id: p.organizacion.id, nombre: p.organizacion.nombre } : null,
    puedoGestionar: u ? puedeGestionar(u, p) : false,
    nombre: p.nombre,
    descripcion: p.descripcion,
    cliente: { nombre: p.clienteNombre, rut: p.clienteRut, email: p.clienteEmail, telefono: p.clienteTelefono },
    direccion: p.direccion,
    comuna: p.comuna,
    region: p.region,
    potenciaKw: Number(p.potenciaKw),
    tipoTE: { id: p.tipoTE.id, codigo: p.tipoTE.codigo, nombre: p.tipoTE.nombre },
    estado: p.estado,
    folioSec: p.folioSec,
    fechaDeclaracion: p.fechaDeclaracion?.toISOString() ?? null,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    requisitosCumplidos: p.requisitos.map((r) => r.requisitoId),
    docsRequeridos: requeridos.length,
    docsCargados: requeridos.filter((id) => cargados.has(id)).length,
    totalDocumentos: p.documentos.length,
  };
}

/**
 * Proyectos de declaración. El eléctrico ve y edita los suyos y los compartidos con sus empresas
 * (los miembros colaboran: documentos, checklist y estado); el administrador ve todos (y puede
 * gestionarlos para soporte). Se eliminan de forma lógica para conservar la trazabilidad.
 */
@Injectable()
export class ProyectosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly avisos: AvisosService,
  ) {}

  private alcance(u: UsuarioToken): Prisma.ProyectoWhereInput {
    if (u.rol === 'ADMIN') return { eliminadoAt: null };
    return { eliminadoAt: null, OR: [{ propietarioId: u.id }, { organizacion: { miembros: { some: { usuarioId: u.id } } } }] };
  }

  async listar(u: UsuarioToken, f: FiltrosProyectosDto) {
    const q = f.q?.trim();
    const filas = await this.prisma.proyecto.findMany({
      where: {
        AND: [
          this.alcance(u),
          f.ambito === 'mios' ? { propietarioId: u.id } : f.ambito === 'empresa' ? { organizacionId: { not: null }, propietarioId: { not: u.id } } : {},
          f.estado ? { estado: f.estado } : {},
          f.tipoTEId ? { tipoTEId: f.tipoTEId } : {},
          q
            ? {
                OR: [
                  { nombre: { contains: q, mode: 'insensitive' } },
                  { codigo: { contains: q, mode: 'insensitive' } },
                  { clienteNombre: { contains: q, mode: 'insensitive' } },
                  { comuna: { contains: q, mode: 'insensitive' } },
                  { direccion: { contains: q, mode: 'insensitive' } },
                  { tipoTE: { codigo: { contains: q, mode: 'insensitive' } } },
                ],
              }
            : {},
        ],
      },
      include: INCLUIR,
      orderBy: { updatedAt: 'desc' },
      take: 500,
    });
    return filas.map((p) => proyectoDto(p, u));
  }

  async contarPorEstado(u: UsuarioToken) {
    const g = await this.prisma.proyecto.groupBy({ by: ['estado'], where: this.alcance(u), _count: true });
    const base = { BORRADOR: 0, EN_DESARROLLO: 0, LISTO_PARA_DECLARAR: 0, DECLARADO: 0 };
    g.forEach((x) => (base[x.estado] = x._count));
    return base;
  }

  async obtener(u: UsuarioToken, id: string) {
    return proyectoDto(await this.cargar(u, id), u);
  }

  async crear(u: UsuarioToken, d: ProyectoDto) {
    await this.exigirTipoActivo(d.tipoTEId);
    // El código correlativo por año puede chocar si dos proyectos se crean a la vez: se reintenta.
    for (let intento = 0; intento < 5; intento++) {
      try {
        const p = await this.prisma.proyecto.create({
          data: { ...this.datos(d), codigo: await this.siguienteCodigo(), propietarioId: u.id, tipoTEId: d.tipoTEId },
          include: INCLUIR,
        });
        return proyectoDto(p, u);
      } catch (e) {
        if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e;
      }
    }
    throw new Error('No se pudo generar el código del proyecto');
  }

  async actualizar(u: UsuarioToken, id: string, d: ProyectoDto) {
    const actual = await this.cargar(u, id);
    if (d.tipoTEId !== actual.tipoTEId) await this.exigirTipoActivo(d.tipoTEId);
    const p = await this.prisma.proyecto.update({ where: { id }, data: { ...this.datos(d), tipoTEId: d.tipoTEId }, include: INCLUIR });
    return proyectoDto(p, u);
  }

  async cambiarEstado(u: UsuarioToken, id: string, d: EstadoDto) {
    const antes = await this.cargar(u, id);
    const declarado = d.estado === 'DECLARADO';
    const p = await this.prisma.proyecto.update({
      where: { id },
      data: {
        estado: d.estado,
        folioSec: declarado ? d.folioSec! : null,
        fechaDeclaracion: declarado ? new Date(d.fechaDeclaracion ?? Date.now()) : null,
      },
      include: INCLUIR,
    });
    if (antes.estado !== d.estado) {
      await this.avisarParticipantes(u, p, 'Cambio de estado del proyecto', `«${p.nombre}» pasó a «${ETIQUETA_ESTADO[d.estado]}».`, [
        ['Proyecto', `${p.codigo} · ${p.nombre}`],
        ['Estado anterior', ETIQUETA_ESTADO[antes.estado] ?? antes.estado],
        ['Estado nuevo', ETIQUETA_ESTADO[d.estado] ?? d.estado],
        ...(d.estado === 'DECLARADO' && d.folioSec ? ([['Folio SEC', d.folioSec]] as [string, string][]) : []),
      ]);
    }
    return proyectoDto(p, u);
  }

  /**
   * Comparte el proyecto con una empresa de la que el usuario es miembro, o deja de compartirlo
   * (organizacionId = null). Avisa a los miembros de la empresa.
   */
  async compartir(u: UsuarioToken, id: string, organizacionId: string | null) {
    const p = await this.cargar(u, id);
    if (!puedeGestionar(u, p)) throw new ForbiddenException('Solo el propietario del proyecto o un administrador de la empresa puede cambiar con quién se comparte');
    if (organizacionId) {
      const miembro = await this.prisma.miembroOrganizacion.findUnique({ where: { organizacionId_usuarioId: { organizacionId, usuarioId: u.id } } });
      // El propietario también debe ser miembro: si no, al salir de la empresa perdería el control
      const propietarioMiembro = await this.prisma.miembroOrganizacion.findUnique({ where: { organizacionId_usuarioId: { organizacionId, usuarioId: p.propietarioId } } });
      if (!miembro || !propietarioMiembro) throw new BadRequestException('Solo puedes compartir con una empresa de la que tú y el propietario del proyecto son miembros');
    }
    const act = await this.prisma.proyecto.update({ where: { id }, data: { organizacionId }, include: INCLUIR });
    if (organizacionId && organizacionId !== p.organizacionId) {
      await this.avisarParticipantes(u, act, 'Proyecto compartido con tu empresa', `Se compartió «${act.nombre}» con «${act.organizacion!.nombre}». Ya puedes verlo y colaborar en sus documentos.`, [
        ['Proyecto', `${act.codigo} · ${act.nombre}`],
        ['Propietario', act.propietario.nombreCompleto],
        ['Tipo', `${act.tipoTE.codigo} · ${act.tipoTE.nombre}`],
      ]);
    }
    return proyectoDto(act, u);
  }

  /**
   * Notificación (y correo según la preferencia «Proyectos») a quienes participan en el proyecto
   * compartido: propietario y miembros de la empresa, salvo quien hizo el cambio.
   */
  async avisarParticipantes(u: UsuarioToken, p: ProyectoCompleto, titulo: string, mensaje: string, detalle?: [string, string][], soloPropietario = false) {
    const ids = new Set<string>([p.propietarioId, ...(soloPropietario ? [] : (p.organizacion?.miembros.map((m) => m.usuarioId) ?? []))]);
    ids.delete(u.id);
    if (!ids.size) return;
    const enlace = `/proyectos/${p.id}/resumen`;
    await this.prisma.notificacion.createMany({ data: [...ids].map((usuarioId) => ({ usuarioId, tipo: 'INFO' as const, titulo, mensaje, enlace })) });
    for (const usuarioId of ids) this.avisos.avisar({ usuarioId, titulo, mensaje, enlace }, 'proyectos', { detalle });
  }

  /** Marca o desmarca un requisito del checklist de apoyo. Devuelve los requisitos cumplidos. */
  async alternarRequisito(u: UsuarioToken, id: string, requisitoId: string): Promise<string[]> {
    const p = await this.cargar(u, id);
    const req = await this.prisma.requisitoTE.findFirst({ where: { id: requisitoId, tipoTEId: p.tipoTEId } });
    if (!req) throw new NotFoundException('Requisito no encontrado para este tipo de declaración');
    const clave = { proyectoId_requisitoId: { proyectoId: id, requisitoId } };
    if (p.requisitos.some((r) => r.requisitoId === requisitoId)) await this.prisma.proyectoRequisito.delete({ where: clave });
    else await this.prisma.proyectoRequisito.create({ data: { proyectoId: id, requisitoId } });
    const r = await this.prisma.proyectoRequisito.findMany({ where: { proyectoId: id }, select: { requisitoId: true } });
    return r.map((x) => x.requisitoId);
  }

  async eliminar(u: UsuarioToken, id: string) {
    const p = await this.cargar(u, id);
    if (!puedeGestionar(u, p)) throw new ForbiddenException('Solo el propietario del proyecto o un administrador de la empresa puede eliminarlo');
    await this.prisma.proyecto.update({ where: { id }, data: { eliminadoAt: new Date() } });
  }

  /** Proyecto visible para el usuario; 404 si no existe o es ajeno (no revela que existe). */
  async cargar(u: UsuarioToken, id: string): Promise<ProyectoCompleto> {
    const p = await this.prisma.proyecto.findFirst({ where: { AND: [{ id }, this.alcance(u)] }, include: INCLUIR });
    if (!p) throw new NotFoundException('Proyecto no encontrado');
    return p;
  }

  private datos(d: ProyectoDto) {
    return {
      nombre: d.nombre,
      descripcion: d.descripcion,
      clienteNombre: d.cliente.nombre,
      clienteRut: d.cliente.rut ? normalizarRut(d.cliente.rut) : null,
      clienteEmail: d.cliente.email,
      clienteTelefono: d.cliente.telefono,
      direccion: d.direccion,
      comuna: d.comuna,
      region: d.region,
      potenciaKw: d.potenciaKw,
    };
  }

  private async exigirTipoActivo(tipoTEId: string) {
    const t = await this.prisma.tipoTE.findUnique({ where: { id: tipoTEId }, select: { activo: true } });
    if (!t) throw new NotFoundException('Tipo de declaración no encontrado');
    if (!t.activo) throw new ForbiddenException('Ese tipo de declaración está desactivado');
  }

  /** PRY-AAAA-NNN correlativo por año. */
  private async siguienteCodigo(): Promise<string> {
    const anio = new Date().getFullYear();
    const prefijo = `PRY-${anio}-`;
    const ultimo = await this.prisma.proyecto.findFirst({ where: { codigo: { startsWith: prefijo } }, orderBy: { codigo: 'desc' }, select: { codigo: true } });
    const n = (Number(ultimo?.codigo.slice(prefijo.length)) || 0) + 1;
    return `${prefijo}${String(n).padStart(3, '0')}`;
  }
}
