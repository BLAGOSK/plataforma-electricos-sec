import { Module } from '@nestjs/common';
import { AdminUsuariosController } from './admin-usuarios.controller';

@Module({ controllers: [AdminUsuariosController] })
export class AdminModule {}
