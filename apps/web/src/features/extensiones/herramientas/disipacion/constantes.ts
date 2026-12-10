import {
  MATERIALES_ENVOLVENTE,
  MONTAJES,
  type AlturaVerificacion,
  type DatosTablero,
  type MaterialEnvolvente,
  type ResultadoTablero,
  type TipoMontaje,
  type Ventilacion,
} from '@electricos/shared';
import type { Opcion } from '@/types/common';
import { parseNumero } from '../../utils/numeros';

export const OPCIONES_MATERIAL_ENVOLVENTE: Opcion[] = (Object.keys(MATERIALES_ENVOLVENTE) as MaterialEnvolvente[]).map((k) => ({
  value: k,
  label: `${MATERIALES_ENVOLVENTE[k].nombre} (k = ${String(MATERIALES_ENVOLVENTE[k].k).replace('.', ',')} W/m²K)`,
}));

export const OPCIONES_MONTAJE: Opcion[] = (Object.keys(MONTAJES).map(Number) as TipoMontaje[]).map((k) => ({ value: String(k), label: `${k} – ${MONTAJES[k].nombre}` }));

export const OPCIONES_ALTURA: Opcion[] = [
  { value: '1', label: '1,0·h (techo) — conservador' },
  { value: '0.75', label: '0,75·h' },
  { value: '0.5', label: '0,5·h (mitad)' },
];

export const OPCIONES_VENTILACION: Opcion[] = [
  { value: 'ninguna', label: 'Sin aberturas (hermético)' },
  { value: 'natural', label: 'Natural — aberturas de entrada y salida' },
  { value: 'forzada', label: 'Forzada — ventilador con filtro' },
];

export const OPCIONES_CONDICION: Opcion[] = [
  { value: 'existente', label: 'Existente (verificar)' },
  { value: 'dimensionar', label: 'A incorporar (dimensionar)' },
];

/** Fila editable de la tabla de pérdidas (valores como texto). */
export interface FilaPerdida {
  id: string;
  descripcion: string;
  cantidad: string;
  potenciaNominal: string;
  corrienteNominal: string;
  corrienteOperacion: string;
}

export interface IdentificacionTablero {
  tag: string;
  descripcion: string;
  ubicacion: string;
}

export interface FormularioTablero {
  identificacion: IdentificacionTablero;
  material: MaterialEnvolvente;
  montaje: string;
  alto: string;
  ancho: string;
  profundidad: string;
  tabiques: string;
  temperaturaAmbiente: string;
  temperaturaMaxima: string;
  alturaVerificacion: string;
  altitud: string;
  expuestoSol: boolean;
  gananciaSolar: string;
  ventilacion: 'ninguna' | 'natural' | 'forzada';
  condicion: 'existente' | 'dimensionar';
  entrada: string;
  salida: string;
  caudal: string;
  modoPerdidas: 'detalle' | 'total';
  perdidaTotal: string;
  filas: FilaPerdida[];
  porcentajeConductores: string;
  otras: string;
}

export const FORMULARIO_TABLERO_INICIAL: FormularioTablero = {
  identificacion: { tag: '', descripcion: '', ubicacion: '' },
  material: 'acero',
  montaje: '2',
  alto: '2000',
  ancho: '800',
  profundidad: '600',
  tabiques: '0',
  temperaturaAmbiente: '35',
  temperaturaMaxima: '55',
  alturaVerificacion: '1',
  altitud: '0',
  expuestoSol: false,
  gananciaSolar: '0',
  ventilacion: 'ninguna',
  condicion: 'existente',
  entrada: '300',
  salida: '330',
  caudal: '100',
  modoPerdidas: 'detalle',
  perdidaTotal: '500',
  filas: [
    { id: 'eq-1', descripcion: 'Interruptor principal (MCCB)', cantidad: '1', potenciaNominal: '25', corrienteNominal: '63', corrienteOperacion: '40' },
    { id: 'eq-2', descripcion: 'VDF 11 kW (pérdida total)', cantidad: '1', potenciaNominal: '450', corrienteNominal: '1', corrienteOperacion: '1' },
    { id: 'eq-3', descripcion: 'Fuente 24 VDC', cantidad: '1', potenciaNominal: '20', corrienteNominal: '1', corrienteOperacion: '1' },
    { id: 'eq-4', descripcion: 'Contactores / relés auxiliares', cantidad: '4', potenciaNominal: '2', corrienteNominal: '1', corrienteOperacion: '1' },
  ],
  porcentajeConductores: '30',
  otras: '0',
};

const num0 = (s: string) => {
  const n = parseNumero(s);
  return Number.isFinite(n) ? n : 0;
};

export function aEquipo(f: FilaPerdida) {
  return {
    descripcion: f.descripcion,
    cantidad: num0(f.cantidad),
    potenciaNominal: num0(f.potenciaNominal),
    corrienteNominal: num0(f.corrienteNominal),
    corrienteOperacion: num0(f.corrienteOperacion),
  };
}

function aVentilacion(f: FormularioTablero): Ventilacion {
  if (f.ventilacion === 'natural') {
    return f.condicion === 'existente'
      ? { tipo: 'natural', condicion: 'existente', entradaCm2: parseNumero(f.entrada), salidaCm2: parseNumero(f.salida) }
      : { tipo: 'natural', condicion: 'dimensionar' };
  }
  if (f.ventilacion === 'forzada') {
    return f.condicion === 'existente' ? { tipo: 'forzada', condicion: 'existente', caudalM3h: parseNumero(f.caudal) } : { tipo: 'forzada', condicion: 'dimensionar' };
  }
  return { tipo: 'ninguna' };
}

export function aDatosTablero(f: FormularioTablero): DatosTablero {
  return {
    alto: parseNumero(f.alto),
    ancho: parseNumero(f.ancho),
    profundidad: parseNumero(f.profundidad),
    montaje: Number(f.montaje) as TipoMontaje,
    tabiques: Number(f.tabiques),
    material: f.material,
    temperaturaAmbiente: parseNumero(f.temperaturaAmbiente),
    temperaturaMaxima: parseNumero(f.temperaturaMaxima),
    alturaVerificacion: Number(f.alturaVerificacion) as AlturaVerificacion,
    altitud: num0(f.altitud),
    gananciaSolar: f.expuestoSol ? num0(f.gananciaSolar) : 0,
    ventilacion: aVentilacion(f),
    perdidas:
      f.modoPerdidas === 'total'
        ? { modo: 'total', total: num0(f.perdidaTotal) }
        : { modo: 'detalle', equipos: f.filas.map(aEquipo), porcentajeConductores: num0(f.porcentajeConductores), otras: num0(f.otras) },
  };
}

export const ETIQUETA_ALTURA: Record<AlturaVerificacion, string> = { 0.5: '0,5·h', 0.75: '0,75·h', 1: '1,0·h' };

/** Tablero guardado en el listado. */
export interface TableroGuardado {
  id: string;
  fecha: string;
  identificacion: IdentificacionTablero;
  datos: DatosTablero;
  resultado: ResultadoTablero;
}

export const CLAVE_LISTADO_TABLEROS = 'sec-ext-disipacion-listado-v1';

/** Fundamento normativo del módulo (IEC TR 60890:2022), mostrado como referencia al usuario. */
export const FORMULAS_DISIPACION: Array<{ concepto: string; expresion: string; referencia: string; notas: string }> = [
  {
    "concepto": "Superficie efectiva de enfriamiento",
    "expresion": "Ae = Σ (A₀ · b)",
    "referencia": "cl. 5.3.2 · Fórmula (1) · Tabla 3",
    "notas": "b: techo expuesto 1,4 · techo cubierto 0,7 · caras laterales expuestas 0,9 · caras cubiertas 0,5 · caras laterales de tablero central 0,5 · piso no se considera."
  },
  {
    "concepto": "Factor altura/base",
    "expresion": "f = h^1,35 / Ab",
    "referencia": "cl. 5.3.4 · Fig. 4 y Fig. 6",
    "notas": "h = alto (m); Ab = w·d, superficie de la base (m²). Para Ae > 1,25 m²."
  },
  {
    "concepto": "Factor altura/ancho",
    "expresion": "g = h / w",
    "referencia": "cl. 5.3.4 · Fig. 8",
    "notas": "Para Ae ≤ 1,25 m² sin aberturas."
  },
  {
    "concepto": "Calentamiento a media altura",
    "expresion": "Δt0,5 = k · d · P^x",
    "referencia": "cl. 5.3.3 · Fórmula (2) · Tabla 1",
    "notas": "P = pérdida de potencia efectiva total (W)."
  },
  {
    "concepto": "Calentamiento en el techo",
    "expresion": "Δt1,0 = c · Δt0,5",
    "referencia": "cl. 5.3.4 · Fórmula (3) · Tabla 1",
    "notas": "c = factor de distribución de temperatura."
  },
  {
    "concepto": "Calentamiento a 3/4 de altura",
    "expresion": "Ae > 1,25: Δt0,75 = (Δt0,5 + Δt1,0) / 2\nAe ≤ 1,25: Δt0,75 = Δt1,0",
    "referencia": "cl. 5.3.5 · Fig. 1 y Fig. 2",
    "notas": "Curva característica recta entre 0,5·h y 1,0·h; en la base el calentamiento es cercano a cero."
  },
  {
    "concepto": "Exponente x",
    "expresion": "x = 0,804 (sin aberturas)\nx = 0,715 (con aberturas)",
    "referencia": "Tabla 1",
    "notas": "Relaciona el calentamiento con la pérdida de potencia."
  },
  {
    "concepto": "Factor de tabiques horizontales d",
    "expresion": "Sin aberturas (n=0…3): 1,00 · 1,05 · 1,15 · 1,30\nCon aberturas (n=0…3): 1,00 · 1,05 · 1,10 · 1,15",
    "referencia": "Tabla 4 · Tabla 5",
    "notas": "Solo Ae > 1,25 m²; máximo 3 tabiques."
  },
  {
    "concepto": "Constante de la envolvente k",
    "expresion": "k = f(Ae) · k = f(Ae, A entrada)",
    "referencia": "Fig. 3 · Fig. 5 · Fig. 7 (ecuaciones: Tablas 6, 8 y 10)",
    "notas": "Fig. 3: sin aberturas, Ae > 1,25 · Fig. 5: con aberturas (50–700 cm²) · Fig. 7: Ae ≤ 1,25."
  },
  {
    "concepto": "Factor de distribución c",
    "expresion": "c = f(f, montaje) · c = f(f, A entrada) · c = f(g)",
    "referencia": "Fig. 4 · Fig. 6 · Fig. 8 (ecuaciones: Tablas 7, 9 y 11)",
    "notas": "Fig. 4: curvas 1–5 según tipo de montaje."
  },
  {
    "concepto": "Temperatura del aire interior",
    "expresion": "T(y) = Ta + Δt(y)",
    "referencia": "cl. 1 · cl. 5.4 · cl. 7",
    "notas": "Ta: máx. media diaria 10–50 °C (cl. 1). Se compara con la T° admisible de cada equipo (cl. 7) y el límite de cl. 5.4."
  },
  {
    "concepto": "Capacidad máx. de disipación",
    "expresion": "Pmax = [ (Tadm − Ta) / (k · d · γ) ]^(1/x)\nγ = 1 (0,5h) · (1+c)/2 (0,75h) · c (1,0h)",
    "referencia": "Despeje de Fórmulas (2) y (3)",
    "notas": "Cálculo de la app a partir del método normativo."
  },
  {
    "concepto": "Pérdida a corriente de operación",
    "expresion": "P = Pn · (Ib / In)²",
    "referencia": "Anexo G.2 · Anexo I",
    "notas": "Pn: pérdida a corriente asignada (dato del fabricante). Conductores y barras: Anexo G.3/G.4 y Tablas I.1 a I.4."
  },
  {
    "concepto": "Caudal de ventilación forzada",
    "expresion": "V = f · (P − G · ΔT) / ΔT\nf = 3600 / (ρ · cp) ≈ 3,1 m³·K/(W·h) a nivel del mar",
    "referencia": "Anexo K (K.2) · Tabla K.1 (altitud) · Anexo F",
    "notas": "La app corrige f por la densidad del aire: f = 3,1·e^(h/8434). G = conductancia pasiva, se toma la menor entre k_mat·Ae y Pmax(IEC hermético)/ΔT (criterio conservador). k_mat: acero pintado 5,5 · inox 3,7 · aluminio 12 · Al doble pared 4,5 · poliéster/PC 3,5 W/m²K (valores típicos de fabricantes)."
  },
  {
    "concepto": "Capacidad de climatización",
    "expresion": "Qc = P − G · (Ti − Ta)",
    "referencia": "Balance térmico (práctica de fabricantes)",
    "notas": "Fuera del alcance de IEC TR 60890. Si Ta > Ti, la superficie aporta calor."
  },
  {
    "concepto": "Radiación solar · materiales · pared adyacente",
    "expresion": "—",
    "referencia": "cl. 6.3 · Anexo C (Tabla C.1) · Anexo D · Anexo H",
    "notas": "Efectos no incluidos en el cálculo base; se tratan como guía."
  },
  {
    "concepto": "Condiciones de verificación",
    "expresion": "—",
    "referencia": "cl. 4 · cl. 5.1",
    "notas": "Pérdidas declaradas por el fabricante y distribuidas en forma uniforme · circulación de aire sin obstáculos · ≤ 3 tabiques horizontales con ≥ 50 % de perforación · salida ≥ 1,1 × entrada · conductores > 200 A dispuestos para limitar pérdidas por corrientes parásitas e histéresis."
  },
  {
    "concepto": "Uso en verificación de diseño",
    "expresion": "—",
    "referencia": "IEC 61439-1:2020 §10.10",
    "notas": "La verificación de calentamiento puede hacerse por ensayo, cálculo o reglas de diseño; la elige el fabricante original. Validez de IEC TR 60890:2022 hasta 3 200 A."
  }
];
