import {
  CABLES_AISLACION,
  DESCRIPCION_METODO,
  etiquetaSeccion,
  metodosDisponibles,
  SECCIONES_RIC,
  type Aislacion,
  type DatosConductor,
  type MetodoInstalacion,
  type ResultadoConductor,
  type SerieSecciones,
  type SistemaElectrico,
} from '@electricos/shared';
import type { Opcion } from '@/types/common';
import { parseNumero } from '../../utils/numeros';

export const OPCIONES_SISTEMA: Opcion[] = [
  { value: 'trifasico', label: 'Trifásico (3Ø)' },
  { value: 'monofasico', label: 'Monofásico (1Ø, fase + neutro)' },
  { value: 'bifasico', label: 'Bifásico (2Ø, dos fases)' },
];

export const OPCIONES_AISLACION: Opcion[] = [
  { value: 'T70', label: `70 °C — ${CABLES_AISLACION.T70}` },
  { value: 'T90_TERMOPLASTICO', label: `90 °C termoplástico — ${CABLES_AISLACION.T90_TERMOPLASTICO}` },
  { value: 'T90_TERMOESTABLE', label: `90 °C XLPE/EPR — ${CABLES_AISLACION.T90_TERMOESTABLE}` },
];

const NOMBRE_METODO: Record<MetodoInstalacion, string> = {
  A1: 'A1 – Monopolares en ducto embutido',
  A2: 'A2 – Multiconductor en ducto embutido',
  B1: 'B1 – Monopolares en ducto o bandeja adosada',
  B2: 'B2 – Multiconductor en ducto o bandeja adosada',
  D1: 'D1 – En ductos enterrados',
  D2: 'D2 – Directamente enterrados',
  E: 'E – Multiconductor al aire / bandeja perforada',
  F: 'F – Monopolares en contacto al aire / bandeja',
};

/** Métodos de la tabla Nº4.4 disponibles para la aislación elegida. */
export function opcionesMetodo(aislacion: Aislacion): Opcion[] {
  return metodosDisponibles(aislacion).map((m) => ({ value: m, label: NOMBRE_METODO[m] }));
}

export const OPCIONES_SERIE: Opcion[] = [
  { value: 'mm2', label: 'Milimétrica (mm²)' },
  { value: 'awg', label: 'AWG / kcmil' },
];

/** Conductores activos por defecto según el sistema (el neutro de un trifásico no se cuenta). */
export const CONDUCTORES_POR_SISTEMA: Record<SistemaElectrico, string> = { trifasico: '3', monofasico: '2', bifasico: '2' };

export const OPCIONES_TIPO_CIRCUITO: Opcion[] = ['Alimentador', 'Subalimentador', 'Circuito final', 'Alumbrado', 'Fuerza'].map((v) => ({ value: v, label: v }));

export type TipoCarga = 'general' | 'motor' | 'motor_continuo' | 'resistiva';

export const OPCIONES_TIPO_CARGA: Opcion[] = [
  { value: 'general', label: 'General / alumbrado' },
  { value: 'motor', label: 'Motor (× 1,25 In)' },
  { value: 'motor_continuo', label: 'Motor servicio continuo (× 1,15)' },
  { value: 'resistiva', label: 'Resistiva (cos φ = 1)' },
];

/** Valores que se aplican al elegir el tipo de carga. */
export const PRESET_TIPO_CARGA: Record<TipoCarga, { factorServicio: string; factorPotencia?: string }> = {
  general: { factorServicio: '1' },
  motor: { factorServicio: '1,25', factorPotencia: '0,85' },
  motor_continuo: { factorServicio: '1,15', factorPotencia: '0,85' },
  resistiva: { factorServicio: '1', factorPotencia: '1' },
};

export const OPCIONES_CAIDA: Opcion[] = [
  { value: '3', label: '3 % — empalme a tablero / alimentador' },
  { value: '5', label: '5 % — total hasta el punto más desfavorable' },
  { value: '2', label: '2 % — tramo crítico' },
  { value: 'otra', label: 'Personalizado' },
];

export { DESCRIPCION_METODO };

export interface IdentificacionCircuito {
  numero: string;
  tag: string;
  tipo: string;
  desde: string;
  hasta: string;
  canalizacion: string;
}

export interface FormularioConductor {
  identificacion: IdentificacionCircuito;
  sistema: SistemaElectrico;
  tension: string;
  tipoEntrada: 'potencia' | 'corriente';
  potencia: string;
  corriente: string;
  factorPotencia: string;
  factorDemanda: string;
  tipoCarga: TipoCarga;
  factorServicio: string;
  aislacion: Aislacion;
  metodo: MetodoInstalacion;
  serie: SerieSecciones;
  conductoresActivos: string;
  temperatura: string;
  longitud: string;
  caida: string;
  caidaOtra: string;
  verificarProteccion: boolean;
  incluirCortocircuito: boolean;
  cortocircuitoKa: string;
  tiempoDespeje: string;
}

export const FORMULARIO_INICIAL: FormularioConductor = {
  identificacion: { numero: '', tag: '', tipo: 'Alimentador', desde: '', hasta: '', canalizacion: '' },
  sistema: 'trifasico',
  tension: '380',
  tipoEntrada: 'potencia',
  potencia: '15',
  corriente: '30',
  factorPotencia: '0,85',
  factorDemanda: '1',
  tipoCarga: 'general',
  factorServicio: '1',
  aislacion: 'T90_TERMOPLASTICO',
  metodo: 'B1',
  serie: 'mm2',
  conductoresActivos: '3',
  temperatura: '30',
  longitud: '50',
  caida: '5',
  caidaOtra: '4',
  verificarProteccion: true,
  incluirCortocircuito: false,
  cortocircuitoKa: '5',
  tiempoDespeje: '0,5',
};

/** Convierte el formulario (textos) en los datos del cálculo. */
export function aDatosConductor(f: FormularioConductor): DatosConductor {
  return {
    sistema: f.sistema,
    tension: parseNumero(f.tension),
    entrada: f.tipoEntrada === 'potencia' ? { tipo: 'potencia', potenciaKw: parseNumero(f.potencia) } : { tipo: 'corriente', corriente: parseNumero(f.corriente) },
    factorPotencia: parseNumero(f.factorPotencia),
    factorDemanda: parseNumero(f.factorDemanda),
    factorServicio: parseNumero(f.factorServicio),
    aislacion: f.aislacion,
    metodo: f.metodo,
    serie: f.serie,
    conductoresActivos: parseNumero(f.conductoresActivos),
    temperatura: parseNumero(f.temperatura),
    longitud: parseNumero(f.longitud),
    caidaMaxima: parseNumero(f.caida === 'otra' ? f.caidaOtra : f.caida),
    verificarProteccion: f.verificarProteccion,
    cortocircuito: f.incluirCortocircuito ? { corrienteKa: parseNumero(f.cortocircuitoKa), tiempoS: parseNumero(f.tiempoDespeje) } : undefined,
  };
}

/** Circuito guardado en el listado. */
export interface CircuitoGuardado {
  id: string;
  fecha: string;
  identificacion: IdentificacionCircuito;
  datos: DatosConductor;
  resultado: ResultadoConductor;
}

export const CLAVE_LISTADO_CIRCUITOS = 'sec-ext-conductores-listado-v2';

/** Texto de una sección de la tabla Nº4.4 («4 mm²», «AWG 12 (3,31 mm²)»), o «Ninguna» si no hay sección que cumpla. */
export function textoSeccion(mm2: number | null): string {
  if (mm2 === null) return 'Ninguna';
  return etiquetaSeccion(mm2, SECCIONES_RIC.find((s) => s.mm2 === mm2)?.awg ?? null);
}

/** Etiqueta corta de la aislación para listados. */
export const AISLACION_CORTA: Record<Aislacion, string> = { T70: '70 °C', T90_TERMOPLASTICO: '90 °C THHN', T90_TERMOESTABLE: '90 °C XLPE' };
