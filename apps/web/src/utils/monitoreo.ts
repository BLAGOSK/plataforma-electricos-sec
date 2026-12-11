/**
 * Monitoreo de errores del navegador (Sentry o compatible). Solo se activa si el build tiene
 * VITE_SENTRY_DSN; el SDK se carga bajo demanda para no aumentar el bundle cuando está desactivado.
 * No se envían datos personales: solo el id del usuario, sin correo, nombre ni contenido de formularios.
 */
type Sdk = typeof import('./monitoreoSdk');

const DSN = import.meta.env.VITE_SENTRY_DSN;
let sdk: Promise<Sdk | null> | null = null;

export function iniciarMonitoreo(): void {
  if (!DSN || sdk) return;
  sdk = import('./monitoreoSdk')
    .then((Sentry) => {
      Sentry.init({
        dsn: DSN,
        environment: import.meta.env.VITE_SENTRY_ENTORNO ?? import.meta.env.MODE,
        release: `web@${__APP_VERSION__}`,
        dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
      });
      return Sentry;
    })
    .catch(() => null);
}

/** Reporta un error inesperado (no hace nada sin monitoreo). */
export function reportarError(error: unknown): void {
  void sdk?.then((Sentry) => Sentry?.captureException(error));
}

/** Asocia los errores siguientes al usuario (solo su id); `null` al cerrar sesión. */
export function identificarUsuario(id: string | null): void {
  void sdk?.then((Sentry) => Sentry?.setUser(id ? { id } : null));
}
