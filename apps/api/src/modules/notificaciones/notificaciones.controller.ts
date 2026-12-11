import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '../auth/jwt.guard';
import { UsuarioActual, type UsuarioToken } from '../auth/usuario-actual.decorator';
import { NotificacionesService } from './notificaciones.service';

@ApiTags('notificaciones')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller('notificaciones')
export class NotificacionesController {
  constructor(private readonly notificaciones: NotificacionesService) {}

  @Get()
  @ApiOperation({ summary: 'Mis últimas 50 notificaciones' })
  listar(@UsuarioActual() u: UsuarioToken) {
    return this.notificaciones.listar(u.id);
  }

  @Post('leidas')
  @HttpCode(204)
  async marcarTodas(@UsuarioActual() u: UsuarioToken) {
    await this.notificaciones.marcarTodasLeidas(u.id);
  }

  @Post(':id/leida')
  @HttpCode(204)
  async marcarLeida(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string) {
    await this.notificaciones.marcarLeida(u.id, id);
  }
}
