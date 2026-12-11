import { Controller, Req, Res, Sse, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { JwtGuard, PermitirNoAprobado } from '../auth/jwt.guard';
import { UsuarioActual, type UsuarioToken } from '../auth/usuario-actual.decorator';
import { EventosService } from './eventos.service';

@ApiTags('tiempo real')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller('eventos')
export class EventosController {
  constructor(
    private readonly eventos: EventosService,
    private readonly jwt: JwtService,
  ) {}

  @Sse()
  @SkipThrottle()
  @PermitirNoAprobado()
  @ApiOperation({ summary: 'Flujo SSE de cambios del usuario (se cierra al vencer el token de acceso; la web reconecta)' })
  flujo(@UsuarioActual() u: UsuarioToken, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    // Evita que un proxy inverso (nginx) acumule el flujo
    res.setHeader('X-Accel-Buffering', 'no');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    const token = (req.headers.authorization ?? '').split(' ')[1] ?? '';
    const exp = (this.jwt.decode<{ exp?: number }>(token)?.exp ?? 0) * 1000;
    return this.eventos.suscribir(u.id, new Date(exp || Date.now() + 15 * 60_000));
  }
}
