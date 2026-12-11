import type { AsesorConDisponibilidad, ReunionDetalle } from '@/services/asesoriasService';
import type { ArchivoAdjunto } from '@/types/common';
import type { Asesor, AsesorPayload, ConversacionResumen, DisponibilidadAsesor, EstadoSolicitudAsesoria, Mensaje, Modalidad, Resena, SolicitudAsesoria } from '@/types/asesoria';
import type { Notificacion, TipoNotificacion } from '@/types/notificacion';

/** Formas que entrega la API de asesorías, chat y notificaciones (enums en mayúsculas). */

type ModalidadApi = 'VIDEOLLAMADA' | 'PRESENCIAL';

export interface AsesorApi extends Omit<Asesor, 'modalidades' | 'cuentaVinculada'> {
  modalidades: ModalidadApi[];
  cuentaVinculada: boolean;
  disponibilidad?: 'DISPONIBLE' | 'POCOS_CUPOS' | 'SIN_CUPOS';
  proximoBloque?: string | null;
}

export interface ResenaApi {
  id: string;
  asesorId: string;
  usuarioId: string | null;
  autorNombre: string;
  reunionId: string | null;
  calificacion: number;
  comentario: string;
  aspectos: string[];
  createdAt: string;
}

export interface ReunionApi {
  id: string;
  usuarioId: string;
  asesorId: string;
  proyectoId: string | null;
  proyectoNombre: string | null;
  tema: string;
  fechaInicio: string;
  duracionMin: number;
  modalidad: ModalidadApi;
  direccion: string | null;
  estado: 'AGENDADA' | 'FINALIZADA' | 'CANCELADA';
  calificada: boolean;
  canceladaPorAsesor: boolean;
  enlaceVideo: string | null;
  comoAsesor: boolean;
  asesorNombre: string;
  usuarioNombre: string;
}

export interface AdjuntoApi {
  id: string;
  nombreOriginal: string;
  mimeType: string;
  tamano: number;
  url?: string | null;
}

export interface SolicitudApi {
  id: string;
  usuarioId: string;
  asesorId: string;
  proyectoId: string | null;
  asunto: string;
  descripcion: string;
  modalidadPreferida: ModalidadApi;
  estado: 'ENVIADA' | 'ACEPTADA' | 'RECHAZADA';
  conversacionId: string;
  createdAt: string;
  adjuntos: AdjuntoApi[];
}

export interface MensajeApi {
  id: string;
  conversacionId: string;
  autor: 'USUARIO' | 'ASESOR';
  texto: string;
  createdAt: string;
  adjuntos: AdjuntoApi[];
}

export interface ConversacionApi {
  id: string;
  usuarioId: string;
  asesorId: string;
  proyectoId: string | null;
  proyectoNombre: string | null;
  asunto: string;
  noLeidos: number;
  actualizadaAt: string;
  comoAsesor: boolean;
  asesorNombre: string;
  usuarioNombre: string;
  asesorSinCuenta: boolean;
  solicitud: { id: string; estado: SolicitudApi['estado'] } | null;
  ultimoMensaje: MensajeApi | null;
}

export interface NotificacionApi {
  id: string;
  tipo: 'INFO' | 'EXITO' | 'ALERTA';
  titulo: string;
  mensaje: string;
  enlace: string | null;
  leida: boolean;
  createdAt: string;
}

export const modalidadApi = (m: Modalidad) => m.toUpperCase() as ModalidadApi;
const modalidadDesdeApi = (m: ModalidadApi) => m.toLowerCase() as Modalidad;

export function asesorDesdeApi(a: AsesorApi): Asesor {
  return {
    id: a.id,
    nombre: a.nombre,
    titulo: a.titulo,
    email: a.email,
    bio: a.bio,
    especialidades: a.especialidades,
    tiposTE: a.tiposTE,
    aniosExperiencia: a.aniosExperiencia,
    region: a.region,
    comuna: a.comuna,
    modalidades: a.modalidades.map(modalidadDesdeApi),
    tarifaHora: a.tarifaHora,
    calificacion: a.calificacion,
    totalResenas: a.totalResenas,
    horario: a.horario,
    bloqueos: a.bloqueos ?? [],
    activo: a.activo,
    cuentaVinculada: a.cuentaVinculada,
  };
}

export function asesorConDisponibilidadDesdeApi(a: AsesorApi): AsesorConDisponibilidad {
  return {
    ...asesorDesdeApi(a),
    disponibilidad: (a.disponibilidad ?? 'SIN_CUPOS').toLowerCase() as DisponibilidadAsesor,
    proximoBloque: a.proximoBloque ?? undefined,
  };
}

export function asesorPayloadApi(p: AsesorPayload) {
  return { ...p, email: p.email.trim(), modalidades: p.modalidades.map(modalidadApi), cuentaVinculada: undefined };
}

export function resenaDesdeApi(r: ResenaApi): Resena {
  return {
    id: r.id,
    asesorId: r.asesorId,
    usuarioId: r.usuarioId ?? '',
    usuarioNombre: r.autorNombre,
    reunionId: r.reunionId ?? undefined,
    calificacion: r.calificacion,
    comentario: r.comentario,
    aspectos: r.aspectos,
    fecha: r.createdAt,
  };
}

export function reunionDesdeApi(r: ReunionApi): ReunionDetalle {
  return {
    id: r.id,
    usuarioId: r.usuarioId,
    asesorId: r.asesorId,
    proyectoId: r.proyectoId ?? undefined,
    proyectoNombre: r.proyectoNombre ?? undefined,
    tema: r.tema,
    fechaInicio: r.fechaInicio,
    duracionMin: r.duracionMin,
    modalidad: modalidadDesdeApi(r.modalidad),
    direccion: r.direccion ?? undefined,
    estado: r.estado.toLowerCase() as ReunionDetalle['estado'],
    calificada: r.calificada,
    canceladaPorAsesor: r.canceladaPorAsesor,
    enlaceVideo: r.enlaceVideo ?? undefined,
    comoAsesor: r.comoAsesor,
    asesorNombre: r.asesorNombre,
    usuarioNombre: r.usuarioNombre,
  };
}

export function adjuntoDesdeApi(a: AdjuntoApi): ArchivoAdjunto {
  return { id: a.id, nombre: a.nombreOriginal, tipoMime: a.mimeType, tamano: a.tamano, url: a.url ?? '' };
}

export function solicitudDesdeApi(s: SolicitudApi): SolicitudAsesoria {
  return {
    id: s.id,
    usuarioId: s.usuarioId,
    asesorId: s.asesorId,
    proyectoId: s.proyectoId ?? undefined,
    asunto: s.asunto,
    descripcion: s.descripcion,
    modalidadPreferida: modalidadDesdeApi(s.modalidadPreferida),
    adjuntos: s.adjuntos.map(adjuntoDesdeApi),
    estado: s.estado.toLowerCase() as EstadoSolicitudAsesoria,
    fecha: s.createdAt,
    conversacionId: s.conversacionId,
  };
}

export function mensajeDesdeApi(m: MensajeApi): Mensaje {
  return {
    id: m.id,
    conversacionId: m.conversacionId,
    autor: m.autor === 'ASESOR' ? 'asesor' : 'usuario',
    texto: m.texto,
    adjuntos: m.adjuntos.map(adjuntoDesdeApi),
    fecha: m.createdAt,
  };
}

export function conversacionDesdeApi(c: ConversacionApi): ConversacionResumen {
  return {
    id: c.id,
    usuarioId: c.usuarioId,
    asesorId: c.asesorId,
    proyectoId: c.proyectoId ?? undefined,
    proyectoNombre: c.proyectoNombre ?? undefined,
    asunto: c.asunto,
    noLeidos: c.noLeidos,
    actualizada: c.actualizadaAt,
    comoAsesor: c.comoAsesor,
    asesorNombre: c.asesorNombre,
    usuarioNombre: c.usuarioNombre,
    asesorSinCuenta: c.asesorSinCuenta,
    solicitud: c.solicitud ? { id: c.solicitud.id, estado: c.solicitud.estado.toLowerCase() as EstadoSolicitudAsesoria } : undefined,
    ultimoMensaje: c.ultimoMensaje ? mensajeDesdeApi(c.ultimoMensaje) : undefined,
  };
}

export function notificacionDesdeApi(n: NotificacionApi, usuarioId: string): Notificacion {
  return {
    id: n.id,
    usuarioId,
    tipo: n.tipo.toLowerCase() as TipoNotificacion,
    titulo: n.titulo,
    mensaje: n.mensaje,
    enlace: n.enlace ?? undefined,
    leida: n.leida,
    fecha: n.createdAt,
  };
}
