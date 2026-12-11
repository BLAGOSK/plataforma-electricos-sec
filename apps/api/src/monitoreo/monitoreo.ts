import { ArgumentsHost, Catch, HttpException, Logger } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import * as Sentry from '@sentry/node';
import type { Env } from '../config/env';
import { VERSION_API } from '../version';

let activo = false;

/** Cabeceras que nunca salen del servidor hacia el monitoreo. */
const CABECERAS_PRIVADAS = ['authorization', 'cookie', 'set-cookie', 'x-forwarded-for'];

/**
 * Inicia el envío de errores a Sentry (o un servicio compatible) si hay `SENTRY_DSN`.
 * Sin DSN no hace nada: el desarrollo y las pruebas no reportan.
 * No se envían datos personales: sin cuerpo de la solicitud, cookies ni tokens; solo el id del usuario.
 */
export function iniciarMonitoreo(env: Env): boolean {
  if (!env.SENTRY_DSN) return false;
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.SENTRY_ENTORNO ?? env.NODE_ENV,
    release: `api@${VERSION_API}`,
    // Sin datos personales: ni cuerpos, cookies, cabeceras ni parámetros (pueden llevar tokens)
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
    tracesSampleRate: env.SENTRY_MUESTREO_TRAZAS,
    beforeSend(evento) {
      const req = evento.request;
      if (req) {
        delete req.data;
        delete req.cookies;
        if (req.headers) for (const h of CABECERAS_PRIVADAS) delete req.headers[h];
      }
      return evento;
    },
  });
  activo = true;
  Logger.log(`Monitoreo de errores activo (${env.SENTRY_ENTORNO ?? env.NODE_ENV})`, 'Monitoreo');
  return true;
}

/** Reporta un error inesperado (no hace nada sin monitoreo activo). */
export function reportarError(error: unknown, contexto?: Record<string, unknown>): void {
  if (activo) Sentry.captureException(error, contexto ? { extra: contexto } : undefined);
}

/**
 * Filtro global: deja la respuesta HTTP igual que Nest y reporta solo los errores del servidor
 * (excepciones no HTTP o con estado ≥ 500). Los 4xx son respuestas esperadas y no se reportan.
 */
@Catch()
export class MonitoreoFilter extends BaseExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const estado = exception instanceof HttpException ? exception.getStatus() : 500;
    if (estado >= 500) {
      const req = host.getType() === 'http' ? host.switchToHttp().getRequest<{ method?: string; route?: { path?: string }; usuario?: { id?: string } }>() : undefined;
      Sentry.withScope((scope) => {
        if (req?.usuario?.id) scope.setUser({ id: req.usuario.id });
        if (req?.method) scope.setTag('metodo', req.method);
        if (req?.route?.path) scope.setTag('ruta', req.route.path);
        reportarError(exception);
      });
    }
    super.catch(exception, host);
  }
}
