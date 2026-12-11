/**
 * Tablas y curvas de IEC TR 60890:2022 (calentamiento del aire interior de tableros BT).
 *
 * Origen: calculadora «ABSolute Conductor» v1.0.3. Los factores k y c son lecturas
 * tabuladas de las curvas de las Fig. 3 a 8 (la Ed. 2022 entrega además ecuaciones
 * en las Tablas 6 a 11, por lo que puede haber diferencias menores de lectura).
 */
import type { TablaDoble } from './interpolacion';
import type { MaterialEnvolvente, TipoMontaje } from './disipacionTermica';

export interface Montaje {
  nombre: string;
  descripcion: string;
  /** Factor de superficie b por cara (Tabla 3). */
  b: { techo: number; frente: number; fondo: number; izquierda: number; derecha: number };
  /** Curva de la Fig. 4 aplicable. */
  curva: 1 | 2 | 3 | 4 | 5;
}

/** Tipos de montaje: factores b (Tabla 3) y curva de la Fig. 4. */
export const MONTAJES: Record<TipoMontaje, Montaje> = {
  1: { nombre: 'Individual, libre por todos sus lados', descripcion: 'Techo expuesto (b=1,4) · frente, fondo y laterales expuestos (b=0,9). Curva 1 de Fig. 4.', b: { techo: 1.4, frente: 0.9, fondo: 0.9, izquierda: 0.9, derecha: 0.9 }, curva: 1 },
  2: { nombre: 'Individual, adosado a muro', descripcion: 'Techo expuesto (1,4) · frente y laterales expuestos (0,9) · fondo contra muro (0,5). Curva 3.', b: { techo: 1.4, frente: 0.9, fondo: 0.5, izquierda: 0.9, derecha: 0.9 }, curva: 3 },
  3: { nombre: 'Primer/último de fila, libre', descripcion: 'Techo expuesto (1,4) · frente, fondo y un lateral expuestos (0,9) · un lateral contiguo a otro tablero (0,5). Curva 2.', b: { techo: 1.4, frente: 0.9, fondo: 0.9, izquierda: 0.9, derecha: 0.5 }, curva: 2 },
  4: { nombre: 'Primer/último de fila, adosado a muro', descripcion: 'Techo expuesto (1,4) · frente y un lateral expuestos (0,9) · fondo contra muro y un lateral contiguo (0,5). Curva 4.', b: { techo: 1.4, frente: 0.9, fondo: 0.5, izquierda: 0.9, derecha: 0.5 }, curva: 4 },
  5: { nombre: 'Central de fila, libre', descripcion: 'Techo expuesto (1,4) · frente y fondo expuestos (0,9) · ambos laterales contiguos (0,5). Curva 3.', b: { techo: 1.4, frente: 0.9, fondo: 0.9, izquierda: 0.5, derecha: 0.5 }, curva: 3 },
  6: { nombre: 'Central de fila, adosado a muro', descripcion: 'Techo expuesto (1,4) · frente expuesto (0,9) · fondo y laterales cubiertos (0,5). Curva 5.', b: { techo: 1.4, frente: 0.9, fondo: 0.5, izquierda: 0.5, derecha: 0.5 }, curva: 5 },
  7: { nombre: 'Central de fila, adosado a muro y techo cubierto', descripcion: 'Techo cubierto (0,7) · frente expuesto (0,9) · fondo y laterales cubiertos (0,5). Curva 4.', b: { techo: 0.7, frente: 0.9, fondo: 0.5, izquierda: 0.5, derecha: 0.5 }, curva: 4 },
};

/** Coeficiente de transmisión térmica de la envolvente k (W/m²K), valores típicos de fabricantes. */
export const MATERIALES_ENVOLVENTE: Record<MaterialEnvolvente, { nombre: string; k: number }> = {
  acero: { nombre: 'Acero pintado', k: 5.5 },
  inox: { nombre: 'Acero inoxidable', k: 3.7 },
  aluminio: { nombre: 'Aluminio', k: 12 },
  aluminio_doble: { nombre: 'Aluminio doble pared', k: 4.5 },
  poliester: { nombre: 'Poliéster / PRFV', k: 3.5 },
  policarbonato: { nombre: 'Policarbonato', k: 3.5 },
};

/** Factor d por n° de tabiques horizontales (0..3): Tabla 4 (sin aberturas) y Tabla 5 (con aberturas). */
export const D_SIN_ABERTURAS = [1.0, 1.05, 1.15, 1.3] as const;
export const D_CON_ABERTURAS = [1.0, 1.05, 1.1, 1.15] as const;

/** Fig. 3 — k, sin aberturas, Ae > 1,25 m². */
export const CURVA_K3: { x: readonly number[]; y: readonly number[] } = {x:[1.25,1.5,2,2.5,3,3.5,4,4.5,5,5.5,6,6.5,7,7.5,8,8.5,9,9.5,10,10.5,11,11.5,12,12.5],
          y:[0.524,0.45,0.35,0.275,0.225,0.2,0.185,0.17,0.16,0.15,0.14,0.135,0.13,0.125,0.12,0.115,0.11,0.105,0.1,0.095,0.09,0.085,0.08,0.075]};
/** Fig. 4 — c, sin aberturas, Ae > 1,25 m², en función de f y la curva de montaje. */
export const CURVA_C4: { x: readonly number[] } & Record<1 | 2 | 3 | 4 | 5, readonly number[]> = {x:[0.6,1,1.5,2,2.5,3,3.5,4,4.5,5,5.5,6,6.5,7,7.5,8,8.5,9,9.5,10],
  1:[1.225,1.24,1.265,1.285,1.31,1.325,1.35,1.37,1.395,1.415,1.435,1.45,1.47,1.48,1.495,1.51,1.52,1.535,1.55,1.56],
  2:[1.21,1.225,1.245,1.27,1.29,1.31,1.33,1.355,1.375,1.395,1.415,1.435,1.45,1.47,1.48,1.495,1.51,1.52,1.535,1.55],
  3:[1.19,1.21,1.23,1.25,1.275,1.295,1.315,1.34,1.36,1.38,1.4,1.42,1.435,1.45,1.465,1.475,1.49,1.5,1.51,1.525],
  4:[1.17,1.185,1.21,1.23,1.25,1.27,1.29,1.32,1.34,1.36,1.38,1.395,1.41,1.43,1.44,1.455,1.47,1.48,1.49,1.5],
  5:[1.113,1.14,1.17,1.19,1.21,1.235,1.255,1.275,1.295,1.32,1.335,1.355,1.37,1.385,1.4,1.415,1.425,1.44,1.45,1.46]};
/** Fig. 5 — k, con aberturas, Ae > 1,25 m² (filas: área de entrada cm²; columnas: Ae m²). */
export const TABLA_K5: TablaDoble = {r:[50,100,150,200,250,300,350,400,450,500,550,600,650,700], c:[1,1.5,2,2.5,3,4,5,6,7,8,10,12,14], m:[
  [0.36,0.33,0.3,0.28,0.26,0.24,0.22,0.208,0.194,0.18,0.165,0.145,0.135],
  [0.293,0.27,0.25,0.233,0.22,0.203,0.187,0.175,0.165,0.153,0.14,0.128,0.119],
  [0.247,0.227,0.21,0.198,0.187,0.173,0.16,0.15,0.143,0.135,0.123,0.114,0.107],
  [0.213,0.196,0.184,0.172,0.162,0.151,0.143,0.135,0.128,0.121,0.112,0.103,0.097],
  [0.19,0.175,0.165,0.155,0.146,0.137,0.13,0.123,0.117,0.111,0.102,0.094,0.09],
  [0.17,0.157,0.148,0.14,0.132,0.125,0.118,0.112,0.108,0.103,0.095,0.088,0.084],
  [0.152,0.141,0.135,0.128,0.122,0.115,0.109,0.104,0.1,0.096,0.089,0.082,0.079],
  [0.138,0.129,0.121,0.117,0.112,0.106,0.1,0.096,0.093,0.089,0.083,0.077,0.074],
  [0.126,0.119,0.111,0.108,0.104,0.098,0.093,0.09,0.087,0.084,0.079,0.073,0.07],
  [0.116,0.11,0.104,0.1,0.097,0.091,0.087,0.084,0.082,0.079,0.074,0.069,0.067],
  [0.107,0.102,0.097,0.093,0.091,0.086,0.082,0.079,0.077,0.075,0.07,0.066,0.064],
  [0.1,0.095,0.091,0.088,0.085,0.081,0.078,0.075,0.073,0.07,0.067,0.063,0.061],
  [0.094,0.09,0.086,0.083,0.08,0.077,0.074,0.071,0.07,0.067,0.064,0.06,0.058],
  [0.089,0.085,0.081,0.078,0.076,0.074,0.071,0.068,0.066,0.064,0.062,0.057,0.055]]};
/** Fig. 6 — c, con aberturas, Ae > 1,25 m² (filas: área de entrada cm²; columnas: f). */
export const TABLA_C6: TablaDoble = {r:[50,100,150,200,250,300,350,400,450,500,550,600,650,700], c:[1.5,2,3,4,5,6,7,8,9,10], m:[
  [1.3,1.35,1.43,1.5,1.57,1.63,1.68,1.74,1.78,1.83],
  [1.41,1.46,1.55,1.62,1.68,1.74,1.79,1.84,1.88,1.92],
  [1.5,1.55,1.63,1.69,1.75,1.8,1.85,1.9,1.94,1.97],
  [1.56,1.61,1.67,1.75,1.8,1.85,1.9,1.94,1.97,2.01],
  [1.61,1.65,1.73,1.78,1.84,1.88,1.93,1.97,2.01,2.04],
  [1.65,1.69,1.75,1.82,1.86,1.92,1.96,2,2.03,2.06],
  [1.68,1.72,1.78,1.85,1.9,1.94,1.97,2.02,2.05,2.08],
  [1.71,1.75,1.81,1.87,1.92,1.96,2,2.04,2.07,2.1],
  [1.74,1.77,1.83,1.88,1.94,1.97,2.02,2.05,2.08,2.12],
  [1.76,1.79,1.85,1.9,1.95,1.99,2.04,2.06,2.1,2.13],
  [1.77,1.82,1.88,1.93,1.97,2.01,2.05,2.08,2.11,2.14],
  [1.8,1.83,1.88,1.94,1.98,2.02,2.06,2.09,2.12,2.15],
  [1.81,1.85,1.9,1.95,1.99,2.04,2.07,2.1,2.14,2.17],
  [1.83,1.87,1.92,1.96,2,2.05,2.08,2.12,2.15,2.18]]};
/** Fig. 7 — k, sin aberturas, Ae ≤ 1,25 m². */
export const CURVA_K7: { x: readonly number[]; y: readonly number[] } = {x:[0.08,0.09,0.1,0.15,0.2,0.25,0.3,0.35,0.4,0.45,0.5,0.55,0.6,0.65,0.7,0.75,0.8,0.85,0.9,0.95,1,1.05,1.1,1.15,1.2,1.25],
          y:[3.973,3.643,3.371,2.5,2.022,1.716,1.5,1.339,1.213,1.113,1.029,0.96,0.9,0.848,0.803,0.764,0.728,0.696,0.668,0.641,0.618,0.596,0.576,0.557,0.54,0.524]};
/** Fig. 8 — c, sin aberturas, Ae ≤ 1,25 m², en función de g = h/w. */
export const CURVA_C8: { x: readonly number[]; y: readonly number[] } = {x:[0,0.1,0.2,0.3,0.4,0.5,0.6,0.7,0.8,0.9,1,1.1,1.2,1.3,1.4,1.5,1.6,1.7,1.8,1.9,2,2.1,2.2,2.3,2.4,2.5],
          y:[1,1.02,1.04,1.06,1.078,1.097,1.118,1.137,1.156,1.174,1.188,1.2,1.21,1.22,1.226,1.231,1.237,1.24,1.244,1.246,1.249,1.251,1.253,1.254,1.255,1.256]};
