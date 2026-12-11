import { z } from 'zod';

export const CATEGORIAS_DOCUMENTO = ['PLANO', 'MEMORIA_CALCULO', 'FOTOGRAFIA', 'TABLA', 'CERTIFICADO', 'OTRO'] as const;

const texto = (max: number, msg: string) => z.string().trim().min(1, msg).max(max);

export const tipoTESchema = z.object({
  codigo: z
    .string()
    .trim()
    .min(1, 'Ingresa el código')
    .max(10)
    .transform((v) => v.toUpperCase()),
  nombre: texto(150, 'Ingresa el nombre'),
  descripcion: z.string().trim().max(2000).default(''),
  activo: z.boolean().default(true),
  referencial: z.boolean().default(true),
  documentosRequeridos: z
    .array(
      z.object({
        id: z.string().max(100).optional(),
        nombre: texto(200, 'Cada documento requerido debe tener nombre'),
        categoria: z.enum(CATEGORIAS_DOCUMENTO),
        obligatorio: z.boolean().default(true),
        descripcion: z.string().trim().max(500).optional(),
      }),
    )
    .max(50),
  guia: z.array(z.object({ titulo: texto(200, 'Cada paso de la guía debe tener título'), descripcion: z.string().trim().max(2000).default('') })).max(30),
  requisitos: z.array(z.object({ id: z.string().max(100).optional(), texto: texto(300, 'Cada requisito debe tener texto') })).max(50),
});
export type TipoTEDto = z.infer<typeof tipoTESchema>;
