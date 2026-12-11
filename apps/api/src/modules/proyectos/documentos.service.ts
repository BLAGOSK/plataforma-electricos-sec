import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { errorTipoArchivo } from '@electricos/shared';
import type { CategoriaDocumento, Prisma } from '@prisma/client';
import { ENV } from '../../config/config.module';
import type { Env } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../storage/storage.service';
import type { ArchivoSubido } from '../auth/auth.service';
import type { UsuarioToken } from '../auth/usuario-actual.decorator';
import { revisionValida, type NuevaRevisionDto, type NuevoDocumentoDto } from './proyectos.schemas';
import { ProyectosService, type ProyectoCompleto } from './proyectos.service';

const INCLUIR = {
  revisiones: { orderBy: { createdAt: 'asc' }, include: { subidoPor: { select: { nombreCompleto: true } } } },
} satisfies Prisma.DocumentoInclude;
type DocumentoCompleto = Prisma.DocumentoGetPayload<{ include: typeof INCLUIR }>;

/** Las URLs de los listados duran 1 h: la vista puede quedar abierta mientras se trabaja. */
const TTL_URL_SEG = 3600;

/**
 * Control documental: documentos del proyecto con revisiones inmutables (A, B… o 0, 1…).
 * Una sola revisión vigente por documento (índice único parcial en la base).
 */
@Injectable()
export class DocumentosService {
  private readonly logger = new Logger(DocumentosService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly proyectos: ProyectosService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async listar(u: UsuarioToken, proyectoId: string) {
    await this.proyectos.cargar(u, proyectoId);
    const docs = await this.prisma.documento.findMany({ where: { proyectoId }, include: INCLUIR, orderBy: { createdAt: 'asc' } });
    return Promise.all(docs.map((d) => this.dto(d)));
  }

  async obtener(u: UsuarioToken, id: string) {
    return this.dto(await this.cargar(u, id));
  }

  async crear(u: UsuarioToken, proyectoId: string, d: NuevoDocumentoDto, archivo: ArchivoSubido | undefined) {
    const proyecto = await this.proyectos.cargar(u, proyectoId);
    if (!revisionValida(d.esquemaRevision, d.codigo)) throw new BadRequestException('Número de revisión no válido');
    if (d.documentoRequeridoId) {
      const req = await this.prisma.documentoRequerido.findFirst({ where: { id: d.documentoRequeridoId, tipoTEId: proyecto.tipoTEId } });
      if (!req) throw new BadRequestException('El documento requerido no corresponde al tipo de declaración del proyecto');
    }
    const guardado = await this.subir(proyectoId, archivo);
    try {
      const doc = await this.prisma.$transaction(async (tx) => {
        const creado = await tx.documento.create({
          data: {
            proyectoId,
            nombre: d.nombre,
            categoria: d.categoria as CategoriaDocumento,
            documentoRequeridoId: d.documentoRequeridoId ?? null,
            esquemaRevision: d.esquemaRevision,
            revisiones: { create: { ...guardado, codigo: d.codigo, comentario: d.comentario || 'Emisión inicial.', subidoPorId: u.id, esVigente: true } },
          },
          include: INCLUIR,
        });
        await this.tocarProyecto(tx, proyectoId);
        return creado;
      });
      await this.avisarPropietario(u, proyecto, `Nuevo documento: ${d.nombre}`, d.codigo);
      return this.dto(doc);
    } catch (e) {
      await this.storage.eliminar(guardado.objectKey).catch(() => undefined);
      throw e;
    }
  }

  async subirRevision(u: UsuarioToken, documentoId: string, d: NuevaRevisionDto, archivo: ArchivoSubido | undefined) {
    const doc = await this.cargar(u, documentoId);
    if (!revisionValida(doc.esquemaRevision, d.codigo)) throw new BadRequestException('Número de revisión no válido');
    if (doc.revisiones.some((r) => r.codigo === d.codigo)) throw new ConflictException(`La revisión ${d.codigo} ya existe para este documento`);
    const guardado = await this.subir(doc.proyectoId, archivo);
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.revisionDocumento.updateMany({ where: { documentoId, esVigente: true }, data: { esVigente: false } });
        await tx.revisionDocumento.create({ data: { ...guardado, documentoId, codigo: d.codigo, comentario: d.comentario, subidoPorId: u.id, esVigente: true } });
        await tx.documento.update({ where: { id: documentoId }, data: { updatedAt: new Date() } });
        await this.tocarProyecto(tx, doc.proyectoId);
      });
    } catch (e) {
      await this.storage.eliminar(guardado.objectKey).catch(() => undefined);
      throw e;
    }
    await this.avisarPropietario(u, await this.proyectos.cargar(u, doc.proyectoId), `Nueva revisión de ${doc.nombre}`, d.codigo);
    return this.obtener(u, documentoId);
  }

  /** En un proyecto compartido, el propietario sabe cuándo otro miembro sube documentos. */
  private async avisarPropietario(u: UsuarioToken, proyecto: ProyectoCompleto, que: string, revision: string) {
    if (proyecto.propietarioId === u.id) return;
    const autor = await this.prisma.user.findUniqueOrThrow({ where: { id: u.id }, select: { nombreCompleto: true } });
    await this.proyectos.avisarParticipantes(
      u,
      proyecto,
      'Documento nuevo en tu proyecto',
      `${autor.nombreCompleto} subió «${que}» (revisión ${revision}) en «${proyecto.nombre}».`,
      [['Proyecto', `${proyecto.codigo} · ${proyecto.nombre}`], ['Documento', que], ['Revisión', revision]],
      true,
    );
  }

  async eliminar(u: UsuarioToken, documentoId: string) {
    const doc = await this.cargar(u, documentoId);
    await this.prisma.$transaction(async (tx) => {
      await tx.documento.delete({ where: { id: documentoId } });
      await this.tocarProyecto(tx, doc.proyectoId, false);
    });
    for (const r of doc.revisiones) {
      await this.storage.eliminar(r.objectKey).catch((e: Error) => this.logger.warn(`No se pudo borrar ${r.objectKey}: ${e.message}`));
    }
  }

  private async cargar(u: UsuarioToken, id: string): Promise<DocumentoCompleto> {
    const doc = await this.prisma.documento.findUnique({ where: { id }, include: INCLUIR });
    if (!doc) throw new NotFoundException('Documento no encontrado');
    await this.proyectos.cargar(u, doc.proyectoId);
    return doc;
  }

  private async subir(proyectoId: string, archivo: ArchivoSubido | undefined) {
    if (!archivo) throw new BadRequestException('Adjunta el archivo');
    const error = errorTipoArchivo(archivo.originalname, archivo.mimetype);
    if (error) throw new BadRequestException(error);
    if (archivo.size > this.env.MAX_UPLOAD_MB * 1024 * 1024) throw new BadRequestException(`El archivo supera ${this.env.MAX_UPLOAD_MB} MB`);
    return this.storage.guardar(`proyectos/${proyectoId}`, archivo.buffer, archivo.originalname, archivo.mimetype);
  }

  /** Actualiza la fecha del proyecto; subir documentación a un borrador lo pasa a «en desarrollo». */
  private async tocarProyecto(tx: Prisma.TransactionClient, proyectoId: string, avanzar = true) {
    const p = await tx.proyecto.findUniqueOrThrow({ where: { id: proyectoId }, select: { estado: true } });
    await tx.proyecto.update({ where: { id: proyectoId }, data: { updatedAt: new Date(), ...(avanzar && p.estado === 'BORRADOR' ? { estado: 'EN_DESARROLLO' as const } : {}) } });
  }

  private async dto(d: DocumentoCompleto) {
    return {
      id: d.id,
      proyectoId: d.proyectoId,
      nombre: d.nombre,
      categoria: d.categoria,
      documentoRequeridoId: d.documentoRequeridoId,
      esquemaRevision: d.esquemaRevision,
      createdAt: d.createdAt.toISOString(),
      revisiones: await Promise.all(
        d.revisiones.map(async (r) => ({
          id: r.id,
          codigo: r.codigo,
          comentario: r.comentario,
          esVigente: r.esVigente,
          createdAt: r.createdAt.toISOString(),
          autorNombre: r.subidoPor.nombreCompleto,
          archivo: {
            id: r.id,
            nombreOriginal: r.nombreOriginal,
            mimeType: r.mimeType,
            tamano: r.tamano,
            url: (await this.storage.urlDescarga(r.objectKey, r.nombreOriginal, true, TTL_URL_SEG).catch(() => null))?.url ?? null,
          },
        })),
      ),
    };
  }
}
