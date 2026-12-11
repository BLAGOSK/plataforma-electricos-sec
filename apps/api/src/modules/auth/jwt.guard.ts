import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Rol } from '@prisma/client';
import type { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import type { UsuarioToken } from './usuario-actual.decorator';

export const ROLES_KEY = 'roles';
/** Restringe el endpoint a los roles indicados (además de exigir sesión y cuenta aprobada). */
export const Roles = (...roles: Rol[]) => SetMetadata(ROLES_KEY, roles);

export const PERMITIR_NO_APROBADO = 'permitirNoAprobado';
/** Permite el acceso a cuentas pendientes, rechazadas o suspendidas (p. ej. /auth/me). */
export const PermitirNoAprobado = () => SetMetadata(PERMITIR_NO_APROBADO, true);

interface PayloadAcceso {
  sub: string;
  rol: Rol;
}

/**
 * Exige un token de acceso válido (Authorization: Bearer …). Por defecto la cuenta debe estar
 * aprobada: el estado se lee de la base de datos en cada solicitud, así una suspensión surte
 * efecto de inmediato sin esperar a que expire el token.
 */
@Injectable()
export class JwtGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request & { usuario?: UsuarioToken }>();
    const [tipo, token] = (req.headers.authorization ?? '').split(' ');
    if (tipo !== 'Bearer' || !token) throw new UnauthorizedException('Debes iniciar sesión');

    let payload: PayloadAcceso;
    try {
      payload = await this.jwt.verifyAsync<PayloadAcceso>(token);
    } catch {
      throw new UnauthorizedException('La sesión expiró. Vuelve a iniciar sesión');
    }

    const usuario = await this.prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, rol: true, estado: true } });
    if (!usuario) throw new UnauthorizedException('La cuenta ya no existe');

    const permitirNoAprobado = this.reflector.getAllAndOverride<boolean>(PERMITIR_NO_APROBADO, [ctx.getHandler(), ctx.getClass()]);
    if (!permitirNoAprobado && usuario.estado !== 'APROBADO') throw new ForbiddenException('Tu cuenta aún no está habilitada');

    const roles = this.reflector.getAllAndOverride<Rol[] | undefined>(ROLES_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (roles?.length && !roles.includes(usuario.rol)) throw new ForbiddenException('No tienes permisos para esta acción');

    req.usuario = { id: usuario.id, rol: usuario.rol };
    return true;
  }
}
