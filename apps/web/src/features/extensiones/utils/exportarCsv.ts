/**
 * Descarga una tabla como CSV compatible con Excel en configuración regional chilena
 * (separador «;», coma decimal y BOM UTF-8 para que se lean bien los acentos).
 */
export type CeldaCsv = string | number | null | undefined;

function celda(v: CeldaCsv): string {
  if (v === null || v === undefined) return '';
  const texto = typeof v === 'number' ? (Number.isFinite(v) ? String(v).replace('.', ',') : '') : v;
  return /[";\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

export function generarCsv(filas: CeldaCsv[][]): string {
  return filas.map((f) => f.map(celda).join(';')).join('\r\n');
}

export function descargarCsv(nombreArchivo: string, filas: CeldaCsv[][]): void {
  const blob = new Blob(['﻿' + generarCsv(filas)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreArchivo.endsWith('.csv') ? nombreArchivo : `${nombreArchivo}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Fecha local AAAA-MM-DD para nombres de archivo. */
export function fechaArchivo(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
