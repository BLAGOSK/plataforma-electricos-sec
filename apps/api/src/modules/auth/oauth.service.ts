import { createHash, createHmac, randomBytes } from 'node:crypto';
import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { ProveedorOAuth, User } from '@prisma/client';
import { ENV } from '../../config/config.module';
import type { Env } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthService, type Origen, type SesionEmitida } from './auth.service';

export const PROVEEDORES = ['google', 'microsoft'] as const;
export type Proveedor = (typeof PROVEEDORES)[number];

const ENUM: Record<Proveedor, ProveedorOAuth> = { google: 'GOOGLE', microsoft: 'MICROSOFT' };
const NOMBRE: Record<Proveedor, string> = { google: 'Google', microsoft: 'Microsoft' };
/** Tenant de las cuentas personales de Microsoft (outlook.com, hotmail…): el correo lo verifica Microsoft. */
const TENANT_MSA = '9188040d-6c67-4c5b-b112-36a304b66dad';
const TTL_ESTADO_SEG = 10 * 60;
const TTL_REGISTRO_SEG = 30 * 60;

interface Config {
  clientId: string;
  clientSecret: string;
  autorizacion: string;
  token: string;
  emisorValido: (iss: string, claims: Claims) => boolean;
  correoVerificado: (claims: Claims) => boolean;
}

/** Claims del id_token (OpenID Connect) que se usan. */
export interface Claims {
  iss: string;
  aud: string | string[];
  sub: string;
  exp: number;
  nonce?: string;
  email?: string;
  email_verified?: boolean | string;
  preferred_username?: string;
  name?: string;
  tid?: string;
  xms_edov?: boolean | string | number;
}

interface EstadoOAuth {
  p: Proveedor;
  state: string;
  verifier: string;
  nonce: string;
}

/** Datos de una cuenta externa aún sin usuario: se completan en el formulario de registro. */
export interface RegistroOAuth {
  proveedor: Proveedor;
  sub: string;
  email: string;
  nombre: string;
  verificado: boolean;
}

export type ResultadoOAuth = { tipo: 'sesion'; sesion: SesionEmitida } | { tipo: 'registro'; token: string };

const verdadero = (v: unknown) => v === true || v === 'true' || v === 1 || v === '1';
const b64url = (b: Buffer) => b.toString('base64url');

/**
 * Ingreso con Google y Microsoft (OpenID Connect, flujo de código con PKCE).
 * - La cuenta externa ya vinculada inicia sesión.
 * - Si el proveedor garantiza el correo y existe una cuenta con ese correo, se vincula y entra.
 * - Si no hay cuenta, se entrega un token de registro: la persona completa RUT, licencia y
 *   certificado SEC (la cuenta queda pendiente de validación como cualquier registro).
 * El id_token llega directo del proveedor por TLS con el secreto del cliente, así que se validan
 * emisor, audiencia, vencimiento y nonce (OIDC Core 3.1.3.7) sin descargar claves públicas.
 */
@Injectable()
export class OAuthService {
  private readonly logger = new Logger(OAuthService.name);
  /** Secreto propio de los tokens de este flujo: nunca sirven como token de acceso. */
  private readonly secreto: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly auth: AuthService,
    @Inject(ENV) private readonly env: Env,
  ) {
    this.secreto = createHmac('sha256', env.JWT_ACCESS_SECRET).update('oauth-electricos-sec').digest('base64url');
  }

  activos(): Proveedor[] {
    return PROVEEDORES.filter((p) => this.config(p));
  }

  urlRetorno(p: Proveedor): string {
    return `${(this.env.API_URL_PUBLICA ?? `http://localhost:${this.env.PORT}/api`).replace(/\/+$/, '')}/auth/oauth/${p}/callback`;
  }

  /** URL de autorización del proveedor y el estado firmado que se guarda en una cookie. */
  async iniciar(p: Proveedor): Promise<{ url: string; estado: string }> {
    const c = this.exigir(p);
    const e: EstadoOAuth = { p, state: b64url(randomBytes(24)), verifier: b64url(randomBytes(32)), nonce: b64url(randomBytes(24)) };
    const url = new URL(c.autorizacion);
    url.search = new URLSearchParams({
      client_id: c.clientId,
      response_type: 'code',
      redirect_uri: this.urlRetorno(p),
      scope: 'openid email profile',
      state: e.state,
      nonce: e.nonce,
      code_challenge: b64url(createHash('sha256').update(e.verifier).digest()),
      code_challenge_method: 'S256',
      prompt: 'select_account',
    }).toString();
    const estado = await this.jwt.signAsync({ ...e }, { secret: this.secreto, expiresIn: TTL_ESTADO_SEG, audience: 'oauth-estado' });
    return { url: url.toString(), estado };
  }

  /** Procesa el retorno del proveedor. Lanza BadRequestException con un mensaje para la persona. */
  async completar(p: Proveedor, q: { code?: string; state?: string; error?: string }, estadoCookie: string | undefined, origen: Origen): Promise<ResultadoOAuth> {
    const c = this.exigir(p);
    if (q.error) throw new BadRequestException(q.error === 'access_denied' ? `Cancelaste el ingreso con ${NOMBRE[p]}` : `${NOMBRE[p]} no autorizó el ingreso`);
    const e = await this.leer<EstadoOAuth>(estadoCookie, 'oauth-estado').catch(() => null);
    if (!e || e.p !== p || !q.state || q.state !== e.state || !q.code) throw new BadRequestException('El ingreso expiró o no es válido. Inténtalo de nuevo');

    const claims = await this.canjear(p, c, q.code, e.verifier);
    if (claims.nonce !== e.nonce) throw new BadRequestException('El ingreso no es válido. Inténtalo de nuevo');
    const email = (claims.email ?? claims.preferred_username ?? '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new BadRequestException(`Tu cuenta de ${NOMBRE[p]} no informa un correo`);
    const verificado = !!claims.email && c.correoVerificado(claims);

    const vinculada = await this.prisma.cuentaExterna.findUnique({ where: { proveedor_sub: { proveedor: ENUM[p], sub: claims.sub } }, include: { usuario: true } });
    if (vinculada) {
      await this.prisma.cuentaExterna.update({ where: { id: vinculada.id }, data: { ultimoUso: new Date() } });
      return { tipo: 'sesion', sesion: await this.auth.emitirSesion(vinculada.usuario, origen) };
    }

    const existente = await this.prisma.user.findUnique({ where: { email } });
    if (existente && existente.estado !== 'RECHAZADO') {
      // Solo se vincula por correo si el proveedor lo garantiza: evita tomar cuentas ajenas
      if (!verificado) throw new BadRequestException(`Ya existe una cuenta con ${email}. Ingresa con tu contraseña; ${NOMBRE[p]} no confirmó que el correo sea tuyo`);
      return { tipo: 'sesion', sesion: await this.vincular(existente, p, claims.sub, email, origen) };
    }

    const registro: RegistroOAuth = { proveedor: p, sub: claims.sub, email, nombre: (claims.name ?? '').trim().slice(0, 120), verificado };
    return { tipo: 'registro', token: await this.jwt.signAsync({ ...registro }, { secret: this.secreto, expiresIn: TTL_REGISTRO_SEG, audience: 'oauth-registro' }) };
  }

  /** Valida un token de registro (formulario de registro con cuenta externa). */
  async leerRegistro(token: string): Promise<RegistroOAuth> {
    const r = await this.leer<RegistroOAuth>(token, 'oauth-registro').catch(() => null);
    if (!r || !PROVEEDORES.includes(r.proveedor)) throw new BadRequestException('El enlace de registro expiró. Vuelve a ingresar con Google o Microsoft');
    return r;
  }

  enumDe(p: Proveedor): ProveedorOAuth {
    return ENUM[p];
  }

  private async vincular(u: User, p: Proveedor, sub: string, email: string, origen: Origen): Promise<SesionEmitida> {
    await this.prisma.$transaction([
      this.prisma.cuentaExterna.create({ data: { usuarioId: u.id, proveedor: ENUM[p], sub, email } }),
      ...(u.emailVerificadoAt ? [] : [this.prisma.user.update({ where: { id: u.id }, data: { emailVerificadoAt: new Date() } })]),
    ]);
    this.logger.log(`Cuenta ${NOMBRE[p]} vinculada al usuario ${u.id}`);
    return this.auth.emitirSesion(u, origen);
  }

  private async canjear(p: Proveedor, c: Config, code: string, verifier: string): Promise<Claims> {
    let res: Response;
    try {
      res = await fetch(c.token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: this.urlRetorno(p), client_id: c.clientId, client_secret: c.clientSecret, code_verifier: verifier }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (e) {
      this.logger.warn(`${NOMBRE[p]}: no se pudo canjear el código: ${(e as Error).message}`);
      throw new BadRequestException(`No pudimos comunicarnos con ${NOMBRE[p]}. Inténtalo de nuevo`);
    }
    const cuerpo = (await res.json().catch(() => ({}))) as { id_token?: string; error?: string; error_description?: string };
    if (!res.ok || !cuerpo.id_token) {
      this.logger.warn(`${NOMBRE[p]}: canje rechazado (${res.status}): ${cuerpo.error ?? ''} ${cuerpo.error_description ?? ''}`);
      throw new BadRequestException(`${NOMBRE[p]} rechazó el ingreso. Inténtalo de nuevo`);
    }
    const claims = decodificarIdToken(cuerpo.id_token);
    const aud = Array.isArray(claims?.aud) ? claims.aud : [claims?.aud];
    if (!claims?.sub || !c.emisorValido(claims.iss, claims) || !aud.includes(c.clientId) || !(claims.exp * 1000 > Date.now())) {
      throw new BadRequestException(`La respuesta de ${NOMBRE[p]} no es válida`);
    }
    return claims;
  }

  private async leer<T>(token: string | undefined, audience: string): Promise<T> {
    if (!token) throw new Error('sin token');
    return this.jwt.verifyAsync<T & object>(token, { secret: this.secreto, audience });
  }

  private exigir(p: Proveedor): Config {
    const c = this.config(p);
    if (!c) throw new BadRequestException(`El ingreso con ${NOMBRE[p]} no está habilitado`);
    return c;
  }

  private config(p: Proveedor): Config | null {
    if (p === 'google' && this.env.GOOGLE_CLIENT_ID && this.env.GOOGLE_CLIENT_SECRET) {
      return {
        clientId: this.env.GOOGLE_CLIENT_ID,
        clientSecret: this.env.GOOGLE_CLIENT_SECRET,
        autorizacion: 'https://accounts.google.com/o/oauth2/v2/auth',
        token: 'https://oauth2.googleapis.com/token',
        emisorValido: (iss) => iss === 'https://accounts.google.com' || iss === 'accounts.google.com',
        correoVerificado: (c) => verdadero(c.email_verified),
      };
    }
    if (p === 'microsoft' && this.env.MICROSOFT_CLIENT_ID && this.env.MICROSOFT_CLIENT_SECRET) {
      const t = encodeURIComponent(this.env.MICROSOFT_TENANT);
      return {
        clientId: this.env.MICROSOFT_CLIENT_ID,
        clientSecret: this.env.MICROSOFT_CLIENT_SECRET,
        autorizacion: `https://login.microsoftonline.com/${t}/oauth2/v2.0/authorize`,
        token: `https://login.microsoftonline.com/${t}/oauth2/v2.0/token`,
        emisorValido: (iss, c) => !!c.tid && iss === `https://login.microsoftonline.com/${c.tid}/v2.0` && (['common', 'organizations', 'consumers'].includes(this.env.MICROSOFT_TENANT) || c.tid === this.env.MICROSOFT_TENANT),
        // Cuentas personales: correo de Microsoft. Organizaciones: claim opcional xms_edov (dominio verificado)
        correoVerificado: (c) => c.tid === TENANT_MSA || verdadero(c.xms_edov),
      };
    }
    return null;
  }
}

/** Lee el payload de un JWT (sin validar la firma: ver la nota de la clase). */
export function decodificarIdToken(token: string): Claims {
  const partes = token.split('.');
  if (partes.length !== 3) throw new BadRequestException('Respuesta de identidad inválida');
  try {
    return JSON.parse(Buffer.from(partes[1]!, 'base64url').toString('utf8')) as Claims;
  } catch {
    throw new BadRequestException('Respuesta de identidad inválida');
  }
}
