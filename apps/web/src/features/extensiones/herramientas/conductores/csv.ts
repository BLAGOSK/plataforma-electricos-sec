import { NOMBRE_SISTEMA } from '@electricos/shared';
import type { CeldaCsv } from '../../utils/exportarCsv';
import { AISLACION_CORTA, textoSeccion, type CircuitoGuardado } from './constantes';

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
    'Aislación',
    'Método',
    'Conductores activos',
    'Longitud (m)',
    'cos φ',
    'I carga (A)',
    'I diseño (A)',
    'ft',
    'fn',
    'S ampacidad',
    'S caída',
    'S protección',
    'S cortocircuito',
    'S recomendada',
    'Ic corregida (A)',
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
      `Cu ${AISLACION_CORTA[d.aislacion]}`,
      d.metodo,
      d.conductoresActivos,
      d.longitud,
      d.factorPotencia,
      redondear(r.corrienteCarga, 2),
      redondear(r.corrienteDiseno, 2),
      redondear(r.factorTemperatura, 2),
      redondear(r.factorCantidad, 2),
      textoSeccion(r.seccionPorAmpacidad),
      textoSeccion(r.seccionPorCaida),
      d.verificarProteccion ? textoSeccion(r.seccionPorProteccion) : 'No verificada',
      d.cortocircuito ? textoSeccion(r.seccionPorCortocircuito) : 'No verificada',
      textoSeccion(r.seccionRecomendada),
      redondear(r.seleccion?.izCorregida, 1),
      redondear(r.seleccion?.caidaPct, 2),
      d.caidaMaxima,
      r.proteccionSugerida,
    ]),
  ];
}
