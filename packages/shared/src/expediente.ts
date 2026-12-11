/**
 * Expediente del proyecto: un ZIP con la revisión vigente de cada documento ordenada por categoría,
 * un índice legible (LEEME.txt) y otro para planillas (indice.csv). Lo usan la API y la demostración.
 */
import { extensionDe, sanearNombreArchivo } from './archivos';
import { crearZip } from './informes/xlsx';

export interface DocumentoExpediente {
  nombre: string;
  /** Etiqueta de la categoría, ej. "Memoria de cálculo" */
  categoria: string;
  revision: string;
  comentario?: string;
  archivoNombre: string;
  /** ISO */
  fecha: string;
  autor: string;
  tamano: number;
  sha256?: string;
  /** Requisito del tipo TE que cubre (nombre), si aplica */
  requisito?: string;
}

export interface RequisitoExpediente {
  nombre: string;
  obligatorio: boolean;
  /** Nombre del documento que lo cubre (vacío = faltante) */
  documento?: string;
}

export interface DatosExpediente {
  codigo: string;
  nombre: string;
  tipoTE: string;
  estado: string;
  propietario: string;
  empresa?: string;
  cliente: string;
  direccion: string;
  potenciaKw: number;
  folioSec?: string;
  requisitos: RequisitoExpediente[];
  /** En el orden en que deben aparecer (las categorías se numeran según su primera aparición) */
  documentos: DocumentoExpediente[];
  generado: Date;
  /** Zona horaria para las fechas del índice */
  zonaHoraria?: string;
}

/** Archivo de un documento; `null` si no se pudo obtener (queda anotado en el índice). */
export type ArchivoExpediente = Uint8Array | null;

/** Nombre legible para carpetas y archivos del ZIP: conserva espacios y tildes, quita lo no válido en Windows. */
function nombreSeguro(texto: string, largo: number): string {
  const limpio = texto
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '')
    .slice(0, largo)
    .trim();
  return limpio || 'documento';
}

const fecha = (iso: string | Date, zona?: string) =>
  new Intl.DateTimeFormat('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: zona }).format(new Date(iso)).replace(',', '');

/** Rutas únicas dentro del ZIP: "01 Planos/Plano de planta - Rev B.pdf". */
export function rutasExpediente(documentos: Pick<DocumentoExpediente, 'nombre' | 'categoria' | 'revision' | 'archivoNombre'>[]): string[] {
  const carpetas = new Map<string, string>();
  const usadas = new Set<string>();
  return documentos.map((d) => {
    if (!carpetas.has(d.categoria)) carpetas.set(d.categoria, `${String(carpetas.size + 1).padStart(2, '0')} ${nombreSeguro(d.categoria, 60)}`);
    const ext = extensionDe(d.archivoNombre);
    const base = nombreSeguro(`${d.nombre} - Rev ${d.revision}`, 100);
    let ruta = `${carpetas.get(d.categoria)}/${base}${ext ? `.${ext}` : ''}`;
    for (let i = 2; usadas.has(ruta.toLowerCase()); i++) ruta = `${carpetas.get(d.categoria)}/${base} (${i})${ext ? `.${ext}` : ''}`;
    usadas.add(ruta.toLowerCase());
    return ruta;
  });
}

const csv = (v: string | number | undefined) => {
  const s = String(v ?? '');
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Índice legible del expediente. `faltan[i]` indica si el archivo i no se pudo incluir. */
export function leemeExpediente(d: DatosExpediente, rutas: string[], faltan: boolean[]): string {
  const z = d.zonaHoraria;
  const linea = (k: string, v: string | number | undefined) => (v === undefined || v === '' ? [] : [`${k.padEnd(14)}${v}`]);
  const obligatorios = d.requisitos.filter((r) => r.obligatorio);
  const cubiertos = obligatorios.filter((r) => r.documento).length;
  const partes = [
    `EXPEDIENTE DEL PROYECTO ${d.codigo}`,
    '='.repeat(60),
    ...linea('Proyecto', d.nombre),
    ...linea('Tipo TE', d.tipoTE),
    ...linea('Estado', d.estado),
    ...linea('Folio SEC', d.folioSec),
    ...linea('Propietario', d.propietario),
    ...linea('Empresa', d.empresa),
    ...linea('Cliente', d.cliente),
    ...linea('Dirección', d.direccion),
    ...linea('Potencia', `${d.potenciaKw.toLocaleString('es-CL')} kW`),
    ...linea('Generado', fecha(d.generado, z)),
    '',
    `DOCUMENTOS REQUERIDOS (${cubiertos} de ${obligatorios.length} obligatorios cargados)`,
    '-'.repeat(60),
    ...(d.requisitos.length
      ? d.requisitos.map((r) => `[${r.documento ? 'x' : ' '}] ${r.nombre}${r.obligatorio ? '' : ' (opcional)'}${r.documento ? ` → ${r.documento}` : ' — FALTA'}`)
      : ['(el tipo TE no define documentos requeridos)']),
    '',
    `ARCHIVOS INCLUIDOS (revisión vigente de cada documento): ${d.documentos.length - faltan.filter(Boolean).length} de ${d.documentos.length}`,
    '-'.repeat(60),
    ...(d.documentos.length
      ? d.documentos.flatMap((doc, i) => [
          `${rutas[i]}${faltan[i] ? '   ** NO INCLUIDO: el archivo no está disponible **' : ''}`,
          `    ${doc.nombre} · Rev. ${doc.revision} · ${fecha(doc.fecha, z)} · ${doc.autor}${doc.sha256 ? ` · SHA-256 ${doc.sha256}` : ''}`,
          ...(doc.comentario ? [`    ${doc.comentario}`] : []),
        ])
      : ['(el proyecto no tiene documentos cargados)']),
    '',
    'Generado por la Plataforma Eléctricos SEC.',
    '',
  ];
  return partes.join('\r\n');
}

/** Índice para planillas (separado por punto y coma, con BOM para que Excel lea las tildes). */
export function indiceCsvExpediente(d: DatosExpediente, rutas: string[], faltan: boolean[]): string {
  const filas = [
    ['Archivo', 'Documento', 'Categoría', 'Revisión', 'Fecha', 'Autor', 'Requisito', 'Tamaño (bytes)', 'SHA-256', 'Incluido'],
    ...d.documentos.map((doc, i) => [rutas[i]!, doc.nombre, doc.categoria, doc.revision, fecha(doc.fecha, d.zonaHoraria), doc.autor, doc.requisito ?? '', doc.tamano, doc.sha256 ?? '', faltan[i] ? 'No' : 'Sí']),
  ];
  return '﻿' + filas.map((f) => f.map(csv).join(';')).join('\r\n') + '\r\n';
}

/** Nombre sugerido del ZIP: "PRY-2026-001 Casa Pérez - expediente.zip". */
export function nombreZipExpediente(d: Pick<DatosExpediente, 'codigo' | 'nombre'>): string {
  return sanearNombreArchivo(`${d.codigo} ${d.nombre} - expediente.zip`, 120);
}

/** Arma el ZIP. `archivos[i]` corresponde a `datos.documentos[i]`. */
export function armarExpediente(datos: DatosExpediente, archivos: ArchivoExpediente[]): Uint8Array {
  const rutas = rutasExpediente(datos.documentos);
  const faltan = datos.documentos.map((_, i) => !archivos[i]);
  const texto = (s: string) => new TextEncoder().encode(s);
  return crearZip([
    { nombre: 'LEEME.txt', datos: texto(leemeExpediente(datos, rutas, faltan)) },
    { nombre: 'indice.csv', datos: texto(indiceCsvExpediente(datos, rutas, faltan)) },
    ...datos.documentos.flatMap((_, i) => (archivos[i] ? [{ nombre: rutas[i]!, datos: archivos[i]! }] : [])),
  ]);
}
