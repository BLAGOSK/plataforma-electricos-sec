import { db, guardarDb, nuevoId } from '@/mocks/db';
import type { TipoTE, TipoTEPayload } from '@/types/tipoTE';
import { categoriaApi, tipoTEDesdeApi, type TipoTEApi } from './api/proyectos';
import { emitirCambio } from './eventos';
import { http, USE_MOCKS } from './http';
import { clonar, delay, ServiceError } from './mockDelay';

function porId(id: string): TipoTE {
  const t = db.tiposTE.find((x) => x.id === id);
  if (!t) throw new ServiceError('Tipo TE no encontrado', 404);
  return t;
}

function validarCodigoUnico(codigo: string, exceptoId?: string) {
  if (db.tiposTE.some((t) => t.id !== exceptoId && t.codigo.toUpperCase() === codigo.trim().toUpperCase())) {
    throw new ServiceError(`Ya existe un tipo con el código ${codigo}`, 409);
  }
}

const tiposTEMock = {
  async listar(opciones: { soloActivos?: boolean } = {}): Promise<TipoTE[]> {
    await delay(150);
    const lista = opciones.soloActivos ? db.tiposTE.filter((t) => t.activo) : db.tiposTE;
    return clonar([...lista].sort((a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true })));
  },

  async obtener(id: string): Promise<TipoTE> {
    await delay(100);
    return clonar(porId(id));
  },

  // ---- Administración ----

  async crear(payload: TipoTEPayload): Promise<TipoTE> {
    await delay(400);
    validarCodigoUnico(payload.codigo);
    const tipo: TipoTE = { ...clonar(payload), codigo: payload.codigo.trim().toUpperCase(), id: nuevoId('te') };
    db.tiposTE.push(tipo);
    guardarDb();
    emitirCambio('proyectos');
    return clonar(tipo);
  },

  async actualizar(id: string, payload: TipoTEPayload): Promise<TipoTE> {
    await delay(400);
    validarCodigoUnico(payload.codigo, id);
    const tipo = porId(id);
    Object.assign(tipo, clonar(payload), { codigo: payload.codigo.trim().toUpperCase() });
    guardarDb();
    emitirCambio('proyectos');
    return clonar(tipo);
  },

  async eliminar(id: string): Promise<void> {
    await delay(300);
    const enUso = db.proyectos.filter((p) => p.tipoTEId === id).length;
    if (enUso > 0) {
      throw new ServiceError(`No se puede eliminar: ${enUso} proyecto(s) usan este tipo. Desactívalo en su lugar.`, 409);
    }
    db.tiposTE = db.tiposTE.filter((t) => t.id !== id);
    guardarDb();
    emitirCambio('proyectos');
  },

  async proyectosPorTipo(): Promise<Record<string, number>> {
    await delay(100);
    return db.proyectos.reduce<Record<string, number>>((acc, p) => {
      acc[p.tipoTEId] = (acc[p.tipoTEId] ?? 0) + 1;
      return acc;
    }, {});
  },
};

const cuerpoTipo = (p: TipoTEPayload) =>
  JSON.stringify({
    codigo: p.codigo,
    nombre: p.nombre,
    descripcion: p.descripcion,
    activo: p.activo,
    referencial: p.referencial,
    documentosRequeridos: p.documentosRequeridos.map((d) => ({ ...d, categoria: categoriaApi(d.categoria) })),
    guia: p.guia,
    requisitos: p.requisitos,
  });

/** Catálogo en la API. El material de apoyo de cada tipo se administra desde Aprendizaje. */
const tiposTEApi: typeof tiposTEMock = {
  async listar(opciones = {}) {
    return (await http<TipoTEApi[]>(`/tipos-te${opciones.soloActivos ? '?activos=true' : ''}`)).map(tipoTEDesdeApi);
  },
  async obtener(id) {
    return tipoTEDesdeApi(await http<TipoTEApi>(`/tipos-te/${encodeURIComponent(id)}`));
  },
  async crear(payload) {
    const t = tipoTEDesdeApi(await http<TipoTEApi>('/tipos-te', { method: 'POST', body: cuerpoTipo(payload) }));
    emitirCambio('proyectos');
    return t;
  },
  async actualizar(id, payload) {
    const t = tipoTEDesdeApi(await http<TipoTEApi>(`/tipos-te/${encodeURIComponent(id)}`, { method: 'PUT', body: cuerpoTipo(payload) }));
    emitirCambio('proyectos');
    return t;
  },
  async eliminar(id) {
    await http(`/tipos-te/${encodeURIComponent(id)}`, { method: 'DELETE' });
    emitirCambio('proyectos');
  },
  async proyectosPorTipo() {
    return http<Record<string, number>>('/tipos-te/uso');
  },
};

export const tiposTEService = USE_MOCKS ? tiposTEMock : tiposTEApi;
