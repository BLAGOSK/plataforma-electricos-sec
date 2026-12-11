import { errorRut, passwordAceptable } from '@electricos/shared';
import { z } from 'zod';

const texto = (max: number, mensaje: string) => z.string({ required_error: mensaje }).trim().min(1, mensaje).max(max);

export const passwordSchema = z
  .string({ required_error: 'Ingresa una contraseña' })
  .max(128, 'La contraseña es demasiado larga')
  .refine(passwordAceptable, 'La contraseña debe tener 8+ caracteres con mayúsculas, minúsculas, números y símbolos');

export const rutSchema = z
  .string({ required_error: 'Ingresa tu RUT' })
  .trim()
  .superRefine((v, ctx) => {
    const e = errorRut(v);
    if (e) ctx.addIssue({ code: z.ZodIssueCode.custom, message: e });
  });

export const emailSchema = z.string({ required_error: 'Ingresa tu correo' }).trim().toLowerCase().email('Correo electrónico inválido').max(254);

/** Campos de texto del formulario multipart de registro (el certificado llega como archivo). */
export const registroSchema = z
  .object({
    nombre: texto(120, 'Ingresa tu nombre completo'),
    rut: rutSchema,
    email: emailSchema,
    /** Opcional solo al registrarse con Google/Microsoft (`oauth`) */
    password: z.preprocess((v) => (v === '' ? undefined : v), passwordSchema.optional()),
    licenciaNumero: texto(40, 'Ingresa tu número de licencia SEC'),
    licenciaClase: z.enum(['A', 'B', 'C', 'D'], { errorMap: () => ({ message: 'Clase de licencia inválida' }) }),
    consentimiento: z.literal('true', { errorMap: () => ({ message: 'Debes aceptar el tratamiento de tus datos personales' }) }),
    /** Token de registro con cuenta externa (GET /auth/oauth/:proveedor/callback) */
    oauth: z.preprocess((v) => (v === '' ? undefined : v), z.string().max(4000).optional()),
  })
  .refine((d) => d.password || d.oauth, { message: 'Ingresa una contraseña', path: ['password'] });
export type RegistroDto = z.infer<typeof registroSchema>;

export const loginSchema = z.object({
  identificador: texto(254, 'Ingresa tu RUT o correo'),
  password: z.string().min(1, 'Ingresa tu contraseña').max(128),
});
export type LoginDto = z.infer<typeof loginSchema>;

const tokenSchema = z.string({ required_error: 'El enlace no es válido' }).trim().min(20, 'El enlace no es válido').max(200, 'El enlace no es válido');

export const recuperarSchema = z.object({ email: emailSchema });
export const restablecerSchema = z.object({ token: tokenSchema, password: passwordSchema });
export const verificarCorreoSchema = z.object({ token: tokenSchema });
