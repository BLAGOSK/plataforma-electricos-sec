import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { PrismaService } from '../src/prisma/prisma.service';
import { crearApp, crearUsuario, PASSWORD, type CorreoEnviado } from './utilidades';

/** Proyectos compartidos con la empresa: visibilidad, colaboración, permisos y avisos. */
const s = Date.now().toString(36);
const correo = (n: string) => `e2e-pe-${n}-${s}@prueba.cl`;

describe('Proyectos compartidos con la empresa (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let correos: CorreoEnviado[];
  const token: Record<string, string> = {};
  const id: Record<string, string> = {};
  let orgId = '';
  let otraOrg = '';
  let tipoId = '';
  let proyectoId = '';

  const http = () => request(app.getHttpServer());
  const como = (q: string) => ({ Authorization: `Bearer ${token[q]}` });
  const esperar = async (para: string, asunto: string) => {
    for (let i = 0; i < 60; i++) {
      const c = correos.filter((x) => x.para === para && x.asunto === asunto).at(-1);
      if (c) return c;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error(`No llegó "${asunto}" a ${para}`);
  };
  const ids = async (q: string, ambito?: string) =>
    ((await http().get('/api/proyectos').query(ambito ? { ambito } : {}).set(como(q)).expect(200)).body as { id: string }[]).map((p) => p.id);

  beforeAll(async () => {
    ({ app, prisma, correos } = await crearApp());
    for (const n of ['duena', 'ana', 'jefa', 'externo']) {
      id[n] = (await crearUsuario(prisma, correo(n))).id;
      token[n] = (await http().post('/api/auth/login').send({ identificador: correo(n), password: PASSWORD }).expect(200)).body.accessToken;
    }
    tipoId = (await prisma.tipoTE.create({ data: { codigo: `E${s.slice(-6).toUpperCase()}`, nombre: 'Tipo empresa', descripcion: 'x' } })).id;
    // Empresa de la jefa (propietaria) con la dueña del proyecto y Ana como miembros
    const org = await prisma.organizacion.create({
      data: {
        nombre: `Eléctrica Sur ${s}`,
        miembros: { create: [{ usuarioId: id.jefa!, rol: 'PROPIETARIO' }, { usuarioId: id.duena!, rol: 'MIEMBRO' }, { usuarioId: id.ana!, rol: 'MIEMBRO' }] },
      },
    });
    orgId = org.id;
    otraOrg = (await prisma.organizacion.create({ data: { nombre: `Ajena ${s}`, miembros: { create: [{ usuarioId: id.externo!, rol: 'PROPIETARIO' }] } } })).id;
    proyectoId = (
      await http()
        .post('/api/proyectos')
        .set(como('duena'))
        .send({ nombre: 'Edificio Los Robles', cliente: { nombre: 'Cliente' }, direccion: 'Calle 1', comuna: 'Temuco', region: 'Araucanía', potenciaKw: 30, tipoTEId: tipoId })
        .expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await prisma.proyecto.deleteMany({ where: { tipoTEId: tipoId } });
    await prisma.organizacion.deleteMany({ where: { id: { in: [orgId, otraOrg] } } });
    await prisma.tipoTE.deleteMany({ where: { id: tipoId } });
    await prisma.user.deleteMany({ where: { email: { contains: `-${s}@prueba.cl` } } });
    await app.close();
  });

  it('sin compartir, solo la dueña ve el proyecto', async () => {
    expect(await ids('duena')).toContain(proyectoId);
    expect(await ids('ana')).not.toContain(proyectoId);
    await http().get(`/api/proyectos/${proyectoId}`).set(como('ana')).expect(404);
  });

  it('se comparte solo con una empresa propia y avisa a los miembros', async () => {
    await http().put(`/api/proyectos/${proyectoId}/empresa`).set(como('duena')).send({ organizacionId: otraOrg }).expect(400);
    await http().put(`/api/proyectos/${proyectoId}/empresa`).set(como('ana')).send({ organizacionId: orgId }).expect(404);
    const r = await http().put(`/api/proyectos/${proyectoId}/empresa`).set(como('duena')).send({ organizacionId: orgId }).expect(200);
    expect(r.body.organizacion).toEqual({ id: orgId, nombre: `Eléctrica Sur ${s}` });
    expect(r.body.puedoGestionar).toBe(true);
    expect((await esperar(correo('ana'), 'Proyecto compartido con tu empresa')).texto).toContain('Edificio Los Robles');
    await esperar(correo('jefa'), 'Proyecto compartido con tu empresa');
    expect(correos.some((c) => c.para === correo('duena') && c.asunto === 'Proyecto compartido con tu empresa')).toBe(false);
  });

  it('los miembros lo ven y colaboran; el ámbito filtra mis proyectos y los de la empresa', async () => {
    expect(await ids('ana')).toContain(proyectoId);
    expect(await ids('ana', 'empresa')).toContain(proyectoId);
    expect(await ids('ana', 'mios')).not.toContain(proyectoId);
    expect(await ids('duena', 'mios')).toContain(proyectoId);
    expect(await ids('duena', 'empresa')).not.toContain(proyectoId);
    expect(await ids('externo')).not.toContain(proyectoId);
    const det = (await http().get(`/api/proyectos/${proyectoId}`).set(como('ana')).expect(200)).body;
    expect(det.puedoGestionar).toBe(false);

    // Ana sube un documento: la dueña recibe el aviso
    await http()
      .post(`/api/proyectos/${proyectoId}/documentos`)
      .set(como('ana'))
      .field('nombre', 'Diagrama unilineal')
      .field('categoria', 'PLANO')
      .field('esquemaRevision', 'LETRAS')
      .field('codigo', 'A')
      .field('comentario', '')
      .attach('archivo', Buffer.from('%PDF-1.4'), { filename: 'unilineal.pdf', contentType: 'application/pdf' })
      .expect(201);
    expect((await esperar(correo('duena'), 'Documento nuevo en tu proyecto')).texto).toContain('Diagrama unilineal');
    expect(correos.some((c) => c.para === correo('jefa') && c.asunto === 'Documento nuevo en tu proyecto')).toBe(false);

    // Ana cambia el estado: avisa a la dueña y a la jefa, no a ella misma
    await http().patch(`/api/proyectos/${proyectoId}/estado`).set(como('ana')).send({ estado: 'LISTO_PARA_DECLARAR' }).expect(200);
    expect((await esperar(correo('duena'), 'Cambio de estado del proyecto')).texto).toContain('Listo para declarar');
    await esperar(correo('jefa'), 'Cambio de estado del proyecto');
    expect(correos.some((c) => c.para === correo('ana') && c.asunto === 'Cambio de estado del proyecto')).toBe(false);
  });

  it('un miembro no elimina ni deja de compartir; la propietaria de la empresa sí puede', async () => {
    await http().delete(`/api/proyectos/${proyectoId}`).set(como('ana')).expect(403);
    await http().put(`/api/proyectos/${proyectoId}/empresa`).set(como('ana')).send({ organizacionId: null }).expect(403);
    const jefa = (await http().get(`/api/proyectos/${proyectoId}`).set(como('jefa')).expect(200)).body;
    expect(jefa.puedoGestionar).toBe(true);
    await http().put(`/api/proyectos/${proyectoId}/empresa`).set(como('jefa')).send({ organizacionId: null }).expect(200);
    expect(await ids('ana')).not.toContain(proyectoId);
  });

  it('si la dueña sale de la empresa, su proyecto deja de estar compartido', async () => {
    await http().put(`/api/proyectos/${proyectoId}/empresa`).set(como('duena')).send({ organizacionId: orgId }).expect(200);
    expect(await ids('ana')).toContain(proyectoId);
    await http().delete(`/api/organizaciones/${orgId}/miembros/${id.duena}`).set(como('duena')).expect((r) => expect([200, 204]).toContain(r.status));
    expect(await ids('ana')).not.toContain(proyectoId);
    expect(await ids('duena')).toContain(proyectoId);
  });
});
