import { errorRut } from '@electricos/shared';
import { z } from 'zod';
import { CATEGORIAS_DOCUMENTO } from '../catalogo/tipos-te.schemas';

const opcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => v || null);

const rutOpcional = opcional(20).superRefine((v, ctx) => {
  const e = v ? errorRut(v) : null;
  if (e) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `RUT del cliente: ${e}` });
});

export const proyectoSchema = z.object({
  nombre: z.string().trim().min(3, 'El nombre del proyecto es muy corto').max(150),
  descripcion: opcional(2000),
  cliente: z.object({
    nombre: z.string().trim().min(2, 'Ingresa el nombre del cliente').max(150),
    rut: rutOpcional,
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(254)
      .optional()
      .nullable()
      .transform((v) => v || null)
      .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v), 'Correo del cliente inválido'),
    telefono: opcional(30),
  }),
  direccion: z.string().trim().min(3, 'Ingresa la dirección').max(250),
  comuna: z.string().trim().min(2, 'Ingresa la comuna').max(80),
  region: z.string().trim().min(2, 'Ingresa la región').max(80),
  potenciaKw: z.coerce.number({ invalid_type_error: 'Potencia inválida' }).positive('La potencia debe ser mayor a 0').max(1_000_000),
  tipoTEId: z.string().uuid('Selecciona el tipo de declaración'),
});
export type ProyectoDto = z.infer<typeof proyectoSchema>;

export const ESTADOS_PROYECTO = ['BORRADOR', 'EN_DESARROLLO', 'LISTO_PARA_DECLARAR', 'DECLARADO'] as const;

export const estadoSchema = z
  .object({
    estado: z.enum(ESTADOS_PROYECTO),
    folioSec: z.string().trim().max(60).optional(),
    fechaDeclaracion: z.string().date('Fecha de declaración inválida').or(z.string().datetime()).optional(),
  })
  .refine((d) => d.estado !== 'DECLARADO' || !!d.folioSec, { message: 'Ingresa el folio de la declaración SEC', path: ['folioSec'] });
export type EstadoDto = z.infer<typeof estadoSchema>;

export const filtrosProyectosSchema = z.object({
  q: z.string().trim().max(100).optional(),
  estado: z.enum(ESTADOS_PROYECTO).optional(),
  tipoTEId: z.string().uuid().optional(),
  /** mios = creados por mí · empresa = de otras personas, compartidos con mis empresas */
  ambito: z.enum(['todos', 'mios', 'empresa']).default('todos'),
});
export type FiltrosProyectosDto = z.infer<typeof filtrosProyectosSchema>;

/** Campos de texto del multipart de un documento nuevo (el archivo llega aparte). */
export const nuevoDocumentoSchema = z.object({
  nombre: z.string().trim().min(2, 'Ingresa el nombre del documento').max(200),
  categoria: z.enum(CATEGORIAS_DOCUMENTO),
  documentoRequeridoId: z
    .string()
    .uuid()
    .optional()
    .or(z.literal('').transform(() => undefined)),
  esquemaRevision: z.enum(['LETRAS', 'NUMEROS']),
  codigo: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase()),
  comentario: z.string().trim().max(1000).default(''),
});
export type NuevoDocumentoDto = z.infer<typeof nuevoDocumentoSchema>;

export const nuevaRevisionSchema = z.object({
  codigo: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase()),
  comentario: z.string().trim().min(1, 'Describe los cambios de esta revisión').max(1000),
});
export type NuevaRevisionDto = z.infer<typeof nuevaRevisionSchema>;

export function revisionValida(esquema: 'LETRAS' | 'NUMEROS', codigo: string): boolean {
  return esquema === 'LETRAS' ? /^[A-Z]{1,2}$/.test(codigo) : /^\d{1,3}$/.test(codigo);
}

export const compartirSchema = z.object({ organizacionId: z.string().uuid('Empresa inválida').nullable() });
export type CompartirDto = z.infer<typeof compartirSchema>;
