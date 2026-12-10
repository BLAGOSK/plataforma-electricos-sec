/**
 * Tablas normativas del dimensionamiento de conductores de cobre aislados.
 *
 * Fuente: Pliego Técnico Normativo RIC N°04 «Conductores, materiales y sistemas de
 * canalización» (SEC), tablas Nº4.4, Nº4.6 y Nº4.7. Los valores se transcribieron
 * tal cual desde el documento oficial; cualquier cambio debe hacerse contra él.
 * Las capacidades corresponden a hasta tres conductores con carga (ver notas de la tabla Nº4.4).
 */
import type { Aislacion, MetodoInstalacion } from './conductores';

export interface SeccionNormalizada {
  /** Sección nominal (mm²). */
  mm2: number;
  /** Calibre AWG o kcmil equivalente, o null si es una sección milimétrica. */
  awg: string | null;
}

/** Secciones de la tabla Nº4.4 (milimétricas y AWG/kcmil, en orden creciente). */
export const SECCIONES_RIC: readonly SeccionNormalizada[] = [
  { mm2: 1.5, awg: null },
  { mm2: 2.08, awg: '14' },
  { mm2: 2.5, awg: null },
  { mm2: 3.31, awg: '12' },
  { mm2: 4, awg: null },
  { mm2: 5.26, awg: '10' },
  { mm2: 6, awg: null },
  { mm2: 8.37, awg: '8' },
  { mm2: 10, awg: null },
  { mm2: 13.3, awg: '6' },
  { mm2: 16, awg: null },
  { mm2: 21.1, awg: '4' },
  { mm2: 25, awg: null },
  { mm2: 26.7, awg: '3' },
  { mm2: 33.6, awg: '2' },
  { mm2: 35, awg: null },
  { mm2: 42.4, awg: '1' },
  { mm2: 50, awg: null },
  { mm2: 53.5, awg: '1/0' },
  { mm2: 67.4, awg: '2/0' },
  { mm2: 70, awg: null },
  { mm2: 85, awg: '3/0' },
  { mm2: 95, awg: null },
  { mm2: 107.2, awg: '4/0' },
  { mm2: 120, awg: null },
  { mm2: 126.7, awg: '250' },
  { mm2: 150, awg: null },
  { mm2: 152, awg: '300' },
  { mm2: 177.3, awg: '350' },
  { mm2: 185, awg: null },
  { mm2: 202.7, awg: '400' },
  { mm2: 240, awg: null },
  { mm2: 253.3, awg: '500' },
  { mm2: 300, awg: null },
];

/** Temperatura de servicio de la aislación (°C). */
export type ClaseTemperatura = 70 | 90;

/**
 * Tabla Nº4.4: capacidad de transporte de corriente It (A) por método de instalación,
 * en el orden de SECCIONES_RIC. null = sin valor en la tabla («-»).
 * Base: 30 °C ambiente (métodos A1–B2, E, F) o 20 °C de suelo (D1, D2).
 */
export const AMPACIDAD_RIC: Record<ClaseTemperatura, Partial<Record<MetodoInstalacion, readonly (number | null)[]>>> = {
  // Temperatura de servicio 70 °C: H07V, H07Z1, THWN, NYIFY, acometida
  70: {
    A1: [14, 16, 18, 21, 24, 28, 31, 38, 42, 50, 56, 66, 73, 76, 87, 89, 100, 108, 116, 133, 136, 153, 164, 176, 188, 195, 216, 217, 239, 245, 259, 286, 296, 328],
    B1: [16, 19, 21, 25, 28, 34, 36, 45, 50, 60, 68, 80, 89, 93, 108, 110, 125, 134, 144, 167, 171, 193, 207, 223, 239, 248, 262, 264, 289, 296, 315, 346, 356, 394],
    E: [19, 22, 24, 30, 31, 38, 43, 53, 60, 71, 80, 91, 101, 106, 122, 126, 142, 153, 165, 191, 196, 222, 238, 257, 276, 286, 319, 321, 355, 364, 386, 430, 446, 497],
  },
  // Temperatura de servicio 90 °C: THHN, RV, RV-K, RZ1, RZ1-K
  90: {
    A1: [17, 21, 23, 28, 31, 37, 40, 49, 54, 65, 73, 86, 95, 99, 114, 117, 132, 141, 152, 175, 179, 201, 216, 232, 249, 257, 285, 287, 316, 324, 342, 380, 392, 435],
    A2: [17, 20, 22, 26, 30, 35, 38, 46, 51, 61, 68, 80, 89, 92, 106, 109, 122, 130, 140, 161, 164, 185, 197, 212, 227, 234, 259, 261, 287, 295, 312, 346, 357, 396],
    B1: [18, 24, 24, 31, 37, 39, 48, 59, 66, 79, 88, 105, 117, 122, 141, 144, 163, 175, 188, 217, 222, 251, 269, 290, 312, 322, 342, 344, 374, 384, 405, 450, 464, 514],
    B2: [19, 24, 24, 31, 35, 38, 44, 54, 60, 72, 80, 95, 105, 109, 125, 128, 144, 154, 165, 190, 194, 218, 233, 251, 268, 277, 300, 302, 331, 340, 358, 398, 410, 455],
    D1: [19, 30, 33, 38, 42, 48, 52, 63, 68, 80, 89, 103, 113, 117, 132, 136, 150, 159, 170, 192, 197, 218, 232, 248, 263, 270, 296, 299, 325, 332, 349, 382, 393, 431],
    D2: [23, 31, 38, 39, 59, 69, 74, 89, 98, 114, 126, 147, 161, 167, 189, 194, 216, 230, 245, 278, 282, 315, 339, 362, 386, 396, 431, 437, 474, 486, 510, 563, 576, 629],
    E: [19, 28, 32, 38, 42, 50, 54, 67, 75, 89, 100, 114, 127, 133, 154, 158, 178, 192, 207, 240, 246, 278, 298, 322, 346, 358, 399, 402, 444, 456, 483, 538, 557, 621],
    F: [null, null, null, null, 42, 50, 55, 68, 77, 93, 105, 126, 141, 147, 172, 176, 200, 216, 234, 273, 279, 318, 342, 371, 400, 415, 464, 468, 518, 533, 567, 634, 657, 736],
  },
};

/** Temperatura de servicio de cada tipo de aislación. */
export const CLASE_TEMPERATURA: Record<Aislacion, ClaseTemperatura> = {
  T70: 70,
  T90_TERMOPLASTICO: 90,
  T90_TERMOESTABLE: 90,
};

/** Tipos de cable de cada aislación (según tabla Nº4.4). */
export const CABLES_AISLACION: Record<Aislacion, string> = {
  T70: 'H07V, H07Z1, THWN, NYIFY',
  T90_TERMOPLASTICO: 'THHN',
  T90_TERMOESTABLE: 'RV, RV-K, RZ1, RZ1-K',
};

/** Métodos de instalación disponibles en la tabla Nº4.4 para cada aislación. */
export function metodosDisponibles(aislacion: Aislacion): MetodoInstalacion[] {
  return Object.keys(AMPACIDAD_RIC[CLASE_TEMPERATURA[aislacion]]) as MetodoInstalacion[];
}

/** Métodos enterrados (temperatura de referencia del suelo 20 °C). */
export const METODOS_ENTERRADOS: readonly MetodoInstalacion[] = ['D1', 'D2'];

/**
 * Tabla Nº4.7: factor ft por temperatura ambiente (o del suelo en D1 y D2).
 * Filas: [temperatura máxima del tramo (°C), ft 70 °C (A1, B1, E), ft 90 °C (A1, A2, B1, B2, E), ft 90 °C (D1, D2)].
 */
export const FACTOR_TEMPERATURA_RIC: readonly (readonly [number, number, number, number])[] = [
  [10, 1.22, 1.15, 1.07],
  [15, 1.17, 1.12, 1.04],
  [20, 1.12, 1.08, 1.0],
  [25, 1.06, 1.04, 0.96],
  [30, 1.0, 1.0, 0.93],
  [35, 0.94, 0.96, 0.89],
  [40, 0.87, 0.91, 0.85],
  [45, 0.79, 0.87, 0.8],
  [50, 0.71, 0.82, 0.76],
  [55, 0.61, 0.76, 0.71],
  [60, 0.5, 0.71, 0.65],
];

/** Tabla Nº4.6: factor fn por cantidad de conductores activos en un mismo ducto. Filas: [cantidad máxima, fn]. */
export const FACTOR_CANTIDAD_RIC: readonly (readonly [number, number])[] = [
  [3, 1],
  [6, 0.8],
  [24, 0.7],
  [42, 0.6],
  [Infinity, 0.5],
];

/** Constante k (A·√s/mm²) para la verificación térmica por cortocircuito, IEC 60364-4-43 §434.5.2 (Tabla 43A, ≤ 300 mm²). */
export const K_CORTOCIRCUITO: Record<Aislacion, number> = {
  T70: 115,
  T90_TERMOPLASTICO: 100,
  T90_TERMOESTABLE: 143,
};

/** Resistividad del cobre (Ω·mm²/m) a la temperatura de servicio: ρ20 = 1/56, α = 0,00393 1/K. */
export const RESISTIVIDAD_COBRE: Record<ClaseTemperatura, number> = {
  70: (1 / 56) * (1 + 0.00393 * 50),
  90: (1 / 56) * (1 + 0.00393 * 70),
};

/** Descripción de los métodos de instalación (notas de la tabla Nº4.4). */
export const DESCRIPCION_METODO: Record<MetodoInstalacion, string> = {
  A1: 'Hasta tres conductores monopolares con carga, en ductos embutidos en paredes.',
  A2: 'Cables multiconductores (3 conductores con carga) en ductos embutidos en paredes.',
  B1: 'Hasta tres conductores monopolares en ductos o bandejas adosadas a paredes.',
  B2: 'Cables multiconductores (3 conductores con carga) en ductos o bandejas adosadas a paredes.',
  D1: 'Cables mono o multiconductores (3 conductores con carga) en ductos enterrados (0,7 m; 1 K·m/W).',
  D2: 'Cables con cubierta, mono o multiconductores (3 conductores con carga), directamente enterrados (0,7 m; 1 K·m/W).',
  E: 'Cables multiconductores (3 conductores con carga) al aire libre, en escalerillas, canastillos o bandejas perforadas.',
  F: 'Cables monoconductores (3 con carga) en contacto y disposición plana, al aire libre, en escalerillas, canastillos o bandejas perforadas.',
};

/** Reactancia inductiva aproximada (Ω/km) según sección. */
export function reactanciaOhmKm(seccion: number): number {
  return seccion <= 10 ? 0.1 : seccion <= 50 ? 0.09 : seccion <= 150 ? 0.08 : 0.07;
}

/** Corrientes asignadas normalizadas de interruptores automáticos (A), IEC 60898-1 / IEC 60947-2. */
export const CORRIENTES_PROTECCION = [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 320, 400, 500, 630, 800] as const;
