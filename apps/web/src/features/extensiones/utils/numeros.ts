import { formatNumero } from '@/utils/format';

/** Convierte un texto ingresado por el usuario (acepta coma decimal) en número; NaN si está vacío o es inválido. */
export function parseNumero(texto: string): number {
  const limpio = texto.trim().replace(/\s/g, '').replace(',', '.');
  return limpio === '' ? NaN : Number(limpio);
}

/** Formatea un número o devuelve «—» si no es finito. */
export function fmt(n: number | null | undefined, decimales = 1): string {
  return n === null || n === undefined || !Number.isFinite(n) ? '—' : formatNumero(n, decimales);
}

/** Sección en mm² con coma decimal («2,5»), o «> 300» si no hay sección que cumpla. */
export function fmtSeccion(s: number | null): string {
  return s === null ? '> 300' : formatNumero(s, s % 1 === 0 ? 0 : 1);
}
