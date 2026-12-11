import { ErrorCalculo, REQUISITOS_ILUMINACION_RIC10, type DatosAlumbrado } from '@electricos/shared';
import type { Opcion } from '@/types/common';
import type { FilaFundamento } from '../../components/FundamentoTabla';
import { parseNumero } from '../../utils/numeros';

export interface LuminariaCatalogo {
  id: string;
  nombre: string;
  flujo: number;
  potencia: number;
  apertura: number;
}

/** Luminarias genéricas de referencia (reemplazar por el modelo y fotometría del fabricante). */
export const LUMINARIAS_GENERICAS: LuminariaCatalogo[] = [
  { id: 'panel-60', nombre: 'Panel LED 60×60 embutido', flujo: 4000, potencia: 36, apertura: 110 },
  { id: 'lineal-120', nombre: 'Lineal LED 120 cm adosado', flujo: 4300, potencia: 36, apertura: 120 },
  { id: 'hermetica-150', nombre: 'Hermética LED IP65 150 cm', flujo: 6000, potencia: 48, apertura: 120 },
  { id: 'downlight-18', nombre: 'Downlight LED 18 W', flujo: 1800, potencia: 18, apertura: 90 },
  { id: 'downlight-spot', nombre: 'Downlight LED haz cerrado 12 W', flujo: 1100, potencia: 12, apertura: 40 },
  { id: 'campana-100', nombre: 'Campana LED industrial 100 W', flujo: 14000, potencia: 100, apertura: 90 },
  { id: 'campana-150-60', nombre: 'Campana LED industrial 150 W (60°)', flujo: 21000, potencia: 150, apertura: 60 },
];

export interface FormularioAlumbrado {
  identificacion: string;
  requisito: string;
  largo: string;
  ancho: string;
  altura: string;
  planoTrabajo: string;
  suspension: string;
  techo: string;
  paredes: string;
  suelo: string;
  iluminancia: string;
  uniformidad: string;
  luminaria: string;
  nombreLuminaria: string;
  flujo: string;
  potencia: string;
  apertura: string;
  mantenimiento: string;
  cuFabricante: string;
  forzarDistribucion: boolean;
  filas: string;
  columnas: string;
  tension: string;
  proteccion: string;
}

const lum0 = LUMINARIAS_GENERICAS[0]!;

export const FORMULARIO_ALUMBRADO_INICIAL: FormularioAlumbrado = {
  identificacion: 'Oficina abierta piso 2',
  requisito: '3-escritura',
  largo: '12',
  ancho: '8',
  altura: '2,8',
  planoTrabajo: '0,85',
  suspension: '0',
  techo: '0.7',
  paredes: '0.5',
  suelo: '0.2',
  iluminancia: '500',
  uniformidad: '0,6',
  luminaria: lum0.id,
  nombreLuminaria: lum0.nombre,
  flujo: String(lum0.flujo),
  potencia: String(lum0.potencia),
  apertura: String(lum0.apertura),
  mantenimiento: '0,8',
  cuFabricante: '',
  forzarDistribucion: false,
  filas: '3',
  columnas: '4',
  tension: '220',
  proteccion: '10',
};

const grupos = [...new Set(REQUISITOS_ILUMINACION_RIC10.map((r) => r.grupo))];
export const OPCIONES_REQUISITO: Opcion[] = [
  { value: '', label: 'Personalizado (sin requisito del Anexo 10.1)' },
  ...grupos.flatMap((g) =>
    REQUISITOS_ILUMINACION_RIC10.filter((r) => r.grupo === g).map((r) => ({ value: r.id, label: `${g} · ${r.recinto} — ${r.em} lx` })),
  ),
];

const refl = (vals: [string, string][]): Opcion[] => vals.map(([v, l]) => ({ value: v, label: l }));
export const OPCIONES_TECHO = refl([
  ['0.8', '80 % · blanco'],
  ['0.7', '70 % · claro'],
  ['0.5', '50 % · medio'],
  ['0.3', '30 % · oscuro'],
]);
export const OPCIONES_PAREDES = refl([
  ['0.7', '70 % · blanco'],
  ['0.5', '50 % · claro'],
  ['0.3', '30 % · medio'],
  ['0.1', '10 % · oscuro'],
]);
export const OPCIONES_SUELO = refl([
  ['0.3', '30 % · claro'],
  ['0.2', '20 % · medio'],
  ['0.1', '10 % · oscuro'],
]);

export const OPCIONES_LUMINARIA: Opcion[] = [
  ...LUMINARIAS_GENERICAS.map((l) => ({ value: l.id, label: `${l.nombre} · ${l.potencia} W · ${l.flujo.toLocaleString('es-CL')} lm` })),
  { value: 'personalizada', label: 'Otra luminaria (datos del fabricante)' },
];

export const OPCIONES_PROTECCION_ALUMBRADO: Opcion[] = ['6', '10', '16', '20'].map((v) => ({ value: v, label: `${v} A` }));

function numero(texto: string, campo: string): number {
  const n = parseNumero(texto);
  if (!Number.isFinite(n)) throw new ErrorCalculo(`Ingresa ${campo}.`);
  return n;
}

export function aDatosAlumbrado(f: FormularioAlumbrado): DatosAlumbrado {
  const u0 = f.uniformidad.trim() === '' ? undefined : numero(f.uniformidad, 'la uniformidad mínima');
  return {
    largo: numero(f.largo, 'el largo'),
    ancho: numero(f.ancho, 'el ancho'),
    altura: numero(f.altura, 'la altura'),
    planoTrabajo: numero(f.planoTrabajo, 'la altura del plano de trabajo'),
    suspension: numero(f.suspension || '0', 'la suspensión'),
    reflectancias: { techo: Number(f.techo), paredes: Number(f.paredes), suelo: Number(f.suelo) },
    iluminanciaObjetivo: numero(f.iluminancia, 'la iluminancia objetivo'),
    uniformidadMinima: u0,
    luminaria: {
      nombre: f.nombreLuminaria.trim() || 'Luminaria',
      flujo: numero(f.flujo, 'el flujo de la luminaria'),
      potencia: numero(f.potencia, 'la potencia de la luminaria'),
      apertura: numero(f.apertura, 'la apertura del haz'),
    },
    factorMantenimiento: numero(f.mantenimiento, 'el factor de mantenimiento'),
    factorUtilizacion: f.cuFabricante.trim() === '' ? undefined : numero(f.cuFabricante, 'el factor de utilización'),
    distribucion: f.forzarDistribucion ? { filas: numero(f.filas, 'las filas'), columnas: numero(f.columnas, 'las columnas') } : undefined,
    circuito: { tension: numero(f.tension, 'la tensión del circuito'), proteccion: numero(f.proteccion, 'la protección del circuito') },
  };
}

export const FORMULAS_ALUMBRADO: FilaFundamento[] = [
  { concepto: 'Niveles mínimos', expresion: 'Ēm, UGRL, U0, Ra por recinto', referencia: 'RIC N°10 §5.3 y Anexo 10.1', notas: 'Iluminancia media mantenida en el plano de trabajo, basada en UNE-EN 12464-1. El proyecto debe indicar Em, UGR, Ra y VEEI por zona.' },
  { concepto: 'Índice del local', expresion: 'K = L·A / (h·(L + A))', referencia: 'Método de los lúmenes (CIE 40)', notas: 'h: altura de montaje sobre el plano de trabajo.' },
  { concepto: 'Cantidad de luminarias', expresion: 'N = Em · S / (Φ · CU · fm)', referencia: 'Método de los lúmenes', notas: 'CU: factor de utilización (tabla del fabricante); fm: factor de mantenimiento (RIC N°10 Anexo 10.2 §4.8).' },
  { concepto: 'Iluminancia punto a punto', expresion: 'E = I(γ)·cos γ / d² · I(γ) = I0·cosᵐγ\nI0 = Φ·(m+1)/(2π)', referencia: 'Ley del inverso del cuadrado', notas: 'Componente directa; m según la apertura del haz. Se suma una componente indirecta uniforme que completa el flujo útil del método de los lúmenes.' },
  { concepto: 'Uniformidad', expresion: 'U0 = Emín / Ēm', referencia: 'RIC N°10 Anexo 10.1 / EN 12464-1', notas: 'Calculada en una malla con p = 0,2·5^log10(d) (EN 12464-1:2021 §4.4).' },
  { concepto: 'Eficiencia energética', expresion: 'VEEI = P · 100 / (S · Ēm)', referencia: 'RIC N°10 §5.3', notas: 'W/m² por cada 100 lx. El pliego exige informarlo; no fija un valor límite.' },
  { concepto: 'Circuitos de alumbrado', expresion: 'Σ P ≤ 0,9 · U · In', referencia: 'RIC N°10 §5.1.4.4', notas: 'La suma de potencias de los centros iguala el 90 % de la capacidad nominal del circuito (definida por su protección).' },
];
