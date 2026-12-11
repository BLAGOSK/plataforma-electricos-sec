import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ENV } from '../../config/config.module';
import type { Env } from '../../config/env';
import type { SesionEmitida } from './auth.service';

export const COOKIE_REFRESH = 'sec_refresh';
/** Cabecera que exige /auth/refresh y /auth/logout: obliga a una verificación CORS previa (anti-CSRF). */
export const CABECERA_CSRF = 'x-sec-csrf';
const RUTA_COOKIE = '/api/auth';

/** Cookie HttpOnly con el token de refresco: JavaScript no puede leerla. */
@Injectable()
export class CookieSesion {
  constructor(@Inject(ENV) private readonly env: Env) {}

  /** Escribe la cookie y devuelve el cuerpo de respuesta (token de acceso + usuario). */
  responder(res: Response, s: SesionEmitida) {
    res.cookie(COOKIE_REFRESH, s.refreshToken, { ...this.opciones(), expires: s.refreshExpira });
    return { accessToken: s.accessToken, expiraEn: s.expiraEn, usuario: s.usuario };
  }

  borrar(res: Response) {
    res.clearCookie(COOKIE_REFRESH, this.opciones());
  }

  leer(req: Request): string | undefined {
    const v = (req.cookies as Record<string, unknown> | undefined)?.[COOKIE_REFRESH];
    return typeof v === 'string' && v ? v : undefined;
  }

  exigirCsrf(req: Request) {
    if (req.get(CABECERA_CSRF) !== '1') throw new ForbiddenException('Solicitud no permitida');
  }

  private opciones() {
    return { httpOnly: true, secure: this.env.COOKIE_SECURE, sameSite: 'lax' as const, path: RUTA_COOKIE };
  }
}
