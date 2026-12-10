/**
 * Dimensionamiento de conductores de baja tensión (módulo puro, sin dependencias de UI).
 *
 * Criterios (se toma la mayor sección que exija cada uno):
 *  1. Capacidad de corriente: Iz · ft · fa ≥ Ib (IEC 60364-5-52, tablas de NCh Elec 4/2003 · RIC N°04).
 *  2. Caída de tensión: ΔV % ≤ límite (RIC N°03 / NCh Elec 4/2003).
 *  3. Coordinación con la protección: Ib ≤ In ≤ Iz (IEC 60364-4-43 §433.1). Opcional.
 *  4. Esfuerzo térmico de cortocircuito: S ≥ Icc·√t / k (IEC 60364-4-43 §434.5.2). Opcional.
 *
 * Portado desde la calculadora «ABSolute Conductor» v1.0.3.
 */
import { ErrorCalculo, interpolarTabla } from './interpolacion';
import {
  AMPACIDAD,
  CORRIENTES_PROTECCION,
  FACTOR_AGRUPAMIENTO_AIRE,
  FACTOR_AGRUPAMIENTO_SUELO,
  FACTOR_TEMPERATURA_AIRE,
  FACTOR_TEMPERATURA_SUELO,
  K_CORTOCIRCUITO,
  reactanciaOhmKm,
  RESISTIVIDAD,
  SECCIONES_MM2,
} from './conductoresTablas';

export type SistemaElectrico = 'monofasico' | 'bifasico' | 'trifasico';
export type MaterialConductor = 'Cu' | 'Al';
export type Aislacion = 'PVC70' | 'PVC75' | 'XLPE90';
export type MetodoInstalacion = 'A1' | 'A2' | 'B1' | 'B2' | 'C' | 'D' | 'E' | 'F';

export interface DatosConductor {
  sistema: SistemaElectrico;
  /** Tensión del sistema (V): entre fases en trifásico/bifásico, fase-neutro en monofásico. */
  tension: number;
  /** Carga expresada como potencia activa (kW) o como corriente (A). */
  entrada: { tipo: 'potencia'; potenciaKw: number } | { tipo: 'corriente'; corriente: number };
  /** Factor de potencia cos φ (se usa también en la caída de tensión). */
  factorPotencia: number;
  /** Factor de demanda (0 < fd ≤ 1). */
  factorDemanda: number;
  /** Factor de arranque / servicio (motores 1,25 · servicio continuo 1,15 · general 1,0). */
  factorServicio: number;
  material: MaterialConductor;
  aislacion: Aislacion;
  metodo: MetodoInstalacion;
  /** Número de circuitos agrupados (incluido este). */
  circuitosAgrupados: number;
  /** Temperatura ambiente (°C): aire, o suelo en el método D. */
  temperatura: number;
  /** Longitud del tramo (m). */
  longitud: number;
  /** Caída de tensión máxima admisible (%). */
  caidaMaxima: number;
  /** Verifica Ib ≤ In ≤ Iz con la protección normalizada inmediatamente superior a Ib. */
  verificarProteccion?: boolean;
  /** Verificación térmica por cortocircuito. */
  cortocircuito?: { corrienteKa: number; tiempoS: number };
}

export interface FilaSeccion {
  seccion: number;
  /** Capacidad de corriente de tabla (A). */
  izTabla: number;
  /** Capacidad corregida Iz·ft·fa (A). */
  izCorregida: number;
  /** Caída de tensión con la corriente de diseño (%). */
  caidaPct: number;
  /** Caída de tensión (V). */
  caidaV: number;
  cumpleAmpacidad: boolean;
  cumpleCaida: boolean;
  /** Iz corregida ≥ In de la protección sugerida (solo si se verifica la protección). */
  cumpleProteccion: boolean | null;
  cumpleCortocircuito: boolean | null;
}

export interface ResultadoConductor {
  /** Corriente de la carga (A). */
  corrienteCarga: number;
  /** Corriente de diseño Ib = I·fd·fs (A). */
  corrienteDiseno: number;
  factorTemperatura: number;
  factorAgrupamiento: number;
  factorTotal: number;
  /** Corriente mínima de tabla Ib / (ft·fa) (A). */
  corrienteMinimaTabla: number;
  senoFi: number;
  /** Protección normalizada inmediatamente superior a Ib (A), si se verifica. */
  proteccionSugerida: number | null;
  /** Sección mínima por cortocircuito, sin normalizar (mm²). */
  seccionMinimaCortocircuito: number | null;
  /** Sección mínima normalizada por cada criterio (null = mayor a 300 mm² o no aplica). */
  seccionPorAmpacidad: number | null;
  seccionPorCaida: number | null;
  seccionPorProteccion: number | null;
  seccionPorCortocircuito: number | null;
  /** Sección recomendada (null si ninguna sección tabulada cumple todos los criterios). */
  seccionRecomendada: number | null;
  /** Fila de la sección recomendada. */
  seleccion: FilaSeccion | null;
  filas: FilaSeccion[];
  advertencias: string[];
}

export const NOMBRE_SISTEMA: Record<SistemaElectrico, string> = {
  monofasico: 'Monofásico 1Ø',
  bifasico: 'Bifásico 2Ø',
  trifasico: 'Trifásico 3Ø',
};

function exigirPositivo(valor: number, campo: string): void {
  if (!Number.isFinite(valor) || valor <= 0) throw new ErrorCalculo(`${campo} debe ser un número mayor que cero.`);
}

/** Valida los datos de entrada; lanza ErrorCalculo con un mensaje para el usuario. */
export function validarDatosConductor(d: DatosConductor): void {
  exigirPositivo(d.tension, 'La tensión');
  if (d.entrada.tipo === 'potencia') exigirPositivo(d.entrada.potenciaKw, 'La potencia');
  else exigirPositivo(d.entrada.corriente, 'La corriente');
  if (!(d.factorPotencia > 0 && d.factorPotencia <= 1)) throw new ErrorCalculo('El factor de potencia debe estar entre 0 y 1.');
  if (!(d.factorDemanda > 0 && d.factorDemanda <= 1)) throw new ErrorCalculo('El factor de demanda debe estar entre 0 y 1.');
  if (!(d.factorServicio >= 1 && d.factorServicio <= 2)) throw new ErrorCalculo('El factor de arranque / servicio debe estar entre 1 y 2.');
  if (!Number.isInteger(d.circuitosAgrupados) || d.circuitosAgrupados < 1) throw new ErrorCalculo('El número de circuitos agrupados debe ser un entero mayor o igual a 1.');
  if (!Number.isFinite(d.temperatura)) throw new ErrorCalculo('Ingresa la temperatura ambiente.');
  exigirPositivo(d.longitud, 'La longitud');
  exigirPositivo(d.caidaMaxima, 'La caída de tensión máxima');
  if (d.cortocircuito) {
    exigirPositivo(d.cortocircuito.corrienteKa, 'La corriente de cortocircuito');
    exigirPositivo(d.cortocircuito.tiempoS, 'El tiempo de despeje');
  }
}

/** Protección normalizada más pequeña con In ≥ Ib, o null si supera la mayor de la serie. */
export function proteccionNormalizada(corriente: number): number | null {
  return CORRIENTES_PROTECCION.find((i) => i >= corriente) ?? null;
}

export function calcularConductor(d: DatosConductor): ResultadoConductor {
  validarDatosConductor(d);
  const advertencias: string[] = [];

  const factorCorriente = d.sistema === 'trifasico' ? Math.sqrt(3) : 1;
  const factorCaida = d.sistema === 'trifasico' ? Math.sqrt(3) : 2;
  const fp = d.factorPotencia;
  const senoFi = Math.sqrt(Math.max(0, 1 - fp * fp));

  const corrienteCarga =
    d.entrada.tipo === 'potencia' ? (d.entrada.potenciaKw * 1000) / (factorCorriente * d.tension * fp) : d.entrada.corriente;
  const corrienteDiseno = corrienteCarga * d.factorDemanda * d.factorServicio;

  const enSuelo = d.metodo === 'D';
  const tablaFt = enSuelo ? FACTOR_TEMPERATURA_SUELO[d.aislacion] : FACTOR_TEMPERATURA_AIRE[d.aislacion];
  const factorTemperatura = interpolarTabla(tablaFt, d.temperatura);
  const factorAgrupamiento = interpolarTabla(enSuelo ? FACTOR_AGRUPAMIENTO_SUELO : FACTOR_AGRUPAMIENTO_AIRE, d.circuitosAgrupados);
  const factorTotal = factorTemperatura * factorAgrupamiento;

  const tMin = Math.min(...Object.keys(tablaFt).map(Number));
  const tMax = Math.max(...Object.keys(tablaFt).map(Number));
  if (d.temperatura < tMin || d.temperatura > tMax) {
    advertencias.push(`Temperatura fuera del rango tabulado (${tMin}–${tMax} °C para ${d.aislacion}); se usó el factor del extremo de la tabla.`);
  }
  const nMax = Math.max(...Object.keys(enSuelo ? FACTOR_AGRUPAMIENTO_SUELO : FACTOR_AGRUPAMIENTO_AIRE).map(Number));
  if (d.circuitosAgrupados > nMax) advertencias.push(`Más de ${nMax} circuitos agrupados: se usó el factor del extremo de la tabla.`);

  const proteccionSugerida = d.verificarProteccion ? proteccionNormalizada(corrienteDiseno) : null;
  if (d.verificarProteccion && proteccionSugerida === null) {
    advertencias.push(`La corriente de diseño supera la mayor protección normalizada considerada (${CORRIENTES_PROTECCION.at(-1)} A).`);
  }

  const k = K_CORTOCIRCUITO[d.material][d.aislacion];
  const seccionMinimaCortocircuito = d.cortocircuito ? (d.cortocircuito.corrienteKa * 1000 * Math.sqrt(d.cortocircuito.tiempoS)) / k : null;

  const tablaIz = AMPACIDAD[d.metodo][d.material][d.aislacion];
  const rho = RESISTIVIDAD[d.material][d.aislacion];
  const filas: FilaSeccion[] = SECCIONES_MM2.map((seccion, i) => {
    const izTabla = tablaIz[i]!;
    const izCorregida = izTabla * factorTotal;
    const r = (rho * d.longitud) / seccion;
    const x = (reactanciaOhmKm(seccion) * d.longitud) / 1000;
    const caidaV = factorCaida * corrienteDiseno * (r * fp + x * senoFi);
    const caidaPct = (caidaV / d.tension) * 100;
    return {
      seccion,
      izTabla,
      izCorregida,
      caidaV,
      caidaPct,
      cumpleAmpacidad: izCorregida >= corrienteDiseno,
      cumpleCaida: caidaPct <= d.caidaMaxima,
      cumpleProteccion: d.verificarProteccion ? proteccionSugerida !== null && izCorregida >= proteccionSugerida : null,
      cumpleCortocircuito: seccionMinimaCortocircuito !== null ? seccion >= seccionMinimaCortocircuito : null,
    };
  });

  const primera = (pred: (f: FilaSeccion) => boolean | null) => filas.find((f) => pred(f) === true)?.seccion ?? null;
  const seccionPorAmpacidad = primera((f) => f.cumpleAmpacidad);
  const seccionPorCaida = primera((f) => f.cumpleCaida);
  const seccionPorProteccion = d.verificarProteccion ? primera((f) => f.cumpleProteccion) : null;
  const seccionPorCortocircuito = d.cortocircuito ? primera((f) => f.cumpleCortocircuito) : null;

  const seleccion =
    filas.find(
      (f) => f.cumpleAmpacidad && f.cumpleCaida && f.cumpleProteccion !== false && f.cumpleCortocircuito !== false,
    ) ?? null;
  if (!seleccion) {
    advertencias.push('Ninguna sección hasta 300 mm² cumple todos los criterios: evalúa conductores en paralelo, otro método de instalación o reducir la longitud.');
  }

  return {
    corrienteCarga,
    corrienteDiseno,
    factorTemperatura,
    factorAgrupamiento,
    factorTotal,
    corrienteMinimaTabla: corrienteDiseno / factorTotal,
    senoFi,
    proteccionSugerida,
    seccionMinimaCortocircuito,
    seccionPorAmpacidad,
    seccionPorCaida,
    seccionPorProteccion,
    seccionPorCortocircuito,
    seccionRecomendada: seleccion?.seccion ?? null,
    seleccion,
    filas,
    advertencias,
  };
}
