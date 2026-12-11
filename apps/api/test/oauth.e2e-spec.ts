import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { PrismaService } from '../src/prisma/prisma.service';
import { crearApp, crearUsuario, rutValido, type CorreoEnviado } from './utilidades';

/** Ingreso con Google y Microsoft: el proveedor se simula interceptando el canje del código. */
const s = Date.now().toString(36);
const correo = (n: string) => `e2e-oauth-${n}-${s}@prueba.cl`;
const GOOGLE_ID = 'google-cliente-prueba';
const MS_ID = 'microsoft-cliente-prueba';

const jwtSinFirma = (payload: object) => `${Buffer.from('{"alg":"RS256"}').toString('base64url')}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.firma`;
const payloadDe = (jwt: string) => JSON.parse(Buffer.from(jwt.split('.')[1]!, 'base64url').toString()) as { state: string; nonce: string };
const cookieDe = (res: request.Response, nombre: string) =>
  ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith(`${nombre}=`))?.split(';')[0];

describe('Ingreso con Google y Microsoft (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let correos: CorreoEnviado[];
  const fetchOriginal = global.fetch;
  /** Claims que devolverá el "proveedor" en el próximo canje */
  let siguiente: Record<string, unknown> = {};

  const http = () => request(app.getHttpServer());

  /** Recorre el flujo completo: inicio → proveedor (simulado) → retorno. Devuelve la respuesta del retorno. */
  async function ingresar(p: 'google' | 'microsoft', claims: Record<string, unknown>, alterar: { state?: string } = {}) {
    const ini = await http().get(`/api/auth/oauth/${p}`).expect(302);
    const cookie = cookieDe(ini, 'sec_oauth')!;
    const { state, nonce } = payloadDe(decodeURIComponent(cookie.split('=')[1]!));
    const url = new URL(ini.headers.location as string);
    expect(url.searchParams.get('state')).toBe(state);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    siguiente = { exp: Math.floor(Date.now() / 1000) + 300, nonce, ...claims };
    return http().get(`/api/auth/oauth/${p}/callback?code=codigo&state=${alterar.state ?? state}`).set('Cookie', cookie).expect(302);
  }

  beforeAll(async () => {
    Object.assign(process.env, { GOOGLE_CLIENT_ID: GOOGLE_ID, GOOGLE_CLIENT_SECRET: 'secreto', MICROSOFT_CLIENT_ID: MS_ID, MICROSOFT_CLIENT_SECRET: 'secreto', MICROSOFT_TENANT: 'common' });
    global.fetch = (async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      if (u === 'https://oauth2.googleapis.com/token' || u.startsWith('https://login.microsoftonline.com/')) {
        const cuerpo = new URLSearchParams(String(init?.body));
        if (cuerpo.get('code') !== 'codigo' || !cuerpo.get('code_verifier')) return new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 });
        return new Response(JSON.stringify({ id_token: jwtSinFirma(siguiente) }), { status: 200 });
      }
      return fetchOriginal(url, init);
    }) as typeof fetch;
    ({ app, prisma, correos } = await crearApp());
  });

  afterAll(async () => {
    global.fetch = fetchOriginal;
    for (const k of ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET', 'MICROSOFT_TENANT']) delete process.env[k];
    await prisma.user.deleteMany({ where: { email: { in: ['nuevo', 'existente', 'empresa'].map(correo) } } });
    await app.close();
  });

  it('informa los proveedores habilitados', async () => {
    expect((await http().get('/api/auth/oauth/proveedores').expect(200)).body).toEqual(['google', 'microsoft']);
    const r = await http().get('/api/auth/oauth/facebook').expect(302);
    expect(r.headers.location).toMatch(/\/login\?error_oauth=/);
  });

  it('una cuenta nueva completa el registro sin contraseña y queda con el correo verificado', async () => {
    const google = { iss: 'https://accounts.google.com', aud: GOOGLE_ID, sub: `g-${s}`, email: correo('nuevo'), email_verified: true, name: 'Ana Nueva' };
    const r = await ingresar('google', google);
    const destino = new URL(r.headers.location as string);
    expect(destino.pathname).toBe('/registro');
    const token = destino.searchParams.get('oauth')!;

    // El token de registro no sirve como token de acceso
    await http().get('/api/auth/me').set('Authorization', `Bearer ${token}`).expect(401);

    expect((await http().get(`/api/auth/oauth/registro?token=${token}`).expect(200)).body).toEqual({ proveedor: 'google', email: correo('nuevo'), nombre: 'Ana Nueva', verificado: true });
    const reg = await http()
      .post('/api/auth/registro')
      .field('nombre', 'Ana Nueva')
      .field('rut', rutValido(41_000_000 + (Date.now() % 900_000)))
      .field('email', 'otro-correo@prueba.cl') // se ignora: manda el del proveedor
      .field('licenciaNumero', 'SEC-B-1')
      .field('licenciaClase', 'B')
      .field('consentimiento', 'true')
      .field('oauth', token)
      .attach('certificado', Buffer.from('%PDF-1.4'), { filename: 'cert.pdf', contentType: 'application/pdf' })
      .expect(201);
    expect(reg.body.usuario).toMatchObject({ email: correo('nuevo'), emailVerificado: true, estado: 'PENDIENTE' });
    expect(await prisma.cuentaExterna.count({ where: { sub: `g-${s}`, proveedor: 'GOOGLE' } })).toBe(1);
    await new Promise((r) => setTimeout(r, 200));
    expect(correos.some((c) => c.para === correo('nuevo') && /Confirma tu correo/.test(c.asunto))).toBe(false);

    // Sin contraseña ni token de registro no se puede registrar
    await http()
      .post('/api/auth/registro')
      .field('nombre', 'X')
      .field('rut', rutValido(42_000_000 + (Date.now() % 900_000)))
      .field('email', correo('sin-clave'))
      .field('licenciaNumero', 'SEC-B-1')
      .field('licenciaClase', 'B')
      .field('consentimiento', 'true')
      .attach('certificado', Buffer.from('%PDF-1.4'), { filename: 'cert.pdf', contentType: 'application/pdf' })
      .expect(400);

    // Luego ingresa directo con Google: cookie de sesión y /auth/refresh entrega el token
    const otra = await ingresar('google', google);
    expect(new URL(otra.headers.location as string).pathname).toBe('/oauth/completar');
    const refresco = cookieDe(otra, 'sec_refresh')!;
    const sesion = await http().post('/api/auth/refresh').set('Cookie', refresco).set('X-Sec-Csrf', '1').expect(200);
    expect(sesion.body.usuario.email).toBe(correo('nuevo'));
  });

  it('vincula una cuenta existente solo si el proveedor garantiza el correo', async () => {
    await crearUsuario(prisma, correo('existente'));
    // Microsoft de una organización sin dominio verificado: no se vincula
    const sinVerificar = await ingresar('microsoft', { iss: 'https://login.microsoftonline.com/tid-org/v2.0', tid: 'tid-org', aud: MS_ID, sub: `ms-${s}`, email: correo('existente') });
    expect(new URL(sinVerificar.headers.location as string).searchParams.get('error_oauth')).toMatch(/^Ya existe una cuenta/);
    expect(await prisma.cuentaExterna.count({ where: { sub: `ms-${s}` } })).toBe(0);

    // Con dominio verificado (xms_edov) se vincula e inicia sesión
    const ok = await ingresar('microsoft', { iss: 'https://login.microsoftonline.com/tid-org/v2.0', tid: 'tid-org', aud: MS_ID, sub: `ms-${s}`, email: correo('existente'), xms_edov: true });
    expect(new URL(ok.headers.location as string).pathname).toBe('/oauth/completar');
    const u = await prisma.user.findUniqueOrThrow({ where: { email: correo('existente') }, include: { cuentasExternas: true } });
    expect(u.cuentasExternas).toHaveLength(1);
  });

  it('rechaza estados alterados, emisores o audiencias ajenas y cancelaciones', async () => {
    const base = { iss: 'https://accounts.google.com', aud: GOOGLE_ID, sub: `g2-${s}`, email: correo('empresa'), email_verified: true };
    for (const [claims, alterar] of [
      [base, { state: 'otro' }],
      [{ ...base, iss: 'https://malicioso.example' }, {}],
      [{ ...base, aud: 'otra-app' }, {}],
      [{ ...base, exp: 1 }, {}],
    ] as const) {
      const r = await ingresar('google', claims, alterar);
      expect(r.headers.location).toMatch(/\/login\?error_oauth=/);
    }
    const cancelado = await http().get('/api/auth/oauth/google/callback?error=access_denied').expect(302);
    expect(new URL(cancelado.headers.location as string).searchParams.get('error_oauth')).toBe('Cancelaste el ingreso con Google');
  });
});
