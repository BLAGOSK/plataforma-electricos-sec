import { db, guardarDb, nuevoId } from '@/mocks/db';
import type { Notificacion } from '@/types/notificacion';
import { notificacionDesdeApi, type NotificacionApi } from './api/asesorias';
import { emitirCambio } from './eventos';
import { http, USE_MOCKS } from './http';
import { clonar, delay } from './mockDelay';

const notificacionesMock = {
  async listar(usuarioId: string): Promise<Notificacion[]> {
    await delay(150);
    return clonar(
      db.notificaciones
        .filter((n) => n.usuarioId === usuarioId)
        .sort((a, b) => b.fecha.localeCompare(a.fecha)),
    );
  },

  async marcarLeida(id: string): Promise<void> {
    const n = db.notificaciones.find((x) => x.id === id);
    if (n) n.leida = true;
    guardarDb();
    emitirCambio('notificaciones');
  },

  async marcarTodasLeidas(usuarioId: string): Promise<void> {
    db.notificaciones.filter((n) => n.usuarioId === usuarioId).forEach((n) => (n.leida = true));
    guardarDb();
    emitirCambio('notificaciones');
  },

  /** Uso interno de otros servicios simulados (en la API real lo hará el backend). */
  crear(n: Omit<Notificacion, 'id' | 'fecha' | 'leida'>): void {
    db.notificaciones.unshift({ ...n, id: nuevoId('not'), fecha: new Date().toISOString(), leida: false });
    guardarDb();
    emitirCambio('notificaciones');
  },
};

/** Con servidor las notificaciones las crea el backend; `crear` solo refresca la campana. */
const notificacionesApi: typeof notificacionesMock = {
  async listar(usuarioId) {
    return (await http<NotificacionApi[]>('/notificaciones')).map((n) => notificacionDesdeApi(n, usuarioId));
  },
  async marcarLeida(id) {
    await http(`/notificaciones/${encodeURIComponent(id)}/leida`, { method: 'POST' });
    emitirCambio('notificaciones');
  },
  async marcarTodasLeidas() {
    await http('/notificaciones/leidas', { method: 'POST' });
    emitirCambio('notificaciones');
  },
  crear() {
    emitirCambio('notificaciones');
  },
};

export const notificacionesService = USE_MOCKS ? notificacionesMock : notificacionesApi;
