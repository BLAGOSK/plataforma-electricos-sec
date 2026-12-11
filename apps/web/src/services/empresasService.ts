import type { Empresa, EmpresaPayload, EmpresaResumen, InvitacionEnviada, InvitacionPayload, InvitacionRecibida, RolEmpresa } from '@/types/empresa';
import { emitirCambio } from './eventos';
import { http, USE_MOCKS } from './http';
import { ServiceError } from './mockDelay';

const base = '/organizaciones';
const id = (x: string) => encodeURIComponent(x);
const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

/**
 * Empresas con varios usuarios: miembros, roles, invitaciones y cálculos compartidos.
 * Requiere cuentas en el servidor (VITE_USE_MOCKS=false); en la demostración no hay empresas.
 */
export const empresasService = {
  disponible: !USE_MOCKS,

  async listar(): Promise<EmpresaResumen[]> {
    if (USE_MOCKS) return [];
    return http<EmpresaResumen[]>(base);
  },

  async obtener(empresaId: string): Promise<Empresa> {
    if (USE_MOCKS) throw new ServiceError('Las empresas requieren cuentas en el servidor', 404);
    return http<Empresa>(`${base}/${id(empresaId)}`);
  },

  async crear(datos: EmpresaPayload): Promise<Empresa> {
    const e = await http<Empresa>(base, json('POST', datos));
    emitirCambio('empresas');
    return e;
  },

  async actualizar(empresaId: string, datos: EmpresaPayload): Promise<Empresa> {
    const e = await http<Empresa>(`${base}/${id(empresaId)}`, json('PATCH', datos));
    emitirCambio('empresas');
    return e;
  },

  async eliminar(empresaId: string): Promise<void> {
    await http(`${base}/${id(empresaId)}`, json('DELETE'));
    emitirCambio('empresas', 'memorias');
  },

  async invitar(empresaId: string, datos: InvitacionPayload): Promise<InvitacionEnviada & { usuarioRegistrado: boolean }> {
    const r = await http<InvitacionEnviada & { usuarioRegistrado: boolean }>(`${base}/${id(empresaId)}/invitaciones`, json('POST', datos));
    emitirCambio('empresas');
    return r;
  },

  async cancelarInvitacion(empresaId: string, invitacionId: string): Promise<void> {
    await http(`${base}/${id(empresaId)}/invitaciones/${id(invitacionId)}`, json('DELETE'));
    emitirCambio('empresas');
  },

  async cambiarRol(empresaId: string, usuarioId: string, rol: RolEmpresa): Promise<Empresa> {
    const e = await http<Empresa>(`${base}/${id(empresaId)}/miembros/${id(usuarioId)}`, json('PATCH', { rol }));
    emitirCambio('empresas');
    return e;
  },

  /** Quita a un miembro; con el propio id, sale de la empresa. */
  async quitarMiembro(empresaId: string, usuarioId: string): Promise<void> {
    await http(`${base}/${id(empresaId)}/miembros/${id(usuarioId)}`, json('DELETE'));
    emitirCambio('empresas', 'memorias');
  },

  async invitacionesRecibidas(): Promise<InvitacionRecibida[]> {
    if (USE_MOCKS) return [];
    return http<InvitacionRecibida[]>(`${base}/invitaciones`);
  },

  async responderInvitacion(invitacionId: string, aceptar: boolean): Promise<void> {
    await http(`${base}/invitaciones/${id(invitacionId)}/${aceptar ? 'aceptar' : 'rechazar'}`, json('POST'));
    emitirCambio('empresas', 'memorias');
  },
};
