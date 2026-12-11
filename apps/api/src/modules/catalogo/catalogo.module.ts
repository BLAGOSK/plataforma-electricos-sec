import { Module } from '@nestjs/common';
import { TiposTEController } from './tipos-te.controller';
import { TiposTEService } from './tipos-te.service';

@Module({ controllers: [TiposTEController], providers: [TiposTEService], exports: [TiposTEService] })
export class CatalogoModule {}
