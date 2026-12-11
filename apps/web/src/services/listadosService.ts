import { http, USE_MOCKS } from './http';
import { delay } from './mockDelay';

/**
 * Listados de trabajo de las extensiones (circuitos, tableros…). Con la API se guardan en la
 * cuenta del usuario; en modo demostración, en este navegador.
 */
function leerLocal<T>(clave: string): T[] {
  try {
    const raw = localStorage.getItem(clave);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

function escribirLocal<T>(clave: string, items: T[]) {
  try {
    if (items.length) localStorage.setItem(clave, JSON.stringify(items));
    else localStorage.removeItem(clave);
  } catch {
    /* sin persistencia: el listado vive solo en memoria */
  }
}

const listadosMock = {
  async obtener<T extends { id: string }>(clave: string): Promise<T[]> {
    return leerLocal<T>(clave);
  },
  async guardar<T extends { id: string }>(clave: string, items: T[]): Promise<void> {
    await delay(0);
    escribirLocal(clave, items);
  },
};

const ruta = (clave: string) => `/usuarios/me/listados/${encodeURIComponent(clave.toLowerCase())}`;

const listadosApi: typeof listadosMock = {
  /** Si la cuenta aún no tiene el listado y el navegador sí, lo sube y lo borra del navegador. */
  async obtener<T extends { id: string }>(clave: string): Promise<T[]> {
    const { items } = await http<{ items: T[] }>(ruta(clave));
    const locales = leerLocal<T>(clave);
    if (!locales.length) return items;
    if (items.length) {
      escribirLocal(clave, []);
      return items;
    }
    await listadosApi.guardar(clave, locales);
    escribirLocal(clave, []);
    return locales;
  },
  async guardar(clave, items) {
    await http(ruta(clave), { method: 'PUT', body: JSON.stringify({ items }) });
  },
};

export const listadosService = USE_MOCKS ? listadosMock : listadosApi;
