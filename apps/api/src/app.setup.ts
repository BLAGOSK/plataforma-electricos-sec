import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import type { Env } from './config/env';

/**
 * Middleware y opciones HTTP comunes a main.ts y a las pruebas e2e.
 * Crear la app con `{ bodyParser: false }` para que rija el límite de tamaño definido aquí.
 */
export function configurarApp(app: NestExpressApplication, env: Env): void {
  // Detrás de un proxy (Nginx, Railway, Render…) la IP real llega en X-Forwarded-For
  if (env.TRUST_PROXY) app.set('trust proxy', 1);
  // Los cálculos guardados incluyen figuras SVG: se amplía el límite del cuerpo JSON
  app.useBodyParser('json', { limit: '5mb' });
  app.useBodyParser('urlencoded', { extended: true, limit: '1mb' });
  app.use(cookieParser());
  app.setGlobalPrefix('api');
  // Swagger UI necesita scripts en línea: CSP relajada solo en /api/docs
  const helmetApi = helmet();
  const helmetDocs = helmet({ contentSecurityPolicy: false });
  app.use((req: Request, res: Response, next: NextFunction) => (req.path.startsWith('/api/docs') ? helmetDocs : helmetApi)(req, res, next));
  app.enableCors({ origin: env.WEB_URL, credentials: true, exposedHeaders: ['Content-Disposition'] });
}
