import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodPipe } from '../../common/zod.pipe';
import type { ArchivoSubido } from '../auth/auth.service';
import { JwtGuard } from '../auth/jwt.guard';
import { UsuarioActual, type UsuarioToken } from '../auth/usuario-actual.decorator';
import { DocumentosService } from './documentos.service';
import {
  compartirSchema,
  estadoSchema,
  filtrosProyectosSchema,
  nuevaRevisionSchema,
  nuevoDocumentoSchema,
  proyectoSchema,
  type CompartirDto,
  type EstadoDto,
  type FiltrosProyectosDto,
  type NuevaRevisionDto,
  type NuevoDocumentoDto,
  type ProyectoDto,
} from './proyectos.schemas';
import { ProyectosService } from './proyectos.service';

/** El límite real lo aplica DocumentosService con MAX_UPLOAD_MB; este corta cargas abusivas. */
const ARCHIVO = FileInterceptor('archivo', { limits: { fileSize: 200 * 1024 * 1024, files: 1 } });

@ApiTags('proyectos')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller()
export class ProyectosController {
  constructor(
    private readonly proyectos: ProyectosService,
    private readonly documentos: DocumentosService,
  ) {}

  @Get('proyectos')
  @ApiOperation({ summary: 'Mis proyectos (el administrador ve todos)' })
  listar(@UsuarioActual() u: UsuarioToken, @Query(new ZodPipe(filtrosProyectosSchema)) f: FiltrosProyectosDto) {
    return this.proyectos.listar(u, f);
  }

  @Get('proyectos/conteo')
  @ApiOperation({ summary: 'Cantidad de proyectos por estado' })
  conteo(@UsuarioActual() u: UsuarioToken) {
    return this.proyectos.contarPorEstado(u);
  }

  @Get('proyectos/:id')
  obtener(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string) {
    return this.proyectos.obtener(u, id);
  }

  @Post('proyectos')
  @ApiOperation({ summary: 'Crea un proyecto (código PRY-AAAA-NNN automático)' })
  crear(@UsuarioActual() u: UsuarioToken, @Body(new ZodPipe(proyectoSchema)) d: ProyectoDto) {
    return this.proyectos.crear(u, d);
  }

  @Put('proyectos/:id')
  actualizar(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(proyectoSchema)) d: ProyectoDto) {
    return this.proyectos.actualizar(u, id, d);
  }

  @Patch('proyectos/:id/estado')
  @ApiOperation({ summary: 'Cambia el estado; «declarado» exige el folio SEC' })
  cambiarEstado(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(estadoSchema)) d: EstadoDto) {
    return this.proyectos.cambiarEstado(u, id, d);
  }

  @Put('proyectos/:id/empresa')
  @ApiOperation({ summary: 'Comparte el proyecto con una de mis empresas (o deja de compartirlo con null)' })
  compartir(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(compartirSchema)) d: CompartirDto) {
    return this.proyectos.compartir(u, id, d.organizacionId);
  }

  @Post('proyectos/:id/requisitos/:requisitoId')
  @HttpCode(200)
  @ApiOperation({ summary: 'Marca o desmarca un requisito del checklist de apoyo' })
  alternarRequisito(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string, @Param('requisitoId', ParseUUIDPipe) requisitoId: string) {
    return this.proyectos.alternarRequisito(u, id, requisitoId);
  }

  @Delete('proyectos/:id')
  @HttpCode(204)
  async eliminar(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string) {
    await this.proyectos.eliminar(u, id);
  }

  // ─────────────── Documentos ───────────────

  @Get('proyectos/:id/documentos')
  @ApiOperation({ summary: 'Documentos del proyecto con sus revisiones (URLs temporales de 1 h)' })
  documentosDe(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string) {
    return this.documentos.listar(u, id);
  }

  @Get('proyectos/:id/expediente')
  @ApiOperation({ summary: 'Expediente ZIP: revisión vigente de cada documento con un índice del proyecto' })
  async expediente(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string) {
    const { nombre, zip } = await this.documentos.expediente(u, id);
    return new StreamableFile(zip, { type: 'application/zip', disposition: `attachment; filename="${nombre}"`, length: zip.length });
  }

  @Post('proyectos/:id/documentos')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(ARCHIVO)
  @ApiOperation({ summary: 'Sube un documento con su revisión inicial' })
  crearDocumento(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(nuevoDocumentoSchema)) d: NuevoDocumentoDto,
    @UploadedFile() archivo: ArchivoSubido | undefined,
  ) {
    return this.documentos.crear(u, id, d, archivo);
  }

  @Get('documentos/:id')
  obtenerDocumento(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string) {
    return this.documentos.obtener(u, id);
  }

  @Post('documentos/:id/revisiones')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(ARCHIVO)
  @ApiOperation({ summary: 'Sube una nueva revisión (queda como vigente)' })
  subirRevision(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(nuevaRevisionSchema)) d: NuevaRevisionDto,
    @UploadedFile() archivo: ArchivoSubido | undefined,
  ) {
    return this.documentos.subirRevision(u, id, d, archivo);
  }

  @Delete('documentos/:id')
  @HttpCode(204)
  async eliminarDocumento(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string) {
    await this.documentos.eliminar(u, id);
  }
}
