import { NOMBRE_SISTEMA } from '@electricos/shared';
import type { CeldaCsv } from '../../utils/exportarCsv';
import type { CircuitoGuardado } from './constantes';

const redondear = (n: number | null | undefined, dec: number) => (n === null || n === undefined || !Number.isFinite(n) ? null : Number(n.toFixed(dec)));

/** Filas CSV (con encabezado) del listado de circuitos. */
export function filasCsvCircuitos(circuitos: CircuitoGuardado[]): CeldaCsv[][] {
  const encabezado = [
    'N° circuito',
    'TAG',
    'Tipo',
    'Desde',
    'Hasta',
    'Canalización',
    'Sistema',
    'Tensión (V)',
    'Material',
    'Aislación',
    'Método',
    'Longitud (m)',
    'cos φ',
    'I carga (A)',
    'I diseño (A)',
    'ft',
    'fa',
    'S ampacidad (mm²)',
    'S caída (mm²)',
    'S protección (mm²)',
    'S cortocircuito (mm²)',
    'S recomendada (mm²)',
    'Iz corregida (A)',
    'ΔV (%)',
    'ΔV máx. (%)',
    'Protección (A)',
  ];
  return [
    encabezado,
    ...circuitos.map(({ identificacion: i, datos: d, resultado: r }) => [
      i.numero,
      i.tag,
      i.tipo,
      i.desde,
      i.hasta,
      i.canalizacion,
      NOMBRE_SISTEMA[d.sistema],
      d.tension,
      d.material,
      d.aislacion,
      d.metodo,
      d.longitud,
      d.factorPotencia,
      redondear(r.corrienteCarga, 2),
      redondear(r.corrienteDiseno, 2),
      redondear(r.factorTemperatura, 3),
      redondear(r.factorAgrupamiento, 3),
      r.seccionPorAmpacidad ?? '> 300',
      r.seccionPorCaida ?? '> 300',
      d.verificarProteccion ? (r.seccionPorProteccion ?? '> 300') : 'No verificada',
      d.cortocircuito ? (r.seccionPorCortocircuito ?? '> 300') : 'No verificada',
      r.seccionRecomendada ?? '> 300',
      redondear(r.seleccion?.izCorregida, 1),
      redondear(r.seleccion?.caidaPct, 2),
      d.caidaMaxima,
      r.proteccionSugerida,
    ]),
  ];
}
