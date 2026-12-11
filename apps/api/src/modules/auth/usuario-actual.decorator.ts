import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Rol } from '@prisma/client';

/** Datos del token de acceso, adjuntos a la solicitud por JwtGuard. */
export interface UsuarioToken {
  id: string;
  rol: Rol;
}

export const UsuarioActual = createParamDecorator((_: unknown, ctx: ExecutionContext): UsuarioToken => {
  return ctx.switchToHttp().getRequest<{ usuario: UsuarioToken }>().usuario;
});
