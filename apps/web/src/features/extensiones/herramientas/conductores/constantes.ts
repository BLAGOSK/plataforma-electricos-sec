import {
  DESCRIPCION_METODO,
  type Aislacion,
  type DatosConductor,
  type MaterialConductor,
  type MetodoInstalacion,
  type ResultadoConductor,
  type SistemaElectrico,
} from '@electricos/shared';
import type { Opcion } from '@/types/common';
import { parseNumero } from '../../utils/numeros';

export const OPCIONES_SISTEMA: Opcion[] = [
  { value: 'trifasico', label: 'Trifásico (3Ø)' },
  { value: 'monofasico', label: 'Monofásico (1Ø, fase + neutro)' },
  { value: 'bifasico', label: 'Bifásico (2Ø, dos fases)' },
];

export const OPCIONES_MATERIAL: Opcion[] = [
  { value: 'Cu', label: 'Cobre (Cu)' },
  { value: 'Al', label: 'Aluminio (Al)' },
];

export const OPCIONES_AISLACION: Opcion[] = [
  { value: 'PVC70', label: 'PVC 70 °C — THW-2, H07V' },
  { value: 'PVC75', label: 'PVC 75 °C — THWN' },
  { value: 'XLPE90', label: 'XLPE / EPR 90 °C — THHW, RV-K' },
];

export const OPCIONES_METODO: Opcion[] = [
  { value: 'A1', label: 'A1 – Ducto en muro aislado (unipolar)' },
  { value: 'A2', label: 'A2 – Ducto en muro aislado (multipolar)' },
  { value: 'B1', label: 'B1 – Ducto embutido/adosado (unipolar)' },
  { value: 'B2', label: 'B2 – Ducto embutido/adosado (multipolar)' },
  { value: 'C', label: 'C – Sobre muro / bandeja perforada' },
  { value: 'D', label: 'D – Enterrado en suelo' },
  { value: 'E', label: 'E – Bandeja al aire, cable multipolar' },
  { value: 'F', label: 'F – Al aire, unipolares en contacto' },
];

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
  material: MaterialConductor;
  aislacion: Aislacion;
  metodo: MetodoInstalacion;
  circuitosAgrupados: string;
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
  material: 'Cu',
  aislacion: 'PVC70',
  metodo: 'B2',
  circuitosAgrupados: '1',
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
    material: f.material,
    aislacion: f.aislacion,
    metodo: f.metodo,
    circuitosAgrupados: parseNumero(f.circuitosAgrupados),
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

export const CLAVE_LISTADO_CIRCUITOS = 'sec-ext-conductores-listado-v1';
