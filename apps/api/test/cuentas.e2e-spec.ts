import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { PrismaService } from '../src/prisma/prisma.service';
import { crearApp, crearUsuario, PASSWORD, rutValido, type CorreoEnviado } from './utilidades';

/** Recuperación de contraseña y verificación de correo con enlaces de un solo uso. */
const s = Date.now().toString(36);
const correo = (n: string) => `e2e-cuenta-${n}-${s}@prueba.cl`;
const NUEVA = 'Restablecida#2026';

describe('Recuperación y verificación de correo (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let correos: CorreoEnviado[];

  const http = () => request(app.getHttpServer());
  const tokenDe = (c: CorreoEnviado) => decodeURIComponent(/token=([^\s"&<]+)/.exec(c.texto)![1]!);
  /** Espera el correo (algunos se envían en segundo plano). */
  const esperarCorreo = async (para: string, asunto: string): Promise<CorreoEnviado> => {
    for (let i = 0; i < 50; i++) {
      const c = correos.filter((x) => x.para === para && x.asunto === asunto).at(-1);
      if (c) return c;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error(`No llegó "${asunto}" a ${para}`);
  };

  beforeAll(async () => {
    ({ app, prisma, correos } = await crearApp());
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { contains: `-${s}@prueba.cl` } } });
    await app.close();
  });

  it('recupera la contraseña: misma respuesta sin cuenta, enlace de un uso y cierre de sesiones', async () => {
    const email = correo('olvido');
    await crearUsuario(prisma, email);
    const login = await http().post('/api/auth/login').send({ identificador: email, password: PASSWORD }).expect(200);
    const cookie = ([] as string[]).concat(login.headers['set-cookie'] ?? []).find((c) => c.startsWith('sec_refresh='))!.split(';')[0]!;

    await http().post('/api/auth/recuperar').send({ email: correo('no-existe') }).expect(204);
    await http().post('/api/auth/recuperar').send({ email: email.toUpperCase() }).expect(204);
    const mail = await esperarCorreo(email, 'Restablece tu contraseña');
    expect(correos.some((c) => c.para === correo('no-existe'))).toBe(false);
    expect(mail.html).toContain('/restablecer?token=');
    const token = tokenDe(mail);

    // La contraseña nueva debe cumplir la política
    await http().post('/api/auth/restablecer').send({ token, password: 'corta' }).expect(400);
    await http().post('/api/auth/restablecer').send({ token, password: NUEVA }).expect(204);
    await esperarCorreo(email, 'Tu contraseña fue cambiada');

    await http().post('/api/auth/restablecer').send({ token, password: NUEVA }).expect(400);
    await http().post('/api/auth/login').send({ identificador: email, password: PASSWORD }).expect(401);
    await http().post('/api/auth/login').send({ identificador: email, password: NUEVA }).expect(200);
    // La sesión anterior quedó cerrada
    await http().post('/api/auth/refresh').set('Cookie', cookie).set('X-Sec-Csrf', '1').expect(401);
  });

  it('un enlace nuevo invalida el anterior y los vencidos no sirven', async () => {
    const email = correo('dos');
    const u = await crearUsuario(prisma, email);
    await http().post('/api/auth/recuperar').send({ email }).expect(204);
    const primero = tokenDe(await esperarCorreo(email, 'Restablece tu contraseña'));
    const total = correos.length;
    await http().post('/api/auth/recuperar').send({ email }).expect(204);
    for (let i = 0; i < 50 && correos.length === total; i++) await new Promise((r) => setTimeout(r, 20));
    const segundo = tokenDe(await esperarCorreo(email, 'Restablece tu contraseña'));
    expect(segundo).not.toBe(primero);
    await http().post('/api/auth/restablecer').send({ token: primero, password: NUEVA }).expect(400);

    await prisma.passwordResetToken.updateMany({ where: { usuarioId: u.id, usedAt: null }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const r = await http().post('/api/auth/restablecer').send({ token: segundo, password: NUEVA }).expect(400);
    expect(r.body.message).toContain('venció');
  });

  it('verifica el correo al registrarse, reenvía el enlace y lo exige de nuevo al cambiar el correo', async () => {
    const email = correo('nuevo');
    const reg = await http()
      .post('/api/auth/registro')
      .field('nombre', 'Instalador Verificación')
      .field('rut', rutValido(39_000_000 + (Date.now() % 900_000)))
      .field('email', email)
      .field('password', PASSWORD)
      .field('licenciaNumero', 'SEC-B-9')
      .field('licenciaClase', 'B')
      .field('consentimiento', 'true')
      .attach('certificado', Buffer.from('%PDF-1.4 prueba'), { filename: 'certificado.pdf', contentType: 'application/pdf' })
      .expect(201);
    expect(reg.body.usuario.emailVerificado).toBe(false);
    const auth = { Authorization: `Bearer ${reg.body.accessToken}` };
    const primero = tokenDe(await esperarCorreo(email, 'Confirma tu correo'));

    // Una cuenta pendiente de aprobación puede pedir el reenvío; el enlace anterior deja de servir
    await http().post('/api/auth/reenviar-verificacion').set(auth).expect(204);
    const segundo = tokenDe(correos.filter((c) => c.para === email && c.asunto === 'Confirma tu correo').at(-1)!);
    expect(segundo).not.toBe(primero);
    await http().post('/api/auth/verificar-correo').send({ token: primero }).expect(400);
    const v = await http().post('/api/auth/verificar-correo').send({ token: segundo }).expect(200);
    expect(v.body.email).toBe(email);
    // Abrir el mismo enlace otra vez no es un error
    await http().post('/api/auth/verificar-correo').send({ token: segundo }).expect(200);
    const me = await http().get('/api/auth/me').set(auth).expect(200);
    expect(me.body.emailVerificado).toBe(true);
    await http().post('/api/auth/reenviar-verificacion').set(auth).expect(400);
  });

  it('al cambiar el correo vuelve a pedir la verificación y el enlace del correo anterior no sirve', async () => {
    const email = correo('cambia');
    const u = await crearUsuario(prisma, email);
    const login = await http().post('/api/auth/login').send({ identificador: email, password: PASSWORD }).expect(200);
    expect(login.body.usuario.emailVerificado).toBe(true);
    const auth = { Authorization: `Bearer ${login.body.accessToken}` };

    // Sin cambio de correo no se pide verificar
    await http().patch('/api/usuarios/me').set(auth).send({ nombre: u.nombreCompleto, email }).expect(200);
    expect(correos.some((c) => c.para === email && c.asunto === 'Confirma tu correo')).toBe(false);

    const nuevo = correo('cambiado');
    const r = await http().patch('/api/usuarios/me').set(auth).send({ nombre: u.nombreCompleto, email: nuevo }).expect(200);
    expect(r.body.emailVerificado).toBe(false);
    const token = tokenDe(await esperarCorreo(nuevo, 'Confirma tu correo'));

    // Vuelve al correo anterior antes de abrir el enlace: el enlace ya no corresponde
    await http().patch('/api/usuarios/me').set(auth).send({ nombre: u.nombreCompleto, email }).expect(200);
    await http().post('/api/auth/verificar-correo').send({ token }).expect(400);
    await http().post('/api/auth/verificar-correo').send({ token: 'x'.repeat(43) }).expect(400);
  });
});
