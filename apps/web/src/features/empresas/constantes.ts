import type { BadgeColor } from '@/components/ui';
import type { RolEmpresa } from '@/types/empresa';

export const ROL_EMPRESA: Record<RolEmpresa, { etiqueta: string; color: BadgeColor; descripcion: string }> = {
  PROPIETARIO: { etiqueta: 'Propietario', color: 'purple', descripcion: 'Control total, incluido eliminar la empresa y nombrar otros propietarios.' },
  ADMINISTRADOR: { etiqueta: 'Administrador', color: 'brand', descripcion: 'Edita la empresa, invita y gestiona a los miembros.' },
  MIEMBRO: { etiqueta: 'Miembro', color: 'gray', descripcion: 'Ve la empresa y los cálculos compartidos con ella.' },
};

const NIVEL: Record<RolEmpresa, number> = { PROPIETARIO: 3, ADMINISTRADOR: 2, MIEMBRO: 1 };

/** Puede editar la empresa e invitar. */
export const gestiona = (rol: RolEmpresa) => NIVEL[rol] >= NIVEL.ADMINISTRADOR;

/** Puede cambiar el rol o quitar a un miembro con rol `objetivo` (mismas reglas que la API). */
export const puedeGestionar = (mio: RolEmpresa, objetivo: RolEmpresa) => mio === 'PROPIETARIO' || (gestiona(mio) && NIVEL[objetivo] < NIVEL[mio]);

/** Roles que puede asignar quien tiene el rol `mio`. */
export const rolesAsignables = (mio: RolEmpresa): RolEmpresa[] => (mio === 'PROPIETARIO' ? ['PROPIETARIO', 'ADMINISTRADOR', 'MIEMBRO'] : ['MIEMBRO']);
