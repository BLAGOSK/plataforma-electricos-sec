/**
 * Caída de tensión en alimentadores, subalimentadores y circuitos de baja tensión (módulo puro).
 *
 * Criterio normativo: RIC N°03 «Alimentadores y demanda de una instalación», §5.1.3:
 *  - la caída de tensión de alimentadores y subalimentadores, con la corriente máxima, no debe exceder el 3 % de la tensión nominal;
 *  - la caída total en el punto más desfavorable de la instalación no debe exceder el 5 % de la tensión nominal.
 *
 * Fórmula (método de la impedancia, IEC 60364-5-52 Anexo G):
 *   ΔV = k · Ib · L · (R·cos φ + X·sen φ),  k = √3 trifásico · 2 monofásico/bifásico
 * con R a la temperatura de servicio del conductor y X según la sección.
 */
import type { SistemaElectrico } from './conductores';
import { reactanciaOhmKm, SECCIONES_RIC } from './conductoresTablas';
import { ErrorCalculo } from './interpolacion';

export type MaterialConductor = 'cu' | 'al';
export type TipoTramo = 'alimentador' | 'subalimentador' | 'circuito';

/** Resistividad a 20 °C (Ω·mm²/m) y coeficiente de temperatura (1/K). */
export const PROPIEDADES_MATERIAL: Record<MaterialConductor, { nombre: string; rho20: number; alfa: number }> = {
  cu: { nombre: 'Cobre', rho20: 1 / 56, alfa: 0.00393 },
  al: { nombre: 'Aluminio', rho20: 1 / 35, alfa: 0.00403 },
};

/** Límites del RIC N°03 §5.1.3 (% de la tensión nominal). */
export const LIMITE_CAIDA_ALIMENTADOR_RIC = 3;
export const LIMITE_CAIDA_TOTAL_RIC = 5;

export const NOMBRE_TIPO_TRAMO: Record<TipoTramo, string> = {
  alimentador: 'Alimentador',
  subalimentador: 'Subalimentador',
  circuito: 'Circuito final',
};

/** Resistencia del conductor (Ω/km) a la temperatura indicada. */
export function resistenciaConductorOhmKm(material: MaterialConductor, seccion: number, temperatura: number): number {
  const { rho20, alfa } = PROPIEDADES_MATERIAL[material];
  return ((rho20 * (1 + alfa * (temperatura - 20))) / seccion) * 1000;
}

export interface TramoCaida {
  nombre: string;
  tipo: TipoTramo;
  sistema: SistemaElectrico;
  /** Tensión nominal (V): entre fases en trifásico/bifásico, fase-neutro en monofásico. */
  tension: number;
  entrada: { tipo: 'potencia'; potenciaKw: number } | { tipo: 'corriente'; corriente: number };
  factorPotencia: number;
  /** Longitud del tramo (m). */
  longitud: number;
  /** Sección de cada conductor de fase (mm²). */
  seccion: number;
  material: MaterialConductor;
  /** Temperatura del conductor para la resistencia (°C): 70 o 90 a plena carga, 20 en frío. */
  temperaturaConductor: number;
  /** Conductores en paralelo por fase (≥ 1). */
  paralelos: number;
}

export interface DatosCaidaTension {
  tramos: TramoCaida[];
  /** Límite por alimentador/subalimentador (%); RIC N°03: 3 %. */
  limiteTramo: number;
  /** Límite total en el punto más desfavorable (%); RIC N°03: 5 %. */
  limiteTotal: number;
}

export interface ResultadoTramoCaida {
  corriente: number;
  resistenciaOhmKm: number;
  reactanciaOhmKm: number;
  caidaV: number;
  caidaPct: number;
  /** Caída acumulada desde el origen hasta el final de este tramo (%). */
  acumuladaPct: number;
  /** Tensión al final del tramo (V), en la tensión nominal del propio tramo. */
  tensionFinal: number;
  /** Límite aplicable al tramo (%), o null si es un circuito (solo rige el total). */
  limiteTramo: number | null;
  cumpleTramo: boolean | null;
  cumpleTotal: boolean;
  /** Menor sección milimétrica que cumple el límite disponible para el tramo, o null si ninguna hasta 300 mm². */
  seccionMinima: number | null;
  /** Potencia perdida por efecto Joule en el tramo (W). */
  perdidasW: number;
}

export interface ResultadoCaidaTension {
  tramos: ResultadoTramoCaida[];
  caidaTotalPct: number;
  cumpleTotal: boolean;
  cumpleTodo: boolean;
  /** Índice del tramo con mayor caída porcentual. */
  tramoCritico: number;
  advertencias: string[];
}

function positivo(v: number, campo: string) {
  if (!Number.isFinite(v) || v <= 0) throw new ErrorCalculo(`${campo} debe ser un número mayor que cero.`);
}

export function validarDatosCaida(d: DatosCaidaTension): void {
  if (d.tramos.length === 0) throw new ErrorCalculo('Agrega al menos un tramo.');
  positivo(d.limiteTramo, 'El límite por tramo');
  positivo(d.limiteTotal, 'El límite total');
  d.tramos.forEach((t, i) => {
    const n = `Tramo ${i + 1}${t.nombre ? ` (${t.nombre})` : ''}`;
    positivo(t.tension, `${n}: la tensión`);
    if (t.entrada.tipo === 'potencia') positivo(t.entrada.potenciaKw, `${n}: la potencia`);
    else positivo(t.entrada.corriente, `${n}: la corriente`);
    if (!(t.factorPotencia > 0 && t.factorPotencia <= 1)) throw new ErrorCalculo(`${n}: el factor de potencia debe estar entre 0 y 1.`);
    positivo(t.longitud, `${n}: la longitud`);
    positivo(t.seccion, `${n}: la sección`);
    if (!Number.isInteger(t.paralelos) || t.paralelos < 1) throw new ErrorCalculo(`${n}: los conductores en paralelo deben ser un entero ≥ 1.`);
    if (!Number.isFinite(t.temperaturaConductor) || t.temperaturaConductor < 0 || t.temperaturaConductor > 250) {
      throw new ErrorCalculo(`${n}: la temperatura del conductor debe estar entre 0 y 250 °C.`);
    }
  });
}

/** Corriente del tramo a partir de la potencia o de la corriente ingresada. */
export function corrienteTramo(t: Pick<TramoCaida, 'sistema' | 'tension' | 'entrada' | 'factorPotencia'>): number {
  if (t.entrada.tipo === 'corriente') return t.entrada.corriente;
  const k = t.sistema === 'trifasico' ? Math.sqrt(3) : 1;
  return (t.entrada.potenciaKw * 1000) / (k * t.tension * t.factorPotencia);
}

/** Caída de tensión de un tramo (V) para una sección dada. */
export function caidaTramoV(t: TramoCaida, seccion: number, corriente: number): { caidaV: number; r: number; x: number } {
  const k = t.sistema === 'trifasico' ? Math.sqrt(3) : 2;
  const sen = Math.sqrt(Math.max(0, 1 - t.factorPotencia ** 2));
  const r = resistenciaConductorOhmKm(t.material, seccion, t.temperaturaConductor) / t.paralelos;
  const x = reactanciaOhmKm(seccion) / t.paralelos;
  const caidaV = k * corriente * (t.longitud / 1000) * (r * t.factorPotencia + x * sen);
  return { caidaV, r, x };
}

const SECCIONES_MM2 = SECCIONES_RIC.filter((s) => s.awg === null).map((s) => s.mm2);

export function calcularCaidaTension(d: DatosCaidaTension): ResultadoCaidaTension {
  validarDatosCaida(d);
  const advertencias: string[] = [];
  let acumulada = 0;
  const tramos = d.tramos.map((t): ResultadoTramoCaida => {
    const corriente = corrienteTramo(t);
    const { caidaV, r, x } = caidaTramoV(t, t.seccion, corriente);
    const caidaPct = (caidaV / t.tension) * 100;
    const previa = acumulada;
    acumulada += caidaPct;
    const limiteTramo = t.tipo === 'circuito' ? null : d.limiteTramo;
    const disponible = Math.min(limiteTramo ?? Infinity, d.limiteTotal - previa);
    const seccionMinima =
      disponible <= 0 ? null : (SECCIONES_MM2.find((s) => (caidaTramoV(t, s, corriente).caidaV / t.tension) * 100 <= disponible) ?? null);
    const fases = t.sistema === 'trifasico' ? 3 : 2;
    return {
      corriente,
      resistenciaOhmKm: r,
      reactanciaOhmKm: x,
      caidaV,
      caidaPct,
      acumuladaPct: acumulada,
      tensionFinal: t.tension - caidaV,
      limiteTramo,
      cumpleTramo: limiteTramo === null ? null : caidaPct <= limiteTramo,
      cumpleTotal: acumulada <= d.limiteTotal,
      seccionMinima,
      perdidasW: fases * corriente ** 2 * r * (t.longitud / 1000),
    };
  });

  d.tramos.forEach((t, i) => {
    if (t.material === 'al' && t.seccion < 16) advertencias.push(`Tramo ${i + 1}: los conductores de aluminio de sección inferior a 16 mm² no son de uso habitual en instalaciones de consumo.`);
    if (t.paralelos > 1 && t.seccion < 50) advertencias.push(`Tramo ${i + 1}: el RIC N°04 §5.28 admite conductores en paralelo solo desde 50 mm².`);
    if (i > 0 && d.tramos[i - 1]!.tipo === 'circuito') advertencias.push(`Tramo ${i + 1}: está aguas abajo de un circuito final; revisa el orden de los tramos.`);
  });

  const caidaTotalPct = acumulada;
  const cumpleTotal = caidaTotalPct <= d.limiteTotal;
  const tramoCritico = tramos.reduce((m, t, i, xs) => (t.caidaPct > xs[m]!.caidaPct ? i : m), 0);
  return {
    tramos,
    caidaTotalPct,
    cumpleTotal,
    cumpleTodo: cumpleTotal && tramos.every((t) => t.cumpleTramo !== false),
    tramoCritico,
    advertencias,
  };
}
