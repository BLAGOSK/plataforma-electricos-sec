import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, UploadedFile, UploadedFiles, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodPipe } from '../../common/zod.pipe';
import type { ArchivoSubido } from '../auth/auth.service';
import { JwtGuard, Roles } from '../auth/jwt.guard';
import { documentoSchema, filtrosSchema, videoSchema, type DocumentoDto, type FiltrosDto, type VideoDto } from './aprendizaje.schemas';
import { AprendizajeService } from './aprendizaje.service';

const ARCHIVO = FileInterceptor('archivo', { limits: { fileSize: 200 * 1024 * 1024, files: 1 } });
const MATERIALES = FilesInterceptor('materiales', 11, { limits: { fileSize: 200 * 1024 * 1024 } });

@ApiTags('aprendizaje')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller()
export class AprendizajeController {
  constructor(private readonly aprendizaje: AprendizajeService) {}

  @Get('normativa')
  @ApiOperation({ summary: 'Biblioteca normativa (filtros q, tipoTEId, categoria)' })
  documentos(@Query(new ZodPipe(filtrosSchema)) f: FiltrosDto) {
    return this.aprendizaje.listarDocumentos(f);
  }

  @Get('normativa/:id')
  documento(@Param('id', ParseUUIDPipe) id: string) {
    return this.aprendizaje.obtenerDocumento(id);
  }

  @Post('normativa')
  @Roles('ADMIN')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(ARCHIVO)
  crearDocumento(@Body(new ZodPipe(documentoSchema)) d: DocumentoDto, @UploadedFile() archivo?: ArchivoSubido) {
    return this.aprendizaje.crearDocumento(d, archivo);
  }

  @Put('normativa/:id')
  @Roles('ADMIN')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(ARCHIVO)
  actualizarDocumento(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(documentoSchema)) d: DocumentoDto, @UploadedFile() archivo?: ArchivoSubido) {
    return this.aprendizaje.actualizarDocumento(id, d, archivo);
  }

  @Delete('normativa/:id')
  @Roles('ADMIN')
  @HttpCode(204)
  async eliminarDocumento(@Param('id', ParseUUIDPipe) id: string) {
    await this.aprendizaje.eliminarDocumento(id);
  }

  @Get('videos')
  videos(@Query(new ZodPipe(filtrosSchema)) f: FiltrosDto) {
    return this.aprendizaje.listarVideos(f);
  }

  @Get('videos/:id')
  video(@Param('id', ParseUUIDPipe) id: string) {
    return this.aprendizaje.obtenerVideo(id);
  }

  @Post('videos')
  @Roles('ADMIN')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(MATERIALES)
  crearVideo(@Body(new ZodPipe(videoSchema)) d: VideoDto, @UploadedFiles() materiales: ArchivoSubido[] = []) {
    return this.aprendizaje.crearVideo(d, materiales);
  }

  @Put('videos/:id')
  @Roles('ADMIN')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(MATERIALES)
  actualizarVideo(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(videoSchema)) d: VideoDto, @UploadedFiles() materiales: ArchivoSubido[] = []) {
    return this.aprendizaje.actualizarVideo(id, d, materiales);
  }

  @Delete('videos/:id')
  @Roles('ADMIN')
  @HttpCode(204)
  async eliminarVideo(@Param('id', ParseUUIDPipe) id: string) {
    await this.aprendizaje.eliminarVideo(id);
  }
}
