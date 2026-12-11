import { db, guardarDb, nuevoId } from '@/mocks/db';
import type { EstadoProyecto, FiltrosProyectos, Proyecto, ProyectoPayload, ProyectoResumen } from '@/types/proyecto';
import type { Usuario } from '@/types/usuario';
import { coincide } from '@/utils/texto';
import { estadoProyectoApi, proyectoDesdeApi, type ProyectoApi } from './api/proyectos';
import { emitirCambio } from './eventos';
import { http, USE_MOCKS } from './http';
import { clonar, delay, ServiceError } from './mockDelay';

function porId(id: string): Proyecto {
  const p = db.proyectos.find((x) => x.id === id);
  if (!p) throw new ServiceError('Proyecto no encontrado', 404);
  return p;
}

function resumir(p: Proyecto): ProyectoResumen {
  const tipo = db.tiposTE.find((t) => t.id === p.tipoTEId);
  const docs = db.documentos.filter((d) => d.proyectoId === p.id);
  const requeridos = tipo?.documentosRequeridos.filter((r) => r.obligatorio) ?? [];
  return {
    ...p,
    tipoTECodigo: tipo?.codigo ?? '—',
    tipoTENombre: tipo?.nombre ?? 'Tipo eliminado',
    responsableNombre: db.usuarios.find((u) => u.id === p.usuarioId)?.nombre ?? '—',
    docsRequeridos: requeridos.length,
    docsCargados: requeridos.filter((r) => docs.some((d) => d.requisitoId === r.id)).length,
    totalDocumentos: docs.length,
  };
}

/** El admin ve todos los proyectos; el eléctrico solo los suyos. */
function visibles(usuario: Usuario): Proyecto[] {
  return usuario.rol === 'admin' ? db.proyectos : db.proyectos.filter((p) => p.usuarioId === usuario.id);
}

function tocar(p: Proyecto) {
  p.fechaActualizacion = new Date().toISOString();
}

const proyectosMock = {
  async listar(usuario: Usuario, filtros: FiltrosProyectos = {}): Promise<ProyectoResumen[]> {
    await delay(200);
    return clonar(
      visibles(usuario)
        .map(resumir)
        // En la demostración no hay empresas: «de mi empresa» siempre está vacío
        .filter((p) => filtros.ambito !== 'empresa' && (filtros.ambito !== 'mios' || p.usuarioId === usuario.id))
        .filter((p) => !filtros.tipoTEId || p.tipoTEId === filtros.tipoTEId)
        .filter((p) => !filtros.estado || p.estado === filtros.estado)
        .filter((p) => !filtros.q || coincide(filtros.q, p.nombre, p.codigo, p.cliente.nombre, p.comuna, p.direccion, p.tipoTECodigo))
        .sort((a, b) => b.fechaActualizacion.localeCompare(a.fechaActualizacion)),
    );
  },

  /** Conteo por estado (para los filtros), sin aplicar el filtro de estado. */
  async contarPorEstado(usuario: Usuario): Promise<Record<EstadoProyecto, number>> {
    await delay(100);
    const base: Record<EstadoProyecto, number> = { borrador: 0, en_desarrollo: 0, listo_para_declarar: 0, declarado: 0 };
    visibles(usuario).forEach((p) => base[p.estado]++);
    return base;
  },

  async obtener(id: string): Promise<ProyectoResumen> {
    await delay(150);
    return clonar(resumir(porId(id)));
  },

  async crear(usuarioId: string, payload: ProyectoPayload): Promise<Proyecto> {
    await delay(500);
    const ahora = new Date();
    const correlativo = Math.max(0, ...db.proyectos.map((p) => Number(p.codigo.split('-').pop()) || 0)) + 1;
    const proyecto: Proyecto = {
      ...clonar(payload),
      id: nuevoId('pry'),
      codigo: `PRY-${ahora.getFullYear()}-${String(correlativo).padStart(3, '0')}`,
      usuarioId,
      estado: 'borrador',
      fechaCreacion: ahora.toISOString(),
      fechaActualizacion: ahora.toISOString(),
      checklistApoyo: [],
    };
    db.proyectos.push(proyecto);
    guardarDb();
    emitirCambio('proyectos');
    return clonar(proyecto);
  },

  async actualizar(id: string, payload: Partial<ProyectoPayload>): Promise<Proyecto> {
    await delay(400);
    const p = porId(id);
    Object.assign(p, clonar(payload));
    tocar(p);
    guardarDb();
    emitirCambio('proyectos');
    return clonar(p);
  },

  async cambiarEstado(id: string, estado: EstadoProyecto, declaracion?: { folioSec: string; fecha: string }): Promise<Proyecto> {
    await delay(400);
    const p = porId(id);
    if (estado === 'declarado') {
      if (!declaracion?.folioSec.trim()) throw new ServiceError('Ingresa el folio de la declaración SEC');
      p.folioSec = declaracion.folioSec.trim();
      p.fechaDeclaracion = new Date(declaracion.fecha).toISOString();
    } else {
      p.folioSec = undefined;
      p.fechaDeclaracion = undefined;
    }
    p.estado = estado;
    tocar(p);
    guardarDb();
    emitirCambio('proyectos');
    return clonar(p);
  },

  async alternarRequisito(id: string, requisitoId: string): Promise<string[]> {
    const p = porId(id);
    p.checklistApoyo = p.checklistApoyo.includes(requisitoId)
      ? p.checklistApoyo.filter((r) => r !== requisitoId)
      : [...p.checklistApoyo, requisitoId];
    guardarDb();
    return [...p.checklistApoyo];
  },

  /** Comparte el proyecto con una empresa (null = deja de compartirlo). Requiere el servidor. */
  async compartir(_id: string, _organizacionId: string | null): Promise<ProyectoResumen> {
    throw new ServiceError('Compartir con una empresa requiere cuentas en el servidor');
  },

  async eliminar(id: string): Promise<void> {
    await delay(400);
    porId(id);
    db.proyectos = db.proyectos.filter((p) => p.id !== id);
    db.documentos = db.documentos.filter((d) => d.proyectoId !== id);
    guardarDb();
    emitirCambio('proyectos');
  },
};

const ruta = (id: string) => `/proyectos/${encodeURIComponent(id)}`;

function cuerpoProyecto(p: ProyectoPayload) {
  return JSON.stringify({
    nombre: p.nombre,
    descripcion: p.descripcion || null,
    cliente: { nombre: p.cliente.nombre, rut: p.cliente.rut || null, email: p.cliente.email || null, telefono: p.cliente.telefono || null },
    direccion: p.direccion,
    comuna: p.comuna,
    region: p.region,
    potenciaKw: p.potenciaKw,
    tipoTEId: p.tipoTEId,
  });
}

/** Proyectos en la API: el eléctrico ve los suyos y el administrador todos (lo decide el servidor). */
const proyectosApi: typeof proyectosMock = {
  async listar(_usuario, filtros = {}) {
    const q = new URLSearchParams();
    if (filtros.q) q.set('q', filtros.q);
    if (filtros.estado) q.set('estado', estadoProyectoApi(filtros.estado));
    if (filtros.tipoTEId) q.set('tipoTEId', filtros.tipoTEId);
    if (filtros.ambito && filtros.ambito !== 'todos') q.set('ambito', filtros.ambito);
    return (await http<ProyectoApi[]>(`/proyectos?${q}`)).map(proyectoDesdeApi);
  },
  async contarPorEstado() {
    const c = await http<Record<string, number>>('/proyectos/conteo');
    return { borrador: c.BORRADOR ?? 0, en_desarrollo: c.EN_DESARROLLO ?? 0, listo_para_declarar: c.LISTO_PARA_DECLARAR ?? 0, declarado: c.DECLARADO ?? 0 };
  },
  async obtener(id) {
    return proyectoDesdeApi(await http<ProyectoApi>(ruta(id)));
  },
  async crear(_usuarioId, payload) {
    const p = proyectoDesdeApi(await http<ProyectoApi>('/proyectos', { method: 'POST', body: cuerpoProyecto(payload) }));
    emitirCambio('proyectos');
    return p;
  },
  async actualizar(id, payload) {
    const actual = await proyectosApi.obtener(id);
    const p = proyectoDesdeApi(await http<ProyectoApi>(ruta(id), { method: 'PUT', body: cuerpoProyecto({ ...actual, ...payload }) }));
    emitirCambio('proyectos');
    return p;
  },
  async cambiarEstado(id, estado, declaracion) {
    const p = proyectoDesdeApi(
      await http<ProyectoApi>(`${ruta(id)}/estado`, {
        method: 'PATCH',
        body: JSON.stringify({ estado: estadoProyectoApi(estado), folioSec: declaracion?.folioSec.trim() || undefined, fechaDeclaracion: declaracion?.fecha || undefined }),
      }),
    );
    emitirCambio('proyectos');
    return p;
  },
  async alternarRequisito(id, requisitoId) {
    return http<string[]>(`${ruta(id)}/requisitos/${encodeURIComponent(requisitoId)}`, { method: 'POST' });
  },
  async compartir(id, organizacionId) {
    const p = proyectoDesdeApi(await http<ProyectoApi>(`${ruta(id)}/empresa`, { method: 'PUT', body: JSON.stringify({ organizacionId }) }));
    emitirCambio('proyectos');
    return p;
  },
  async eliminar(id) {
    await http(ruta(id), { method: 'DELETE' });
    emitirCambio('proyectos');
  },
};

export const proyectosService = USE_MOCKS ? proyectosMock : proyectosApi;
