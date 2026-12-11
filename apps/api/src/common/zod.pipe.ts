import { BadRequestException, type PipeTransform } from '@nestjs/common';
import type { ZodTypeAny, z } from 'zod';

/** Valida el cuerpo o la consulta con un esquema zod y devuelve mensajes en español para el usuario. */
export class ZodPipe<T extends ZodTypeAny> implements PipeTransform<unknown, z.infer<T>> {
  constructor(private readonly schema: T) {}

  transform(valor: unknown): z.infer<T> {
    const r = this.schema.safeParse(valor);
    if (r.success) return r.data;
    const primero = r.error.issues[0];
    throw new BadRequestException({
      message: primero?.message ?? 'Datos inválidos',
      errores: r.error.issues.map((i) => ({ campo: i.path.join('.'), mensaje: i.message })),
    });
  }
}
