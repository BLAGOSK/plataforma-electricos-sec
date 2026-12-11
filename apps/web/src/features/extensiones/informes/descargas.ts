import { generarXlsx, libroMemorias, type EncabezadoInforme, type MemoriaCalculo } from '@electricos/shared';
import { fechaArchivo } from '../utils/exportarCsv';
import { generarInformeHtml } from './informeHtml';

function descargar(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Nombre de archivo seguro a partir de un texto. */
export function nombreArchivo(base: string): string {
  const limpio = base
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9-_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  return `${limpio || 'memoria'}_${fechaArchivo()}`;
}

/** Descarga las memorias como libro Excel (.xlsx). */
export function descargarExcel(memorias: MemoriaCalculo[], encabezado: EncabezadoInforme) {
  const bytes = generarXlsx(libroMemorias(memorias, encabezado));
  const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const base = memorias.length === 1 ? `${memorias[0]!.herramienta}_${memorias[0]!.titulo}` : `memoria_calculo_${encabezado.proyecto.codigo || encabezado.proyecto.nombre}`;
  descargar(blob, `${nombreArchivo(base)}.xlsx`);
}

/**
 * Abre el informe en una pestaña nueva lista para imprimir o guardar como PDF.
 * Devuelve false si el navegador bloqueó la ventana (entonces se descarga como .html).
 */
export function abrirInforme(memorias: MemoriaCalculo[], encabezado: EncabezadoInforme): boolean {
  const html = generarInformeHtml(memorias, encabezado);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const w = window.open(url, '_blank');
  if (!w) {
    URL.revokeObjectURL(url);
    descargar(blob, `${nombreArchivo(`informe_${encabezado.documento.numero || encabezado.proyecto.nombre}`)}.html`);
    return false;
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}
