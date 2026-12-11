import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { PrismaService } from '../src/prisma/prisma.service';
import { crearApp, crearUsuario, PASSWORD } from './utilidades';

/** Directorio, agenda, solicitudes, chat entre usuario y asesor, reuniones, reseñas y notificaciones. */
const s = Date.now().toString(36);
const correo = (n: string) => `e2e-as-${n}-${s}@prueba.cl`;
const TODOS_LOS_DIAS = [0, 1, 2, 3, 4, 5, 6].map((diaSemana) => ({ diaSemana, inicio: '00:00', fin: '24:00' }));

describe('Asesorías, agenda y chat (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const token: Record<string, string> = {};
  let asesorId = '';
  let conversacionId = '';
  let solicitudId = '';
  let reunionId = '';
  let bloque = '';

  const http = () => request(app.getHttpServer());
  const como = (q: string) => ({ Authorization: `Bearer ${token[q]}` });
  const perfil = (extra: Record<string, unknown> = {}) => ({
    nombre: 'Asesora de Prueba',
    titulo: 'Ingeniera Eléctrica',
    email: correo('asesora'),
    bio: 'Perfil de prueba',
    especialidades: [`Especialidad ${s}`],
    tiposTE: [],
    aniosExperiencia: 10,
    region: 'Metropolitana',
    comuna: 'Santiago',
    modalidades: ['VIDEOLLAMADA'],
    tarifaHora: 30000,
    horario: TODOS_LOS_DIAS,
    activo: true,
    ...extra,
  });

  beforeAll(async () => {
    ({ app, prisma } = await crearApp());
    for (const [n, rol] of [['admin', 'ADMIN'], ['juan', 'ELECTRICO'], ['asesora', 'ELECTRICO'], ['otro', 'ELECTRICO']] as const) {
      await crearUsuario(prisma, correo(n), { rol });
      token[n] = (await http().post('/api/auth/login').send({ identificador: correo(n), password: PASSWORD }).expect(200)).body.accessToken;
    }
  });

  afterAll(async () => {
    await prisma.asesor.deleteMany({ where: { email: { in: [correo('asesora'), correo('libre')] } } });
    await prisma.user.deleteMany({ where: { email: { in: ['admin', 'juan', 'asesora', 'otro'].map(correo) } } });
    await app.close();
  });

  it('solo el administrador gestiona asesores; el perfil se vincula a la cuenta con el mismo correo', async () => {
    await http().post('/api/admin/asesores').set(como('juan')).send(perfil()).expect(403);
    await http()
      .post('/api/admin/asesores')
      .set(como('admin'))
      .send(perfil({ horario: [{ diaSemana: 1, inicio: '13:00', fin: '09:00' }] }))
      .expect(400);
    const r = await http().post('/api/admin/asesores').set(como('admin')).send(perfil()).expect(201);
    asesorId = r.body.id;
    expect(r.body.cuentaVinculada).toBe(true);
    await http().post('/api/admin/asesores').set(como('admin')).send(perfil()).expect(409);
    const libre = await http().post('/api/admin/asesores').set(como('admin')).send(perfil({ email: correo('libre') })).expect(201);
    expect(libre.body.cuentaVinculada).toBe(false);
    const yo = await http().get('/api/asesorias/perfil').set(como('asesora')).expect(200);
    expect(yo.body.asesor.id).toBe(asesorId);
    expect((await http().get('/api/asesorias/perfil').set(como('juan')).expect(200)).body.asesor).toBeNull();
  });

  it('el directorio filtra y calcula la disponibilidad en el servidor', async () => {
    const lista = await http().get('/api/asesores').query({ especialidad: `Especialidad ${s}` }).set(como('juan')).expect(200);
    expect(lista.body).toHaveLength(2);
    expect(lista.body[0].disponibilidad).toBe('DISPONIBLE');
    const busqueda = await http().get('/api/asesores').query({ q: 'asesora de prueba' }).set(como('juan')).expect(200);
    expect(busqueda.body.some((a: { id: string }) => a.id === asesorId)).toBe(true);
    const agenda = await http().get(`/api/asesores/${asesorId}/disponibilidad`).set(como('juan')).expect(200);
    expect(agenda.body.length).toBe(21);
    bloque = agenda.body.flatMap((d: { slots: { inicio: string; disponible: boolean }[] }) => d.slots).find((x: { disponible: boolean }) => x.disponible).inicio;
    expect(bloque).toBeTruthy();
  });

  it('una solicitud abre un chat; el asesor la acepta y ambos conversan', async () => {
    await http().post('/api/asesorias/solicitudes').set(como('asesora')).field('asesorId', asesorId).field('asunto', 'Yo').field('descripcion', 'A mí mismo no').field('modalidadPreferida', 'VIDEOLLAMADA').expect(400);
    const r = await http()
      .post('/api/asesorias/solicitudes')
      .set(como('juan'))
      .field('asesorId', asesorId)
      .field('asunto', 'Tablero secundario')
      .field('descripcion', '¿Diferencial por circuito o general?')
      .field('modalidadPreferida', 'VIDEOLLAMADA')
      .attach('adjuntos', Buffer.from('%PDF-1.4 cuadro'), { filename: 'cuadro.pdf', contentType: 'application/pdf' })
      .expect(201);
    solicitudId = r.body.id;
    conversacionId = r.body.conversacionId;
    expect(r.body.estado).toBe('ENVIADA');
    expect(r.body.adjuntos).toHaveLength(1);

    const deAsesora = await http().get('/api/conversaciones').set(como('asesora')).expect(200);
    const conv = deAsesora.body.find((c: { id: string }) => c.id === conversacionId);
    expect(conv).toMatchObject({ comoAsesor: true, noLeidos: 1, usuarioNombre: `Usuario ${correo('juan')}`, solicitud: { estado: 'ENVIADA' } });
    const notifs = await http().get('/api/notificaciones').set(como('asesora')).expect(200);
    expect(notifs.body[0].titulo).toBe('Nueva solicitud de asesoría');

    // Un tercero no ve la conversación ni puede responder la solicitud
    await http().get(`/api/conversaciones/${conversacionId}`).set(como('otro')).expect(404);
    await http().post(`/api/asesorias/solicitudes/${solicitudId}/aceptar`).set(como('juan')).send({}).expect(404);

    const acept = await http().post(`/api/asesorias/solicitudes/${solicitudId}/aceptar`).set(como('asesora')).send({}).expect(200);
    expect(acept.body.estado).toBe('ACEPTADA');
    await http().post(`/api/asesorias/solicitudes/${solicitudId}/rechazar`).set(como('asesora')).send({}).expect(409);

    await http().post(`/api/conversaciones/${conversacionId}/mensajes`).set(como('juan')).field('texto', '').expect(400);
    const m = await http().post(`/api/conversaciones/${conversacionId}/mensajes`).set(como('juan')).field('texto', 'Gracias, agendo mañana').expect(201);
    expect(m.body.autor).toBe('USUARIO');
    await http().post(`/api/conversaciones/${conversacionId}/mensajes`).set(como('asesora')).field('texto', 'Perfecto').expect(201);

    const mensajes = await http().get(`/api/conversaciones/${conversacionId}/mensajes`).set(como('juan')).expect(200);
    expect(mensajes.body.map((x: { autor: string }) => x.autor)).toEqual(['USUARIO', 'ASESOR', 'USUARIO', 'ASESOR']);
    expect(mensajes.body[0].adjuntos[0].nombreOriginal).toBe('cuadro.pdf');

    const deJuan = (await http().get(`/api/conversaciones/${conversacionId}`).set(como('juan')).expect(200)).body;
    expect(deJuan).toMatchObject({ comoAsesor: false, noLeidos: 2, asesorNombre: 'Asesora de Prueba' });
    await http().post(`/api/conversaciones/${conversacionId}/leida`).set(como('juan')).expect(204);
    expect((await http().get(`/api/conversaciones/${conversacionId}`).set(como('juan')).expect(200)).body.noLeidos).toBe(0);

    // Iniciar con el mismo asesor (sin proyecto) reutiliza la conversación existente
    const otra = await http().post('/api/conversaciones').set(como('juan')).send({ asesorId, asunto: 'Otra' }).expect(201);
    expect(otra.body.id).toBe(conversacionId);
  });

  it('agenda un bloque libre, evita la doble reserva y valida la modalidad', async () => {
    const base = { asesorId, tema: 'Revisión de tablero', fechaInicio: bloque, modalidad: 'VIDEOLLAMADA' };
    await http().post('/api/reuniones').set(como('juan')).send({ ...base, modalidad: 'PRESENCIAL', direccion: 'Calle 1' }).expect(400);
    await http().post('/api/reuniones').set(como('juan')).send({ ...base, fechaInicio: '2020-01-01T12:00:00.000Z' }).expect(409);
    const r = await http().post('/api/reuniones').set(como('juan')).send(base).expect(201);
    reunionId = r.body.id;
    expect(r.body).toMatchObject({ estado: 'AGENDADA', duracionMin: 60, comoAsesor: false });
    expect(r.body.enlaceVideo).toContain(reunionId);
    await http().post('/api/reuniones').set(como('otro')).send(base).expect(409);

    const agenda = await http().get(`/api/asesores/${asesorId}/disponibilidad`).set(como('otro')).expect(200);
    const slot = agenda.body.flatMap((d: { slots: { inicio: string; disponible: boolean }[] }) => d.slots).find((x: { inicio: string }) => x.inicio === bloque);
    expect(slot.disponible).toBe(false);

    const deAsesora = await http().get('/api/reuniones').set(como('asesora')).expect(200);
    expect(deAsesora.body.find((x: { id: string }) => x.id === reunionId)).toMatchObject({ comoAsesor: true, usuarioNombre: `Usuario ${correo('juan')}` });
    await http().get(`/api/reuniones/${reunionId}`).set(como('otro')).expect(404);
  });

  it('el asesor puede cancelar y el usuario recibe el aviso', async () => {
    await http().post(`/api/reuniones/${reunionId}/cancelar`).set(como('asesora')).expect(204);
    const r = await http().get(`/api/reuniones/${reunionId}`).set(como('juan')).expect(200);
    expect(r.body).toMatchObject({ estado: 'CANCELADA', canceladaPorAsesor: true });
    const notifs = await http().get('/api/notificaciones').set(como('juan')).expect(200);
    expect(notifs.body.some((n: { titulo: string }) => n.titulo === 'Reunión cancelada')).toBe(true);
    await http().post(`/api/reuniones/${reunionId}/cancelar`).set(como('juan')).expect(400);
  });

  it('las reuniones pasadas se cierran solas y se califican una vez', async () => {
    // Una reunión que ya ocurrió (creada directamente: la API no permite agendar en el pasado)
    const pasada = await prisma.reunion.create({
      data: { usuarioId: (await prisma.user.findUniqueOrThrow({ where: { email: correo('juan') } })).id, asesorId, tema: 'Pasada', fechaInicio: new Date(Date.now() - 3 * 3_600_000), duracionMin: 60, modalidad: 'VIDEOLLAMADA' },
    });
    await http().post(`/api/reuniones/${pasada.id}/resena`).set(como('asesora')).send({ calificacion: 5 }).expect(404);
    await http().post(`/api/reuniones/${pasada.id}/resena`).set(como('juan')).send({ calificacion: 6 }).expect(400);
    await http().post(`/api/reuniones/${pasada.id}/resena`).set(como('juan')).send({ calificacion: 4, comentario: 'Muy clara', aspectos: ['Claridad'] }).expect(201);
    await http().post(`/api/reuniones/${pasada.id}/resena`).set(como('juan')).send({ calificacion: 5 }).expect(409);
    await http().post(`/api/reuniones/${reunionId}/resena`).set(como('juan')).send({ calificacion: 5 }).expect(400);

    const asesor = await http().get(`/api/asesores/${asesorId}`).set(como('otro')).expect(200);
    expect(asesor.body).toMatchObject({ calificacion: 4, totalResenas: 1 });
    const resenas = await http().get(`/api/asesores/${asesorId}/resenas`).set(como('otro')).expect(200);
    expect(resenas.body[0]).toMatchObject({ autorNombre: 'Usuario e.', calificacion: 4 });
    const lista = await http().get('/api/reuniones').set(como('juan')).expect(200);
    expect(lista.body.find((x: { id: string }) => x.id === pasada.id)).toMatchObject({ estado: 'FINALIZADA', calificada: true });
  });

  it('notificaciones: marcar una y todas como leídas', async () => {
    const lista = (await http().get('/api/notificaciones').set(como('juan')).expect(200)).body;
    expect(lista.length).toBeGreaterThan(0);
    await http().post(`/api/notificaciones/${lista[0].id}/leida`).set(como('otro')).expect(404);
    await http().post(`/api/notificaciones/${lista[0].id}/leida`).set(como('juan')).expect(204);
    await http().post('/api/notificaciones/leidas').set(como('juan')).expect(204);
    const despues = (await http().get('/api/notificaciones').set(como('juan')).expect(200)).body;
    expect(despues.every((n: { leida: boolean }) => n.leida)).toBe(true);
  });

  it('un asesor con historial no se elimina; uno inactivo no aparece en el directorio', async () => {
    await http().delete(`/api/admin/asesores/${asesorId}`).set(como('admin')).expect(409);
    await http().put(`/api/admin/asesores/${asesorId}`).set(como('admin')).send(perfil({ activo: false })).expect(200);
    await http().get(`/api/asesores/${asesorId}`).set(como('juan')).expect(404);
    const lista = await http().get('/api/asesores').query({ especialidad: `Especialidad ${s}` }).set(como('juan')).expect(200);
    expect(lista.body).toHaveLength(1);
  });
});
