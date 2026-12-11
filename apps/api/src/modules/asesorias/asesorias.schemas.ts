import { z } from 'zod';
import { horarioValido } from './agenda';

const MODALIDADES = ['VIDEOLLAMADA', 'PRESENCIAL'] as const;
const lista = (max: number, largo: number) => z.array(z.string().trim().min(1).max(largo)).max(max);

export const filtrosAsesoresSchema = z.object({
  q: z.string().trim().max(100).optional(),
  especialidad: z.string().trim().max(80).optional(),
  tipoTEId: z.string().uuid().optional(),
  modalidad: z.enum(MODALIDADES).optional(),
  soloDisponibles: z.enum(['true', 'false']).optional().transform((v) => v === 'true'),
  orden: z.enum(['calificacion', 'experiencia', 'tarifa']).default('calificacion'),
});
export type FiltrosAsesoresDto = z.infer<typeof filtrosAsesoresSchema>;

const bloqueSchema = z
  .object({
    diaSemana: z.number().int().min(0).max(6),
    inicio: z.string(),
    fin: z.string(),
  })
  .refine(horarioValido, 'Horario inválido: usa HH:mm y una hora de término posterior a la de inicio');

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const fechaValida = (v: string) => FECHA.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);

export const bloqueoSchema = z
  .object({
    desde: z.string().refine(fechaValida, 'Fecha inválida (AAAA-MM-DD)'),
    hasta: z.string().refine(fechaValida, 'Fecha inválida (AAAA-MM-DD)'),
    motivo: z.string().trim().max(120).optional().transform((v) => v || undefined),
  })
  .refine((b) => b.desde <= b.hasta, 'La fecha de término del bloqueo debe ser igual o posterior a la de inicio');

export const asesorSchema = z.object({
  nombre: z.string().trim().min(3, 'Ingresa el nombre').max(150),
  titulo: z.string().trim().min(3, 'Ingresa el título profesional').max(150),
  email: z.string().trim().toLowerCase().max(254).regex(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, 'Correo inválido'),
  bio: z.string().trim().max(3000).default(''),
  especialidades: lista(20, 80),
  tiposTE: z.array(z.string().uuid()).max(20),
  aniosExperiencia: z.coerce.number().int().min(0).max(70),
  region: z.string().trim().min(2).max(80),
  comuna: z.string().trim().min(2).max(80),
  modalidades: z.array(z.enum(MODALIDADES)).min(1, 'Selecciona al menos una modalidad').max(2),
  tarifaHora: z.coerce.number().int().min(0).max(10_000_000),
  horario: z.array(bloqueSchema).max(50),
  /** Opcional: si no se envía, se conservan los bloqueos actuales */
  bloqueos: z.array(bloqueoSchema).max(50).optional(),
  activo: z.boolean().default(true),
});
export type AsesorDto = z.infer<typeof asesorSchema>;

/** Lo que el asesor edita de su propio perfil (nombre, correo y estado los gestiona el administrador). */
export const miPerfilAsesorSchema = asesorSchema
  .pick({ titulo: true, bio: true, especialidades: true, tiposTE: true, aniosExperiencia: true, region: true, comuna: true, modalidades: true, tarifaHora: true, horario: true })
  .extend({ bloqueos: z.array(bloqueoSchema).max(50) });
export type MiPerfilAsesorDto = z.infer<typeof miPerfilAsesorSchema>;

const proyectoOpcional = z
  .string()
  .uuid()
  .optional()
  .nullable()
  .transform((v) => v || null);

/** Llega como multipart (los adjuntos van en el campo `adjuntos`). */
export const solicitudSchema = z.object({
  asesorId: z.string().uuid(),
  proyectoId: z.preprocess((v) => (v === '' ? null : v), proyectoOpcional),
  asunto: z.string().trim().min(3, 'Describe brevemente el asunto').max(200),
  descripcion: z.string().trim().min(10, 'Cuéntale al asesor un poco más sobre tu consulta').max(5000),
  modalidadPreferida: z.enum(MODALIDADES),
});
export type SolicitudDto = z.infer<typeof solicitudSchema>;

export const reunionSchema = z
  .object({
    asesorId: z.string().uuid(),
    proyectoId: proyectoOpcional,
    tema: z.string().trim().min(3, 'Indica el tema de la reunión').max(200),
    fechaInicio: z.string().datetime({ offset: true, message: 'Fecha inválida' }),
    modalidad: z.enum(MODALIDADES),
    direccion: z
      .string()
      .trim()
      .max(250)
      .optional()
      .nullable()
      .transform((v) => v || null),
  })
  .refine((r) => r.modalidad !== 'PRESENCIAL' || !!r.direccion, { message: 'Indica la dirección de la reunión presencial', path: ['direccion'] });
export type ReunionDto = z.infer<typeof reunionSchema>;

export const resenaSchema = z.object({
  calificacion: z.number().int('Selecciona entre 1 y 5 estrellas').min(1, 'Selecciona entre 1 y 5 estrellas').max(5, 'Selecciona entre 1 y 5 estrellas'),
  comentario: z.string().trim().max(2000).default(''),
  aspectos: lista(10, 60).default([]),
});
export type ResenaDto = z.infer<typeof resenaSchema>;

export const respuestaSolicitudSchema = z.object({
  mensaje: z.string().trim().max(2000).optional(),
});
export type RespuestaSolicitudDto = z.infer<typeof respuestaSolicitudSchema>;

export const iniciarConversacionSchema = z.object({
  asesorId: z.string().uuid(),
  asunto: z.string().trim().min(1).max(200),
  proyectoId: proyectoOpcional,
});
export type IniciarConversacionDto = z.infer<typeof iniciarConversacionSchema>;

export const mensajeSchema = z.object({
  texto: z.string().trim().max(5000).default(''),
});
export type MensajeDto = z.infer<typeof mensajeSchema>;
