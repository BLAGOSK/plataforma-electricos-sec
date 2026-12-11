import type { CategoriaDocumento, Documento, EsquemaRevision } from '@/types/documento';
import type { EstadoProyecto, ProyectoResumen } from '@/types/proyecto';
import type { TipoTE } from '@/types/tipoTE';

/** Conversión entre las claves de la API (enums de Prisma) y las del frontend. */
const CATEGORIAS: Record<string, CategoriaDocumento> = {
  PLANO: 'planos',
  MEMORIA_CALCULO: 'memoria_calculo',
  FOTOGRAFIA: 'fotografias',
  TABLA: 'cuadros_carga',
  CERTIFICADO: 'certificados',
  OTRO: 'otros',
};
export const categoriaDesdeApi = (c: string): CategoriaDocumento => CATEGORIAS[c] ?? 'otros';
export const categoriaApi = (c: CategoriaDocumento): string => Object.keys(CATEGORIAS).find((k) => CATEGORIAS[k] === c) ?? 'OTRO';
export const estadoProyectoApi = (e: EstadoProyecto) => e.toUpperCase();
export const esquemaApi = (e: EsquemaRevision) => e.toUpperCase();

export interface TipoTEApi {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string;
  activo: boolean;
  referencial: boolean;
  documentosRequeridos: { id: string; nombre: string; categoria: string; obligatorio: boolean; descripcion?: string }[];
  guia: { titulo: string; descripcion: string }[];
  requisitos: { id: string; texto: string }[];
  material: { id: string; titulo: string; tipo: 'VIDEO' | 'DOCUMENTO' | 'ENLACE'; url: string | null }[];
}

export function tipoTEDesdeApi(t: TipoTEApi): TipoTE {
  return {
    id: t.id,
    codigo: t.codigo,
    nombre: t.nombre,
    descripcion: t.descripcion,
    activo: t.activo,
    referencial: t.referencial,
    documentosRequeridos: t.documentosRequeridos.map((d) => ({ ...d, categoria: categoriaDesdeApi(d.categoria) })),
    guia: t.guia,
    requisitos: t.requisitos,
    // El material de apoyo se administra en Aprendizaje: los enlaces externos abren su URL
    materialApoyo: t.material.map((m) => ({
      titulo: m.titulo,
      tipo: m.tipo.toLowerCase() as 'video' | 'documento' | 'enlace',
      to: m.tipo === 'ENLACE' && m.url ? m.url : `/aprendizaje/videos/${m.id}`,
    })),
  };
}

export interface ProyectoApi {
  id: string;
  codigo: string;
  propietarioId: string;
  propietarioNombre: string;
  organizacion: { id: string; nombre: string } | null;
  puedoGestionar: boolean;
  nombre: string;
  descripcion: string | null;
  cliente: { nombre: string; rut: string | null; email: string | null; telefono: string | null };
  direccion: string;
  comuna: string;
  region: string;
  potenciaKw: number;
  tipoTE: { id: string; codigo: string; nombre: string };
  estado: string;
  folioSec: string | null;
  fechaDeclaracion: string | null;
  createdAt: string;
  updatedAt: string;
  requisitosCumplidos: string[];
  docsRequeridos: number;
  docsCargados: number;
  totalDocumentos: number;
}

export function proyectoDesdeApi(p: ProyectoApi): ProyectoResumen {
  return {
    id: p.id,
    codigo: p.codigo,
    usuarioId: p.propietarioId,
    nombre: p.nombre,
    descripcion: p.descripcion ?? undefined,
    cliente: { nombre: p.cliente.nombre, rut: p.cliente.rut ?? undefined, email: p.cliente.email ?? undefined, telefono: p.cliente.telefono ?? undefined },
    direccion: p.direccion,
    comuna: p.comuna,
    region: p.region,
    potenciaKw: p.potenciaKw,
    tipoTEId: p.tipoTE.id,
    estado: p.estado.toLowerCase() as EstadoProyecto,
    fechaCreacion: p.createdAt,
    fechaActualizacion: p.updatedAt,
    folioSec: p.folioSec ?? undefined,
    fechaDeclaracion: p.fechaDeclaracion ?? undefined,
    checklistApoyo: p.requisitosCumplidos,
    organizacion: p.organizacion,
    puedoGestionar: p.puedoGestionar,
    tipoTECodigo: p.tipoTE.codigo,
    tipoTENombre: p.tipoTE.nombre,
    responsableNombre: p.propietarioNombre,
    docsRequeridos: p.docsRequeridos,
    docsCargados: p.docsCargados,
    totalDocumentos: p.totalDocumentos,
  };
}

export interface DocumentoApi {
  id: string;
  proyectoId: string;
  nombre: string;
  categoria: string;
  documentoRequeridoId: string | null;
  esquemaRevision: 'LETRAS' | 'NUMEROS';
  createdAt: string;
  revisiones: {
    id: string;
    codigo: string;
    comentario: string;
    esVigente: boolean;
    createdAt: string;
    autorNombre: string;
    archivo: { id: string; nombreOriginal: string; mimeType: string; tamano: number; url: string | null };
  }[];
}

export function documentoDesdeApi(d: DocumentoApi): Documento {
  return {
    id: d.id,
    proyectoId: d.proyectoId,
    nombre: d.nombre,
    categoria: categoriaDesdeApi(d.categoria),
    requisitoId: d.documentoRequeridoId ?? undefined,
    esquemaRevision: d.esquemaRevision.toLowerCase() as EsquemaRevision,
    fechaCreacion: d.createdAt,
    revisiones: d.revisiones.map((r) => ({
      id: r.id,
      numero: r.codigo,
      comentario: r.comentario,
      fecha: r.createdAt,
      autorNombre: r.autorNombre,
      archivo: { id: r.archivo.id, nombre: r.archivo.nombreOriginal, tipoMime: r.archivo.mimeType, tamano: r.archivo.tamano, url: r.archivo.url ?? '' },
    })),
  };
}
