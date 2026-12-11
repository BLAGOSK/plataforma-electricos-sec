import 'dotenv/config';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import * as argon2 from 'argon2';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configurarApp } from '../src/app.setup';
import { ENV } from '../src/config/config.module';
import type { Env } from '../src/config/env';
import { PrismaService } from '../src/prisma/prisma.service';
import { StorageService } from '../src/storage/storage.service';

/**
 * Flujo completo: registro → aprobación → login en dos «equipos» → guardar, importar,
 * listar y eliminar cálculos; rotación y revocación del token de refresco.
 * El almacenamiento S3 se reemplaza por uno en memoria.
 */
const sufijo = Date.now().toString(36);
const EMAIL = `e2e-${sufijo}@prueba.cl`;
const ADMIN_EMAIL = `e2e-admin-${sufijo}@prueba.cl`;
const PASSWORD = 'Prueba#2026x';
// RUT válidos generados a partir del sufijo para no chocar con datos existentes
function rutValido(cuerpo: number): string {
  let suma = 0;
  let m = 2;
  for (const d of String(cuerpo).split('').reverse()) {
    suma += Number(d) * m;
    m = m === 7 ? 2 : m + 1;
  }
  const r = 11 - (suma % 11);
  return `${cuerpo}-${r === 11 ? '0' : r === 10 ? 'K' : r}`;
}
const base = 30_000_000 + (Date.now() % 9_000_000);
const RUT = rutValido(base);
const ADMIN_RUT = rutValido(base + 1);

const memoria = (titulo: string, extension = 'caida-tension') => ({
  extension,
  herramienta: 'Caída de tensión',
  titulo,
  resumen: 'ΔV = 1,8 %',
  cumple: true,
  normativa: ['RIC N°03'],
  bloques: [{ tipo: 'datos', titulo: 'Datos', filas: [{ etiqueta: 'Largo', valor: 25, unidad: 'm' }] }],
});

describe('Memorias de cálculo por usuario (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const almacen = new Map<string, Buffer>();

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(StorageService)
      .useValue({
        guardar: async (prefijo: string, contenido: Buffer, nombreOriginal: string, mimeType: string) => {
          const objectKey = `${prefijo}/${Date.now()}-${nombreOriginal}`;
          almacen.set(objectKey, contenido);
          return { objectKey, nombreOriginal, mimeType, tamano: contenido.length, sha256: 'x' };
        },
        eliminar: async (k: string) => void almacen.delete(k),
        urlDescarga: async (k: string) => ({ url: `memoria://${k}`, expiraEn: new Date().toISOString() }),
        verificar: async () => undefined,
      })
      .compile();
    app = modulo.createNestApplication<NestExpressApplication>({ bodyParser: false });
    configurarApp(app, app.get<Env>(ENV));
    await app.init();
    prisma = app.get(PrismaService);
    await prisma.user.create({
      data: {
        nombreCompleto: 'Admin E2E',
        rut: ADMIN_RUT,
        email: ADMIN_EMAIL,
        passwordHash: await argon2.hash(PASSWORD),
        rol: 'ADMIN',
        estado: 'APROBADO',
        consentimientoAt: new Date(),
        consentimientoVersion: 'e2e',
      },
    });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [EMAIL, ADMIN_EMAIL] } } });
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const cookieDe = (res: request.Response) => ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('sec_refresh='))!.split(';')[0]!;

  let tokenEquipoA = '';
  let tokenEquipoB = '';
  let cookieA = '';
  let usuarioId = '';

  it('registra una cuenta pendiente con certificado y contraseña con hash', async () => {
    const res = await http()
      .post('/api/auth/registro')
      .field('nombre', 'Instalador E2E')
      .field('rut', RUT)
      .field('email', EMAIL.toUpperCase())
      .field('password', PASSWORD)
      .field('licenciaNumero', 'SEC-B-1')
      .field('licenciaClase', 'B')
      .field('consentimiento', 'true')
      .attach('certificado', Buffer.from('%PDF-1.4 prueba'), { filename: 'certificado.pdf', contentType: 'application/pdf' })
      .expect(201);
    expect(res.body.usuario).toMatchObject({ email: EMAIL, estado: 'PENDIENTE', rol: 'ELECTRICO' });
    expect(res.body.usuario.passwordHash).toBeUndefined();
    usuarioId = res.body.usuario.id;
    const guardado = await prisma.user.findUniqueOrThrow({ where: { id: usuarioId } });
    expect(guardado.passwordHash.startsWith('$argon2id$')).toBe(true);

    // Una cuenta pendiente no puede guardar cálculos
    await http().get('/api/memorias').set('Authorization', `Bearer ${res.body.accessToken}`).expect(403);
  });

  it('rechaza una contraseña débil', async () => {
    const r1 = await http().post('/api/auth/registro').field('nombre', 'X').field('rut', RUT).field('email', `otro-${EMAIL}`).field('password', 'abc').field('licenciaNumero', '1').field('licenciaClase', 'B').field('consentimiento', 'true');
    expect(r1.status).toBe(400);
  });

  it('el administrador aprueba la cuenta', async () => {
    const login = await http().post('/api/auth/login').send({ identificador: ADMIN_EMAIL, password: PASSWORD }).expect(200);
    await http().patch(`/api/admin/usuarios/${usuarioId}/estado`).set('Authorization', `Bearer ${login.body.accessToken}`).send({ estado: 'APROBADO' }).expect(200);
  });

  it('inicia sesión con RUT (equipo A) y con correo (equipo B)', async () => {
    const a = await http().post('/api/auth/login').send({ identificador: RUT.replace(/^(\d+)(\d{3})(\d{3})-/, '$1.$2.$3-'), password: PASSWORD }).expect(200);
    tokenEquipoA = a.body.accessToken;
    cookieA = cookieDe(a);
    const b = await http().post('/api/auth/login').send({ identificador: EMAIL, password: PASSWORD }).expect(200);
    tokenEquipoB = b.body.accessToken;
    await http().post('/api/auth/login').send({ identificador: EMAIL, password: 'Incorrecta#1' }).expect(401);
  });

  it('un cálculo guardado en el equipo A se ve en el equipo B', async () => {
    const creado = await http()
      .post('/api/memorias')
      .set('Authorization', `Bearer ${tokenEquipoA}`)
      .send({ memoria: memoria('Alimentador TG → TDA-1'), proyecto: { id: 'pry-001', nombre: 'Casa Las Condes' } })
      .expect(201);
    expect(creado.body).toMatchObject({ proyectoId: 'pry-001', proyectoNombre: 'Casa Las Condes', versionNormativa: 'RIC-2020' });

    const lista = await http().get('/api/memorias').set('Authorization', `Bearer ${tokenEquipoB}`).expect(200);
    expect(lista.body.map((m: { memoria: { titulo: string } }) => m.memoria.titulo)).toEqual(['Alimentador TG → TDA-1']);
    const porProyecto = await http().get('/api/memorias?proyecto=pry-001').set('Authorization', `Bearer ${tokenEquipoB}`).expect(200);
    expect(porProyecto.body).toHaveLength(1);
  });

  it('importa los cálculos del navegador sin duplicar al reintentar', async () => {
    const items = [
      { idLocal: 'mem-a1', fecha: '2026-11-01T10:00:00.000Z', memoria: memoria('Local 1', 'conductores') },
      { idLocal: 'mem-a2', fecha: '2026-11-02T10:00:00.000Z', proyectoId: 'pry-002', proyectoNombre: 'Local comercial', memoria: memoria('Local 2') },
    ];
    const r1 = await http().post('/api/memorias/importar').set('Authorization', `Bearer ${tokenEquipoA}`).send({ items }).expect(200);
    expect(r1.body).toEqual({ importadas: 2, omitidas: 0 });
    const r2 = await http().post('/api/memorias/importar').set('Authorization', `Bearer ${tokenEquipoB}`).send({ items }).expect(200);
    expect(r2.body).toEqual({ importadas: 0, omitidas: 2 });

    const conductores = await http().get('/api/memorias?extension=conductores').set('Authorization', `Bearer ${tokenEquipoB}`).expect(200);
    expect(conductores.body).toHaveLength(1);
    expect(conductores.body[0].fecha).toBe('2026-11-01T10:00:00.000Z');
  });

  it('otro usuario no ve ni elimina cálculos ajenos', async () => {
    const admin = await http().post('/api/auth/login').send({ identificador: ADMIN_EMAIL, password: PASSWORD }).expect(200);
    const lista = await http().get('/api/memorias').set('Authorization', `Bearer ${admin.body.accessToken}`).expect(200);
    expect(lista.body).toHaveLength(0);
    const propias = await http().get('/api/memorias').set('Authorization', `Bearer ${tokenEquipoA}`).expect(200);
    const r = await http().post('/api/memorias/eliminar').set('Authorization', `Bearer ${admin.body.accessToken}`).send({ ids: [propias.body[0].id] }).expect(200);
    expect(r.body.eliminadas).toBe(0);
  });

  it('elimina cálculos propios', async () => {
    const propias = await http().get('/api/memorias').set('Authorization', `Bearer ${tokenEquipoA}`).expect(200);
    await http().delete(`/api/memorias/${propias.body[0].id}`).set('Authorization', `Bearer ${tokenEquipoA}`).expect(204);
    const despues = await http().get('/api/memorias').set('Authorization', `Bearer ${tokenEquipoB}`).expect(200);
    expect(despues.body).toHaveLength(propias.body.length - 1);
  });

  it('los listados y los datos del informe se comparten entre equipos', async () => {
    const circuitos = { items: [{ id: 'cir-1', identificacion: { numero: 'C1' } }] };
    await http().put('/api/usuarios/me/listados/sec-ext-conductores-listado-v2').set('Authorization', `Bearer ${tokenEquipoA}`).send(circuitos).expect(200);
    const l = await http().get('/api/usuarios/me/listados/sec-ext-conductores-listado-v2').set('Authorization', `Bearer ${tokenEquipoB}`).expect(200);
    expect(l.body.items).toEqual(circuitos.items);
    await http().get('/api/usuarios/me/listados/..%2Fotra').set('Authorization', `Bearer ${tokenEquipoB}`).expect(400);

    const vacio = { nombre: '', rut: '', licenciaNumero: '', licenciaClase: '', email: '', telefono: '', empresa: '' };
    const encabezado = {
      instalador: { ...vacio, nombre: 'Instalador E2E', empresa: 'ABS' },
      proyecto: { nombre: 'Casa', codigo: 'P-1', direccion: 'Av. Siempre Viva 123', comuna: 'Ñuñoa', region: 'RM', propietario: 'Ana', rutPropietario: '' },
      documento: { numero: 'MC-001', revision: 'A', fecha: '2026-12-11', observaciones: '' },
    };
    await http().put('/api/usuarios/me/encabezado-informe').set('Authorization', `Bearer ${tokenEquipoA}`).send(encabezado).expect(200);
    const e = await http().get('/api/usuarios/me/encabezado-informe').set('Authorization', `Bearer ${tokenEquipoB}`).expect(200);
    expect(e.body.proyecto.direccion).toBe('Av. Siempre Viva 123');
  });

  it('rota el token de refresco y revoca la familia si se reutiliza', async () => {
    await http().post('/api/auth/refresh').set('Cookie', cookieA).expect(403); // sin cabecera anti-CSRF
    const r1 = await http().post('/api/auth/refresh').set('Cookie', cookieA).set('x-sec-csrf', '1').expect(200);
    const nueva = cookieDe(r1);
    expect(nueva).not.toBe(cookieA);
    // Reutilizar la cookie anterior (robada) invalida también la nueva
    await http().post('/api/auth/refresh').set('Cookie', cookieA).set('x-sec-csrf', '1').expect(401);
    await http().post('/api/auth/refresh').set('Cookie', nueva).set('x-sec-csrf', '1').expect(401);
  });
});
