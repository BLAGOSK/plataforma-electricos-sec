import type { SolicitudExtensionDetalle } from '@/services/adminService';
import type { CategoriaNormativa, CategoriaVideo, DocumentoNormativo, DocumentoNormativoPayload, Video, VideoPayload } from '@/types/aprendizaje';
import type { EstadoExtension, ExtensionConEstado, ExtensionSlug, SolicitudExtension } from '@/types/extension';
import { adjuntoDesdeApi, type AdjuntoApi } from './asesorias';

/** Formas que entrega la API de aprendizaje y extensiones (enums en mayúsculas). */

export interface DocumentoNormativoApi {
  id: string;
  codigo: string;
  titulo: string;
  descripcion: string;
  categoria: string;
  version: string;
  fecha: string;
  tiposTE: string[];
  referencial: boolean;
  updatedAt: string;
  archivo: AdjuntoApi;
}

export interface VideoApi {
  id: string;
  titulo: string;
  descripcion: string;
  categoria: string;
  duracionSeg: number;
  embedUrl: string | null;
  autor: string;
  fechaPublicacion: string;
  tiposTE: string[];
  materiales: AdjuntoApi[];
}

export interface SolicitudExtensionApi {
  id: string;
  usuarioId: string;
  extensionId: string;
  estado: 'PENDIENTE' | 'APROBADA' | 'RECHAZADA';
  comentario: string | null;
  motivo: string | null;
  createdAt: string;
  resueltoAt: string | null;
}

export interface ExtensionApi {
  id: string;
  slug: string;
  nombre: string;
  descripcionCorta: string;
  descripcion: string;
  caracteristicas: string[];
  estado: 'NO_SOLICITADA' | 'PENDIENTE' | 'ACTIVA' | 'RECHAZADA';
  solicitud: SolicitudExtensionApi | null;
}

export function documentoNormativoDesdeApi(d: DocumentoNormativoApi): DocumentoNormativo {
  return {
    id: d.id,
    codigo: d.codigo,
    titulo: d.titulo,
    descripcion: d.descripcion,
    categoria: d.categoria.toLowerCase() as CategoriaNormativa,
    version: d.version,
    fecha: d.fecha,
    tiposTE: d.tiposTE,
    referencial: d.referencial,
    fechaActualizacion: d.updatedAt,
    archivo: adjuntoDesdeApi(d.archivo),
  };
}

export function documentoNormativoFormData(p: DocumentoNormativoPayload, archivo?: File): FormData {
  const f = new FormData();
  f.set('codigo', p.codigo.trim());
  f.set('titulo', p.titulo.trim());
  f.set('descripcion', p.descripcion.trim());
  f.set('categoria', p.categoria.toUpperCase());
  f.set('version', p.version.trim());
  f.set('fecha', p.fecha);
  f.set('tiposTE', JSON.stringify(p.tiposTE));
  f.set('referencial', String(p.referencial));
  if (archivo) f.set('archivo', archivo);
  return f;
}

export function videoDesdeApi(v: VideoApi): Video {
  return {
    id: v.id,
    titulo: v.titulo,
    descripcion: v.descripcion,
    categoria: v.categoria.toLowerCase() as CategoriaVideo,
    duracionSeg: v.duracionSeg,
    embedUrl: v.embedUrl ?? undefined,
    autor: v.autor,
    fechaPublicacion: v.fechaPublicacion,
    tiposTE: v.tiposTE,
    materiales: v.materiales.map(adjuntoDesdeApi),
  };
}

export function videoFormData(p: VideoPayload, materiales: File[], quitar: string[] = []): FormData {
  const f = new FormData();
  f.set('titulo', p.titulo.trim());
  f.set('descripcion', p.descripcion.trim());
  f.set('categoria', p.categoria.toUpperCase());
  f.set('duracionSeg', String(p.duracionSeg));
  f.set('embedUrl', p.embedUrl ?? '');
  f.set('autor', p.autor.trim());
  f.set('fechaPublicacion', p.fechaPublicacion);
  f.set('tiposTE', JSON.stringify(p.tiposTE));
  f.set('quitar', JSON.stringify(quitar));
  materiales.forEach((m) => f.append('materiales', m));
  return f;
}

export function solicitudExtensionDesdeApi(s: SolicitudExtensionApi): SolicitudExtension {
  return {
    id: s.id,
    usuarioId: s.usuarioId,
    extensionId: s.extensionId,
    estado: s.estado === 'APROBADA' ? 'activa' : (s.estado.toLowerCase() as 'pendiente' | 'rechazada'),
    comentario: s.comentario ?? undefined,
    fechaSolicitud: s.createdAt,
    fechaResolucion: s.resueltoAt ?? undefined,
    motivoRechazo: s.motivo ?? undefined,
  };
}

export function solicitudExtensionDetalleDesdeApi(s: SolicitudExtensionApi & { usuarioNombre: string; usuarioEmail: string; extensionNombre: string }): SolicitudExtensionDetalle {
  return { ...solicitudExtensionDesdeApi(s), usuarioNombre: s.usuarioNombre, usuarioEmail: s.usuarioEmail, extensionNombre: s.extensionNombre };
}

export function extensionDesdeApi(e: ExtensionApi): ExtensionConEstado {
  return {
    id: e.id,
    slug: e.slug as ExtensionSlug,
    nombre: e.nombre,
    descripcionCorta: e.descripcionCorta,
    descripcion: e.descripcion,
    caracteristicas: e.caracteristicas,
    estado: e.estado.toLowerCase() as EstadoExtension,
    solicitud: e.solicitud ? solicitudExtensionDesdeApi(e.solicitud) : undefined,
  };
}
