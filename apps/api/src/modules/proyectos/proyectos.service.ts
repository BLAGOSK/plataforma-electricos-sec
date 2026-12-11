import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { normalizarRut } from '@electricos/shared';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { UsuarioToken } from '../auth/usuario-actual.decorator';
import type { EstadoDto, FiltrosProyectosDto, ProyectoDto } from './proyectos.schemas';

const INCLUIR = {
  tipoTE: { select: { id: true, codigo: true, nombre: true, documentosRequeridos: { where: { obligatorio: true }, select: { id: true } } } },
  propietario: { select: { nombreCompleto: true } },
  requisitos: { select: { requisitoId: true } },
  documentos: { select: { documentoRequeridoId: true } },
} satisfies Prisma.ProyectoInclude;

type ProyectoCompleto = Prisma.ProyectoGetPayload<{ include: typeof INCLUIR }>;

export function proyectoDto(p: ProyectoCompleto) {
  const requeridos = p.tipoTE.documentosRequeridos.map((d) => d.id);
  const cargados = new Set(p.documentos.map((d) => d.documentoRequeridoId).filter(Boolean));
  return {
    id: p.id,
    codigo: p.codigo,
    propietarioId: p.propietarioId,
    propietarioNombre: p.propietario.nombreCompleto,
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
 * Proyectos de declaración. El eléctrico ve y edita los suyos; el administrador ve todos (y puede
 * gestionarlos para soporte). Se eliminan de forma lógica para conservar la trazabilidad.
 */
@Injectable()
export class ProyectosService {
  constructor(private readonly prisma: PrismaService) {}

  private alcance(u: UsuarioToken): Prisma.ProyectoWhereInput {
    return u.rol === 'ADMIN' ? { eliminadoAt: null } : { eliminadoAt: null, propietarioId: u.id };
  }

  async listar(u: UsuarioToken, f: FiltrosProyectosDto) {
    const q = f.q?.trim();
    const filas = await this.prisma.proyecto.findMany({
      where: {
        AND: [
          this.alcance(u),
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
    return filas.map(proyectoDto);
  }

  async contarPorEstado(u: UsuarioToken) {
    const g = await this.prisma.proyecto.groupBy({ by: ['estado'], where: this.alcance(u), _count: true });
    const base = { BORRADOR: 0, EN_DESARROLLO: 0, LISTO_PARA_DECLARAR: 0, DECLARADO: 0 };
    g.forEach((x) => (base[x.estado] = x._count));
    return base;
  }

  async obtener(u: UsuarioToken, id: string) {
    return proyectoDto(await this.cargar(u, id));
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
        return proyectoDto(p);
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
    return proyectoDto(p);
  }

  async cambiarEstado(u: UsuarioToken, id: string, d: EstadoDto) {
    await this.cargar(u, id);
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
    return proyectoDto(p);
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
    await this.cargar(u, id);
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
