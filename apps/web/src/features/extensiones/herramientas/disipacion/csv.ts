import { MATERIALES_ENVOLVENTE, MONTAJES } from '@electricos/shared';
import type { CeldaCsv } from '../../utils/exportarCsv';
import type { TableroGuardado } from './constantes';

const r1 = (n: number | null | undefined, dec = 1) => (n === null || n === undefined || !Number.isFinite(n) ? null : Number(n.toFixed(dec)));
const NOMBRE_VENTILACION = { ninguna: 'Sin aberturas', natural: 'Natural', forzada: 'Forzada' } as const;

/** Filas CSV (con encabezado) del listado de tableros. */
export function filasCsvTableros(tableros: TableroGuardado[]): CeldaCsv[][] {
  return [
    [
      'TAG',
      'Descripción',
      'Ubicación',
      'Alto (mm)',
      'Ancho (mm)',
      'Profundidad (mm)',
      'Montaje',
      'Material',
      'Tabiques',
      'Ventilación',
      'Ta (°C)',
      'T adm. (°C)',
      'Altura verif. (h)',
      'Altitud (msnm)',
      'P total (W)',
      'Ae (m²)',
      'k',
      'c',
      'd',
      'x',
      'Δt 0,5h (K)',
      'Δt 1,0h (K)',
      'T verificación (°C)',
      'P máx. (W)',
      'Margen (W)',
      'Estado',
    ],
    ...tableros.map(({ identificacion: i, datos: d, resultado: r }) => [
      i.tag,
      i.descripcion,
      i.ubicacion,
      d.alto,
      d.ancho,
      d.profundidad,
      `${d.montaje} – ${MONTAJES[d.montaje].nombre}`,
      MATERIALES_ENVOLVENTE[d.material].nombre,
      d.tabiques,
      NOMBRE_VENTILACION[d.ventilacion.tipo] + (d.ventilacion.tipo === 'ninguna' ? '' : d.ventilacion.condicion === 'existente' ? ' (existente)' : ' (a dimensionar)'),
      d.temperaturaAmbiente,
      d.temperaturaMaxima,
      d.alturaVerificacion,
      d.altitud,
      r1(r.perdidas.total, 0),
      r1(r.ae, 3),
      r1(r.principal.k, 4),
      r1(r.principal.c, 3),
      r.principal.d,
      r.principal.x,
      r1(r.principal.dt05, 2),
      r1(r.principal.dt10, 2),
      r1(r.temperaturaVerificacion, 1),
      r1(r.potenciaMaxima, 0),
      r1(r.margen, 0),
      r.cumple ? 'Cumple' : 'No cumple',
    ]),
  ];
}
