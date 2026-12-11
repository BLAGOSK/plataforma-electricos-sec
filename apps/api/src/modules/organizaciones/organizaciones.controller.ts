import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import { ZodPipe } from '../../common/zod.pipe';
import { JwtGuard } from '../auth/jwt.guard';
import { UsuarioActual, type UsuarioToken } from '../auth/usuario-actual.decorator';
import { cambiarRolSchema, invitacionSchema, organizacionSchema, type InvitacionDto, type OrganizacionDto } from './organizaciones.schemas';
import { OrganizacionesService } from './organizaciones.service';

@ApiTags('empresas')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller('organizaciones')
export class OrganizacionesController {
  constructor(private readonly orgs: OrganizacionesService) {}

  @Get()
  @ApiOperation({ summary: 'Empresas de las que soy miembro' })
  listar(@UsuarioActual() u: UsuarioToken) {
    return this.orgs.listar(u.id);
  }

  @Post()
  @ApiOperation({ summary: 'Crea una empresa (quedo como propietario)' })
  crear(@UsuarioActual() u: UsuarioToken, @Body(new ZodPipe(organizacionSchema)) d: OrganizacionDto) {
    return this.orgs.crear(u.id, d);
  }

  @Get('invitaciones')
  @ApiOperation({ summary: 'Invitaciones pendientes que recibí' })
  invitaciones(@UsuarioActual() u: UsuarioToken) {
    return this.orgs.invitacionesRecibidas(u.id);
  }

  @Post('invitaciones/:invId/aceptar')
  @HttpCode(200)
  @ApiOperation({ summary: 'Acepta una invitación' })
  aceptar(@UsuarioActual() u: UsuarioToken, @Param('invId', ParseUUIDPipe) invId: string) {
    return this.orgs.responderInvitacion(u.id, invId, true);
  }

  @Post('invitaciones/:invId/rechazar')
  @HttpCode(204)
  @ApiOperation({ summary: 'Rechaza una invitación' })
  async rechazar(@UsuarioActual() u: UsuarioToken, @Param('invId', ParseUUIDPipe) invId: string) {
    await this.orgs.responderInvitacion(u.id, invId, false);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalle de una empresa con sus miembros' })
  obtener(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string) {
    return this.orgs.obtener(u.id, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edita nombre y RUT (administradores)' })
  actualizar(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(organizacionSchema)) d: OrganizacionDto) {
    return this.orgs.actualizar(u.id, id, d);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Elimina la empresa (propietarios). Los cálculos compartidos vuelven a sus autores' })
  async eliminar(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string) {
    await this.orgs.eliminar(u.id, id);
  }

  @Post(':id/invitaciones')
  @ApiOperation({ summary: 'Invita por correo (administradores)' })
  invitar(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(invitacionSchema)) d: InvitacionDto) {
    return this.orgs.invitar(u.id, id, d);
  }

  @Delete(':id/invitaciones/:invId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Cancela una invitación pendiente' })
  async cancelar(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string, @Param('invId', ParseUUIDPipe) invId: string) {
    await this.orgs.cancelarInvitacion(u.id, id, invId);
  }

  @Patch(':id/miembros/:usuarioId')
  @ApiOperation({ summary: 'Cambia el rol de un miembro' })
  cambiarRol(
    @UsuarioActual() u: UsuarioToken,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('usuarioId', ParseUUIDPipe) usuarioId: string,
    @Body(new ZodPipe(cambiarRolSchema)) { rol }: z.infer<typeof cambiarRolSchema>,
  ) {
    return this.orgs.cambiarRol(u.id, id, usuarioId, rol);
  }

  @Delete(':id/miembros/:usuarioId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Quita a un miembro, o sale de la empresa si es uno mismo' })
  async quitar(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string, @Param('usuarioId', ParseUUIDPipe) usuarioId: string) {
    await this.orgs.quitarMiembro(u.id, id, usuarioId);
  }
}
