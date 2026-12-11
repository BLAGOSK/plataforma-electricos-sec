import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UploadedFiles, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ZodPipe } from '../../common/zod.pipe';
import type { ArchivoSubido } from '../auth/auth.service';
import { JwtGuard } from '../auth/jwt.guard';
import { UsuarioActual, type UsuarioToken } from '../auth/usuario-actual.decorator';
import { ADJUNTOS } from './asesorias.controller';
import { iniciarConversacionSchema, mensajeSchema, type IniciarConversacionDto, type MensajeDto } from './asesorias.schemas';
import { ChatService } from './chat.service';

@ApiTags('chat')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller('conversaciones')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get()
  @ApiOperation({ summary: 'Mis conversaciones (como usuario y como asesor)' })
  listar(@UsuarioActual() u: UsuarioToken) {
    return this.chat.listar(u);
  }

  @Post()
  @ApiOperation({ summary: 'Abre (o reutiliza) una conversación con un asesor' })
  iniciar(@UsuarioActual() u: UsuarioToken, @Body(new ZodPipe(iniciarConversacionSchema)) d: IniciarConversacionDto) {
    return this.chat.iniciar(u, d);
  }

  @Get(':id')
  obtener(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string) {
    return this.chat.obtener(u, id);
  }

  @Get(':id/mensajes')
  mensajes(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string) {
    return this.chat.mensajes(u, id);
  }

  @Post(':id/mensajes')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(ADJUNTOS)
  enviar(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(mensajeSchema)) d: MensajeDto, @UploadedFiles() adjuntos: ArchivoSubido[] = []) {
    return this.chat.enviar(u, id, d.texto, adjuntos);
  }

  @Post(':id/leida')
  @HttpCode(204)
  async marcarLeida(@UsuarioActual() u: UsuarioToken, @Param('id', ParseUUIDPipe) id: string) {
    await this.chat.marcarLeida(u, id);
  }
}
