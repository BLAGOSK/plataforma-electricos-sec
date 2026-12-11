import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { EventosService } from '../src/modules/eventos/eventos.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import { crearApp, crearUsuario, PASSWORD } from './utilidades';

/** Eventos en tiempo real (SSE): el chat y la campana se actualizan sin esperar la consulta periódica. */
const s = Date.now().toString(36);
const correo = (n: string) => `e2e-rt-${n}-${s}@prueba.cl`;
const TODOS_LOS_DIAS = [0, 1, 2, 3, 4, 5, 6].map((diaSemana) => ({ diaSemana, inicio: '00:00', fin: '24:00' }));

interface Evento {
  tipo: string;
  datos: { temas?: string[]; datos?: Record<string, string> };
}

/** Abre el flujo SSE y acumula los eventos recibidos. */
async function abrirFlujo(url: string, token: string) {
  const ctrl = new AbortController();
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: ctrl.signal });
  const eventos: Evento[] = [];
  if (res.ok && res.body) {
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buffer = '';
    void (async () => {
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += dec.decode(value, { stream: true });
          let i: number;
          while ((i = buffer.indexOf('\n\n')) >= 0) {
            const bloque = buffer.slice(0, i);
            buffer = buffer.slice(i + 2);
            const tipo = /^event: (.*)$/m.exec(bloque)?.[1] ?? 'message';
            const data = /^data: (.*)$/m.exec(bloque)?.[1];
            if (data) eventos.push({ tipo, datos: JSON.parse(data) });
          }
        }
      } catch {
        /* cerrado */
      }
    })();
  }
  const esperar = async (pred: (e: Evento) => boolean) => {
    for (let i = 0; i < 100; i++) {
      const e = eventos.find(pred);
      if (e) return e;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error(`Evento no recibido. Recibidos: ${JSON.stringify(eventos)}`);
  };
  return { res, eventos, esperar, cerrar: () => ctrl.abort() };
}

describe('Tiempo real (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let base = '';
  const token: Record<string, string> = {};
  let asesorId = '';

  const http = () => request(app.getHttpServer());
  const como = (q: string) => ({ Authorization: `Bearer ${token[q]}` });

  beforeAll(async () => {
    ({ app, prisma } = await crearApp());
    await app.listen(0);
    base = `${await app.getUrl()}/api`.replace('[::1]', 'localhost');
    for (const [n, rol] of [['admin', 'ADMIN'], ['juan', 'ELECTRICO'], ['asesora', 'ELECTRICO']] as const) {
      await crearUsuario(prisma, correo(n), { rol });
      token[n] = (await http().post('/api/auth/login').send({ identificador: correo(n), password: PASSWORD }).expect(200)).body.accessToken;
    }
    asesorId = (
      await http()
        .post('/api/admin/asesores')
        .set(como('admin'))
        .send({ nombre: 'Asesora RT', titulo: 'Ingeniera', email: correo('asesora'), bio: 'x', especialidades: ['RT'], tiposTE: [], aniosExperiencia: 3, region: 'Metropolitana', comuna: 'Santiago', modalidades: ['VIDEOLLAMADA'], tarifaHora: 1000, horario: TODOS_LOS_DIAS, activo: true })
        .expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await prisma.asesor.deleteMany({ where: { email: correo('asesora') } });
    await prisma.user.deleteMany({ where: { email: { contains: `-${s}@prueba.cl` } } });
    await app.close();
  });

  it('exige sesión', async () => {
    const r = await fetch(`${base}/eventos`);
    expect(r.status).toBe(401);
  });

  it('la solicitud y los mensajes llegan al instante a la otra parte', async () => {
    const asesora = await abrirFlujo(`${base}/eventos`, token.asesora!);
    const juan = await abrirFlujo(`${base}/eventos`, token.juan!);
    expect(asesora.res.headers.get('content-type')).toContain('text/event-stream');
    await asesora.esperar((e) => e.tipo === 'conectado');
    expect(app.get(EventosService).totalConexiones).toBeGreaterThanOrEqual(2);

    const sol = await http().post('/api/asesorias/solicitudes').set(como('juan')).field('asesorId', asesorId).field('asunto', 'Tiempo real').field('descripcion', 'Consulta en tiempo real').field('modalidadPreferida', 'VIDEOLLAMADA').expect(201);
    const convId = sol.body.conversacionId;
    const e1 = await asesora.esperar((e) => e.tipo === 'cambio' && !!e.datos.temas?.includes('chat'));
    expect(e1.datos.datos?.conversacionId).toBe(convId);
    // La notificación de la solicitud también actualiza la campana
    await asesora.esperar((e) => e.tipo === 'cambio' && !!e.datos.temas?.includes('notificaciones'));

    await http().post(`/api/conversaciones/${convId}/mensajes`).set(como('asesora')).field('texto', 'Hola en vivo').expect(201);
    await juan.esperar((e) => e.tipo === 'cambio' && !!e.datos.temas?.includes('chat') && e.datos.datos?.conversacionId === convId);

    asesora.cerrar();
    juan.cerrar();
    // Al cerrar, el servidor libera las conexiones
    for (let i = 0; i < 50 && app.get(EventosService).totalConexiones > 0; i++) await new Promise((r) => setTimeout(r, 20));
    expect(app.get(EventosService).totalConexiones).toBe(0);
  });

  it('un usuario no recibe eventos de conversaciones ajenas', async () => {
    const admin = await abrirFlujo(`${base}/eventos`, token.admin!);
    await admin.esperar((e) => e.tipo === 'conectado');
    const conv = (await http().get('/api/conversaciones').set(como('juan')).expect(200)).body[0].id;
    await http().post(`/api/conversaciones/${conv}/mensajes`).set(como('juan')).field('texto', 'Privado').expect(201);
    await new Promise((r) => setTimeout(r, 200));
    expect(admin.eventos.some((e) => e.tipo === 'cambio' && e.datos.temas?.includes('chat'))).toBe(false);
    admin.cerrar();
  });
});
