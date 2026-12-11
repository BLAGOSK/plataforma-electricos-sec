import { estadoDe, K_CORTOCIRCUITO, NOMBRE_SISTEMA, numeroCl, type DatosConductor, type MemoriaCalculo, type ResultadoConductor } from '@electricos/shared';
import { AISLACION_CORTA, textoSeccion, type IdentificacionCircuito } from './constantes';

export function memoriaConductor(i: IdentificacionCircuito, d: DatosConductor, r: ResultadoConductor): MemoriaCalculo {
  const titulo = [i.numero, i.tag].filter(Boolean).join(' · ') || [i.desde, i.hasta].filter(Boolean).join(' → ') || 'Circuito';
  const sel = r.seleccion;
  return {
    extension: 'conductores',
    herramienta: 'Dimensionamiento de conductores',
    titulo,
    resumen: `${textoSeccion(r.seccionRecomendada)} · Ib ${numeroCl(r.corrienteDiseno, 1)} A${r.proteccionSugerida ? ` · protección ${r.proteccionSugerida} A` : ''}${sel ? ` · ΔV ${numeroCl(sel.caidaPct, 2)} %` : ''}`,
    cumple: r.seccionRecomendada !== null,
    normativa: [
      'Pliego Técnico Normativo RIC N°04, tablas Nº4.4 (capacidad de corriente), Nº4.6 (fn) y Nº4.7 (ft).',
      'Pliego Técnico Normativo RIC N°03 §5.1.3 (caída de tensión).',
      'IEC 60364-4-43 §433.1 (Ib ≤ In ≤ Iz) y §434.5.2 (S ≥ Icc·√t / k).',
    ],
    bloques: [
      {
        tipo: 'datos',
        titulo: 'Identificación y datos de la carga',
        filas: [
          { etiqueta: 'Circuito / TAG / tipo', valor: [i.numero, i.tag, i.tipo].filter(Boolean).join(' · ') || '—' },
          { etiqueta: 'Desde → hasta', valor: `${i.desde || '—'} → ${i.hasta || '—'}` },
          { etiqueta: 'Canalización', valor: i.canalizacion || '—' },
          { etiqueta: 'Sistema / tensión', valor: `${NOMBRE_SISTEMA[d.sistema]} · ${numeroCl(d.tension, 0)} V` },
          d.entrada.tipo === 'potencia'
            ? { etiqueta: 'Potencia activa', valor: d.entrada.potenciaKw, unidad: 'kW', decimales: 2 }
            : { etiqueta: 'Corriente de la carga', valor: d.entrada.corriente, unidad: 'A', decimales: 2 },
          { etiqueta: 'cos φ / fd / fs', valor: `${numeroCl(d.factorPotencia, 2)} / ${numeroCl(d.factorDemanda, 2)} / ${numeroCl(d.factorServicio, 2)}` },
          { etiqueta: 'Conductor / método', valor: `Cu ${AISLACION_CORTA[d.aislacion]} · método ${d.metodo}` },
          { etiqueta: 'Conductores activos / temperatura', valor: `${d.conductoresActivos} · ${numeroCl(d.temperatura, 0)} °C` },
          { etiqueta: 'Longitud', valor: d.longitud, unidad: 'm', decimales: 1 },
        ],
      },
      {
        tipo: 'datos',
        titulo: 'Resultados',
        filas: [
          { etiqueta: 'Corriente de la carga', valor: r.corrienteCarga, unidad: 'A', decimales: 2 },
          { etiqueta: 'Corriente de diseño Ib', valor: r.corrienteDiseno, unidad: 'A', decimales: 2 },
          { etiqueta: 'ft · fn', valor: `${numeroCl(r.factorTemperatura, 2)} · ${numeroCl(r.factorCantidad, 2)}` },
          { etiqueta: 'Sección por capacidad de corriente', valor: textoSeccion(r.seccionPorAmpacidad) },
          { etiqueta: `Sección por caída de tensión (≤ ${numeroCl(d.caidaMaxima, 1)} %)`, valor: textoSeccion(r.seccionPorCaida) },
          ...(d.verificarProteccion ? [{ etiqueta: `Sección por protección (In ${r.proteccionSugerida ?? '—'} A)`, valor: textoSeccion(r.seccionPorProteccion) }] : []),
          ...(d.cortocircuito
            ? [{ etiqueta: `Sección por cortocircuito (k = ${K_CORTOCIRCUITO[d.aislacion]})`, valor: `${textoSeccion(r.seccionPorCortocircuito)} (mín. ${numeroCl(r.seccionMinimaCortocircuito, 1)} mm²)` }]
            : []),
          { etiqueta: 'Sección recomendada', valor: textoSeccion(r.seccionRecomendada) },
        ],
      },
      {
        tipo: 'tabla',
        titulo: 'Secciones evaluadas',
        columnas: ['Sección', 'It tabla (A)', 'Ic corregida (A)', 'ΔV (%)', 'Ampacidad', 'Caída'],
        decimales: [null, 0, 1, 2, null, null],
        destacar: r.filas.map((f, k) => (f.seccion === r.seccionRecomendada ? k : -1)).filter((k) => k >= 0),
        filas: r.filas.map((f) => [textoSeccion(f.seccion), f.izTabla, f.izCorregida, f.caidaPct, f.cumpleAmpacidad ? 'Cumple' : 'No cumple', f.cumpleCaida ? 'Cumple' : 'No cumple']),
      },
      {
        tipo: 'verificaciones',
        titulo: 'Verificación de la sección recomendada',
        items: sel
          ? [
              { criterio: 'Capacidad de corriente', valor: `Ic ${numeroCl(sel.izCorregida, 1)} A`, exigencia: `≥ Ib ${numeroCl(r.corrienteDiseno, 1)} A`, estado: estadoDe(sel.cumpleAmpacidad), referencia: 'RIC N°04 tablas Nº4.4/4.6/4.7' },
              { criterio: 'Caída de tensión', valor: `${numeroCl(sel.caidaPct, 2)} %`, exigencia: `≤ ${numeroCl(d.caidaMaxima, 1)} %`, estado: estadoDe(sel.cumpleCaida), referencia: 'RIC N°03 §5.1.3' },
              { criterio: 'Coordinación con la protección', valor: `Ic ${numeroCl(sel.izCorregida, 1)} A`, exigencia: `≥ In ${r.proteccionSugerida ?? '—'} A`, estado: estadoDe(sel.cumpleProteccion), referencia: 'IEC 60364-4-43 §433.1' },
              { criterio: 'Esfuerzo térmico de cortocircuito', valor: textoSeccion(sel.seccion), exigencia: r.seccionMinimaCortocircuito ? `≥ ${numeroCl(r.seccionMinimaCortocircuito, 1)} mm²` : '—', estado: estadoDe(sel.cumpleCortocircuito), referencia: 'IEC 60364-4-43 §434.5.2' },
            ]
          : [{ criterio: 'Sección que cumpla todos los criterios', valor: 'Ninguna', exigencia: 'Hasta 300 mm² / 500 kcmil', estado: 'no_cumple' }],
      },
      ...(r.advertencias.length ? [{ tipo: 'texto' as const, titulo: 'Observaciones', parrafos: r.advertencias }] : []),
    ],
  };
}
