import { Module } from '@nestjs/common';
import { AprendizajeModule } from '../aprendizaje/aprendizaje.module';
import { MetricasController } from './metricas.controller';

@Module({ imports: [AprendizajeModule], controllers: [MetricasController] })
export class MetricasModule {}
