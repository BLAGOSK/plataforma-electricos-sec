import { Global, Module } from '@nestjs/common';
import { NotificacionesController } from './notificaciones.controller';
import { NotificacionesService } from './notificaciones.service';
import { AvisosService } from './avisos.service';

@Global()
@Module({ controllers: [NotificacionesController], providers: [NotificacionesService, AvisosService], exports: [NotificacionesService, AvisosService] })
export class NotificacionesModule {}
