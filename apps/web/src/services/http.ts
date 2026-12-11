/**
 * Cliente HTTP para la API real. Se activa con VITE_USE_MOCKS=false; mientras tanto los
 * servicios operan sobre src/mocks/db.ts con la misma interfaz.
 *
 * Sesión: el token de acceso (JWT de 15 min) vive solo en memoria; el token de refresco está en
 * una cookie HttpOnly que JavaScript no puede leer. Al recargar la página o al expirar el acceso
 * se renueva con POST /auth/refresh, así la sesión sobrevive sin guardar secretos en localStorage.
 */
import { ServiceError } from './mockDelay';

export const API_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';
export const USE_MOCKS: boolean = (import.meta.env.VITE_USE_MOCKS ?? 'true') !== 'false';

let accessToken: string | null = null;
let refrescando: Promise<RespuestaSesion<unknown> | null> | null = null;

export function setToken(token: string | null): void {
  accessToken = token;
}

/** Token de acceso vigente (para el flujo de eventos en tiempo real). */
export function obtenerToken(): string | null {
  return accessToken;
}

/** Cabecera exigida por /auth/refresh y /auth/logout (fuerza la verificación CORS previa). */
const CSRF = { 'X-Sec-Csrf': '1' };

async function errorDe(res: Response): Promise<ServiceError> {
  const cuerpo = (await res.json().catch(() => ({}))) as { message?: string | string[] };
  const msg = Array.isArray(cuerpo.message) ? cuerpo.message[0] : cuerpo.message;
  if (res.status === 429) return new ServiceError('Demasiados intentos. Espera un minuto y vuelve a intentarlo.', 429);
  return new ServiceError(msg ?? `Error ${res.status}`, res.status);
}

/** Respuesta de login, registro y refresco. */
export interface RespuestaSesion<U> {
  accessToken: string;
  expiraEn: number;
  usuario: U;
}

/**
 * Renueva el token de acceso con la cookie de refresco. Devuelve la sesión o null si no hay una
 * activa. Las llamadas concurrentes comparten la misma solicitud (el token rota en cada uso).
 */
export function refrescarSesion<U>(): Promise<RespuestaSesion<U> | null> {
  refrescando ??= (async () => {
    try {
      const res = await fetch(`${API_URL}/auth/refresh`, { method: 'POST', credentials: 'include', headers: CSRF });
      const sesion = res.ok ? ((await res.json()) as RespuestaSesion<unknown>) : null;
      accessToken = sesion?.accessToken ?? null;
      return sesion;
    } catch {
      return null;
    } finally {
      refrescando = null;
    }
  })();
  return refrescando as Promise<RespuestaSesion<U> | null>;
}

export async function cerrarSesionHttp(): Promise<void> {
  accessToken = null;
  await fetch(`${API_URL}/auth/logout`, { method: 'POST', credentials: 'include', headers: CSRF }).catch(() => undefined);
}

/** Solicitud autenticada: renueva el token vencido una vez y lanza ServiceError si no es 2xx. */
async function solicitar(ruta: string, init: RequestInit, reintentar: boolean): Promise<Response> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);

  let res: Response;
  try {
    res = await fetch(`${API_URL}${ruta}`, { ...init, headers, credentials: 'include' });
  } catch {
    throw new ServiceError('No se pudo conectar con el servidor. Revisa tu conexión a internet.', 0);
  }
  // Token de acceso vencido: se renueva una vez y se repite la solicitud
  // (los endpoints de autenticación públicos no se reintentan)
  const autenticada = !ruta.startsWith('/auth/') || ruta === '/auth/reenviar-verificacion';
  if (res.status === 401 && reintentar && autenticada && (await refrescarSesion())) {
    return solicitar(ruta, init, false);
  }
  if (!res.ok) throw await errorDe(res);
  return res;
}

export async function http<T>(ruta: string, init: RequestInit = {}, reintentar = true): Promise<T> {
  const res = await solicitar(ruta, init, reintentar);
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

/** Descarga un archivo de la API (ZIP, PDF…) con el nombre que indica `Content-Disposition`. */
export async function httpArchivo(ruta: string, nombrePorDefecto: string): Promise<{ blob: Blob; nombre: string }> {
  const res = await solicitar(ruta, {}, true);
  const nombre = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? nombrePorDefecto;
  return { blob: await res.blob(), nombre };
}
