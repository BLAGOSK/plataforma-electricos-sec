import type { ClaseLicencia, EstadoUsuario, Rol, Usuario } from '@/types/usuario';

/** Usuario tal como lo entrega la API (enums en mayúsculas, ver packages/shared/src/enums.ts). */
export interface UsuarioApi {
  id: string;
  nombreCompleto: string;
  rut: string;
  email: string;
  emailVerificado: boolean;
  rol: 'ELECTRICO' | 'ADMIN' | 'ASESOR';
  estado: 'PENDIENTE' | 'APROBADO' | 'RECHAZADO' | 'SUSPENDIDO';
  licenciaSecNumero: string | null;
  licenciaSecClase: ClaseLicencia | null;
  telefono: string | null;
  comuna: string | null;
  motivoRechazo: string | null;
  estadoActualizadoAt: string | null;
  createdAt: string;
  certificado: { id: string; nombreOriginal: string; mimeType: string; tamano: number; url?: string } | null;
}

export function usuarioDesdeApi(u: UsuarioApi): Usuario {
  return {
    id: u.id,
    nombre: u.nombreCompleto,
    rut: u.rut,
    email: u.email,
    emailVerificado: u.emailVerificado,
    telefono: u.telefono ?? undefined,
    comuna: u.comuna ?? undefined,
    // El rol «asesor» aún no tiene vistas propias en la web: navega como eléctrico
    rol: (u.rol === 'ADMIN' ? 'admin' : 'electrico') as Rol,
    estado: u.estado.toLowerCase() as EstadoUsuario,
    licencia: u.licenciaSecNumero && u.licenciaSecClase ? { numero: u.licenciaSecNumero, clase: u.licenciaSecClase } : undefined,
    certificado: u.certificado
      ? { id: u.certificado.id, nombre: u.certificado.nombreOriginal, tipoMime: u.certificado.mimeType, tamano: u.certificado.tamano, url: u.certificado.url ?? '' }
      : undefined,
    fechaRegistro: u.createdAt,
    motivoEstado: u.motivoRechazo ?? undefined,
    fechaEstado: u.estadoActualizadoAt ?? undefined,
  };
}

export const estadoApi = (e: EstadoUsuario) => e.toUpperCase() as UsuarioApi['estado'];
export const rolApi = (r: Rol) => r.toUpperCase() as UsuarioApi['rol'];
