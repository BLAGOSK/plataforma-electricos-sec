import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { errorTipoArchivo } from '@electricos/shared';
import type { CategoriaMaterial, CategoriaNormativa, Prisma } from '@prisma/client';
import { ENV } from '../../config/config.module';
import type { Env } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService, type ArchivoGuardado } from '../../storage/storage.service';
import type { ArchivoSubido } from '../auth/auth.service';
import type { DocumentoDto, FiltrosDto, VideoDto } from './aprendizaje.schemas';

const TTL_URL_SEG = 3600;
const MAX_MATERIALES = 10;

const INCLUIR_DOC = { tiposTE: { select: { id: true } } } satisfies Prisma.DocumentoNormativoInclude;
type DocCompleto = Prisma.DocumentoNormativoGetPayload<{ include: typeof INCLUIR_DOC }>;
const INCLUIR_VIDEO = { tiposTE: { select: { id: true } }, adjuntos: true } satisfies Prisma.MaterialApoyoInclude;
type VideoCompleto = Prisma.MaterialApoyoGetPayload<{ include: typeof INCLUIR_VIDEO }>;

const CATEGORIAS_NORMATIVA = ['PLIEGO_RIC', 'REGLAMENTO', 'NORMA', 'INSTRUCTIVO', 'GUIA'];
const CATEGORIAS_VIDEO = ['TUTORIAL', 'NORMATIVA', 'WEBINAR', 'CASO_PRACTICO'];

/** Biblioteca normativa (pliegos RIC y otros) y videos con material descargable. */
@Injectable()
export class AprendizajeService {
  private readonly logger = new Logger(AprendizajeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  // ───────── Normativa ─────────

  async listarDocumentos(f: FiltrosDto) {
    const lista = await this.prisma.documentoNormativo.findMany({
      where: {
        ...(f.tipoTEId ? { tiposTE: { some: { id: f.tipoTEId } } } : {}),
        ...(f.categoria && CATEGORIAS_NORMATIVA.includes(f.categoria.toUpperCase()) ? { categoria: f.categoria.toUpperCase() as CategoriaNormativa } : {}),
        ...(f.q
          ? { OR: [{ numero: { contains: f.q, mode: 'insensitive' } }, { titulo: { contains: f.q, mode: 'insensitive' } }, { descripcion: { contains: f.q, mode: 'insensitive' } }] }
          : {}),
      },
      include: INCLUIR_DOC,
    });
    lista.sort((a, b) => a.numero.localeCompare(b.numero, 'es', { numeric: true }));
    return Promise.all(lista.map((d) => this.docDto(d)));
  }

  async obtenerDocumento(id: string) {
    return this.docDto(await this.cargarDoc(id));
  }

  async crearDocumento(d: DocumentoDto, archivo?: ArchivoSubido) {
    if (!archivo) throw new BadRequestException('Adjunta el archivo del documento');
    await this.validarTipos(d.tiposTE);
    const [guardado] = await this.subir('normativa', [archivo]);
    try {
      const doc = await this.prisma.documentoNormativo.create({
        data: { ...this.datosDoc(d), ...this.archivoDoc(guardado!), tiposTE: { connect: d.tiposTE.map((id) => ({ id })) } },
        include: INCLUIR_DOC,
      });
      return this.docDto(doc);
    } catch (e) {
      await this.borrar([guardado!.objectKey]);
      throw e;
    }
  }

  /** Edita los datos y, opcionalmente, reemplaza el archivo. */
  async actualizarDocumento(id: string, d: DocumentoDto, archivo?: ArchivoSubido) {
    const actual = await this.cargarDoc(id);
    await this.validarTipos(d.tiposTE);
    const [guardado] = archivo ? await this.subir('normativa', [archivo]) : [];
    try {
      const doc = await this.prisma.documentoNormativo.update({
        where: { id },
        data: { ...this.datosDoc(d), ...(guardado ? this.archivoDoc(guardado) : {}), tiposTE: { set: d.tiposTE.map((t) => ({ id: t })) } },
        include: INCLUIR_DOC,
      });
      if (guardado) await this.borrar([actual.objectKey]);
      return this.docDto(doc);
    } catch (e) {
      if (guardado) await this.borrar([guardado.objectKey]);
      throw e;
    }
  }

  async eliminarDocumento(id: string) {
    const doc = await this.cargarDoc(id);
    await this.prisma.documentoNormativo.delete({ where: { id } });
    await this.borrar([doc.objectKey]);
  }

  // ───────── Videos ─────────

  async listarVideos(f: FiltrosDto) {
    const lista = await this.prisma.materialApoyo.findMany({
      where: {
        tipo: 'VIDEO',
        ...(f.tipoTEId ? { tiposTE: { some: { id: f.tipoTEId } } } : {}),
        ...(f.categoria && CATEGORIAS_VIDEO.includes(f.categoria.toUpperCase()) ? { categoria: f.categoria.toUpperCase() as CategoriaMaterial } : {}),
        ...(f.q
          ? { OR: [{ titulo: { contains: f.q, mode: 'insensitive' } }, { descripcion: { contains: f.q, mode: 'insensitive' } }, { autor: { contains: f.q, mode: 'insensitive' } }] }
          : {}),
      },
      include: INCLUIR_VIDEO,
      orderBy: { publicadoAt: 'desc' },
    });
    return Promise.all(lista.map((v) => this.videoDto(v)));
  }

  async obtenerVideo(id: string) {
    return this.videoDto(await this.cargarVideo(id));
  }

  async crearVideo(d: VideoDto, archivos: ArchivoSubido[]) {
    await this.validarTipos(d.tiposTE);
    const guardados = await this.subir('material', archivos);
    try {
      const v = await this.prisma.materialApoyo.create({
        data: {
          ...this.datosVideo(d),
          tipo: 'VIDEO',
          tiposTE: { connect: d.tiposTE.map((id) => ({ id })) },
          adjuntos: { create: guardados.map((g) => this.archivoDoc(g)) },
        },
        include: INCLUIR_VIDEO,
      });
      return this.videoDto(v);
    } catch (e) {
      await this.borrar(guardados.map((g) => g.objectKey));
      throw e;
    }
  }

  async actualizarVideo(id: string, d: VideoDto, archivos: ArchivoSubido[]) {
    const actual = await this.cargarVideo(id);
    await this.validarTipos(d.tiposTE);
    const quitados = actual.adjuntos.filter((a) => d.quitar.includes(a.id));
    if (actual.adjuntos.length - quitados.length + archivos.length > MAX_MATERIALES) throw new BadRequestException(`Máximo ${MAX_MATERIALES} materiales por video`);
    const guardados = await this.subir('material', archivos);
    try {
      const v = await this.prisma.materialApoyo.update({
        where: { id },
        data: {
          ...this.datosVideo(d),
          tiposTE: { set: d.tiposTE.map((t) => ({ id: t })) },
          adjuntos: { deleteMany: { id: { in: quitados.map((q) => q.id) } }, create: guardados.map((g) => this.archivoDoc(g)) },
        },
        include: INCLUIR_VIDEO,
      });
      await this.borrar(quitados.map((q) => q.objectKey));
      return this.videoDto(v);
    } catch (e) {
      await this.borrar(guardados.map((g) => g.objectKey));
      throw e;
    }
  }

  async eliminarVideo(id: string) {
    const v = await this.cargarVideo(id);
    await this.prisma.materialApoyo.delete({ where: { id } });
    await this.borrar([...v.adjuntos.map((a) => a.objectKey), ...(v.objectKey ? [v.objectKey] : [])]);
  }

  /** Contenido más reciente para el panel de administración. */
  async recientes(limite = 5) {
    const [docs, videos] = await Promise.all([
      this.prisma.documentoNormativo.findMany({ orderBy: { updatedAt: 'desc' }, take: limite, select: { id: true, numero: true, titulo: true, updatedAt: true } }),
      this.prisma.materialApoyo.findMany({ where: { tipo: 'VIDEO' }, orderBy: { publicadoAt: 'desc' }, take: limite, select: { id: true, titulo: true, publicadoAt: true } }),
    ]);
    return [
      ...docs.map((d) => ({ id: d.id, tipo: 'documento' as const, titulo: `${d.numero} · ${d.titulo}`, fecha: d.updatedAt.toISOString() })),
      ...videos.map((v) => ({ id: v.id, tipo: 'video' as const, titulo: v.titulo, fecha: v.publicadoAt.toISOString() })),
    ]
      .sort((a, b) => b.fecha.localeCompare(a.fecha))
      .slice(0, limite);
  }

  // ───────── Internos ─────────

  private async cargarDoc(id: string): Promise<DocCompleto> {
    const d = await this.prisma.documentoNormativo.findUnique({ where: { id }, include: INCLUIR_DOC });
    if (!d) throw new NotFoundException('Documento no encontrado');
    return d;
  }

  private async cargarVideo(id: string): Promise<VideoCompleto> {
    const v = await this.prisma.materialApoyo.findFirst({ where: { id, tipo: 'VIDEO' }, include: INCLUIR_VIDEO });
    if (!v) throw new NotFoundException('Video no encontrado');
    return v;
  }

  private datosDoc(d: DocumentoDto) {
    return { numero: d.codigo, titulo: d.titulo, descripcion: d.descripcion, categoria: d.categoria, version: d.version, fecha: d.fecha, referencial: d.referencial };
  }

  private datosVideo(d: VideoDto) {
    return { titulo: d.titulo, descripcion: d.descripcion, categoria: d.categoria, duracionSeg: d.duracionSeg, url: d.embedUrl ?? null, autor: d.autor || null, publicadoAt: d.fechaPublicacion };
  }

  private archivoDoc(g: ArchivoGuardado) {
    return { objectKey: g.objectKey, nombreOriginal: g.nombreOriginal, mimeType: g.mimeType, tamano: g.tamano };
  }

  private async subir(prefijo: string, archivos: ArchivoSubido[]): Promise<ArchivoGuardado[]> {
    if (archivos.length > MAX_MATERIALES) throw new BadRequestException(`Máximo ${MAX_MATERIALES} archivos`);
    for (const a of archivos) {
      const error = errorTipoArchivo(a.originalname, a.mimetype);
      if (error) throw new BadRequestException(`${a.originalname}: ${error}`);
      if (a.size > this.env.MAX_UPLOAD_MB * 1024 * 1024) throw new BadRequestException(`${a.originalname} supera ${this.env.MAX_UPLOAD_MB} MB`);
    }
    const guardados: ArchivoGuardado[] = [];
    try {
      for (const a of archivos) guardados.push(await this.storage.guardar(prefijo, a.buffer, a.originalname, a.mimetype));
    } catch (e) {
      await this.borrar(guardados.map((g) => g.objectKey));
      throw e;
    }
    return guardados;
  }

  private async borrar(keys: string[]) {
    for (const k of keys) await this.storage.eliminar(k).catch((e: Error) => this.logger.warn(`No se pudo borrar ${k}: ${e.message}`));
  }

  private async validarTipos(ids: string[]) {
    if (!ids.length) return;
    const n = await this.prisma.tipoTE.count({ where: { id: { in: ids } } });
    if (n !== new Set(ids).size) throw new BadRequestException('Hay tipos de declaración que no existen');
  }

  private async url(objectKey: string, nombre: string) {
    return (await this.storage.urlDescarga(objectKey, nombre, true, TTL_URL_SEG).catch(() => null))?.url ?? null;
  }

  private async docDto(d: DocCompleto) {
    return {
      id: d.id,
      codigo: d.numero,
      titulo: d.titulo,
      descripcion: d.descripcion,
      categoria: d.categoria,
      version: d.version,
      fecha: d.fecha.toISOString(),
      tiposTE: d.tiposTE.map((t) => t.id),
      referencial: d.referencial,
      updatedAt: d.updatedAt.toISOString(),
      archivo: { id: d.id, nombreOriginal: d.nombreOriginal, mimeType: d.mimeType, tamano: d.tamano, url: await this.url(d.objectKey, d.nombreOriginal) },
    };
  }

  private async videoDto(v: VideoCompleto) {
    return {
      id: v.id,
      titulo: v.titulo,
      descripcion: v.descripcion,
      categoria: v.categoria,
      duracionSeg: v.duracionSeg ?? 0,
      embedUrl: v.url,
      autor: v.autor ?? '',
      fechaPublicacion: v.publicadoAt.toISOString(),
      tiposTE: v.tiposTE.map((t) => t.id),
      materiales: await Promise.all(
        v.adjuntos.map(async (a) => ({ id: a.id, nombreOriginal: a.nombreOriginal, mimeType: a.mimeType, tamano: a.tamano, url: await this.url(a.objectKey, a.nombreOriginal) })),
      ),
    };
  }
}
