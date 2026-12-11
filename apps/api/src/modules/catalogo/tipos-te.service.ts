import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CategoriaDocumento, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { TipoTEDto } from './tipos-te.schemas';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const INCLUIR = {
  documentosRequeridos: { orderBy: { orden: 'asc' } },
  guia: { orderBy: { orden: 'asc' } },
  requisitos: { orderBy: { orden: 'asc' } },
  material: { select: { id: true, titulo: true, tipo: true, url: true }, orderBy: { publicadoAt: 'desc' } },
} satisfies Prisma.TipoTEInclude;

type TipoConDetalle = Prisma.TipoTEGetPayload<{ include: typeof INCLUIR }>;

export function tipoTEDto(t: TipoConDetalle) {
  return {
    id: t.id,
    codigo: t.codigo,
    nombre: t.nombre,
    descripcion: t.descripcion,
    activo: t.activo,
    referencial: t.referencial,
    documentosRequeridos: t.documentosRequeridos.map((d) => ({
      id: d.id,
      nombre: d.nombre,
      categoria: d.categoria,
      obligatorio: d.obligatorio,
      descripcion: d.descripcion ?? undefined,
    })),
    guia: t.guia.map((g) => ({ titulo: g.titulo, descripcion: g.descripcion })),
    requisitos: t.requisitos.map((r) => ({ id: r.id, texto: r.texto })),
    material: t.material.map((m) => ({ id: m.id, titulo: m.titulo, tipo: m.tipo, url: m.url })),
  };
}

/** Catálogo de tipos de declaración (TE1, TE2…) administrable por el administrador. */
@Injectable()
export class TiposTEService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(soloActivos: boolean) {
    const tipos = await this.prisma.tipoTE.findMany({ where: soloActivos ? { activo: true } : {}, include: INCLUIR });
    return tipos.sort((a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true })).map(tipoTEDto);
  }

  async obtener(id: string) {
    const t = await this.prisma.tipoTE.findUnique({ where: { id }, include: INCLUIR });
    if (!t) throw new NotFoundException('Tipo TE no encontrado');
    return tipoTEDto(t);
  }

  async crear(d: TipoTEDto) {
    await this.codigoUnico(d.codigo);
    const t = await this.prisma.tipoTE.create({
      data: {
        codigo: d.codigo,
        nombre: d.nombre,
        descripcion: d.descripcion,
        activo: d.activo,
        referencial: d.referencial,
        documentosRequeridos: { create: d.documentosRequeridos.map((x, orden) => ({ ...this.doc(x), orden })) },
        guia: { create: d.guia.map((g, orden) => ({ ...g, orden })) },
        requisitos: { create: d.requisitos.map((r, orden) => ({ texto: r.texto, orden })) },
      },
      include: INCLUIR,
    });
    return tipoTEDto(t);
  }

  /**
   * Actualiza conservando los ids existentes (los documentos cargados y los requisitos marcados
   * en proyectos siguen enlazados); los elementos quitados se eliminan.
   */
  async actualizar(id: string, d: TipoTEDto) {
    const actual = await this.prisma.tipoTE.findUnique({ where: { id }, include: INCLUIR });
    if (!actual) throw new NotFoundException('Tipo TE no encontrado');
    await this.codigoUnico(d.codigo, id);

    await this.prisma.$transaction(async (tx) => {
      await tx.tipoTE.update({ where: { id }, data: { codigo: d.codigo, nombre: d.nombre, descripcion: d.descripcion, activo: d.activo, referencial: d.referencial } });

      const docsActuales = new Set(actual.documentosRequeridos.map((x) => x.id));
      const docsConservados = d.documentosRequeridos.filter((x) => x.id && UUID.test(x.id) && docsActuales.has(x.id)).map((x) => x.id!);
      await tx.documentoRequerido.deleteMany({ where: { tipoTEId: id, id: { notIn: docsConservados } } });
      for (const [orden, x] of d.documentosRequeridos.entries()) {
        if (x.id && docsConservados.includes(x.id)) await tx.documentoRequerido.update({ where: { id: x.id }, data: { ...this.doc(x), orden } });
        else await tx.documentoRequerido.create({ data: { ...this.doc(x), orden, tipoTEId: id } });
      }

      const reqActuales = new Set(actual.requisitos.map((x) => x.id));
      const reqConservados = d.requisitos.filter((x) => x.id && UUID.test(x.id) && reqActuales.has(x.id)).map((x) => x.id!);
      await tx.requisitoTE.deleteMany({ where: { tipoTEId: id, id: { notIn: reqConservados } } });
      for (const [orden, x] of d.requisitos.entries()) {
        if (x.id && reqConservados.includes(x.id)) await tx.requisitoTE.update({ where: { id: x.id }, data: { texto: x.texto, orden } });
        else await tx.requisitoTE.create({ data: { texto: x.texto, orden, tipoTEId: id } });
      }

      // Los pasos de la guía se actualizan por posición (conservan los pliegos RIC enlazados)
      for (const [orden, g] of d.guia.entries()) {
        const existente = actual.guia[orden];
        if (existente) await tx.guiaDeclaracion.update({ where: { id: existente.id }, data: { ...g, orden } });
        else await tx.guiaDeclaracion.create({ data: { ...g, orden, tipoTEId: id } });
      }
      const sobrantes = actual.guia.slice(d.guia.length).map((g) => g.id);
      if (sobrantes.length) await tx.guiaDeclaracion.deleteMany({ where: { id: { in: sobrantes } } });
    });
    return this.obtener(id);
  }

  async eliminar(id: string) {
    const enUso = await this.prisma.proyecto.count({ where: { tipoTEId: id } });
    if (enUso) throw new ConflictException(`No se puede eliminar: ${enUso} proyecto(s) usan este tipo. Desactívalo en su lugar.`);
    await this.prisma.tipoTE.delete({ where: { id } }).catch(() => {
      throw new NotFoundException('Tipo TE no encontrado');
    });
  }

  async proyectosPorTipo(): Promise<Record<string, number>> {
    const g = await this.prisma.proyecto.groupBy({ by: ['tipoTEId'], where: { eliminadoAt: null }, _count: true });
    return Object.fromEntries(g.map((x) => [x.tipoTEId, x._count]));
  }

  private doc(x: TipoTEDto['documentosRequeridos'][number]) {
    return { nombre: x.nombre, categoria: x.categoria as CategoriaDocumento, obligatorio: x.obligatorio, descripcion: x.descripcion || null };
  }

  private async codigoUnico(codigo: string, exceptoId?: string) {
    const otro = await this.prisma.tipoTE.findFirst({ where: { codigo: { equals: codigo, mode: 'insensitive' }, id: exceptoId ? { not: exceptoId } : undefined } });
    if (otro) throw new ConflictException(`Ya existe un tipo con el código ${codigo}`);
  }
}
