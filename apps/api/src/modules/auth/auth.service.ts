import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, Inject, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { EXTENSIONES_CERTIFICADO, errorTipoArchivo, normalizarRut, validarRut } from '@electricos/shared';
import type { ProveedorOAuth, User } from '@prisma/client';
import * as argon2 from 'argon2';
import { ENV } from '../../config/config.module';
import type { Env } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import { AvisosService } from '../notificaciones/avisos.service';
import { StorageService } from '../../storage/storage.service';
import type { LoginDto, RegistroDto } from './auth.schemas';
import { CON_CERTIFICADO, usuarioDto, type UsuarioDto } from './usuario.dto';

export const VERSION_CONSENTIMIENTO = '2026-10';
const MAX_CERTIFICADO_MB = 10;

export interface Origen {
  ip: string | null;
  userAgent: string | null;
}

export interface SesionEmitida {
  accessToken: string;
  expiraEn: number;
  refreshToken: string;
  refreshExpira: Date;
  usuario: UsuarioDto;
}

export interface ArchivoSubido {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

/**
 * Autenticación: contraseñas con argon2id, token de acceso JWT de corta duración y token de
 * refresco opaco (solo se guarda su hash) que rota en cada uso. Reutilizar un token ya rotado
 * revoca toda la familia: indica que fue copiado.
 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  /** Hash ficticio para igualar el tiempo de respuesta cuando el usuario no existe. */
  private hashFicticio: Promise<string> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly storage: StorageService,
    private readonly avisos: AvisosService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /**
   * `externa`: cuenta de Google/Microsoft ya validada por OAuthService. El correo es el del proveedor,
   * queda verificado si el proveedor lo garantiza y la contraseña es opcional (se puede crear después
   * con «¿Olvidaste tu contraseña?»).
   */
  async registrar(
    datos: RegistroDto,
    certificado: ArchivoSubido | undefined,
    origen: Origen,
    externa?: { proveedor: ProveedorOAuth; sub: string; email: string; verificado: boolean },
  ): Promise<SesionEmitida> {
    if (externa) datos = { ...datos, email: externa.email };
    if (!datos.password && !externa) throw new BadRequestException('Ingresa una contraseña');
    if (!certificado) throw new BadRequestException('Adjunta tu certificado SEC (PDF o imagen)');
    const errorArchivo = errorTipoArchivo(certificado.originalname, certificado.mimetype, EXTENSIONES_CERTIFICADO);
    if (errorArchivo) throw new BadRequestException(errorArchivo);
    if (certificado.size > MAX_CERTIFICADO_MB * 1024 * 1024) throw new BadRequestException(`El certificado supera ${MAX_CERTIFICADO_MB} MB`);

    const rut = normalizarRut(datos.rut);
    // Una cuenta rechazada puede volver a registrarse: la solicitud anterior se reemplaza.
    const existentes = await this.prisma.user.findMany({ where: { OR: [{ rut }, { email: datos.email }] } });
    const vigente = existentes.find((u) => u.estado !== 'RECHAZADO');
    if (vigente) throw new ConflictException(vigente.rut === rut ? 'Ya existe una cuenta registrada con este RUT' : 'Ya existe una cuenta registrada con este correo');

    const archivo = await this.storage.guardar('certificados', certificado.buffer, certificado.originalname, certificado.mimetype);
    let usuario: User;
    try {
      usuario = await this.prisma.$transaction(async (tx) => {
        if (existentes.length) await tx.user.deleteMany({ where: { id: { in: existentes.map((u) => u.id) } } });
        const creado = await tx.user.create({
          data: {
            nombreCompleto: datos.nombre,
            rut,
            email: datos.email,
            passwordHash: await argon2.hash(datos.password ?? randomBytes(32).toString('base64url'), { type: argon2.argon2id }),
            emailVerificadoAt: externa?.verificado ? new Date() : null,
            cuentasExternas: externa ? { create: { proveedor: externa.proveedor, sub: externa.sub, email: externa.email } } : undefined,
            licenciaSecNumero: datos.licenciaNumero,
            licenciaSecClase: datos.licenciaClase,
            consentimientoAt: new Date(),
            consentimientoVersion: VERSION_CONSENTIMIENTO,
            certificados: { create: archivo },
          },
        });
        const admins = await tx.user.findMany({ where: { rol: 'ADMIN', estado: 'APROBADO' }, select: { id: true } });
        if (admins.length) {
          await tx.notificacion.createMany({
            data: admins.map((a) => ({
              usuarioId: a.id,
              tipo: 'ALERTA' as const,
              titulo: 'Nuevo registro por validar',
              mensaje: `${creado.nombreCompleto} se registró y espera validación de su certificado SEC.`,
              enlace: `/admin/usuarios/${creado.id}`,
            })),
          });
        }
        return creado;
      });
    } catch (e) {
      await this.storage.eliminar(archivo.objectKey).catch(() => undefined);
      throw e;
    }
    const admins = await this.prisma.user.findMany({ where: { rol: 'ADMIN', estado: 'APROBADO' }, select: { id: true } });
    for (const a of admins) {
      this.avisos.avisar(
        { usuarioId: a.id, titulo: 'Nuevo registro por validar', mensaje: `${usuario.nombreCompleto} se registró y espera la validación de su certificado SEC.`, enlace: `/admin/usuarios/${usuario.id}` },
        'cuenta',
        { detalle: [['RUT', usuario.rut], ['Licencia', `${usuario.licenciaSecNumero ?? ''} · Clase ${usuario.licenciaSecClase ?? ''}`]] },
      );
    }
    return this.emitirSesion(usuario, origen);
  }

  async login({ identificador, password }: LoginDto, origen: Origen): Promise<SesionEmitida> {
    const id = identificador.trim();
    const where = id.includes('@') ? { email: id.toLowerCase() } : validarRut(id) ? { rut: normalizarRut(id) } : null;
    const usuario = where ? await this.prisma.user.findUnique({ where }) : null;

    const hash = usuario?.passwordHash ?? (await this.obtenerHashFicticio());
    const ok = await argon2.verify(hash, password).catch(() => false);
    if (!usuario || !ok) throw new UnauthorizedException('RUT/correo o contraseña incorrectos');
    return this.emitirSesion(usuario, origen);
  }

  /** Canjea un token de refresco por una sesión nueva (rotación). */
  async refrescar(tokenPlano: string | undefined, origen: Origen): Promise<SesionEmitida> {
    if (!tokenPlano) throw new UnauthorizedException('No hay una sesión activa');
    const token = await this.prisma.refreshToken.findUnique({ where: { tokenHash: sha256(tokenPlano) }, include: { usuario: true } });
    if (!token) throw new UnauthorizedException('No hay una sesión activa');

    if (token.revokedAt) {
      await this.prisma.refreshToken.updateMany({ where: { familia: token.familia, revokedAt: null }, data: { revokedAt: new Date() } });
      this.logger.warn(`Reutilización de token de refresco revocado (usuario ${token.usuarioId}); se cerró la familia de sesiones`);
      throw new UnauthorizedException('La sesión ya no es válida. Vuelve a iniciar sesión');
    }
    if (token.expiresAt <= new Date()) throw new UnauthorizedException('La sesión expiró. Vuelve a iniciar sesión');

    // Revocación condicional: si dos solicitudes compiten, solo una obtiene el token nuevo.
    const { count } = await this.prisma.refreshToken.updateMany({ where: { id: token.id, revokedAt: null }, data: { revokedAt: new Date() } });
    if (count === 0) throw new UnauthorizedException('La sesión ya no es válida. Vuelve a iniciar sesión');
    return this.emitirSesion(token.usuario, origen, token.familia);
  }

  async cerrarSesion(tokenPlano: string | undefined): Promise<void> {
    if (!tokenPlano) return;
    await this.prisma.refreshToken.updateMany({ where: { tokenHash: sha256(tokenPlano), revokedAt: null }, data: { revokedAt: new Date() } });
  }

  /** Cierra todas las sesiones del usuario (p. ej. tras cambiar la contraseña). */
  async cerrarTodas(usuarioId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({ where: { usuarioId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  async emitirSesion(usuario: User, origen: Origen, familia: string = randomUUID()): Promise<SesionEmitida> {
    const refreshToken = randomBytes(32).toString('base64url');
    const refreshExpira = new Date(Date.now() + this.env.REFRESH_TTL_DIAS * 86_400_000);
    await this.prisma.refreshToken.create({
      data: { usuarioId: usuario.id, tokenHash: sha256(refreshToken), familia, expiresAt: refreshExpira, ip: origen.ip, userAgent: origen.userAgent },
    });
    const accessToken = await this.jwt.signAsync({ sub: usuario.id, rol: usuario.rol });
    const completo = await this.prisma.user.findUniqueOrThrow({ where: { id: usuario.id }, include: CON_CERTIFICADO });
    return { accessToken, expiraEn: this.env.JWT_ACCESS_TTL_SEG, refreshToken, refreshExpira, usuario: usuarioDto(completo) };
  }

  private obtenerHashFicticio(): Promise<string> {
    this.hashFicticio ??= argon2.hash(randomBytes(16).toString('hex'), { type: argon2.argon2id });
    return this.hashFicticio;
  }
}
