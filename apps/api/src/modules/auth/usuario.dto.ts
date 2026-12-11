import type { CertificadoSec, User } from '@prisma/client';

/** Representación pública de un usuario (nunca incluye el hash de la contraseña). */
export interface UsuarioDto {
  id: string;
  nombreCompleto: string;
  rut: string;
  email: string;
  emailVerificado: boolean;
  rol: User['rol'];
  estado: User['estado'];
  licenciaSecNumero: string | null;
  licenciaSecClase: User['licenciaSecClase'];
  telefono: string | null;
  comuna: string | null;
  motivoRechazo: string | null;
  estadoActualizadoAt: string | null;
  createdAt: string;
  certificado: { id: string; nombreOriginal: string; mimeType: string; tamano: number; url?: string } | null;
}

export function usuarioDto(u: User & { certificados?: CertificadoSec[] }, urlCertificado?: string): UsuarioDto {
  const cert = u.certificados?.[0];
  return {
    id: u.id,
    nombreCompleto: u.nombreCompleto,
    rut: u.rut,
    email: u.email,
    emailVerificado: u.emailVerificadoAt !== null,
    rol: u.rol,
    estado: u.estado,
    licenciaSecNumero: u.licenciaSecNumero,
    licenciaSecClase: u.licenciaSecClase,
    telefono: u.telefono,
    comuna: u.comuna,
    motivoRechazo: u.motivoRechazo,
    estadoActualizadoAt: u.estadoActualizadoAt?.toISOString() ?? null,
    createdAt: u.createdAt.toISOString(),
    certificado: cert ? { id: cert.id, nombreOriginal: cert.nombreOriginal, mimeType: cert.mimeType, tamano: cert.tamano, url: urlCertificado } : null,
  };
}

/** Incluye el certificado más reciente. */
export const CON_CERTIFICADO = { certificados: { orderBy: { cargadoAt: 'desc' as const }, take: 1 } };
