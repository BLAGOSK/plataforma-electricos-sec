import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodPipe } from '../../common/zod.pipe';
import { JwtGuard, Roles } from '../auth/jwt.guard';
import { tipoTESchema, type TipoTEDto } from './tipos-te.schemas';
import { TiposTEService } from './tipos-te.service';

@ApiTags('tipos TE')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller('tipos-te')
export class TiposTEController {
  constructor(private readonly tipos: TiposTEService) {}

  @Get()
  @ApiOperation({ summary: 'Catálogo de tipos de declaración (?activos=true para los vigentes)' })
  listar(@Query('activos') activos?: string) {
    return this.tipos.listar(activos === 'true');
  }

  @Get('uso')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Cantidad de proyectos por tipo' })
  uso() {
    return this.tipos.proyectosPorTipo();
  }

  @Get(':id')
  obtener(@Param('id', ParseUUIDPipe) id: string) {
    return this.tipos.obtener(id);
  }

  @Post()
  @Roles('ADMIN')
  crear(@Body(new ZodPipe(tipoTESchema)) d: TipoTEDto) {
    return this.tipos.crear(d);
  }

  @Put(':id')
  @Roles('ADMIN')
  actualizar(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(tipoTESchema)) d: TipoTEDto) {
    return this.tipos.actualizar(id, d);
  }

  @Delete(':id')
  @Roles('ADMIN')
  @HttpCode(204)
  async eliminar(@Param('id', ParseUUIDPipe) id: string) {
    await this.tipos.eliminar(id);
  }
}
