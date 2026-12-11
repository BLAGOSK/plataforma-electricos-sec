import type { MemoriaCalculo } from '@electricos/shared';
import type { ID, ISODate } from './common';

/** Cálculo guardado por el usuario desde una extensión. */
export interface MemoriaGuardada {
  id: ID;
  /** Fecha en que se calculó. */
  fecha: ISODate;
  /** Proyecto asociado (id de la plataforma). */
  proyectoId?: ID;
  proyectoNombre?: string;
  /** Edición de la normativa con que se calculó (solo cálculos guardados en el servidor). */
  versionNormativa?: string;
  /** Empresa con la que está compartido (solo con cuentas en el servidor). */
  organizacion?: { id: ID; nombre: string };
  autor?: { id: ID; nombre: string };
  /** false si es de otro miembro de la empresa (no se puede eliminar ni dejar de compartir). */
  propia?: boolean;
  memoria: MemoriaCalculo;
}
