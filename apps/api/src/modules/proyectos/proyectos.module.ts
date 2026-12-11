import { Module } from '@nestjs/common';
import { DocumentosService } from './documentos.service';
import { ProyectosController } from './proyectos.controller';
import { ProyectosService } from './proyectos.service';

@Module({ controllers: [ProyectosController], providers: [ProyectosService, DocumentosService], exports: [ProyectosService] })
export class ProyectosModule {}
