/**
 * Equivalencias entre secciones métricas (NCh / IEC) y calibres AWG / kcmil (MCM).
 * Origen: calculadora «ABSolute Conductor» v1.0.3.
 */

export interface EquivalenciaNch {
  /** Sección normalizada (mm²). */
  nch: number;
  /** Calibre AWG/MCM más cercano. */
  awg: string;
  /** Área real del calibre AWG (mm²). */
  mm2: number;
  /** Diámetro del conductor (mm). */
  d: number;
}

export interface CalibreAwg {
  awg: string;
  mm2: number;
  d: number;
}

/** Resistencia en c.c. aproximada (Ω·mm²/km): Cu 20 °C, Cu 70 °C y Al 20 °C. */
export const RESISTENCIA_ESPECIFICA = { cu20: 17.86, cu70: 21.38, al20: 28.57 } as const;

export const EQUIVALENCIAS_NCH_AWG: readonly EquivalenciaNch[] = [
  {nch:0.5,awg:'AWG 20',mm2:0.518,d:0.812},{nch:0.75,awg:'AWG 18',mm2:0.823,d:1.024},
  {nch:1.0,awg:'AWG 17',mm2:1.040,d:1.151},{nch:1.5,awg:'AWG 16',mm2:1.310,d:1.291},
  {nch:2.5,awg:'AWG 14',mm2:2.081,d:1.628},{nch:4,awg:'AWG 12',mm2:3.310,d:2.053},
  {nch:6,awg:'AWG 10',mm2:5.261,d:2.588},{nch:10,awg:'AWG 8',mm2:8.367,d:3.264},
  {nch:16,awg:'AWG 6',mm2:13.30,d:4.115},{nch:25,awg:'AWG 4',mm2:21.15,d:5.189},
  {nch:35,awg:'AWG 2',mm2:33.63,d:6.544},{nch:50,awg:'AWG 1/0',mm2:53.48,d:9.246},
  {nch:70,awg:'AWG 2/0',mm2:67.43,d:10.38},{nch:95,awg:'AWG 3/0',mm2:85.01,d:11.68},
  {nch:120,awg:'AWG 4/0',mm2:107.2,d:13.26},{nch:150,awg:'250 MCM',mm2:126.7,d:14.45},
  {nch:185,awg:'350 MCM',mm2:177.3,d:17.04},{nch:240,awg:'500 MCM',mm2:253.4,d:20.40},
  {nch:300,awg:'600 MCM',mm2:304.0,d:22.33}
];

export const CALIBRES_AWG: readonly CalibreAwg[] = [
  {awg:'AWG 22',mm2:0.326,d:0.644},{awg:'AWG 20',mm2:0.518,d:0.812},{awg:'AWG 18',mm2:0.823,d:1.024},
  {awg:'AWG 17',mm2:1.040,d:1.151},{awg:'AWG 16',mm2:1.310,d:1.291},{awg:'AWG 14',mm2:2.081,d:1.628},
  {awg:'AWG 12',mm2:3.310,d:2.053},{awg:'AWG 10',mm2:5.261,d:2.588},{awg:'AWG 8',mm2:8.367,d:3.264},
  {awg:'AWG 6',mm2:13.30,d:4.115},{awg:'AWG 4',mm2:21.15,d:5.189},{awg:'AWG 3',mm2:26.67,d:5.827},
  {awg:'AWG 2',mm2:33.63,d:6.544},{awg:'AWG 1',mm2:42.41,d:7.348},{awg:'AWG 1/0',mm2:53.48,d:9.246},
  {awg:'AWG 2/0',mm2:67.43,d:10.38},{awg:'AWG 3/0',mm2:85.01,d:11.68},{awg:'AWG 4/0',mm2:107.2,d:13.26},
  {awg:'250 MCM',mm2:126.7,d:14.45},{awg:'300 MCM',mm2:152.0,d:15.80},{awg:'350 MCM',mm2:177.3,d:17.04},
  {awg:'400 MCM',mm2:202.7,d:18.19},{awg:'500 MCM',mm2:253.4,d:20.40},{awg:'600 MCM',mm2:304.0,d:22.33},
  {awg:'700 MCM',mm2:354.7,d:24.13},{awg:'750 MCM',mm2:380.0,d:24.99}
];

/** Secciones métricas normalizadas (mm²). */
export const SECCIONES_NCH = [0.5, 0.75, 1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300] as const;

function masCercano<T>(lista: readonly T[], valor: (x: T) => number, objetivo: number): T {
  return lista.reduce((p, c) => (Math.abs(valor(c) - objetivo) < Math.abs(valor(p) - objetivo) ? c : p));
}

/** Sección NCh normalizada más cercana a un área (mm²). */
export function seccionNchMasCercana(mm2: number): number {
  return masCercano(SECCIONES_NCH, (s) => s, mm2);
}

/** Resistencia en c.c. (Ω/km) para una sección. */
export function resistenciaOhmKm(mm2: number) {
  return {
    cu20: RESISTENCIA_ESPECIFICA.cu20 / mm2,
    cu70: RESISTENCIA_ESPECIFICA.cu70 / mm2,
    al20: RESISTENCIA_ESPECIFICA.al20 / mm2,
  };
}

/** Convierte una sección métrica a su equivalente NCh y AWG más cercanos. Null si el valor no es válido. */
export function convertirMm2(mm2: number): { nch: EquivalenciaNch; awg: CalibreAwg } | null {
  if (!Number.isFinite(mm2) || mm2 <= 0) return null;
  return {
    nch: masCercano(EQUIVALENCIAS_NCH_AWG, (r) => r.nch, mm2),
    awg: masCercano(CALIBRES_AWG, (r) => r.mm2, mm2),
  };
}

const normalizarCalibre = (s: string) => s.toUpperCase().replace(/\s+/g, '').replace(/^AWG/, '').replace(/KCMIL$/, 'MCM');

/** Busca un calibre AWG/MCM a partir de texto libre («AWG 14», «1/0», «250 MCM», «250 kcmil»). */
export function buscarCalibreAwg(texto: string): CalibreAwg | null {
  const buscado = normalizarCalibre(texto.trim());
  if (!buscado) return null;
  return CALIBRES_AWG.find((c) => normalizarCalibre(c.awg) === buscado) ?? null;
}
