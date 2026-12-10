/**
 * Dimensionamiento de conductores de baja tensión (módulo puro, sin dependencias de UI).
 *
 * Criterios (se toma la mayor sección que exija cada uno):
 *  1. Capacidad de corriente: Ic = It · fn · ft ≥ Ib (RIC N°04, §6.2.6 y tablas Nº4.4, Nº4.6 y Nº4.7).
 *  2. Caída de tensión: ΔV % ≤ límite (RIC N°03 / NCh Elec 4/2003).
 *  3. Coordinación con la protección: Ib ≤ In ≤ Iz (IEC 60364-4-43 §433.1). Opcional.
 *  4. Esfuerzo térmico de cortocircuito: S ≥ Icc·√t / k (IEC 60364-4-43 §434.5.2). Opcional.
 *
 * Portado desde la calculadora «ABSolute Conductor» v1.0.3; tablas según RIC N°04 (conductores de cobre).
 */
import { ErrorCalculo } from './interpolacion';
import {
  AMPACIDAD_RIC,
  CLASE_TEMPERATURA,
  CORRIENTES_PROTECCION,
  FACTOR_CANTIDAD_RIC,
  FACTOR_TEMPERATURA_RIC,
  K_CORTOCIRCUITO,
  METODOS_ENTERRADOS,
  reactanciaOhmKm,
  RESISTIVIDAD_COBRE,
  SECCIONES_RIC,
  type SeccionNormalizada,
} from './conductoresTablas';

export type SistemaElectrico = 'monofasico' | 'bifasico' | 'trifasico';
/** Aislación por temperatura de servicio: 70 °C (H07V, THWN…), 90 °C termoplástica (THHN) o 90 °C termoestable (RV-K, RZ1-K). */
export type Aislacion = 'T70' | 'T90_TERMOPLASTICO' | 'T90_TERMOESTABLE';
export type MetodoInstalacion = 'A1' | 'A2' | 'B1' | 'B2' | 'D1' | 'D2' | 'E' | 'F';
/** Serie de secciones a evaluar: milimétrica (IEC) o AWG/kcmil. */
export type SerieSecciones = 'mm2' | 'awg';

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
  aislacion: Aislacion;
  metodo: MetodoInstalacion;
  serie: SerieSecciones;
  /**
   * Conductores activos en el mismo ducto (tabla Nº4.6). No se cuenta el neutro de un
   * circuito trifásico ni el conductor de protección. Hasta 3 → fn = 1.
   */
  conductoresActivos: number;
  /** Temperatura ambiente (°C): aire, o suelo en los métodos D1 y D2. */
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
  /** Sección nominal (mm²). */
  seccion: number;
  /** Calibre AWG/kcmil, o null en la serie milimétrica. */
  awg: string | null;
  /** Capacidad de corriente de tabla It (A); null si la tabla no la indica. */
  izTabla: number | null;
  /** Capacidad corregida Ic = It·fn·ft (A). */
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
  /** Factor ft (tabla Nº4.7). */
  factorTemperatura: number;
  /** Factor fn (tabla Nº4.6). */
  factorCantidad: number;
  factorTotal: number;
  /** Corriente mínima de tabla Ib / (fn·ft) (A). */
  corrienteMinimaTabla: number;
  senoFi: number;
  /** Protección normalizada inmediatamente superior a Ib (A), si se verifica. */
  proteccionSugerida: number | null;
  /** Sección mínima por cortocircuito, sin normalizar (mm²). */
  seccionMinimaCortocircuito: number | null;
  /** Sección mínima normalizada por cada criterio (null = mayor que la última de la serie o no aplica). */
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
  if (!Number.isInteger(d.conductoresActivos) || d.conductoresActivos < 1) throw new ErrorCalculo('La cantidad de conductores activos debe ser un entero mayor o igual a 1.');
  if (!Number.isFinite(d.temperatura)) throw new ErrorCalculo('Ingresa la temperatura ambiente.');
  if (d.temperatura > 60) throw new ErrorCalculo('La tabla Nº4.7 del RIC N°04 llega hasta 60 °C; sobre esa temperatura no hay factor de corrección.');
  const clase = CLASE_TEMPERATURA[d.aislacion];
  if (!clase) throw new ErrorCalculo('Tipo de aislación inválido.');
  if (!AMPACIDAD_RIC[clase][d.metodo]) {
    throw new ErrorCalculo(`La tabla Nº4.4 no indica el método ${d.metodo} para cables de ${clase} °C. Elige otro método o un cable de 90 °C.`);
  }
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

/** Factor ft de la tabla Nº4.7 (por tramos de temperatura; se usa el tramo que contiene el valor). */
export function factorTemperaturaRic(aislacion: Aislacion, metodo: MetodoInstalacion, temperatura: number): number {
  const clase = CLASE_TEMPERATURA[aislacion];
  const columna = clase === 70 ? 1 : METODOS_ENTERRADOS.includes(metodo) ? 3 : 2;
  const fila = FACTOR_TEMPERATURA_RIC.find(([max]) => temperatura <= max) ?? FACTOR_TEMPERATURA_RIC[FACTOR_TEMPERATURA_RIC.length - 1]!;
  return fila[columna]!;
}

/** Factor fn de la tabla Nº4.6 por cantidad de conductores activos en un mismo ducto. */
export function factorCantidadRic(conductores: number): number {
  return FACTOR_CANTIDAD_RIC.find(([max]) => conductores <= max)![1];
}

/** Secciones de la serie elegida. */
export function seccionesSerie(serie: SerieSecciones): SeccionNormalizada[] {
  return SECCIONES_RIC.filter((s) => (serie === 'awg' ? s.awg !== null : s.awg === null));
}

/** Etiqueta de una sección: «2,5 mm²» o «AWG 14 (2,08 mm²)» / «250 kcmil (126,7 mm²)». */
export function etiquetaSeccion(mm2: number, awg: string | null): string {
  const m = `${mm2.toLocaleString('es-CL', { maximumFractionDigits: 2 })} mm²`;
  if (!awg) return m;
  return Number(awg) >= 250 ? `${awg} kcmil (${m})` : `AWG ${awg} (${m})`;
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

  const clase = CLASE_TEMPERATURA[d.aislacion];
  const factorTemperatura = factorTemperaturaRic(d.aislacion, d.metodo, d.temperatura);
  const factorCantidad = factorCantidadRic(d.conductoresActivos);
  const factorTotal = factorTemperatura * factorCantidad;

  if (d.temperatura < 5) advertencias.push('Temperatura bajo 5 °C: se usó el primer tramo de la tabla Nº4.7 (5–10 °C).');
  if (d.metodo === 'F') advertencias.push('La tabla Nº4.7 no indica una columna para el método F; se usó la de los métodos A1, A2, B1, B2 y E.');
  if (d.sistema === 'trifasico' && d.conductoresActivos < 3) advertencias.push('Un circuito trifásico tiene al menos 3 conductores activos; revisa la cantidad ingresada.');

  const proteccionSugerida = d.verificarProteccion ? proteccionNormalizada(corrienteDiseno) : null;
  if (d.verificarProteccion && proteccionSugerida === null) {
    advertencias.push(`La corriente de diseño supera la mayor protección normalizada considerada (${CORRIENTES_PROTECCION.at(-1)} A).`);
  }

  const k = K_CORTOCIRCUITO[d.aislacion];
  const seccionMinimaCortocircuito = d.cortocircuito ? (d.cortocircuito.corrienteKa * 1000 * Math.sqrt(d.cortocircuito.tiempoS)) / k : null;

  const tablaIz = AMPACIDAD_RIC[clase][d.metodo]!;
  const rho = RESISTIVIDAD_COBRE[clase];
  const filas: FilaSeccion[] = seccionesSerie(d.serie).map(({ mm2: seccion, awg }) => {
    const izTabla = tablaIz[SECCIONES_RIC.findIndex((s) => s.mm2 === seccion)] ?? null;
    const izCorregida = (izTabla ?? 0) * factorTotal;
    const r = (rho * d.longitud) / seccion;
    const x = (reactanciaOhmKm(seccion) * d.longitud) / 1000;
    const caidaV = factorCaida * corrienteDiseno * (r * fp + x * senoFi);
    const caidaPct = (caidaV / d.tension) * 100;
    return {
      seccion,
      awg,
      izTabla,
      izCorregida,
      caidaV,
      caidaPct,
      cumpleAmpacidad: izTabla !== null && izCorregida >= corrienteDiseno,
      cumpleCaida: caidaPct <= d.caidaMaxima,
      cumpleProteccion: d.verificarProteccion ? izTabla !== null && proteccionSugerida !== null && izCorregida >= proteccionSugerida : null,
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
    advertencias.push(
      `Ninguna sección de la serie (hasta ${d.serie === 'awg' ? '500 kcmil' : '300 mm²'}) cumple todos los criterios: evalúa conductores en paralelo (RIC N°04 §5.28, sobre 50 mm²), otro método de instalación o reducir la longitud.`,
    );
  }

  return {
    corrienteCarga,
    corrienteDiseno,
    factorTemperatura,
    factorCantidad,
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
