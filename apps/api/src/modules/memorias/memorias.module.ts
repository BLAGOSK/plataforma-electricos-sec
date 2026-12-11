import { Module } from '@nestjs/common';
import { OrganizacionesModule } from '../organizaciones/organizaciones.module';
import { MemoriasController } from './memorias.controller';
import { MemoriasService } from './memorias.service';

@Module({ imports: [OrganizacionesModule], controllers: [MemoriasController], providers: [MemoriasService] })
export class MemoriasModule {}
