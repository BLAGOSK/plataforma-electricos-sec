import { errorRut } from '@electricos/shared';
import { z } from 'zod';
import { emailSchema } from '../auth/auth.schemas';

export const ROLES_ORGANIZACION = ['PROPIETARIO', 'ADMINISTRADOR', 'MIEMBRO'] as const;

const rutEmpresa = z
  .string()
  .trim()
  .max(20)
  .optional()
  .transform((v) => v || undefined)
  .superRefine((v, ctx) => {
    const e = v ? errorRut(v) : null;
    if (e) ctx.addIssue({ code: z.ZodIssueCode.custom, message: e });
  });

export const organizacionSchema = z.object({
  nombre: z.string({ required_error: 'Ingresa el nombre de la empresa' }).trim().min(2, 'Ingresa el nombre de la empresa').max(120),
  rut: rutEmpresa,
});
export type OrganizacionDto = z.infer<typeof organizacionSchema>;

export const invitacionSchema = z.object({
  email: emailSchema,
  rol: z.enum(['ADMINISTRADOR', 'MIEMBRO'], { errorMap: () => ({ message: 'Rol inválido' }) }).default('MIEMBRO'),
});
export type InvitacionDto = z.infer<typeof invitacionSchema>;

export const cambiarRolSchema = z.object({
  rol: z.enum(ROLES_ORGANIZACION, { errorMap: () => ({ message: 'Rol inválido' }) }),
});
