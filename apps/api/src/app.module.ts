import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ConfigModule } from './config/config.module';
import { MailModule } from './mail/mail.module';
import { AdminModule } from './modules/admin/admin.module';
import { AprendizajeModule } from './modules/aprendizaje/aprendizaje.module';
import { AsesoriasModule } from './modules/asesorias/asesorias.module';
import { AuthModule } from './modules/auth/auth.module';
import { CatalogoModule } from './modules/catalogo/catalogo.module';
import { EventosModule } from './modules/eventos/eventos.module';
import { HealthModule } from './modules/health/health.module';
import { ExtensionesModule } from './modules/extensiones/extensiones.module';
import { MemoriasModule } from './modules/memorias/memorias.module';
import { MetricasModule } from './modules/metricas/metricas.module';
import { NotificacionesModule } from './modules/notificaciones/notificaciones.module';
import { ProyectosModule } from './modules/proyectos/proyectos.module';
import { OrganizacionesModule } from './modules/organizaciones/organizaciones.module';
import { UsuariosModule } from './modules/usuarios/usuarios.module';
import { PrismaModule } from './prisma/prisma.module';
import { StorageModule } from './storage/storage.module';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    StorageModule,
    MailModule,
    // Límite general por IP; los endpoints de autenticación tienen límites más estrictos (@Throttle).
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 300 }]),
    HealthModule,
    EventosModule,
    NotificacionesModule,
    AuthModule,
    UsuariosModule,
    AdminModule,
    OrganizacionesModule,
    CatalogoModule,
    ProyectosModule,
    MemoriasModule,
    AsesoriasModule,
    AprendizajeModule,
    ExtensionesModule,
    MetricasModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
