import 'dotenv/config';
import { FASE_ACTUAL, etiquetaVersion } from '@electricos/shared';
import { Logger } from '@nestjs/common';
import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { configurarApp } from './app.setup';
import { ENV } from './config/config.module';
import type { Env } from './config/env';
import { iniciarMonitoreo, MonitoreoFilter } from './monitoreo/monitoreo';
import { VERSION_API } from './version';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  const env = app.get<Env>(ENV);

  configurarApp(app, env);
  if (iniciarMonitoreo(env)) app.useGlobalFilters(new MonitoreoFilter(app.get(HttpAdapterHost).httpAdapter));
  app.enableShutdownHooks();

  const swagger = new DocumentBuilder()
    .setTitle('Plataforma Eléctricos SEC — API')
    .setDescription(`API REST de la plataforma para instaladores eléctricos autorizados por la SEC. ${etiquetaVersion(VERSION_API)} (${FASE_ACTUAL.nombre}).`)
    .setVersion(VERSION_API)
    .addBearerAuth()
    .build();
  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, swagger));

  await app.listen(env.PORT);
  Logger.log(`API ${etiquetaVersion(VERSION_API)} escuchando en http://localhost:${env.PORT}/api · Swagger: /api/docs`, 'Bootstrap');
}

bootstrap();
