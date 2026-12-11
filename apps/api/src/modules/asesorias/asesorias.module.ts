import { Module } from '@nestjs/common';
import { ProyectosModule } from '../proyectos/proyectos.module';
import { AsesoriasController } from './asesorias.controller';
import { AsesoriasService } from './asesorias.service';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { RecordatoriosService } from './recordatorios.service';

@Module({ imports: [ProyectosModule], controllers: [AsesoriasController, ChatController], providers: [AsesoriasService, ChatService, RecordatoriosService] })
export class AsesoriasModule {}
