/**
 * Corrientes de cortocircuito en instalaciones de baja tensión (módulo puro).
 *
 * Método de las impedancias de IEC 60909-0:2016 (simplificado para BT, sin aporte de motores):
 *  - Red aguas arriba: ZQ = c·Un² / S"kQ, XQ = 0,995·ZQ, RQ = 0,1·XQ (§6.2).
 *  - Transformador: ZT = ukr·UrT² / (100·SrT), RT = PkrT·UrT² / SrT², con factor de corrección
 *    KT = 0,95·cmax / (1 + 0,6·xT) (§6.3.3).
 *  - Cables: R a 20 °C para la corriente máxima; para la mínima, R a la temperatura de fin de
 *    cortocircuito (aprox. 1,5·R20, IEC 60909-0 §7.1.2 / UTE C 15-105).
 *  - I"k3 = c·Un / (√3·|Zk|) · I"k2 = (√3/2)·I"k3 · ip = κ·√2·I"k3 con κ = 1,02 + 0,98·e^(−3R/X).
 *  - Falla fase-neutro: I"k1 = √3·c·Un / |2Z(1) + Z(0)|; transformador Dyn: Z(0)T ≈ ZT, la red MT no aporta
 *    secuencia cero; en el cable el lazo fase + neutro (Z(0) ≈ RL + 3RN + j3XL).
 *
 * Verificaciones: poder de corte de cada protección (Icu ≥ I"k máx. en su punto de instalación, RIC N°02 / IEC 60947-2)
 * y disparo magnético con la corriente mínima al final del tramo (I"k1 mín. ≥ Im, IEC 60898-1).
 */
import { reactanciaOhmKm } from './conductoresTablas';
import { resistenciaConductorOhmKm, type MaterialConductor } from './caidaTension';
import { ErrorCalculo } from './interpolacion';

/** Factores de tensión c (IEC 60909-0, tabla 1; BT con tolerancia +10 %). */
export const C_MAX_BT = 1.1;
export const C_MIN_BT = 0.95;
/** Relación R(θe)/R20 para la corriente mínima. */
export const FACTOR_R_CALIENTE = 1.5;

export type CurvaDisparo = 'B' | 'C' | 'D' | 'regulable' | 'ninguna';

/** Múltiplo de In para disparo magnético seguro (límite superior de la banda, IEC 60898-1). */
export const MULTIPLO_MAGNETICO: Record<Exclude<CurvaDisparo, 'regulable' | 'ninguna'>, number> = { B: 5, C: 10, D: 20 };

export type FuenteCortocircuito =
  | {
      tipo: 'transformador';
      potenciaKva: number;
      /** Tensión de cortocircuito ukr (%). */
      ucc: number;
      /** Pérdidas en el cobre a plena carga (W); si se omite se usa un valor típico. */
      perdidasCobreW?: number;
      /** Tensión secundaria asignada UrT (V, entre fases). */
      tensionSecundaria: number;
      /** Potencia de cortocircuito de la red MT (MVA); si se omite se considera red de potencia infinita. */
      sccRedMva?: number;
    }
  | {
      /** Nivel de cortocircuito informado por la distribuidora en el empalme. */
      tipo: 'empalme';
      iccKa: number;
      /** Relación X/R de la red en el empalme. */
      relacionXR: number;
    };

export interface ProteccionTramo {
  /** Corriente nominal In (A). */
  corrienteNominal: number;
  /** Poder de corte Icu (kA). */
  poderCorteKa: number;
  curva: CurvaDisparo;
  /** Umbral magnético Im (A) cuando la curva es regulable. */
  umbralMagnetico?: number;
}

export interface TramoCortocircuito {
  nombre: string;
  longitud: number;
  /** Sección de fase (mm²). */
  seccion: number;
  /** Sección del neutro (mm²); si se omite, igual a la de fase. */
  seccionNeutro?: number;
  material: MaterialConductor;
  paralelos: number;
  /** Protección instalada al inicio del tramo. */
  proteccion?: ProteccionTramo;
}

export interface DatosCortocircuito {
  /** Tensión nominal del sistema Un (V, entre fases). */
  tensionNominal: number;
  fuente: FuenteCortocircuito;
  tramos: TramoCortocircuito[];
}

export interface Impedancia {
  r: number;
  x: number;
}

export interface PuntoCortocircuito {
  nombre: string;
  /** Impedancia de secuencia positiva hasta el punto (mΩ), condiciones de máxima. */
  zMax: Impedancia;
  ik3Ka: number;
  ik2Ka: number;
  ik1MaxKa: number;
  ik1MinKa: number;
  /** I"k máxima (la mayor entre trifásica y monofásica). */
  ikMaxKa: number;
  ipKa: number;
  kappa: number;
  relacionRX: number;
}

export interface VerificacionProteccion {
  tramo: number;
  /** I"k máx. en el punto de instalación (inicio del tramo). */
  ikInstalacionKa: number;
  poderCorteKa: number;
  cumplePoderCorte: boolean;
  /** Umbral magnético Im (A), o null si no se verifica. */
  umbralMagnetico: number | null;
  /** I"k1 mín. al final del tramo (A). */
  ikMinFinal: number;
  cumpleDisparo: boolean | null;
}

export interface ResultadoCortocircuito {
  /** Impedancia de la fuente (mΩ). */
  zFuente: Impedancia;
  /** Punto 0 = bornes BT del transformador / empalme; luego el final de cada tramo. */
  puntos: PuntoCortocircuito[];
  verificaciones: VerificacionProteccion[];
  /** Corriente asignada del transformador (A), si aplica. */
  corrienteNominalTrafo: number | null;
  factorKT: number | null;
  advertencias: string[];
}

const modulo = (z: Impedancia) => Math.hypot(z.r, z.x);
const sumar = (a: Impedancia, b: Impedancia): Impedancia => ({ r: a.r + b.r, x: a.x + b.x });

/** Pérdidas en el cobre típicas (% de SrT) cuando no se dispone del dato de placa. */
export function perdidasCobreTipicasPct(kva: number): number {
  return kva <= 100 ? 1.8 : kva <= 250 ? 1.4 : kva <= 630 ? 1.2 : kva <= 1000 ? 1.0 : 0.9;
}

/** Factor de cresta κ (IEC 60909-0 §8.1). */
export function factorKappa(r: number, x: number): number {
  if (x <= 0) return 1.02;
  return 1.02 + 0.98 * Math.exp((-3 * r) / x);
}

function positivo(v: number | undefined, campo: string) {
  if (v === undefined || !Number.isFinite(v) || v <= 0) throw new ErrorCalculo(`${campo} debe ser un número mayor que cero.`);
}

export function validarDatosCortocircuito(d: DatosCortocircuito): void {
  positivo(d.tensionNominal, 'La tensión nominal');
  const f = d.fuente;
  if (f.tipo === 'transformador') {
    positivo(f.potenciaKva, 'La potencia del transformador');
    positivo(f.ucc, 'La tensión de cortocircuito ucc');
    if (f.ucc > 20) throw new ErrorCalculo('La tensión de cortocircuito ucc debe estar expresada en % (valores típicos 4 a 6 %).');
    positivo(f.tensionSecundaria, 'La tensión secundaria');
    if (f.perdidasCobreW !== undefined) positivo(f.perdidasCobreW, 'Las pérdidas en el cobre');
    if (f.sccRedMva !== undefined) positivo(f.sccRedMva, 'La potencia de cortocircuito de la red');
  } else {
    positivo(f.iccKa, 'La corriente de cortocircuito del empalme');
    positivo(f.relacionXR, 'La relación X/R');
  }
  d.tramos.forEach((t, i) => {
    const n = `Tramo ${i + 1}${t.nombre ? ` (${t.nombre})` : ''}`;
    positivo(t.longitud, `${n}: la longitud`);
    positivo(t.seccion, `${n}: la sección`);
    if (t.seccionNeutro !== undefined) positivo(t.seccionNeutro, `${n}: la sección del neutro`);
    if (!Number.isInteger(t.paralelos) || t.paralelos < 1) throw new ErrorCalculo(`${n}: los conductores en paralelo deben ser un entero ≥ 1.`);
    if (t.proteccion) {
      positivo(t.proteccion.corrienteNominal, `${n}: la corriente nominal de la protección`);
      positivo(t.proteccion.poderCorteKa, `${n}: el poder de corte`);
      if (t.proteccion.curva === 'regulable') positivo(t.proteccion.umbralMagnetico, `${n}: el umbral magnético Im`);
    }
  });
}

export function calcularCortocircuito(d: DatosCortocircuito): ResultadoCortocircuito {
  validarDatosCortocircuito(d);
  const advertencias: string[] = [];
  const un = d.tensionNominal;
  const f = d.fuente;

  // Impedancias en Ω. z1: secuencia positiva; zLazo: (2·Z1 + Z0)/3 para la falla monofásica.
  let z1Fuente: Impedancia;
  let zLazoFuente: Impedancia;
  let corrienteNominalTrafo: number | null = null;
  let factorKT: number | null = null;

  if (f.tipo === 'transformador') {
    const sr = f.potenciaKva * 1000;
    const ur = f.tensionSecundaria;
    const zt = ((f.ucc / 100) * ur ** 2) / sr;
    const pk = f.perdidasCobreW ?? (perdidasCobreTipicasPct(f.potenciaKva) / 100) * sr;
    const rt = (pk * ur ** 2) / sr ** 2;
    if (rt >= zt) throw new ErrorCalculo('Las pérdidas en el cobre son incompatibles con la ucc ingresada (RT ≥ ZT).');
    const xt = Math.sqrt(zt ** 2 - rt ** 2);
    const xtPu = xt / (ur ** 2 / sr);
    factorKT = (0.95 * C_MAX_BT) / (1 + 0.6 * xtPu);
    const zT = { r: rt * factorKT, x: xt * factorKT };
    let zQ: Impedancia = { r: 0, x: 0 };
    if (f.sccRedMva) {
      const zq = (C_MAX_BT * un ** 2) / (f.sccRedMva * 1e6);
      const xq = 0.995 * zq;
      zQ = { r: 0.1 * xq, x: xq };
    } else {
      advertencias.push('Sin potencia de cortocircuito de la red MT: se consideró red de potencia infinita (resultado conservador para la Icc máxima).');
    }
    z1Fuente = sumar(zQ, zT);
    // Dyn: Z(0)T ≈ ZT; la red MT no aporta secuencia cero → (2ZQ + 2ZT + ZT)/3
    zLazoFuente = { r: (2 * zQ.r) / 3 + zT.r, x: (2 * zQ.x) / 3 + zT.x };
    corrienteNominalTrafo = sr / (Math.sqrt(3) * ur);
    if (f.perdidasCobreW === undefined) advertencias.push(`Pérdidas en el cobre no indicadas: se usó un valor típico de ${perdidasCobreTipicasPct(f.potenciaKva).toLocaleString('es-CL')} % de la potencia; usa el dato de placa o del protocolo de pruebas.`);
  } else {
    const zk = (C_MAX_BT * un) / (Math.sqrt(3) * f.iccKa * 1000);
    const r = zk / Math.sqrt(1 + f.relacionXR ** 2);
    z1Fuente = { r, x: r * f.relacionXR };
    zLazoFuente = { ...z1Fuente };
    advertencias.push('Fuente por nivel de cortocircuito del empalme: se supuso Z(0) = Z(1) en la red de distribución.');
  }

  const punto = (nombre: string, z1: Impedancia, lazoMax: Impedancia, lazoMin: Impedancia): PuntoCortocircuito => {
    const ik3 = (C_MAX_BT * un) / (Math.sqrt(3) * modulo(z1));
    const ik1Max = (C_MAX_BT * un) / (Math.sqrt(3) * modulo(lazoMax));
    const ik1Min = (C_MIN_BT * un) / (Math.sqrt(3) * modulo(lazoMin));
    const kappa = factorKappa(z1.r, z1.x);
    return {
      nombre,
      zMax: { r: z1.r * 1000, x: z1.x * 1000 },
      ik3Ka: ik3 / 1000,
      ik2Ka: ((Math.sqrt(3) / 2) * ik3) / 1000,
      ik1MaxKa: ik1Max / 1000,
      ik1MinKa: ik1Min / 1000,
      ikMaxKa: Math.max(ik3, ik1Max) / 1000,
      ipKa: (kappa * Math.SQRT2 * ik3) / 1000,
      kappa,
      relacionRX: z1.x > 0 ? z1.r / z1.x : Infinity,
    };
  };

  // Para la mínima: la fuente con c mín. Se aproxima el lazo de la fuente sin corrección KT (≈ igual).
  let z1 = z1Fuente;
  let lazoMax = zLazoFuente;
  let lazoMin = zLazoFuente;
  const puntos: PuntoCortocircuito[] = [punto(f.tipo === 'transformador' ? 'Bornes BT del transformador' : 'Empalme (punto de conexión)', z1, lazoMax, lazoMin)];

  d.tramos.forEach((t, i) => {
    const km = t.longitud / 1000;
    const sn = t.seccionNeutro ?? t.seccion;
    const rf20 = (resistenciaConductorOhmKm(t.material, t.seccion, 20) * km) / t.paralelos;
    const rn20 = (resistenciaConductorOhmKm(t.material, sn, 20) * km) / t.paralelos;
    const x = (reactanciaOhmKm(t.seccion) * km) / t.paralelos;
    z1 = sumar(z1, { r: rf20, x });
    // Lazo (2Z1 + Z0)/3 con Z0 ≈ RL + 3RN + j3X → RL + RN + j(5/3)X
    lazoMax = sumar(lazoMax, { r: rf20 + rn20, x: (5 / 3) * x });
    lazoMin = sumar(lazoMin, { r: FACTOR_R_CALIENTE * (rf20 + rn20), x: (5 / 3) * x });
    puntos.push(punto(t.nombre || `Final del tramo ${i + 1}`, z1, lazoMax, lazoMin));
    if (t.seccionNeutro !== undefined && t.seccionNeutro < t.seccion) {
      advertencias.push(`Tramo ${i + 1}: neutro de sección reducida; verifica que lo admita el RIC N°04 y la tasa de armónicos.`);
    }
  });

  const verificaciones: VerificacionProteccion[] = [];
  d.tramos.forEach((t, i) => {
    const p = t.proteccion;
    if (!p) return;
    const origen = puntos[i]!;
    const final = puntos[i + 1]!;
    const umbral = p.curva === 'ninguna' ? null : p.curva === 'regulable' ? p.umbralMagnetico! : MULTIPLO_MAGNETICO[p.curva] * p.corrienteNominal;
    const ikMinFinal = final.ik1MinKa * 1000;
    verificaciones.push({
      tramo: i,
      ikInstalacionKa: origen.ikMaxKa,
      poderCorteKa: p.poderCorteKa,
      cumplePoderCorte: p.poderCorteKa >= origen.ikMaxKa,
      umbralMagnetico: umbral,
      ikMinFinal,
      cumpleDisparo: umbral === null ? null : ikMinFinal >= umbral,
    });
  });

  return {
    zFuente: { r: z1Fuente.r * 1000, x: z1Fuente.x * 1000 },
    puntos,
    verificaciones,
    corrienteNominalTrafo,
    factorKT,
    advertencias,
  };
}

/** Poderes de corte normalizados habituales (kA). */
export const PODERES_CORTE_KA = [3, 4.5, 6, 10, 15, 16, 20, 25, 36, 50, 70, 85, 100] as const;
