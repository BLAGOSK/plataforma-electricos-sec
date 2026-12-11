import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { PrismaService } from '../src/prisma/prisma.service';
import { crearApp, crearUsuario, PASSWORD } from './utilidades';

/** Empresas: crear, invitar, aceptar, roles, cálculos compartidos y reglas de permisos. */
const s = Date.now().toString(36);
const correo = (n: string) => `e2e-org-${n}-${s}@prueba.cl`;

describe('Empresas (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const token: Record<string, string> = {};
  const id: Record<string, string> = {};
  let orgId = '';

  const http = () => request(app.getHttpServer());
  const como = (quien: string) => ({ Authorization: `Bearer ${token[quien]}` });

  beforeAll(async () => {
    ({ app, prisma } = await crearApp());
    for (const n of ['duena', 'ana', 'beto', 'externo']) {
      const u = await crearUsuario(prisma, correo(n));
      id[n] = u.id;
      const r = await http().post('/api/auth/login').send({ identificador: correo(n), password: PASSWORD }).expect(200);
      token[n] = r.body.accessToken;
    }
  });

  afterAll(async () => {
    if (orgId) await prisma.organizacion.deleteMany({ where: { id: orgId } });
    await prisma.user.deleteMany({ where: { email: { in: ['duena', 'ana', 'beto', 'externo'].map(correo) } } });
    await app.close();
  });

  it('crea una empresa y queda como propietaria', async () => {
    const r = await http().post('/api/organizaciones').set(como('duena')).send({ nombre: 'Eléctrica Andes SpA' }).expect(201);
    orgId = r.body.id;
    expect(r.body.rol).toBe('PROPIETARIO');
    expect(r.body.miembros).toHaveLength(1);
    await http().post('/api/organizaciones').set(como('duena')).send({ nombre: 'X', rut: '1-1' }).expect(400);
  });

  it('invita por correo; la invitada la ve, la acepta y aparece como miembro', async () => {
    await http().post(`/api/organizaciones/${orgId}/invitaciones`).set(como('duena')).send({ email: correo('ana').toUpperCase(), rol: 'ADMINISTRADOR' }).expect(201);
    await http().post(`/api/organizaciones/${orgId}/invitaciones`).set(como('duena')).send({ email: correo('beto') }).expect(201);
    const pendientes = await http().get('/api/organizaciones/invitaciones').set(como('ana')).expect(200);
    expect(pendientes.body).toHaveLength(1);
    expect(pendientes.body[0].organizacion.nombre).toBe('Eléctrica Andes SpA');
    await http().post(`/api/organizaciones/invitaciones/${pendientes.body[0].id}/aceptar`).set(como('ana')).expect(200);

    const beto = await http().get('/api/organizaciones/invitaciones').set(como('beto')).expect(200);
    await http().post(`/api/organizaciones/invitaciones/${beto.body[0].id}/aceptar`).set(como('beto')).expect(200);

    const det = await http().get(`/api/organizaciones/${orgId}`).set(como('duena')).expect(200);
    expect(det.body.miembros.map((m: { rol: string }) => m.rol)).toEqual(['PROPIETARIO', 'ADMINISTRADOR', 'MIEMBRO']);
    expect(det.body.invitaciones).toHaveLength(0);
  });

  it('un externo no ve la empresa y un miembro no puede invitar ni ver invitaciones', async () => {
    await http().get(`/api/organizaciones/${orgId}`).set(como('externo')).expect(404);
    await http().post(`/api/organizaciones/${orgId}/invitaciones`).set(como('beto')).send({ email: correo('externo') }).expect(403);
    await http().post(`/api/organizaciones/${orgId}/invitaciones`).set(como('ana')).send({ email: correo('externo') }).expect(201);
    const visto = await http().get(`/api/organizaciones/${orgId}`).set(como('beto')).expect(200);
    expect(visto.body.invitaciones).toEqual([]);
  });

  it('un administrador no puede quitar a la propietaria; la última propietaria no puede salir', async () => {
    await http().delete(`/api/organizaciones/${orgId}/miembros/${id.duena}`).set(como('ana')).expect(403);
    await http().delete(`/api/organizaciones/${orgId}/miembros/${id.duena}`).set(como('duena')).expect(400);
    await http().patch(`/api/organizaciones/${orgId}/miembros/${id.ana}`).set(como('ana')).send({ rol: 'PROPIETARIO' }).expect(403);
  });

  it('los cálculos compartidos con la empresa los ven todos sus miembros', async () => {
    const memoria = { extension: 'cortocircuito', herramienta: 'Cortocircuito', titulo: 'Icc TG', resumen: '10 kA', cumple: true, normativa: [], bloques: [] };
    const propio = await http().post('/api/memorias').set(como('beto')).send({ memoria }).expect(201);
    expect(propio.body).toMatchObject({ propia: true });
    await http().post('/api/memorias').set(como('externo')).send({ memoria, organizacionId: orgId }).expect(404);

    expect((await http().get('/api/memorias').set(como('ana')).expect(200)).body).toHaveLength(0);
    await http().post('/api/memorias/compartir').set(como('beto')).send({ ids: [propio.body.id], organizacionId: orgId }).expect(200);
    const deAna = await http().get('/api/memorias').set(como('ana')).expect(200);
    expect(deAna.body).toHaveLength(1);
    expect(deAna.body[0]).toMatchObject({ propia: false, organizacion: { id: orgId, nombre: 'Eléctrica Andes SpA' } });
    // Solo el autor elimina
    expect((await http().post('/api/memorias/eliminar').set(como('ana')).send({ ids: [propio.body.id] }).expect(200)).body.eliminadas).toBe(0);
  });

  it('al salir de la empresa deja de ver lo compartido', async () => {
    await http().delete(`/api/organizaciones/${orgId}/miembros/${id.ana}`).set(como('ana')).expect(204);
    expect((await http().get('/api/memorias').set(como('ana')).expect(200)).body).toHaveLength(0);
  });

  it('solo la propietaria elimina la empresa y los cálculos vuelven a su autor', async () => {
    await http().delete(`/api/organizaciones/${orgId}`).set(como('beto')).expect(403);
    await http().delete(`/api/organizaciones/${orgId}`).set(como('duena')).expect(204);
    const deBeto = await http().get('/api/memorias').set(como('beto')).expect(200);
    expect(deBeto.body[0].organizacion).toBeUndefined();
    orgId = '';
  });
});
