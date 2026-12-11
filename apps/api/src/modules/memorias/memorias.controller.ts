import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import { ZodPipe } from '../../common/zod.pipe';
import { JwtGuard } from '../auth/jwt.guard';
import { UsuarioActual, type UsuarioToken } from '../auth/usuario-actual.decorator';
import {
  compartirMemoriasSchema,
  crearMemoriaSchema,
  eliminarMemoriasSchema,
  filtrosMemoriasSchema,
  importarMemoriasSchema,
  type CompartirMemoriasDto,
  type CrearMemoriaDto,
  type FiltrosMemoriasDto,
  type ImportarMemoriasDto,
} from './memorias.schemas';
import { MemoriasService } from './memorias.service';

@ApiTags('memorias de cálculo')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller('memorias')
export class MemoriasController {
  constructor(private readonly memorias: MemoriasService) {}

  @Get()
  @ApiOperation({ summary: 'Cálculos guardados del usuario (filtrables por extensión o proyecto)' })
  listar(@UsuarioActual() u: UsuarioToken, @Query(new ZodPipe(filtrosMemoriasSchema)) f: FiltrosMemoriasDto) {
    return this.memorias.listar(u.id, f);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Un cálculo guardado' })
  obtener(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string) {
    return this.memorias.obtener(u.id, id);
  }

  @Post()
  @ApiOperation({ summary: 'Guarda un cálculo en la cuenta' })
  crear(@UsuarioActual() u: UsuarioToken, @Body(new ZodPipe(crearMemoriaSchema)) datos: CrearMemoriaDto) {
    return this.memorias.crear(u.id, datos);
  }

  @Post('importar')
  @HttpCode(200)
  @ApiOperation({ summary: 'Sube a la cuenta los cálculos guardados en el navegador (idempotente por idLocal)' })
  importar(@UsuarioActual() u: UsuarioToken, @Body(new ZodPipe(importarMemoriasSchema)) datos: ImportarMemoriasDto) {
    return this.memorias.importar(u.id, datos);
  }

  @Post('compartir')
  @HttpCode(200)
  @ApiOperation({ summary: 'Comparte cálculos propios con una empresa (o deja de compartirlos con organizacionId null)' })
  async compartir(@UsuarioActual() u: UsuarioToken, @Body(new ZodPipe(compartirMemoriasSchema)) d: CompartirMemoriasDto) {
    return { actualizadas: await this.memorias.compartir(u.id, d) };
  }

  @Post('eliminar')
  @HttpCode(200)
  @ApiOperation({ summary: 'Elimina varios cálculos' })
  async eliminarVarios(@UsuarioActual() u: UsuarioToken, @Body(new ZodPipe(eliminarMemoriasSchema)) { ids }: z.infer<typeof eliminarMemoriasSchema>) {
    return { eliminadas: await this.memorias.eliminar(u.id, ids) };
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Elimina un cálculo' })
  async eliminar(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string) {
    await this.memorias.eliminar(u.id, [id]);
  }
}
