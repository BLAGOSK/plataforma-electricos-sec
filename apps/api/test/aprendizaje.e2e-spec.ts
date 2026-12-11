import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { PrismaService } from '../src/prisma/prisma.service';
import { crearApp, crearUsuario, PASSWORD } from './utilidades';

/** Biblioteca normativa, videos, solicitudes de extensiones y métricas del administrador. */
const s = Date.now().toString(36);
const correo = (n: string) => `e2e-apr-${n}-${s}@prueba.cl`;
const PDF = Buffer.from('%PDF-1.4\n%prueba\n');

describe('Aprendizaje, extensiones y métricas (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const token: Record<string, string> = {};
  let docId = '';
  let videoId = '';
  let extensionId = '';
  let solicitudId = '';
  let tipoId = '';

  const http = () => request(app.getHttpServer());
  const como = (q: string) => ({ Authorization: `Bearer ${token[q]}` });

  beforeAll(async () => {
    ({ app, prisma } = await crearApp());
    for (const [n, rol] of [['admin', 'ADMIN'], ['juan', 'ELECTRICO']] as const) {
      await crearUsuario(prisma, correo(n), { rol });
      token[n] = (await http().post('/api/auth/login').send({ identificador: correo(n), password: PASSWORD }).expect(200)).body.accessToken;
    }
    tipoId = (await prisma.tipoTE.create({ data: { codigo: `A${s.slice(-6).toUpperCase()}`, nombre: 'Tipo e2e', descripcion: 'x' } })).id;
    extensionId = (await prisma.extension.create({ data: { slug: `ext-${s}`, nombre: 'Extensión e2e', descripcionCorta: 'x', descripcion: 'x', caracteristicas: [], orden: 99 } })).id;
  });

  afterAll(async () => {
    if (docId) await prisma.documentoNormativo.deleteMany({ where: { id: docId } });
    if (videoId) await prisma.materialApoyo.deleteMany({ where: { id: videoId } });
    await prisma.extension.deleteMany({ where: { id: extensionId } });
    await prisma.tipoTE.deleteMany({ where: { id: tipoId } });
    await prisma.user.deleteMany({ where: { email: { in: ['admin', 'juan'].map(correo) } } });
    await app.close();
  });

  it('el administrador publica normativa y el eléctrico la consulta', async () => {
    const base = (r: request.Test) =>
      r
        .field('codigo', `RIC N°${s}`)
        .field('titulo', 'Pliego de prueba')
        .field('descripcion', 'Descripción')
        .field('categoria', 'PLIEGO_RIC')
        .field('version', '2020')
        .field('fecha', '2020-11-01')
        .field('tiposTE', JSON.stringify([tipoId]))
        .field('referencial', 'true');
    await base(http().post('/api/normativa').set(como('juan'))).attach('archivo', PDF, { filename: 'p.pdf', contentType: 'application/pdf' }).expect(403);
    await base(http().post('/api/normativa').set(como('admin'))).expect(400);
    const r = await base(http().post('/api/normativa').set(como('admin'))).attach('archivo', PDF, { filename: 'pliego.pdf', contentType: 'application/pdf' }).expect(201);
    docId = r.body.id;
    expect(r.body).toMatchObject({ codigo: `RIC N°${s}`, categoria: 'PLIEGO_RIC', tiposTE: [tipoId] });
    expect(r.body.archivo.url).toBeTruthy();

    const lista = await http().get('/api/normativa').query({ tipoTEId: tipoId }).set(como('juan')).expect(200);
    expect(lista.body.map((d: { id: string }) => d.id)).toEqual([docId]);
    const q = await http().get('/api/normativa').query({ q: 'pliego de prueba' }).set(como('juan')).expect(200);
    expect(q.body.some((d: { id: string }) => d.id === docId)).toBe(true);

    const ed = await http()
      .put(`/api/normativa/${docId}`)
      .set(como('admin'))
      .field('codigo', `RIC N°${s}`)
      .field('titulo', 'Pliego editado')
      .field('categoria', 'PLIEGO_RIC')
      .field('version', '2021')
      .field('fecha', '2021-01-01')
      .field('tiposTE', '[]')
      .expect(200);
    expect(ed.body).toMatchObject({ titulo: 'Pliego editado', version: '2021', tiposTE: [], archivo: { nombreOriginal: 'pliego.pdf' } });
  });

  it('videos con material: crear, quitar y agregar', async () => {
    await http().post('/api/videos').set(como('admin')).field('titulo', 'Video').field('categoria', 'TUTORIAL').field('duracionSeg', '60').field('fechaPublicacion', '2026-01-01').field('tiposTE', '[]').field('embedUrl', 'https://malicioso.com/x').expect(400);
    const r = await http()
      .post('/api/videos')
      .set(como('admin'))
      .field('titulo', 'Tutorial e2e')
      .field('categoria', 'TUTORIAL')
      .field('duracionSeg', '600')
      .field('embedUrl', 'https://www.youtube.com/watch?v=abcdefghijk&t=30')
      .field('autor', 'Equipo')
      .field('fechaPublicacion', '2026-01-01')
      .field('tiposTE', JSON.stringify([tipoId]))
      .attach('materiales', PDF, { filename: 'a.pdf', contentType: 'application/pdf' })
      .attach('materiales', PDF, { filename: 'b.pdf', contentType: 'application/pdf' })
      .expect(201);
    videoId = r.body.id;
    expect(r.body.materiales).toHaveLength(2);
    expect(r.body.embedUrl).toBe('https://www.youtube-nocookie.com/embed/abcdefghijk?start=30');
    const quitar = r.body.materiales.find((m: { nombreOriginal: string }) => m.nombreOriginal === 'a.pdf').id;
    const ed = await http()
      .put(`/api/videos/${videoId}`)
      .set(como('admin'))
      .field('titulo', 'Tutorial e2e')
      .field('categoria', 'WEBINAR')
      .field('duracionSeg', '600')
      .field('embedUrl', '')
      .field('fechaPublicacion', '2026-01-01')
      .field('tiposTE', JSON.stringify([tipoId]))
      .field('quitar', JSON.stringify([quitar]))
      .attach('materiales', PDF, { filename: 'c.pdf', contentType: 'application/pdf' })
      .expect(200);
    expect(ed.body.materiales.map((m: { nombreOriginal: string }) => m.nombreOriginal).sort()).toEqual(['b.pdf', 'c.pdf']);
    expect(ed.body).toMatchObject({ categoria: 'WEBINAR', embedUrl: null });
    const lista = await http().get('/api/videos').query({ tipoTEId: tipoId, categoria: 'webinar' }).set(como('juan')).expect(200);
    expect(lista.body.map((v: { id: string }) => v.id)).toEqual([videoId]);
  });

  it('solicitud de extensión: pendiente, rechazo con motivo, nueva solicitud y aprobación', async () => {
    const estado = async () => (await http().get('/api/extensiones').set(como('juan')).expect(200)).body.find((e: { id: string }) => e.id === extensionId);
    expect((await estado()).estado).toBe('NO_SOLICITADA');
    solicitudId = (await http().post(`/api/extensiones/${extensionId}/solicitudes`).set(como('juan')).send({ comentario: 'La necesito' }).expect(201)).body.id;
    expect((await estado()).estado).toBe('PENDIENTE');
    await http().post(`/api/extensiones/${extensionId}/solicitudes`).set(como('juan')).send({}).expect(409);
    await http().post(`/api/admin/solicitudes-extensiones/${solicitudId}/resolver`).set(como('juan')).send({ decision: 'APROBADA' }).expect(403);
    await http().post(`/api/admin/solicitudes-extensiones/${solicitudId}/resolver`).set(como('admin')).send({ decision: 'RECHAZADA' }).expect(400);
    await http().post(`/api/admin/solicitudes-extensiones/${solicitudId}/resolver`).set(como('admin')).send({ decision: 'RECHAZADA', motivo: 'Falta licencia' }).expect(200);
    expect(await estado()).toMatchObject({ estado: 'RECHAZADA', solicitud: { motivo: 'Falta licencia' } });
    const nueva = (await http().post(`/api/extensiones/${extensionId}/solicitudes`).set(como('juan')).send({}).expect(201)).body.id;
    const admin = await http().get('/api/admin/solicitudes-extensiones').set(como('admin')).expect(200);
    expect(admin.body.find((x: { id: string }) => x.id === nueva)).toMatchObject({ extensionNombre: 'Extensión e2e', usuarioEmail: correo('juan') });
    await http().post(`/api/admin/solicitudes-extensiones/${nueva}/resolver`).set(como('admin')).send({ decision: 'APROBADA' }).expect(200);
    expect((await estado()).estado).toBe('ACTIVA');
    const notifs = await http().get('/api/notificaciones').set(como('juan')).expect(200);
    expect(notifs.body[0].titulo).toBe('Extensión activada');
    // El administrador tiene todas las extensiones activas
    const deAdmin = await http().get('/api/extensiones').set(como('admin')).expect(200);
    expect(deAdmin.body.every((e: { estado: string }) => e.estado === 'ACTIVA')).toBe(true);
  });

  it('métricas del administrador con datos reales', async () => {
    await http().get('/api/admin/metricas').set(como('juan')).expect(403);
    const m = await http().get('/api/admin/metricas').set(como('admin')).expect(200);
    expect(m.body.registrosPorMes).toHaveLength(6);
    expect(m.body.registrosPorMes[5].total).toBeGreaterThanOrEqual(2);
    expect(m.body.proyectosPorTipo.some((t: { codigo: string }) => t.codigo.startsWith('A'))).toBe(true);
    expect(m.body.contenidoReciente.length).toBeGreaterThan(0);
  });

  it('el administrador elimina contenido', async () => {
    await http().delete(`/api/videos/${videoId}`).set(como('juan')).expect(403);
    await http().delete(`/api/videos/${videoId}`).set(como('admin')).expect(204);
    await http().delete(`/api/normativa/${docId}`).set(como('admin')).expect(204);
    await http().get(`/api/normativa/${docId}`).set(como('juan')).expect(404);
    docId = videoId = '';
  });
});
