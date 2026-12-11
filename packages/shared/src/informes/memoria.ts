/**
 * Modelo común de memoria de cálculo: lo producen todas las extensiones y lo consumen
 * la exportación a Excel (.xlsx) y el informe imprimible. Sin dependencias de UI.
 */

export type ValorInforme = string | number | null;
export type EstadoVerificacion = 'cumple' | 'no_cumple' | 'no_aplica';

export type BloqueInforme =
  /** Pares etiqueta / valor / unidad. */
  | { tipo: 'datos'; titulo: string; filas: { etiqueta: string; valor: ValorInforme; unidad?: string; decimales?: number }[] }
  /** Tabla con encabezado; `decimales` por columna para números. */
  | { tipo: 'tabla'; titulo: string; columnas: string[]; filas: ValorInforme[][]; decimales?: (number | null)[]; destacar?: number[] }
  /** Verificaciones normativas con resultado. */
  | { tipo: 'verificaciones'; titulo: string; items: { criterio: string; valor: string; exigencia: string; estado: EstadoVerificacion; referencia?: string }[] }
  | { tipo: 'texto'; titulo: string; parrafos: string[] }
  /** Gráfico o figura en SVG (solo informe; en Excel se omite). */
  | { tipo: 'figura'; titulo: string; svg: string; pie?: string };

export interface MemoriaCalculo {
  /** Slug de la extensión que la generó. */
  extension: string;
  /** Nombre de la herramienta (p. ej. «Caída de tensión»). */
  herramienta: string;
  /** Identificación del cálculo (p. ej. «Alimentador TG → TDA-1»). */
  titulo: string;
  /** Resultado principal en una línea (para listados). */
  resumen: string;
  /** Cumplimiento global, si aplica. */
  cumple: boolean | null;
  /** Normas y pliegos aplicados. */
  normativa: string[];
  /** Edición de la normativa con que se calculó (por defecto, NORMATIVA_VIGENTE.codigo). */
  versionNormativa?: string;
  bloques: BloqueInforme[];
}

/**
 * Edición de la normativa que implementan hoy las extensiones. Cada cálculo guardado la registra
 * para saber con qué reglas se hizo si los pliegos cambian. Actualizar al adoptar una nueva edición.
 */
export const NORMATIVA_VIGENTE = {
  codigo: 'RIC-2020',
  descripcion: 'Pliegos técnicos normativos RIC (D.S. N°8/2019 del Ministerio de Energía, vigentes desde 2020)',
} as const;

/** Máximo de cálculos por envío al subir los guardados en el navegador a la cuenta. */
export const MAX_MEMORIAS_IMPORTACION = 200;

export interface DatosInstalador {
  nombre: string;
  rut: string;
  licenciaNumero: string;
  licenciaClase: string;
  email: string;
  telefono: string;
  empresa: string;
}

export interface DatosProyectoInforme {
  nombre: string;
  codigo: string;
  direccion: string;
  comuna: string;
  region: string;
  propietario: string;
  rutPropietario: string;
}

export interface DatosDocumento {
  numero: string;
  revision: string;
  /** Fecha ISO (AAAA-MM-DD). */
  fecha: string;
  observaciones: string;
}

export interface EncabezadoInforme {
  instalador: DatosInstalador;
  proyecto: DatosProyectoInforme;
  documento: DatosDocumento;
}

export const ESTADO_VERIFICACION_TEXTO: Record<EstadoVerificacion, string> = {
  cumple: 'Cumple',
  no_cumple: 'No cumple',
  no_aplica: 'No aplica',
};

export function estadoDe(ok: boolean | null | undefined): EstadoVerificacion {
  return ok === null || ok === undefined ? 'no_aplica' : ok ? 'cumple' : 'no_cumple';
}

/** Formato numérico chileno (coma decimal, punto de miles). */
export function numeroCl(n: number | null | undefined, decimales = 2): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return n.toLocaleString('es-CL', { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
}
