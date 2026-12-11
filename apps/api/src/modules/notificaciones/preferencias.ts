import { z } from 'zod';

export const preferenciasSchema = z.object({
  emailProyectos: z.boolean(),
  emailAsesorias: z.boolean(),
  emailExtensiones: z.boolean(),
  emailNovedades: z.boolean(),
  appMensajes: z.boolean(),
  appRecordatorios: z.boolean(),
});
export type Preferencias = z.infer<typeof preferenciasSchema>;

export const PREFERENCIAS_DEFECTO: Preferencias = {
  emailProyectos: true,
  emailAsesorias: true,
  emailExtensiones: true,
  emailNovedades: false,
  appMensajes: true,
  appRecordatorios: true,
};

export function leerPreferencias(guardadas: unknown): Preferencias {
  return { ...PREFERENCIAS_DEFECTO, ...((guardadas as Partial<Preferencias> | null) ?? {}) };
}
