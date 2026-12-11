import 'dotenv/config';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import * as argon2 from 'argon2';
import { AppModule } from '../src/app.module';
import { configurarApp } from '../src/app.setup';
import { ENV } from '../src/config/config.module';
import type { Env } from '../src/config/env';
import { PrismaService } from '../src/prisma/prisma.service';
import { MailService } from '../src/mail/mail.service';
import type { Correo } from '../src/mail/plantillas';
import { StorageService } from '../src/storage/storage.service';

export const PASSWORD = 'Prueba#2026x';

export interface CorreoEnviado extends Correo {
  para: string;
}

/** App completa con el almacenamiento S3 en memoria y los correos capturados en `correos`. */
export async function crearApp(): Promise<{ app: NestExpressApplication; prisma: PrismaService; correos: CorreoEnviado[] }> {
  const almacen = new Map<string, Buffer>();
  const correos: CorreoEnviado[] = [];
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(StorageService)
    .useValue({
      guardar: async (prefijo: string, contenido: Buffer, nombreOriginal: string, mimeType: string) => {
        const objectKey = `${prefijo}/${Date.now()}-${nombreOriginal}`;
        almacen.set(objectKey, contenido);
        return { objectKey, nombreOriginal, mimeType, tamano: contenido.length, sha256: 'x' };
      },
      eliminar: async (k: string) => void almacen.delete(k),
      leer: async (k: string) => {
        const b = almacen.get(k);
        if (!b) throw new Error(`No existe ${k}`);
        return b;
      },
      urlDescarga: async (k: string) => ({ url: `memoria://${k}`, expiraEn: new Date().toISOString() }),
      verificar: async () => undefined,
    })
    .overrideProvider(MailService)
    .useValue({
      enviar: async (para: string, correo: Correo) => {
        correos.push({ para, ...correo });
        return true;
      },
    })
    .compile();
  const app = modulo.createNestApplication<NestExpressApplication>({ bodyParser: false });
  configurarApp(app, app.get<Env>(ENV));
  await app.init();
  return { app, prisma: app.get(PrismaService), correos };
}

/** RUT válido (módulo 11) a partir de un cuerpo numérico. */
export function rutValido(cuerpo: number): string {
  let suma = 0;
  let m = 2;
  for (const d of String(cuerpo).split('').reverse()) {
    suma += Number(d) * m;
    m = m === 7 ? 2 : m + 1;
  }
  const r = 11 - (suma % 11);
  return `${cuerpo}-${r === 11 ? '0' : r === 10 ? 'K' : r}`;
}

let contador = 0;
/** Crea un usuario aprobado directamente en la base. */
export async function crearUsuario(prisma: PrismaService, email: string, extra: { rol?: 'ADMIN' | 'ELECTRICO' } = {}) {
  const rut = rutValido(40_000_000 + ((Date.now() + contador++ * 7919) % 9_000_000));
  return prisma.user.create({
    data: {
      nombreCompleto: `Usuario ${email}`,
      rut,
      email,
      passwordHash: await argon2.hash(PASSWORD),
      rol: extra.rol ?? 'ELECTRICO',
      estado: 'APROBADO',
      consentimientoAt: new Date(),
      consentimientoVersion: 'e2e',
      emailVerificadoAt: new Date(),
    },
  });
}
