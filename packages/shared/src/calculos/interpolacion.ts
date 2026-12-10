/**
 * Utilidades de interpolación para tablas normativas.
 * Fuera del rango tabulado se toma el valor del extremo (sin extrapolar).
 */

/** Interpolación lineal en una curva tabulada (xs ordenado de menor a mayor). */
export function interpolarLineal(xs: readonly number[], ys: readonly number[], x: number): number {
  if (xs.length === 0 || xs.length !== ys.length) throw new Error('Tabla de interpolación inválida');
  if (x <= xs[0]!) return ys[0]!;
  if (x >= xs[xs.length - 1]!) return ys[ys.length - 1]!;
  for (let i = 0; i < xs.length - 1; i++) {
    const x0 = xs[i]!;
    const x1 = xs[i + 1]!;
    if (x >= x0 && x <= x1) {
      const t = (x - x0) / (x1 - x0);
      return ys[i]! + t * (ys[i + 1]! - ys[i]!);
    }
  }
  return ys[0]!;
}

/** Interpolación lineal en una tabla clave → valor (`{ 30: 1.0, 35: 0.94 }`). */
export function interpolarTabla(tabla: Readonly<Record<number, number>>, x: number): number {
  const xs = Object.keys(tabla)
    .map(Number)
    .sort((a, b) => a - b);
  return interpolarLineal(
    xs,
    xs.map((k) => tabla[k]!),
    x,
  );
}

/** Tabla de doble entrada: filas `r`, columnas `c`, valores `m[fila][columna]`. */
export interface TablaDoble {
  r: readonly number[];
  c: readonly number[];
  m: readonly (readonly number[])[];
}

/** Interpolación bilineal en una tabla de doble entrada. */
export function interpolarBilineal(tabla: TablaDoble, fila: number, columna: number): number {
  const valoresFila = tabla.m.map((fil) => interpolarLineal(tabla.c, fil, columna));
  return interpolarLineal(tabla.r, valoresFila, fila);
}

/** Error de datos de entrada de un cálculo (mensaje en español, apto para el usuario). */
export class ErrorCalculo extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorCalculo';
  }
}
