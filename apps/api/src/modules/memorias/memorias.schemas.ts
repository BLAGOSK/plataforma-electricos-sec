import { MAX_MEMORIAS_IMPORTACION } from '@electricos/shared';
import { z } from 'zod';

/** Tamaño máximo de una memoria serializada (incluye figuras SVG). */
export const MAX_BYTES_MEMORIA = 1_500_000;

/**
 * Memoria de cálculo (MemoriaCalculo de @electricos/shared). Los bloques se guardan tal cual
 * (los genera y los lee el cliente); aquí se validan los campos que se usan para listar y filtrar.
 */
export const memoriaSchema = z
  .object({
    extension: z.string().trim().min(1).max(60).regex(/^[a-z0-9-]+$/, 'Extensión inválida'),
    herramienta: z.string().trim().min(1).max(120),
    titulo: z.string().trim().min(1, 'El cálculo debe tener un título').max(200),
    resumen: z.string().max(500),
    cumple: z.boolean().nullable(),
    normativa: z.array(z.string().max(120)).max(50),
    versionNormativa: z.string().trim().max(40).optional(),
    bloques: z.array(z.object({ tipo: z.enum(['datos', 'tabla', 'verificaciones', 'texto', 'figura']), titulo: z.string().max(300) }).passthrough()).max(200),
  })
  .passthrough()
  .refine((m) => JSON.stringify(m).length <= MAX_BYTES_MEMORIA, { message: 'El cálculo es demasiado grande para guardarse' });
export type MemoriaDto = z.infer<typeof memoriaSchema>;

const proyectoSchema = z.object({ id: z.string().trim().min(1).max(100), nombre: z.string().trim().max(200) });

export const crearMemoriaSchema = z.object({
  memoria: memoriaSchema,
  proyecto: proyectoSchema.optional(),
  /** Compartir con una empresa de la que el usuario es miembro */
  organizacionId: z.string().uuid().optional(),
});
export type CrearMemoriaDto = z.infer<typeof crearMemoriaSchema>;

/** Cálculos guardados en el navegador antes de existir la cuenta (memoriasStore v1). */
export const importarMemoriasSchema = z.object({
  items: z
    .array(
      z.object({
        idLocal: z.string().trim().min(1).max(100),
        fecha: z.string().datetime({ offset: true }),
        proyectoId: z.string().trim().max(100).optional(),
        proyectoNombre: z.string().trim().max(200).optional(),
        memoria: memoriaSchema,
      }),
    )
    .max(MAX_MEMORIAS_IMPORTACION, `Se pueden subir hasta ${MAX_MEMORIAS_IMPORTACION} cálculos por envío`),
});
export type ImportarMemoriasDto = z.infer<typeof importarMemoriasSchema>;

export const filtrosMemoriasSchema = z.object({
  extension: z.string().trim().max(60).optional(),
  proyecto: z.string().trim().max(100).optional(),
});
export type FiltrosMemoriasDto = z.infer<typeof filtrosMemoriasSchema>;

export const eliminarMemoriasSchema = z.object({ ids: z.array(z.string().uuid()).min(1).max(500) });

export const compartirMemoriasSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(500),
  /** null = dejar de compartir (solo el autor la ve) */
  organizacionId: z.string().uuid().nullable(),
});
export type CompartirMemoriasDto = z.infer<typeof compartirMemoriasSchema>;
