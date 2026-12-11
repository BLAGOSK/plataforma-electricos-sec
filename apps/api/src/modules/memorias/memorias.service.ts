import { Injectable, NotFoundException } from '@nestjs/common';
import { NORMATIVA_VIGENTE } from '@electricos/shared';
import type { MemoriaCalculo, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { VERSION_API } from '../../version';
import { OrganizacionesService } from '../organizaciones/organizaciones.service';
import type { CompartirMemoriasDto, CrearMemoriaDto, FiltrosMemoriasDto, ImportarMemoriasDto, MemoriaDto } from './memorias.schemas';

/** Forma que consume el frontend (MemoriaGuardada). */
export interface MemoriaGuardadaDto {
  id: string;
  fecha: string;
  proyectoId?: string;
  proyectoNombre?: string;
  versionNormativa: string;
  versionPlataforma: string;
  /** Empresa con la que está compartido */
  organizacion?: { id: string; nombre: string };
  autor: { id: string; nombre: string };
  /** true si el usuario en sesión es el autor (puede eliminar o dejar de compartir) */
  propia: boolean;
  memoria: MemoriaDto;
}

const INCLUIR = { organizacion: { select: { id: true, nombre: true } }, usuario: { select: { id: true, nombreCompleto: true } } } as const;
type MemoriaConRelaciones = MemoriaCalculo & { organizacion: { id: string; nombre: string } | null; usuario: { id: string; nombreCompleto: string } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIMITE_LISTADO = 1000;

export function memoriaDto(m: MemoriaConRelaciones, usuarioId: string): MemoriaGuardadaDto {
  return {
    organizacion: m.organizacion ?? undefined,
    autor: { id: m.usuario.id, nombre: m.usuario.nombreCompleto },
    propia: m.usuarioId === usuarioId,
    id: m.id,
    fecha: m.calculadoAt.toISOString(),
    proyectoId: m.proyectoId ?? m.proyectoRef ?? undefined,
    proyectoNombre: m.proyectoNombre ?? undefined,
    versionNormativa: m.versionNormativa,
    versionPlataforma: m.versionPlataforma,
    memoria: m.datos as unknown as MemoriaDto,
  };
}

/**
 * Cálculos guardados por usuario. Visibles para su autor y, si se asocian a una organización,
 * para los miembros de ella. Se eliminan de forma lógica (eliminadoAt) para conservar trazabilidad.
 */
@Injectable()
export class MemoriasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orgs: OrganizacionesService,
  ) {}

  /** Cálculos que el usuario puede ver: los suyos y los de sus organizaciones. */
  private visibles(usuarioId: string): Prisma.MemoriaCalculoWhereInput {
    return {
      eliminadoAt: null,
      OR: [{ usuarioId }, { organizacion: { miembros: { some: { usuarioId } } } }],
    };
  }

  async listar(usuarioId: string, f: FiltrosMemoriasDto): Promise<MemoriaGuardadaDto[]> {
    const filas = await this.prisma.memoriaCalculo.findMany({
      where: {
        AND: [
          this.visibles(usuarioId),
          f.extension ? { extension: f.extension } : {},
          f.proyecto ? { OR: [{ proyectoId: UUID.test(f.proyecto) ? f.proyecto : undefined }, { proyectoRef: f.proyecto }] } : {},
        ],
      },
      orderBy: { calculadoAt: 'desc' },
      take: LIMITE_LISTADO,
      include: INCLUIR,
    });
    return filas.map((m) => memoriaDto(m, usuarioId));
  }

  async obtener(usuarioId: string, id: string): Promise<MemoriaGuardadaDto> {
    const m = await this.prisma.memoriaCalculo.findFirst({ where: { AND: [{ id }, this.visibles(usuarioId)] }, include: INCLUIR });
    if (!m) throw new NotFoundException('Cálculo no encontrado');
    return memoriaDto(m, usuarioId);
  }

  async crear(usuarioId: string, { memoria, proyecto, organizacionId }: CrearMemoriaDto): Promise<MemoriaGuardadaDto> {
    if (organizacionId) await this.orgs.exigirRol(usuarioId, organizacionId, 'MIEMBRO');
    const vinculo = await this.vincularProyecto(usuarioId, proyecto?.id);
    const m = await this.prisma.memoriaCalculo.create({
      data: { ...this.campos(usuarioId, memoria), ...vinculo, proyectoNombre: proyecto?.nombre || null, organizacionId: organizacionId ?? null },
      include: INCLUIR,
    });
    return memoriaDto(m, usuarioId);
  }

  /**
   * Sube los cálculos que estaban guardados en el navegador. Es idempotente: un idLocal ya
   * importado por el mismo usuario se omite, así reintentar o iniciar sesión en otro equipo
   * con los mismos datos no genera duplicados.
   */
  async importar(usuarioId: string, { items }: ImportarMemoriasDto): Promise<{ importadas: number; omitidas: number }> {
    if (!items.length) return { importadas: 0, omitidas: 0 };
    const vinculos = new Map<string, Awaited<ReturnType<MemoriasService['vincularProyecto']>>>();
    for (const id of new Set(items.map((i) => i.proyectoId).filter((x): x is string => !!x))) {
      vinculos.set(id, await this.vincularProyecto(usuarioId, id));
    }
    const { count } = await this.prisma.memoriaCalculo.createMany({
      data: items.map((i) => ({
        ...this.campos(usuarioId, i.memoria),
        ...(i.proyectoId ? vinculos.get(i.proyectoId) : {}),
        proyectoNombre: i.proyectoNombre || null,
        idLocal: i.idLocal,
        calculadoAt: new Date(i.fecha),
      })),
      skipDuplicates: true,
    });
    return { importadas: count, omitidas: items.length - count };
  }

  /** Comparte (o deja de compartir) cálculos propios con una empresa de la que es miembro. */
  async compartir(usuarioId: string, { ids, organizacionId }: CompartirMemoriasDto): Promise<number> {
    if (organizacionId) await this.orgs.exigirRol(usuarioId, organizacionId, 'MIEMBRO');
    const { count } = await this.prisma.memoriaCalculo.updateMany({
      where: { id: { in: ids }, usuarioId, eliminadoAt: null },
      data: { organizacionId },
    });
    return count;
  }

  /** Elimina (lógicamente) los cálculos del usuario. Devuelve cuántos se eliminaron. */
  async eliminar(usuarioId: string, ids: string[]): Promise<number> {
    const { count } = await this.prisma.memoriaCalculo.updateMany({
      where: { id: { in: ids }, usuarioId, eliminadoAt: null },
      data: { eliminadoAt: new Date() },
    });
    return count;
  }

  private campos(usuarioId: string, memoria: MemoriaDto) {
    const versionNormativa = memoria.versionNormativa || NORMATIVA_VIGENTE.codigo;
    return {
      usuarioId,
      extension: memoria.extension,
      herramienta: memoria.herramienta,
      titulo: memoria.titulo,
      resumen: memoria.resumen,
      cumple: memoria.cumple,
      normativa: memoria.normativa,
      versionNormativa,
      versionPlataforma: VERSION_API,
      datos: { ...memoria, versionNormativa } as Prisma.InputJsonValue,
    };
  }

  /**
   * Si el proyecto ya existe en la base de datos y es del usuario, se enlaza por clave foránea;
   * si no (proyecto aún local del cliente), se guarda su identificador como referencia.
   */
  private async vincularProyecto(usuarioId: string, id: string | undefined): Promise<{ proyectoId: string | null; proyectoRef: string | null }> {
    if (!id) return { proyectoId: null, proyectoRef: null };
    if (UUID.test(id)) {
      const p = await this.prisma.proyecto.findFirst({ where: { id, propietarioId: usuarioId, eliminadoAt: null }, select: { id: true } });
      if (p) return { proyectoId: p.id, proyectoRef: null };
    }
    return { proyectoId: null, proyectoRef: id };
  }
}
