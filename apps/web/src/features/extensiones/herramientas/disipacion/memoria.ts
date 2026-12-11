import { estadoDe, MATERIALES_ENVOLVENTE, MONTAJES, numeroCl, type DatosTablero, type MemoriaCalculo, type ResultadoTablero, type ResultadoVentilacion } from '@electricos/shared';
import type { IdentificacionTablero } from './constantes';

function textoVentilacion(v: ResultadoVentilacion): string {
  switch (v.tipo) {
    case 'hermetico':
      return v.cumple ? 'Tablero hermético: no requiere ventilación.' : 'Tablero hermético: no cumple, requiere ventilación o climatización.';
    case 'natural_fuera_de_alcance':
      return 'Ventilación natural fuera del alcance del método (Ae ≤ 1,25 m² o superficie de aberturas no tabulada).';
    case 'natural_existente':
      return `Ventilación natural existente: entrada ${numeroCl(v.entradaCm2, 0)} cm², salida ${numeroCl(v.salidaCm2, 0)} cm²; T° en el techo ${numeroCl(v.temperaturaTechoVentilado, 1)} °C (hermético ${numeroCl(v.temperaturaTechoHermetico, 1)} °C).`;
    case 'natural_dimensionada':
      return `Ventilación natural mínima: entrada ${numeroCl(v.entradaMinimaCm2, 0)} cm², salida ${numeroCl(v.salidaMinimaCm2, 0)} cm²; T° resultante ${numeroCl(v.temperaturaResultante, 1)} °C.`;
    case 'natural_insuficiente':
      return `La ventilación natural no alcanza (con 700 cm²: ${numeroCl(v.temperaturaCon700, 1)} °C). Ventilación forzada: ${v.forzada.caudalMinimoM3h === null ? 'no aplica' : `${numeroCl(v.forzada.caudalMinimoM3h, 0)} m³/h`}; climatización alternativa ${numeroCl(v.forzada.climatizacion, 0)} W.`;
    case 'forzada_existente':
      return `Ventilación forzada existente: ${numeroCl(v.caudalM3h, 0)} m³/h, T° del aire ${numeroCl(v.temperaturaAire, 1)} °C${v.caudalMinimoM3h !== null ? ` (mínimo ${numeroCl(v.caudalMinimoM3h, 0)} m³/h)` : ''}.`;
    case 'forzada_dimensionada':
      return `Ventilación forzada mínima: ${v.forzada.caudalMinimoM3h === null ? 'no aplica' : `${numeroCl(v.forzada.caudalMinimoM3h, 0)} m³/h`}; climatización alternativa ${numeroCl(v.forzada.climatizacion, 0)} W.`;
  }
}

export function memoriaTablero(i: IdentificacionTablero, d: DatosTablero, r: ResultadoTablero): MemoriaCalculo {
  return {
    extension: 'disipacion-termica',
    herramienta: 'Disipación térmica de tableros',
    titulo: i.tag || i.descripcion || 'Tablero',
    resumen: `Pérdidas ${numeroCl(r.perdidas.total, 0)} W · T° interior ${numeroCl(r.temperaturaVerificacion, 1)} °C (máx. ${numeroCl(d.temperaturaMaxima, 0)} °C)`,
    cumple: r.cumple,
    normativa: ['IEC TR 60890:2022 (calentamiento de conjuntos de aparamenta BT).', 'IEC 61439-1 §10.10 (verificación del calentamiento).', 'Pliego Técnico Normativo RIC N°02 «Tableros eléctricos».'],
    bloques: [
      {
        tipo: 'datos',
        titulo: 'Tablero',
        filas: [
          { etiqueta: 'TAG / descripción', valor: [i.tag, i.descripcion].filter(Boolean).join(' · ') || '—' },
          { etiqueta: 'Ubicación', valor: i.ubicacion || '—' },
          { etiqueta: 'Dimensiones alto × ancho × prof.', valor: `${numeroCl(d.alto, 0)} × ${numeroCl(d.ancho, 0)} × ${numeroCl(d.profundidad, 0)}`, unidad: 'mm' },
          { etiqueta: 'Montaje', valor: MONTAJES[d.montaje].nombre },
          { etiqueta: 'Tabiques horizontales', valor: d.tabiques, decimales: 0 },
          { etiqueta: 'Envolvente', valor: MATERIALES_ENVOLVENTE[d.material].nombre },
          { etiqueta: 'T° ambiente / T° máx. admisible', valor: `${numeroCl(d.temperaturaAmbiente, 0)} / ${numeroCl(d.temperaturaMaxima, 0)}`, unidad: '°C' },
          { etiqueta: 'Altitud', valor: d.altitud, unidad: 'msnm', decimales: 0 },
        ],
      },
      {
        tipo: 'datos',
        titulo: 'Resultados',
        filas: [
          { etiqueta: 'Pérdidas equipos / conductores / otras / solar', valor: `${numeroCl(r.perdidas.equipos, 0)} / ${numeroCl(r.perdidas.conductores, 0)} / ${numeroCl(r.perdidas.otras, 0)} / ${numeroCl(r.perdidas.solar, 0)}`, unidad: 'W' },
          { etiqueta: 'Pérdidas totales', valor: r.perdidas.total, unidad: 'W', decimales: 0 },
          { etiqueta: 'Superficie efectiva Ae', valor: r.ae, unidad: 'm²', decimales: 3 },
          { etiqueta: 'Calentamiento a 0,5 h / 0,75 h / 1,0 h', valor: `${numeroCl(r.principal.dt05, 1)} / ${numeroCl(r.principal.dt075, 1)} / ${numeroCl(r.principal.dt10, 1)}`, unidad: 'K' },
          { etiqueta: 'T° a la altura de verificación', valor: r.temperaturaVerificacion, unidad: '°C', decimales: 1 },
          { etiqueta: 'Capacidad máxima de disipación', valor: r.potenciaMaxima, unidad: 'W', decimales: 0 },
          { etiqueta: 'Uso de la capacidad', valor: r.usoCapacidad, unidad: '%', decimales: 0 },
        ],
      },
      {
        tipo: 'verificaciones',
        titulo: 'Verificación',
        items: [
          {
            criterio: 'Temperatura del aire interior',
            valor: `${numeroCl(r.temperaturaVerificacion, 1)} °C`,
            exigencia: `≤ ${numeroCl(d.temperaturaMaxima, 0)} °C`,
            estado: estadoDe(r.cumple),
            referencia: 'IEC TR 60890 / IEC 61439-1 §10.10',
          },
        ],
      },
      { tipo: 'texto', titulo: 'Ventilación', parrafos: [textoVentilacion(r.ventilacion)] },
      ...(r.advertencias.length ? [{ tipo: 'texto' as const, titulo: 'Observaciones', parrafos: r.advertencias }] : []),
    ],
  };
}
