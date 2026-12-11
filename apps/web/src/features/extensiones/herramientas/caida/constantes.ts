import {
  ErrorCalculo,
  etiquetaSeccion,
  LIMITE_CAIDA_ALIMENTADOR_RIC,
  LIMITE_CAIDA_TOTAL_RIC,
  SECCIONES_RIC,
  type DatosCaidaTension,
  type MaterialConductor,
  type SistemaElectrico,
  type TipoTramo,
} from '@electricos/shared';
import type { Opcion } from '@/types/common';
import type { FilaFundamento } from '../../components/FundamentoTabla';
import { parseNumero } from '../../utils/numeros';

export interface FormularioTramo {
  clave: string;
  nombre: string;
  tipo: TipoTramo;
  sistema: SistemaElectrico;
  tension: string;
  tipoEntrada: 'corriente' | 'potencia';
  corriente: string;
  potencia: string;
  factorPotencia: string;
  longitud: string;
  seccion: string;
  material: MaterialConductor;
  temperatura: string;
  paralelos: string;
}

export interface FormularioCaida {
  identificacion: string;
  limiteTramo: string;
  limiteTotal: string;
  tramos: FormularioTramo[];
}

let contador = 0;
export const claveTramo = () => `t${++contador}`;

export function tramoNuevo(p: Partial<FormularioTramo> = {}): FormularioTramo {
  return {
    clave: claveTramo(),
    nombre: '',
    tipo: 'circuito',
    sistema: 'monofasico',
    tension: '220',
    tipoEntrada: 'corriente',
    corriente: '10',
    potencia: '2',
    factorPotencia: '0,95',
    longitud: '25',
    seccion: '2.5',
    material: 'cu',
    temperatura: '70',
    paralelos: '1',
    ...p,
  };
}

export const FORMULARIO_CAIDA_INICIAL: FormularioCaida = {
  identificacion: 'Ruta crítica TG → C-12',
  limiteTramo: String(LIMITE_CAIDA_ALIMENTADOR_RIC),
  limiteTotal: String(LIMITE_CAIDA_TOTAL_RIC),
  tramos: [
    tramoNuevo({ nombre: 'Empalme → TG', tipo: 'alimentador', sistema: 'trifasico', tension: '380', tipoEntrada: 'potencia', potencia: '30', factorPotencia: '0,9', longitud: '15', seccion: '16' }),
    tramoNuevo({ nombre: 'TG → TDA-1', tipo: 'subalimentador', sistema: 'trifasico', tension: '380', tipoEntrada: 'corriente', corriente: '24,5', factorPotencia: '0,9', longitud: '35', seccion: '6' }),
    tramoNuevo({ nombre: 'TDA-1 → C-12', tipo: 'circuito', longitud: '28', seccion: '2.5', corriente: '12' }),
  ],
};

export const OPCIONES_TIPO_TRAMO: Opcion[] = [
  { value: 'alimentador', label: 'Alimentador' },
  { value: 'subalimentador', label: 'Subalimentador' },
  { value: 'circuito', label: 'Circuito final' },
];

export const OPCIONES_SISTEMA_CAIDA: Opcion[] = [
  { value: 'trifasico', label: 'Trifásico 3Ø' },
  { value: 'monofasico', label: 'Monofásico 1Ø' },
  { value: 'bifasico', label: 'Bifásico 2Ø' },
];

export const OPCIONES_MATERIAL: Opcion[] = [
  { value: 'cu', label: 'Cobre' },
  { value: 'al', label: 'Aluminio' },
];

export const OPCIONES_TEMPERATURA: Opcion[] = [
  { value: '70', label: '70 °C (PVC, plena carga)' },
  { value: '90', label: '90 °C (XLPE/EPR, plena carga)' },
  { value: '20', label: '20 °C (en frío, referencial)' },
];

export const OPCIONES_SECCION: Opcion[] = SECCIONES_RIC.map((s) => ({ value: String(s.mm2), label: etiquetaSeccion(s.mm2, s.awg) }));

export const TENSION_POR_SISTEMA: Record<SistemaElectrico, string> = { trifasico: '380', monofasico: '220', bifasico: '380' };

function numero(texto: string, campo: string): number {
  const n = parseNumero(texto);
  if (!Number.isFinite(n)) throw new ErrorCalculo(`Ingresa ${campo}.`);
  return n;
}

export function aDatosCaida(f: FormularioCaida): DatosCaidaTension {
  return {
    limiteTramo: numero(f.limiteTramo, 'el límite por tramo'),
    limiteTotal: numero(f.limiteTotal, 'el límite total'),
    tramos: f.tramos.map((t, i) => {
      const n = `tramo ${i + 1}`;
      return {
        nombre: t.nombre.trim() || `Tramo ${i + 1}`,
        tipo: t.tipo,
        sistema: t.sistema,
        tension: numero(t.tension, `la tensión del ${n}`),
        entrada: t.tipoEntrada === 'potencia' ? { tipo: 'potencia', potenciaKw: numero(t.potencia, `la potencia del ${n}`) } : { tipo: 'corriente', corriente: numero(t.corriente, `la corriente del ${n}`) },
        factorPotencia: numero(t.factorPotencia, `el factor de potencia del ${n}`),
        longitud: numero(t.longitud, `la longitud del ${n}`),
        seccion: numero(t.seccion, `la sección del ${n}`),
        material: t.material,
        temperaturaConductor: numero(t.temperatura, `la temperatura del ${n}`),
        paralelos: numero(t.paralelos, `los conductores en paralelo del ${n}`),
      };
    }),
  };
}

export const FORMULAS_CAIDA: FilaFundamento[] = [
  {
    concepto: 'Límite por alimentador',
    expresion: 'ΔV% ≤ 3 %',
    referencia: 'RIC N°03 §5.1.3',
    notas: 'Alimentadores y subalimentadores, con la corriente máxima que circula por ellos, referidos a la tensión nominal de la alimentación.',
  },
  { concepto: 'Límite total', expresion: 'Σ ΔV% ≤ 5 %', referencia: 'RIC N°03 §5.1.3', notas: 'Caída total en el punto más desfavorable de la instalación (empalme hasta el último punto del circuito).' },
  {
    concepto: 'Caída de tensión',
    expresion: 'ΔV = k · I · L · (R·cos φ + X·sen φ)\nk = √3 (3Ø) · 2 (1Ø y 2Ø)',
    referencia: 'IEC 60364-5-52 Anexo G',
    notas: 'L en km; R y X en Ω/km por conductor. Con n conductores en paralelo por fase: R/n y X/n.',
  },
  {
    concepto: 'Resistencia',
    expresion: 'R = ρ20 · (1 + α·(θ − 20)) / S\nCu: ρ20 = 1/56, α = 0,00393\nAl: ρ20 = 1/35, α = 0,00403',
    referencia: 'IEC 60228',
    notas: 'Se usa la temperatura de servicio del conductor (70 °C PVC, 90 °C XLPE) para la condición de plena carga.',
  },
  { concepto: 'Reactancia', expresion: 'X ≈ 0,10 Ω/km (≤ 10 mm²) · 0,09 (≤ 50) · 0,08 (≤ 150) · 0,07', referencia: 'Valores típicos de cables BT', notas: 'Cables en contacto o en un mismo ducto. Para tendidos separados la reactancia es mayor.' },
  { concepto: 'Corriente desde potencia', expresion: 'I = P / (√3 · U · cos φ) (3Ø)\nI = P / (U · cos φ) (1Ø)', referencia: '—', notas: 'U entre fases en 3Ø y 2Ø; fase-neutro en 1Ø.' },
  { concepto: 'Paralelo de conductores', expresion: 'S ≥ 50 mm²', referencia: 'RIC N°04 §5.28', notas: 'Solo se admiten conductores en paralelo desde 50 mm², de igual largo, material, sección y aislación.' },
];
