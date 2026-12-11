import type { Request } from 'express';

/** IP y agente de usuario para auditoría y tokens de refresco. */
export function origenSolicitud(req: Request): { ip: string | null; userAgent: string | null } {
  return { ip: req.ip ?? null, userAgent: req.get('user-agent')?.slice(0, 300) ?? null };
}
