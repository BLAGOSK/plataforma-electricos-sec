import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { ZodPipe } from '../../common/zod.pipe';
import { JwtGuard, Roles } from '../auth/jwt.guard';
import { UsuarioActual, type UsuarioToken } from '../auth/usuario-actual.decorator';
import { ExtensionesService } from './extensiones.service';

const solicitudSchema = z.object({ comentario: z.string().trim().max(1000).optional() });
const resolucionSchema = z.object({ decision: z.enum(['APROBADA', 'RECHAZADA']), motivo: z.string().trim().max(1000).optional() });

@ApiTags('extensiones')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller()
export class ExtensionesController {
  constructor(private readonly extensiones: ExtensionesService) {}

  @Get('extensiones')
  @ApiOperation({ summary: 'Extensiones con mi estado (no solicitada, pendiente, activa, rechazada)' })
  listar(@UsuarioActual() u: UsuarioToken) {
    return this.extensiones.listar(u);
  }

  @Post('extensiones/:id/solicitudes')
  solicitar(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(solicitudSchema)) d: z.infer<typeof solicitudSchema>) {
    return this.extensiones.solicitar(u, id, d.comentario);
  }

  @Get('admin/solicitudes-extensiones')
  @Roles('ADMIN')
  solicitudes() {
    return this.extensiones.listarSolicitudes();
  }

  @Post('admin/solicitudes-extensiones/:id/resolver')
  @Roles('ADMIN')
  @HttpCode(200)
  resolver(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(resolucionSchema)) d: z.infer<typeof resolucionSchema>) {
    return this.extensiones.resolver(u, id, d.decision === 'APROBADA', d.motivo);
  }
}
