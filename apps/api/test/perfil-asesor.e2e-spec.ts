import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { fechaLocal } from '../src/modules/asesorias/agenda';
import type { PrismaService } from '../src/prisma/prisma.service';
import { crearApp, crearUsuario, PASSWORD } from './utilidades';

/** El asesor edita su propio perfil, horario y días bloqueados. */
const s = Date.now().toString(36);
const correo = (n: string) => `e2e-pa-${n}-${s}@prueba.cl`;
const ZONA = process.env.ZONA_HORARIA || 'America/Santiago';
const TODOS_LOS_DIAS = [0, 1, 2, 3, 4, 5, 6].map((diaSemana) => ({ diaSemana, inicio: '08:00', fin: '20:00' }));
const diaMas = (n: number) => fechaLocal(ZONA, new Date(Date.now() + n * 86_400_000));

describe('Perfil propio del asesor (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const token: Record<string, string> = {};
  let asesorId = '';

  const http = () => request(app.getHttpServer());
  const como = (q: string) => ({ Authorization: `Bearer ${token[q]}` });
  const perfil = (extra: Record<string, unknown> = {}) => ({
    titulo: 'Ingeniero Eléctrico',
    bio: 'Bio editada por el asesor',
    especialidades: ['Fotovoltaica', 'Empalmes'],
    tiposTE: [],
    aniosExperiencia: 12,
    region: 'Metropolitana',
    comuna: 'Ñuñoa',
    modalidades: ['VIDEOLLAMADA'],
    tarifaHora: 45000,
    horario: TODOS_LOS_DIAS,
    bloqueos: [],
    ...extra,
  });

  beforeAll(async () => {
    ({ app, prisma } = await crearApp());
    for (const [n, rol] of [['admin', 'ADMIN'], ['asesor', 'ELECTRICO'], ['juan', 'ELECTRICO']] as const) {
      await crearUsuario(prisma, correo(n), { rol });
      token[n] = (await http().post('/api/auth/login').send({ identificador: correo(n), password: PASSWORD }).expect(200)).body.accessToken;
    }
    asesorId = (
      await http()
        .post('/api/admin/asesores')
        .set(como('admin'))
        .send({ ...perfil(), nombre: 'Asesor Propio', email: correo('asesor'), bio: 'Original', bloqueos: undefined, activo: true })
        .expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await prisma.asesor.deleteMany({ where: { email: correo('asesor') } });
    await prisma.user.deleteMany({ where: { email: { contains: `-${s}@prueba.cl` } } });
    await app.close();
  });

  it('solo una cuenta vinculada edita su perfil; nombre, correo y estado no cambian', async () => {
    expect((await http().get('/api/asesorias/perfil').set(como('juan')).expect(200)).body.asesor).toBeNull();
    await http().put('/api/asesorias/perfil').set(como('juan')).send(perfil()).expect(403);

    const actual = (await http().get('/api/asesorias/perfil').set(como('asesor')).expect(200)).body.asesor;
    expect(actual).toMatchObject({ id: asesorId, nombre: 'Asesor Propio', bloqueos: [] });

    const r = await http()
      .put('/api/asesorias/perfil')
      .set(como('asesor'))
      .send({ ...perfil(), nombre: 'Otro nombre', email: 'otro@prueba.cl', activo: false })
      .expect(200);
    expect(r.body.asesor).toMatchObject({ nombre: 'Asesor Propio', email: correo('asesor'), activo: true, bio: 'Bio editada por el asesor', tarifaHora: 45000, comuna: 'Ñuñoa' });
    expect(r.body.reunionesEnBloqueos).toBe(0);

    await http().put('/api/asesorias/perfil').set(como('asesor')).send(perfil({ horario: [{ diaSemana: 1, inicio: '12:00', fin: '09:00' }] })).expect(400);
    await http().put('/api/asesorias/perfil').set(como('asesor')).send(perfil({ bloqueos: [{ desde: diaMas(5), hasta: diaMas(3) }] })).expect(400);
    await http().put('/api/asesorias/perfil').set(como('asesor')).send(perfil({ bloqueos: [{ desde: '2026-02-30', hasta: '2026-03-01' }] })).expect(400);
  });

  it('los días bloqueados desaparecen de la agenda y se informan las reuniones ya agendadas', async () => {
    const agenda = async () => (await http().get(`/api/asesores/${asesorId}/disponibilidad`).set(como('juan')).expect(200)).body as { fecha: string; slots: { inicio: string; disponible: boolean }[] }[];
    const antes = await agenda();
    expect(antes.some((d) => d.fecha === diaMas(3))).toBe(true);

    // Juan reserva en el día 3; luego el asesor bloquea los días 3 a 5
    const bloque = antes.find((d) => d.fecha === diaMas(3))!.slots.find((x) => x.disponible)!.inicio;
    await http().post('/api/reuniones').set(como('juan')).send({ asesorId, tema: 'Antes del bloqueo', fechaInicio: bloque, modalidad: 'VIDEOLLAMADA' }).expect(201);

    const r = await http()
      .put('/api/asesorias/perfil')
      .set(como('asesor'))
      .send(perfil({ bloqueos: [{ desde: diaMas(3), hasta: diaMas(5), motivo: 'Vacaciones' }, { desde: '2020-01-01', hasta: '2020-01-05' }] }))
      .expect(200);
    expect(r.body.reunionesEnBloqueos).toBe(1);
    // El bloqueo antiguo se descarta
    expect(r.body.asesor.bloqueos).toEqual([{ desde: diaMas(3), hasta: diaMas(5), motivo: 'Vacaciones' }]);

    const despues = await agenda();
    for (const n of [3, 4, 5]) expect(despues.some((d) => d.fecha === diaMas(n))).toBe(false);
    expect(despues.some((d) => d.fecha === diaMas(6))).toBe(true);

    // No se puede reservar un bloque de un día bloqueado
    const otro = antes.find((d) => d.fecha === diaMas(4))!.slots.find((x) => x.disponible)!.inicio;
    await http().post('/api/reuniones').set(como('juan')).send({ asesorId, tema: 'Bloqueado', fechaInicio: otro, modalidad: 'VIDEOLLAMADA' }).expect(409);
  });

  it('el administrador conserva los bloqueos al editar sin enviarlos', async () => {
    const actual = (await http().get('/api/asesorias/perfil').set(como('asesor')).expect(200)).body.asesor;
    const { id: _id, calificacion: _c, totalResenas: _t, cuentaVinculada: _v, disponibilidad: _d, proximoBloque: _p, bloqueos: _b, ...resto } = actual;
    const r = await http().put(`/api/admin/asesores/${asesorId}`).set(como('admin')).send({ ...resto, tarifaHora: 50000 }).expect(200);
    expect(r.body.bloqueos).toHaveLength(1);
    expect(r.body.tarifaHora).toBe(50000);
  });
});
