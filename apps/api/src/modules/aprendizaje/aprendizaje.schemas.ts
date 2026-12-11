import { z } from 'zod';

const CATEGORIAS_NORMATIVA = ['PLIEGO_RIC', 'REGLAMENTO', 'NORMA', 'INSTRUCTIVO', 'GUIA'] as const;
const CATEGORIAS_VIDEO = ['TUTORIAL', 'NORMATIVA', 'WEBINAR', 'CASO_PRACTICO'] as const;

/** En multipart los arreglos llegan como JSON en un campo de texto. */
const arregloJson = <T extends z.ZodTypeAny>(item: T, max: number) =>
  z.preprocess((v) => {
    if (typeof v !== 'string') return v ?? [];
    try {
      return v.trim() ? JSON.parse(v) : [];
    } catch {
      return v;
    }
  }, z.array(item).max(max));

const booleano = z.preprocess((v) => (typeof v === 'string' ? v === 'true' : v), z.boolean());

export const filtrosSchema = z.object({
  q: z.string().trim().max(100).optional(),
  tipoTEId: z.string().uuid().optional(),
  categoria: z.string().trim().max(30).optional(),
});
export type FiltrosDto = z.infer<typeof filtrosSchema>;

export const documentoSchema = z.object({
  codigo: z.string().trim().min(2, 'Ingresa el código (ej. RIC N°04)').max(60),
  titulo: z.string().trim().min(3, 'Ingresa el título').max(250),
  descripcion: z.string().trim().max(3000).default(''),
  categoria: z.enum(CATEGORIAS_NORMATIVA),
  version: z.string().trim().min(1, 'Ingresa la versión').max(60),
  fecha: z.coerce.date({ invalid_type_error: 'Fecha inválida' }),
  tiposTE: arregloJson(z.string().uuid(), 30),
  referencial: booleano.default(true),
});
export type DocumentoDto = z.infer<typeof documentoSchema>;

export const videoSchema = z.object({
  titulo: z.string().trim().min(3, 'Ingresa el título').max(250),
  descripcion: z.string().trim().max(3000).default(''),
  categoria: z.enum(CATEGORIAS_VIDEO),
  duracionSeg: z.coerce.number().int().min(0).max(24 * 3600),
  /** URL de inserción de YouTube/Vimeo (opcional) */
  embedUrl: z.preprocess(
    (v) => (v === '' || v === 'null' ? null : v),
    z
      .string()
      .url('Enlace de video inválido')
      .refine((u) => /^https:\/\/(www\.youtube-nocookie\.com|www\.youtube\.com|player\.vimeo\.com)\//.test(u), 'Solo se admiten videos de YouTube o Vimeo')
      .nullable()
      .optional(),
  ),
  autor: z.string().trim().max(150).default(''),
  fechaPublicacion: z.coerce.date({ invalid_type_error: 'Fecha inválida' }),
  tiposTE: arregloJson(z.string().uuid(), 30),
  /** Ids de materiales a quitar (al editar) */
  quitar: arregloJson(z.string().uuid(), 50).default([]),
});
export type VideoDto = z.infer<typeof videoSchema>;
