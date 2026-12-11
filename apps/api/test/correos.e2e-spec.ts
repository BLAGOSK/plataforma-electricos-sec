import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AsesoriasService } from '../src/modules/asesorias/asesorias.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import { crearApp, crearUsuario, PASSWORD, type CorreoEnviado } from './utilidades';

/** Correos automáticos: cuenta, invitaciones, asesorías con .ics, recordatorios, extensiones y preferencias. */
const s = Date.now().toString(36);
const correo = (n: string) => `e2e-mail-${n}-${s}@prueba.cl`;
const TODOS_LOS_DIAS = [0, 1, 2, 3, 4, 5, 6].map((diaSemana) => ({ diaSemana, inicio: '00:00', fin: '24:00' }));

describe('Correos automáticos (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let correos: CorreoEnviado[];
  const token: Record<string, string> = {};
  const id: Record<string, string> = {};
  let asesorId = '';
  let orgId = '';
  let extensionId = '';

  const http = () => request(app.getHttpServer());
  const como = (q: string) => ({ Authorization: `Bearer ${token[q]}` });
  const esperar = async (para: string, asunto: string | RegExp): Promise<CorreoEnviado> => {
    for (let i = 0; i < 60; i++) {
      const c = correos.filter((x) => x.para === para && (typeof asunto === 'string' ? x.asunto === asunto : asunto.test(x.asunto))).at(-1);
      if (c) return c;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error(`No llegó "${asunto}" a ${para}`);
  };
  const pausa = () => new Promise((r) => setTimeout(r, 150));

  beforeAll(async () => {
    ({ app, prisma, correos } = await crearApp());
    for (const [n, rol] of [['admin', 'ADMIN'], ['juan', 'ELECTRICO'], ['asesora', 'ELECTRICO'], ['ana', 'ELECTRICO']] as const) {
      id[n] = (await crearUsuario(prisma, correo(n), { rol })).id;
      token[n] = (await http().post('/api/auth/login').send({ identificador: correo(n), password: PASSWORD }).expect(200)).body.accessToken;
    }
    extensionId = (await prisma.extension.create({ data: { slug: `ext-mail-${s}`, nombre: 'Extensión correo', descripcionCorta: 'x', descripcion: 'x', caracteristicas: [], orden: 99 } })).id;
  });

  afterAll(async () => {
    if (orgId) await prisma.organizacion.deleteMany({ where: { id: orgId } });
    await prisma.asesor.deleteMany({ where: { email: { in: [correo('asesora'), correo('externo')] } } });
    await prisma.extension.deleteMany({ where: { id: extensionId } });
    await prisma.user.deleteMany({ where: { email: { contains: `-${s}@prueba.cl` } } });
    await app.close();
  });

  it('avisa al usuario cuando el administrador aprueba su cuenta', async () => {
    const pendiente = await prisma.user.update({ where: { id: id.ana }, data: { estado: 'PENDIENTE' } });
    await http().patch(`/api/admin/usuarios/${pendiente.id}/estado`).set(como('admin')).send({ estado: 'APROBADO' }).expect(200);
    const c = await esperar(correo('ana'), '¡Tu cuenta fue aprobada!');
    expect(c.html).toContain('Ver en la plataforma');
    expect(c.texto).toContain('http://');
  });

  it('envía la invitación a la empresa a usuarios registrados y a correos sin cuenta', async () => {
    orgId = (await http().post('/api/organizaciones').set(como('juan')).send({ nombre: `Eléctrica <Andes> ${s}` }).expect(201)).body.id;
    await http().post(`/api/organizaciones/${orgId}/invitaciones`).set(como('juan')).send({ email: correo('ana') }).expect(201);
    const registrada = await esperar(correo('ana'), 'Te invitaron a una empresa');
    expect(registrada.html).toContain('Eléctrica &lt;Andes&gt;');
    expect(registrada.html).not.toContain('<Andes>');

    await http().post(`/api/organizaciones/${orgId}/invitaciones`).set(como('juan')).send({ email: correo('nuevo') }).expect(201);
    const nueva = await esperar(correo('nuevo'), /^Te invitaron a unirte a/);
    expect(nueva.texto).toContain(`/registro?email=${encodeURIComponent(correo('nuevo'))}`);
    expect(nueva.texto).toContain(`Usuario ${correo('juan')}`);
  });

  it('asesoría: solicitud, aceptación, reunión con .ics, recordatorio y cancelación', async () => {
    asesorId = (
      await http()
        .post('/api/admin/asesores')
        .set(como('admin'))
        .send({
          nombre: 'Asesora Correo',
          titulo: 'Ingeniera',
          email: correo('asesora'),
          bio: 'x',
          especialidades: ['Correo'],
          tiposTE: [],
          aniosExperiencia: 5,
          region: 'Metropolitana',
          comuna: 'Santiago',
          modalidades: ['VIDEOLLAMADA'],
          tarifaHora: 1000,
          horario: TODOS_LOS_DIAS,
          activo: true,
        })
        .expect(201)
    ).body.id;

    const sol = await http().post('/api/asesorias/solicitudes').set(como('juan')).field('asesorId', asesorId).field('asunto', 'Empalme').field('descripcion', 'Necesito ayuda con el empalme').field('modalidadPreferida', 'VIDEOLLAMADA').expect(201);
    expect((await esperar(correo('asesora'), 'Nueva solicitud de asesoría')).texto).toContain('Asunto: Empalme');
    await http().post(`/api/asesorias/solicitudes/${sol.body.id}/aceptar`).set(como('asesora')).send({}).expect(200);
    expect((await esperar(correo('juan'), 'Solicitud de asesoría aceptada')).texto).toContain('agendar');

    // Mensaje de chat: aviso solo con el primer mensaje sin leer
    const convId = sol.body.conversacionId;
    // La respuesta de aceptación ya cuenta como no leída: Juan la lee primero
    await http().post(`/api/conversaciones/${convId}/leida`).set(como('juan')).expect(204);
    const antes = correos.filter((c) => c.para === correo('juan') && c.asunto === 'Nuevo mensaje').length;
    await http().post(`/api/conversaciones/${convId}/mensajes`).set(como('asesora')).field('texto', 'Hola Juan').expect(201);
    await http().post(`/api/conversaciones/${convId}/mensajes`).set(como('asesora')).field('texto', 'Otro').expect(201);
    expect((await esperar(correo('juan'), 'Nuevo mensaje')).texto).toContain('Hola Juan');
    await pausa();
    expect(correos.filter((c) => c.para === correo('juan') && c.asunto === 'Nuevo mensaje').length).toBe(antes + 1);

    // Reunión para dentro de ~3 días: confirmación con .ics a ambas partes
    const agenda = (await http().get(`/api/asesores/${asesorId}/disponibilidad`).set(como('juan')).expect(200)).body as { slots: { inicio: string; disponible: boolean }[] }[];
    const bloque = agenda.flatMap((d) => d.slots).find((x) => x.disponible && new Date(x.inicio).getTime() > Date.now() + 48 * 3_600_000)!.inicio;
    const reu = await http().post('/api/reuniones').set(como('juan')).send({ asesorId, tema: 'Revisión, tablero', fechaInicio: bloque, modalidad: 'VIDEOLLAMADA' }).expect(201);
    const conf = await esperar(correo('juan'), 'Reunión agendada');
    const ics = conf.adjuntos![0]!;
    expect(ics.nombre).toBe('reunion.ics');
    expect(ics.contenido).toContain(`UID:reunion-${reu.body.id}@electricos-sec`);
    expect(ics.contenido).toContain('SUMMARY:Asesoría: Revisión\\, tablero');
    expect(ics.contenido.replace(/\r\n /g, '')).toContain(`ElectricosSEC-${reu.body.id}`);
    expect(conf.texto).toMatch(/Fecha: \S+ \d+ de \S+, \d{2}:\d{2} h/);
    await esperar(correo('asesora'), 'Reunión agendada');

    // Recordatorio: aún no (faltan más de 24 h); sí cuando falta menos de un día; una sola vez
    const asesorias = app.get(AsesoriasService);
    await prisma.reunion.update({ where: { id: reu.body.id }, data: { createdAt: new Date(Date.now() - 4 * 86_400_000) } });
    const inicio = new Date(bloque).getTime();
    expect(await asesorias.enviarRecordatorios(new Date(inicio - 30 * 3_600_000))).toBe(0);
    expect(await asesorias.enviarRecordatorios(new Date(inicio - 23 * 3_600_000))).toBeGreaterThanOrEqual(1);
    expect(await asesorias.enviarRecordatorios(new Date(inicio - 22 * 3_600_000))).toBe(0);
    const rec = await esperar(correo('juan'), /^Recordatorio/);
    expect(rec.adjuntos?.[0]?.contenido).toContain('METHOD:PUBLISH');
    await esperar(correo('asesora'), /^Recordatorio/);
    const notif = await http().get('/api/notificaciones').set(como('juan')).expect(200);
    expect(notif.body.some((n: { titulo: string }) => n.titulo === 'Recordatorio de reunión')).toBe(true);

    // Cancelación: solo avisa a la otra parte, con .ics de cancelación
    const previosJuan = correos.filter((c) => c.para === correo('juan') && c.asunto === 'Reunión cancelada').length;
    await http().post(`/api/reuniones/${reu.body.id}/cancelar`).set(como('juan')).expect((r) => expect([200, 204]).toContain(r.status));
    const canc = await esperar(correo('asesora'), 'Reunión cancelada');
    expect(canc.adjuntos?.[0]?.contenido).toContain('METHOD:CANCEL');
    await pausa();
    expect(correos.filter((c) => c.para === correo('juan') && c.asunto === 'Reunión cancelada').length).toBe(previosJuan);
  });

  it('un asesor sin cuenta recibe la reunión en el correo de su perfil', async () => {
    const externo = (
      await http()
        .post('/api/admin/asesores')
        .set(como('admin'))
        .send({
          nombre: 'Asesor Externo',
          titulo: 'Ingeniero',
          email: correo('externo'),
          bio: 'x',
          especialidades: ['Correo'],
          tiposTE: [],
          aniosExperiencia: 5,
          region: 'Metropolitana',
          comuna: 'Santiago',
          modalidades: ['VIDEOLLAMADA'],
          tarifaHora: 1000,
          horario: TODOS_LOS_DIAS,
          activo: true,
        })
        .expect(201)
    ).body.id;
    const agenda = (await http().get(`/api/asesores/${externo}/disponibilidad`).set(como('juan')).expect(200)).body as { slots: { inicio: string; disponible: boolean }[] }[];
    const bloque = agenda.flatMap((d) => d.slots).find((x) => x.disponible)!.inicio;
    await http().post('/api/reuniones').set(como('juan')).send({ asesorId: externo, tema: 'Externo', fechaInicio: bloque, modalidad: 'VIDEOLLAMADA' }).expect(201);
    const c = await esperar(correo('externo'), 'Reunión agendada');
    expect(c.adjuntos?.[0]?.nombre).toBe('reunion.ics');
  });

  it('extensiones: avisa al administrador y al usuario, y respeta las preferencias de correo', async () => {
    await http().post(`/api/extensiones/${extensionId}/solicitudes`).set(como('ana')).send({ comentario: 'Para un proyecto' }).expect(201);
    expect((await esperar(correo('admin'), 'Nueva solicitud de extensión')).texto).toContain('Comentario: Para un proyecto');
    const sol = (await http().get('/api/admin/solicitudes-extensiones').set(como('admin')).expect(200)).body.find((x: { extensionId: string; usuarioId: string }) => x.extensionId === extensionId && x.usuarioId === id.ana);
    await http().post(`/api/admin/solicitudes-extensiones/${sol.id}/resolver`).set(como('admin')).send({ decision: 'RECHAZADA', motivo: 'Falta licencia' }).expect(200);
    expect((await esperar(correo('ana'), 'Solicitud de extensión rechazada')).texto).toContain('Falta licencia');

    // Sin avisos de extensiones por correo: la notificación queda en la plataforma, pero no llega correo
    const prefs = (await http().get('/api/usuarios/me/preferencias').set(como('ana')).expect(200)).body;
    await http().put('/api/usuarios/me/preferencias').set(como('ana')).send({ ...prefs, emailExtensiones: false }).expect(200);
    const nueva = (await http().post(`/api/extensiones/${extensionId}/solicitudes`).set(como('ana')).send({}).expect(201)).body.id;
    await http().post(`/api/admin/solicitudes-extensiones/${nueva}/resolver`).set(como('admin')).send({ decision: 'APROBADA' }).expect(200);
    await pausa();
    expect(correos.some((c) => c.para === correo('ana') && c.asunto === 'Extensión activada')).toBe(false);
    const notif = await http().get('/api/notificaciones').set(como('ana')).expect(200);
    expect(notif.body.some((n: { titulo: string }) => n.titulo === 'Extensión activada')).toBe(true);
  });
});
