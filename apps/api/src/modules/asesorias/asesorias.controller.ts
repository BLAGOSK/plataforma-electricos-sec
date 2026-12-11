import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, UploadedFiles, UseGuards, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodPipe } from '../../common/zod.pipe';
import type { ArchivoSubido } from '../auth/auth.service';
import { JwtGuard, Roles } from '../auth/jwt.guard';
import { UsuarioActual, type UsuarioToken } from '../auth/usuario-actual.decorator';
import {
  asesorSchema,
  miPerfilAsesorSchema,
  filtrosAsesoresSchema,
  resenaSchema,
  respuestaSolicitudSchema,
  reunionSchema,
  solicitudSchema,
  type AsesorDto,
  type FiltrosAsesoresDto,
  type MiPerfilAsesorDto,
  type ResenaDto,
  type RespuestaSolicitudDto,
  type ReunionDto,
  type SolicitudDto,
} from './asesorias.schemas';
import { AsesoriasService } from './asesorias.service';
import { MAX_ADJUNTOS } from './chat.service';

/** El límite real por archivo lo aplica ChatService con MAX_UPLOAD_MB. */
export const ADJUNTOS = FilesInterceptor('adjuntos', MAX_ADJUNTOS + 1, { limits: { fileSize: 200 * 1024 * 1024 } });

@ApiTags('asesorías')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller()
export class AsesoriasController {
  constructor(private readonly asesorias: AsesoriasService) {}

  @Get('asesores')
  @ApiOperation({ summary: 'Directorio de asesores activos con calificación y disponibilidad' })
  listar(@Query(new ZodPipe(filtrosAsesoresSchema)) f: FiltrosAsesoresDto) {
    return this.asesorias.listarAsesores(f);
  }

  @Get('asesores/especialidades')
  especialidades() {
    return this.asesorias.especialidades();
  }

  @Get('asesores/:id')
  obtener(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string) {
    return this.asesorias.obtenerAsesor(u, id);
  }

  @Get('asesores/:id/resenas')
  resenas(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string) {
    return this.asesorias.resenas(u, id);
  }

  @Get('asesores/:id/disponibilidad')
  @ApiOperation({ summary: 'Bloques de 60 min de las próximas 3 semanas' })
  disponibilidad(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string) {
    return this.asesorias.disponibilidad(u, id);
  }

  @Get('asesorias/perfil')
  @ApiOperation({ summary: 'Perfil de asesor vinculado a mi cuenta (o null)' })
  perfil(@UsuarioActual() u: UsuarioToken) {
    return this.asesorias.miPerfil(u);
  }

  @Put('asesorias/perfil')
  @ApiOperation({ summary: 'El asesor edita su perfil, horario y días bloqueados' })
  actualizarPerfil(@UsuarioActual() u: UsuarioToken, @Body(new ZodPipe(miPerfilAsesorSchema)) d: MiPerfilAsesorDto) {
    return this.asesorias.actualizarMiPerfil(u, d);
  }

  @Post('asesorias/solicitudes')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Envía una solicitud de asesoría (abre una conversación con el asesor)' })
  @UseInterceptors(ADJUNTOS)
  solicitar(@UsuarioActual() u: UsuarioToken, @Body(new ZodPipe(solicitudSchema)) d: SolicitudDto, @UploadedFiles() adjuntos: ArchivoSubido[] = []) {
    return this.asesorias.solicitar(u, d, adjuntos);
  }

  @Post('asesorias/solicitudes/:id/aceptar')
  @HttpCode(200)
  @ApiOperation({ summary: 'El asesor acepta la solicitud' })
  aceptar(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(respuestaSolicitudSchema)) d: RespuestaSolicitudDto) {
    return this.asesorias.responderSolicitud(u, id, true, d.mensaje);
  }

  @Post('asesorias/solicitudes/:id/rechazar')
  @HttpCode(200)
  @ApiOperation({ summary: 'El asesor rechaza la solicitud' })
  rechazar(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(respuestaSolicitudSchema)) d: RespuestaSolicitudDto) {
    return this.asesorias.responderSolicitud(u, id, false, d.mensaje);
  }

  @Get('reuniones')
  @ApiOperation({ summary: 'Mis reuniones (como usuario y, si corresponde, como asesor)' })
  reuniones(@UsuarioActual() u: UsuarioToken) {
    return this.asesorias.listarReuniones(u);
  }

  @Get('reuniones/:id')
  reunion(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string) {
    return this.asesorias.obtenerReunion(u, id);
  }

  @Post('reuniones')
  @ApiOperation({ summary: 'Agenda un bloque libre del asesor' })
  agendar(@UsuarioActual() u: UsuarioToken, @Body(new ZodPipe(reunionSchema)) d: ReunionDto) {
    return this.asesorias.agendar(u, d);
  }

  @Post('reuniones/:id/cancelar')
  @HttpCode(204)
  async cancelar(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string) {
    await this.asesorias.cancelar(u, id);
  }

  @Post('reuniones/:id/finalizar')
  @HttpCode(204)
  async finalizar(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string) {
    await this.asesorias.finalizar(u, id);
  }

  @Post('reuniones/:id/resena')
  @ApiOperation({ summary: 'Califica una reunión finalizada (una vez)' })
  calificar(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(resenaSchema)) d: ResenaDto) {
    return this.asesorias.calificar(u, id, d);
  }

  // ───────── Administración ─────────

  @Get('admin/asesores')
  @Roles('ADMIN')
  todos() {
    return this.asesorias.listarTodos();
  }

  @Post('admin/asesores')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Crea un asesor; se vincula con la cuenta que tenga el mismo correo' })
  crear(@Body(new ZodPipe(asesorSchema)) d: AsesorDto) {
    return this.asesorias.crearAsesor(d);
  }

  @Put('admin/asesores/:id')
  @Roles('ADMIN')
  actualizar(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(asesorSchema)) d: AsesorDto) {
    return this.asesorias.actualizarAsesor(id, d);
  }

  @Delete('admin/asesores/:id')
  @Roles('ADMIN')
  @HttpCode(204)
  async eliminar(@Param('id', ParseUUIDPipe) id: string) {
    await this.asesorias.eliminarAsesor(id);
  }
}
