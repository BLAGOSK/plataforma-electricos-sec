import { db, guardarDb } from '@/mocks/db';
import type { EstadoProyecto } from '@/types/proyecto';
import type { SolicitudExtension } from '@/types/extension';
import type { EstadoUsuario, Rol, Usuario } from '@/types/usuario';
import { coincide } from '@/utils/texto';
import { solicitudExtensionDetalleDesdeApi } from './api/aprendizaje';
import { estadoApi, rolApi, usuarioDesdeApi, type UsuarioApi } from './api/usuarios';
import { emitirCambio } from './eventos';
import { http, USE_MOCKS } from './http';
import { clonar, delay, ServiceError } from './mockDelay';
import { notificacionesService } from './notificacionesService';

export interface FiltrosUsuarios {
  q?: string;
  estado?: EstadoUsuario;
  rol?: Rol;
}

export interface SolicitudExtensionDetalle extends SolicitudExtension {
  usuarioNombre: string;
  usuarioEmail: string;
  extensionNombre: string;
}

export interface ContenidoReciente {
  id: string;
  tipo: 'documento' | 'video';
  titulo: string;
  fecha: string;
  to: string;
}

export interface MetricasAdmin {
  usuariosPorEstado: Record<EstadoUsuario, number>;
  solicitudesPendientes: number;
  totalProyectos: number;
  proyectosPorEstado: Record<EstadoProyecto, number>;
  proyectosPorTipo: Array<{ codigo: string; nombre: string; total: number }>;
  reunionesAgendadas: number;
  totalDocumentos: number;
  /** Registros de usuarios por mes (datos de ejemplo + reales) */
  registrosPorMes: Array<{ mes: string; total: number }>;
  contenidoReciente: ContenidoReciente[];
}

interface MetricasApi {
  usuariosPorEstado: Partial<Record<'PENDIENTE' | 'APROBADO' | 'RECHAZADO' | 'SUSPENDIDO', number>>;
  solicitudesPendientes: number;
  totalProyectos: number;
  proyectosPorEstado: Partial<Record<'BORRADOR' | 'EN_DESARROLLO' | 'LISTO_PARA_DECLARAR' | 'DECLARADO', number>>;
  proyectosPorTipo: MetricasAdmin['proyectosPorTipo'];
  reunionesAgendadas: number;
  totalDocumentos: number;
  /** mes: "YYYY-MM" */
  registrosPorMes: Array<{ mes: string; total: number }>;
  contenidoReciente: Array<{ id: string; tipo: 'documento' | 'video'; titulo: string; fecha: string }>;
}

function metricasDesdeApi(m: MetricasApi): MetricasAdmin {
  const usuariosPorEstado: Record<EstadoUsuario, number> = { pendiente: 0, aprobado: 0, rechazado: 0, suspendido: 0 };
  Object.entries(m.usuariosPorEstado).forEach(([k, v]) => (usuariosPorEstado[k.toLowerCase() as EstadoUsuario] = v ?? 0));
  const proyectosPorEstado: Record<EstadoProyecto, number> = { borrador: 0, en_desarrollo: 0, listo_para_declarar: 0, declarado: 0 };
  Object.entries(m.proyectosPorEstado).forEach(([k, v]) => (proyectosPorEstado[k.toLowerCase() as EstadoProyecto] = v ?? 0));
  return {
    usuariosPorEstado,
    solicitudesPendientes: m.solicitudesPendientes,
    totalProyectos: m.totalProyectos,
    proyectosPorEstado,
    proyectosPorTipo: m.proyectosPorTipo,
    reunionesAgendadas: m.reunionesAgendadas,
    totalDocumentos: m.totalDocumentos,
    registrosPorMes: m.registrosPorMes.map((r) => {
      const [y, mes] = r.mes.split('-').map(Number);
      return { mes: new Date(y!, mes! - 1, 1).toLocaleDateString('es-CL', { month: 'short' }), total: r.total };
    }),
    contenidoReciente: m.contenidoReciente.map((c) => ({ ...c, to: c.tipo === 'documento' ? `/aprendizaje/pliegos/${c.id}` : `/aprendizaje/videos/${c.id}` })),
  };
}

/** Base de ejemplo para el gráfico de registros (meses previos a los datos simulados). */
const registrosBase = [4, 6, 5, 9, 7, 11];

function usuarioPorId(id: string): Usuario {
  const u = db.usuarios.find((x) => x.id === id);
  if (!u) throw new ServiceError('Usuario no encontrado', 404);
  return u;
}

export const adminService = {
  async metricas(): Promise<MetricasAdmin> {
    if (!USE_MOCKS) return metricasDesdeApi(await http<MetricasApi>('/admin/metricas'));
    await delay(250);
    const usuariosPorEstado: Record<EstadoUsuario, number> = { pendiente: 0, aprobado: 0, rechazado: 0, suspendido: 0 };
    db.usuarios.filter((u) => u.rol === 'electrico').forEach((u) => usuariosPorEstado[u.estado]++);

    const [proyectos, tipos] = [db.proyectos, db.tiposTE];

    const proyectosPorEstado: Record<EstadoProyecto, number> = { borrador: 0, en_desarrollo: 0, listo_para_declarar: 0, declarado: 0 };
    proyectos.forEach((p) => proyectosPorEstado[p.estado]++);

    const proyectosPorTipo = tipos
      .map((t) => ({ codigo: t.codigo, nombre: t.nombre, total: proyectos.filter((p) => p.tipoTEId === t.id).length }))
      .sort((a, b) => b.total - a.total);

    const hoy = new Date();
    const registrosPorMes = registrosBase.map((base, i) => {
      const d = new Date(hoy.getFullYear(), hoy.getMonth() - (registrosBase.length - 1 - i), 1);
      const reales = db.usuarios.filter((u) => {
        const f = new Date(u.fechaRegistro);
        return f.getFullYear() === d.getFullYear() && f.getMonth() === d.getMonth();
      }).length;
      return { mes: d.toLocaleDateString('es-CL', { month: 'short' }), total: base + reales };
    });

    const contenidoReciente: ContenidoReciente[] = [
      ...db.documentosNormativos.map((d) => ({ id: d.id, tipo: 'documento' as const, titulo: `${d.codigo} · ${d.titulo}`, fecha: d.fechaActualizacion, to: `/aprendizaje/pliegos/${d.id}` })),
      ...db.videos.map((v) => ({ id: v.id, tipo: 'video' as const, titulo: v.titulo, fecha: v.fechaPublicacion, to: `/aprendizaje/videos/${v.id}` })),
    ]
      .sort((a, b) => b.fecha.localeCompare(a.fecha))
      .slice(0, 5);

    return {
      usuariosPorEstado,
      solicitudesPendientes: db.solicitudesExtension.filter((s) => s.estado === 'pendiente').length,
      totalProyectos: proyectos.length,
      proyectosPorEstado,
      proyectosPorTipo,
      reunionesAgendadas: db.reuniones.filter((r) => r.estado === 'agendada').length,
      totalDocumentos: db.documentos.length,
      registrosPorMes,
      contenidoReciente,
    };
  },

  // ---- Usuarios ----

  async listarUsuarios(filtros: FiltrosUsuarios = {}): Promise<Usuario[]> {
    if (!USE_MOCKS) {
      const q = new URLSearchParams();
      if (filtros.q) q.set('q', filtros.q);
      if (filtros.estado) q.set('estado', estadoApi(filtros.estado));
      if (filtros.rol) q.set('rol', rolApi(filtros.rol));
      return (await http<UsuarioApi[]>(`/admin/usuarios?${q}`)).map(usuarioDesdeApi);
    }
    await delay(200);
    return clonar(
      db.usuarios
        .filter((u) => !filtros.estado || u.estado === filtros.estado)
        .filter((u) => !filtros.rol || u.rol === filtros.rol)
        .filter((u) => !filtros.q || coincide(filtros.q, u.nombre, u.rut, u.email, u.licencia?.numero))
        .sort((a, b) => b.fechaRegistro.localeCompare(a.fechaRegistro)),
    );
  },

  async contarUsuariosPorEstado(): Promise<Record<EstadoUsuario, number>> {
    if (!USE_MOCKS) {
      const c = await http<Record<UsuarioApi['estado'], number>>('/admin/usuarios/conteo');
      return { pendiente: c.PENDIENTE, aprobado: c.APROBADO, rechazado: c.RECHAZADO, suspendido: c.SUSPENDIDO };
    }
    await delay(80);
    const r: Record<EstadoUsuario, number> = { pendiente: 0, aprobado: 0, rechazado: 0, suspendido: 0 };
    db.usuarios.forEach((u) => r[u.estado]++);
    return r;
  },

  async obtenerUsuario(id: string): Promise<Usuario> {
    if (!USE_MOCKS) return usuarioDesdeApi(await http<UsuarioApi>(`/admin/usuarios/${encodeURIComponent(id)}`));
    await delay(150);
    return clonar(usuarioPorId(id));
  },

  async cambiarEstadoUsuario(id: string, estado: EstadoUsuario, motivo?: string): Promise<Usuario> {
    if (!USE_MOCKS) {
      const u = await http<UsuarioApi>(`/admin/usuarios/${encodeURIComponent(id)}/estado`, {
        method: 'PATCH',
        body: JSON.stringify({ estado: estadoApi(estado), motivo: motivo?.trim() || undefined }),
      });
      emitirCambio('usuarios');
      return usuarioDesdeApi(u);
    }
    await delay(400);
    const u = usuarioPorId(id);
    if (u.rol === 'admin') throw new ServiceError('No se puede cambiar el estado de un administrador');
    if ((estado === 'rechazado' || estado === 'suspendido') && !motivo?.trim()) {
      throw new ServiceError('Debes indicar el motivo');
    }
    u.estado = estado;
    u.motivoEstado = estado === 'aprobado' ? undefined : motivo?.trim();
    u.fechaEstado = new Date().toISOString();
    guardarDb();
    if (estado === 'aprobado') {
      notificacionesService.crear({
        usuarioId: u.id,
        tipo: 'exito',
        titulo: '¡Tu cuenta fue aprobada!',
        mensaje: 'Ya puedes usar todas las funcionalidades de la plataforma.',
        enlace: '/',
      });
    }
    emitirCambio('usuarios');
    return clonar(u);
  },

  // ---- Solicitudes de extensiones ----

  async listarSolicitudesExtension(): Promise<SolicitudExtensionDetalle[]> {
    if (!USE_MOCKS) {
      return (await http<Parameters<typeof solicitudExtensionDetalleDesdeApi>[0][]>('/admin/solicitudes-extensiones')).map(solicitudExtensionDetalleDesdeApi);
    }
    await delay(200);
    return clonar(
      db.solicitudesExtension
        .map((s) => {
          const u = db.usuarios.find((x) => x.id === s.usuarioId);
          return {
            ...s,
            usuarioNombre: u?.nombre ?? 'Usuario eliminado',
            usuarioEmail: u?.email ?? '',
            extensionNombre: db.extensiones.find((e) => e.id === s.extensionId)?.nombre ?? 'Extensión',
          };
        })
        .sort((a, b) => b.fechaSolicitud.localeCompare(a.fechaSolicitud)),
    );
  },
};
