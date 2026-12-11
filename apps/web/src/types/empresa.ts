import type { ID, ISODate } from './common';

/** Rol dentro de una empresa (los valores coinciden con RolOrganizacion de la API). */
export type RolEmpresa = 'PROPIETARIO' | 'ADMINISTRADOR' | 'MIEMBRO';

export interface EmpresaResumen {
  id: ID;
  nombre: string;
  rut: string | null;
  /** Mi rol en la empresa */
  rol: RolEmpresa;
  miembros: number;
  calculos: number;
  desde: ISODate;
}

export interface MiembroEmpresa {
  usuarioId: ID;
  nombre: string;
  email: string;
  rut: string;
  licenciaClase: string | null;
  rol: RolEmpresa;
  desde: ISODate;
}

export interface InvitacionEnviada {
  id: ID;
  email: string;
  rol: RolEmpresa;
  expiraEn: ISODate;
  invitadoPor: string | null;
}

export interface Empresa {
  id: ID;
  nombre: string;
  rut: string | null;
  rol: RolEmpresa;
  calculos: number;
  createdAt: ISODate;
  miembros: MiembroEmpresa[];
  /** Solo visibles para propietarios y administradores */
  invitaciones: InvitacionEnviada[];
}

export interface InvitacionRecibida {
  id: ID;
  organizacion: { id: ID; nombre: string };
  rol: RolEmpresa;
  invitadoPor: string | null;
  expiraEn: ISODate;
}

export interface EmpresaPayload {
  nombre: string;
  rut?: string;
}

export interface InvitacionPayload {
  email: string;
  rol: Exclude<RolEmpresa, 'PROPIETARIO'>;
}
