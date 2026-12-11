import {
  estadoDe,
  etiquetaSeccion,
  NOMBRE_SISTEMA,
  NOMBRE_TIPO_TRAMO,
  numeroCl,
  PROPIEDADES_MATERIAL,
  SECCIONES_RIC,
  type DatosCaidaTension,
  type MemoriaCalculo,
  type ResultadoCaidaTension,
} from '@electricos/shared';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function textoSeccionMm2(mm2: number | null): string {
  if (mm2 === null) return '> 300 mm²';
  const s = SECCIONES_RIC.find((x) => x.mm2 === mm2);
  return etiquetaSeccion(mm2, s?.awg ?? null);
}

/** Perfil de caída acumulada (barras por tramo + límites). */
export function svgPerfilCaida(d: DatosCaidaTension, r: ResultadoCaidaTension): string {
  const W = 580;
  const H = 300;
  const m = { l: 50, r: 16, t: 22, b: 66 };
  const max = Math.max(d.limiteTotal * 1.15, r.caidaTotalPct * 1.1);
  const y = (v: number) => m.t + (H - m.t - m.b) * (1 - v / max);
  const n = r.tramos.length;
  const ancho = (W - m.l - m.r) / n;
  const barras = r.tramos
    .map((t, i) => {
      const x = m.l + i * ancho + ancho * 0.18;
      const w = ancho * 0.64;
      const previa = t.acumuladaPct - t.caidaPct;
      const ok = t.cumpleTotal && t.cumpleTramo !== false;
      const nombre = d.tramos[i]!.nombre;
      return `<rect x="${x}" y="${y(t.acumuladaPct)}" width="${w}" height="${y(previa) - y(t.acumuladaPct)}" fill="${ok ? '#2563eb' : '#dc2626'}" rx="2"/>
<rect x="${x}" y="${y(previa)}" width="${w}" height="${y(0) - y(previa)}" fill="#cbd5e1" rx="2"/>
<text x="${x + w / 2}" y="${y(t.acumuladaPct) - 5}" text-anchor="middle" font-size="14" font-weight="700" fill="#0f172a">${numeroCl(t.acumuladaPct, 2)} %</text>
<text x="${x + w / 2}" y="${H - m.b + 20}" text-anchor="middle" font-size="13" fill="#334155">${esc(nombre.length > 18 ? nombre.slice(0, 17) + '…' : nombre)}</text>
<text x="${x + w / 2}" y="${H - m.b + 38}" text-anchor="middle" font-size="12" fill="#64748b">+${numeroCl(t.caidaPct, 2)} % · ${esc(textoSeccionMm2(d.tramos[i]!.seccion).replace(/ \(.*\)/, ''))}</text>`;
    })
    .join('');
  const ticks = Array.from({ length: Math.floor(max) + 1 }, (_, v) => v)
    .map((v) => `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="#e2e8f0"/><text x="${m.l - 6}" y="${y(v) + 3}" text-anchor="end" font-size="12" fill="#64748b">${v} %</text>`)
    .join('');
  const limite = (v: number, color: string, texto: string) =>
    `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="${color}" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${W - m.r - 4}" y="${y(v) - 4}" text-anchor="end" font-size="12" font-weight="600" fill="${color}">${texto}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Inter, Arial, sans-serif" role="img" aria-label="Perfil de caída de tensión acumulada">
${ticks}${barras}${limite(d.limiteTotal, '#dc2626', `Límite total ${numeroCl(d.limiteTotal, 1)} %`)}${limite(d.limiteTramo, '#d97706', `Límite alimentador ${numeroCl(d.limiteTramo, 1)} %`)}
<line x1="${m.l}" x2="${W - m.r}" y1="${y(0)}" y2="${y(0)}" stroke="#475569"/>
</svg>`;
}

export function memoriaCaida(titulo: string, d: DatosCaidaTension, r: ResultadoCaidaTension): MemoriaCalculo {
  const ultima = r.tramos[r.tramos.length - 1]!;
  return {
    extension: 'caida-tension',
    herramienta: 'Caída de tensión',
    titulo: titulo || 'Cálculo de caída de tensión',
    resumen: `ΔV total ${numeroCl(r.caidaTotalPct, 2)} % (límite ${numeroCl(d.limiteTotal, 1)} %) · ${r.tramos.length} tramo${r.tramos.length === 1 ? '' : 's'}`,
    cumple: r.cumpleTodo,
    normativa: [
      'Pliego Técnico Normativo RIC N°03 «Alimentadores y demanda de una instalación», §5.1.3 (3 % alimentadores, 5 % total).',
      'Pliego Técnico Normativo RIC N°04 «Conductores, materiales y sistemas de canalización», §5.28 (conductores en paralelo).',
      'IEC 60364-5-52, Anexo G (método de cálculo de la caída de tensión).',
    ],
    bloques: [
      {
        tipo: 'datos',
        titulo: 'Criterios de verificación',
        filas: [
          { etiqueta: 'Límite por alimentador / subalimentador', valor: d.limiteTramo, unidad: '%', decimales: 1 },
          { etiqueta: 'Límite total en el punto más desfavorable', valor: d.limiteTotal, unidad: '%', decimales: 1 },
          { etiqueta: 'Método', valor: 'ΔV = k·I·L·(R·cos φ + X·sen φ), R a temperatura de servicio' },
        ],
      },
      {
        tipo: 'tabla',
        titulo: 'Datos de los tramos',
        columnas: ['Tramo', 'Tipo', 'Sistema', 'U (V)', 'I (A)', 'cos φ', 'L (m)', 'Conductor', 'θ (°C)'],
        decimales: [null, null, null, 0, 2, 2, 1, null, 0],
        filas: d.tramos.map((t, i) => [
          t.nombre,
          NOMBRE_TIPO_TRAMO[t.tipo],
          NOMBRE_SISTEMA[t.sistema],
          t.tension,
          r.tramos[i]!.corriente,
          t.factorPotencia,
          t.longitud,
          `${t.paralelos > 1 ? `${t.paralelos}× ` : ''}${textoSeccionMm2(t.seccion)} ${PROPIEDADES_MATERIAL[t.material].nombre}`,
          t.temperaturaConductor,
        ]),
      },
      {
        tipo: 'tabla',
        titulo: 'Resultados por tramo',
        columnas: ['Tramo', 'R (Ω/km)', 'X (Ω/km)', 'ΔV (V)', 'ΔV (%)', 'Acumulada (%)', 'U final (V)', 'Pérdidas (W)', 'S mín. por ΔV', 'Resultado'],
        decimales: [null, 3, 3, 2, 2, 2, 1, 0, null, null],
        destacar: [r.tramoCritico],
        filas: r.tramos.map((t, i) => [
          d.tramos[i]!.nombre,
          t.resistenciaOhmKm,
          t.reactanciaOhmKm,
          t.caidaV,
          t.caidaPct,
          t.acumuladaPct,
          t.tensionFinal,
          t.perdidasW,
          textoSeccionMm2(t.seccionMinima),
          t.cumpleTramo === false || !t.cumpleTotal ? 'No cumple' : 'Cumple',
        ]),
      },
      {
        tipo: 'verificaciones',
        titulo: 'Verificación normativa',
        items: [
          ...r.tramos
            .map((t, i) => ({ t, i }))
            .filter(({ t }) => t.limiteTramo !== null)
            .map(({ t, i }) => ({
              criterio: `${NOMBRE_TIPO_TRAMO[d.tramos[i]!.tipo]} ${d.tramos[i]!.nombre}`,
              valor: `${numeroCl(t.caidaPct, 2)} %`,
              exigencia: `≤ ${numeroCl(d.limiteTramo, 1)} %`,
              estado: estadoDe(t.cumpleTramo),
              referencia: 'RIC N°03 §5.1.3',
            })),
          {
            criterio: `Caída total hasta ${d.tramos[d.tramos.length - 1]!.nombre}`,
            valor: `${numeroCl(r.caidaTotalPct, 2)} % (${numeroCl(ultima.tensionFinal, 1)} V)`,
            exigencia: `≤ ${numeroCl(d.limiteTotal, 1)} %`,
            estado: estadoDe(r.cumpleTotal),
            referencia: 'RIC N°03 §5.1.3',
          },
        ],
      },
      { tipo: 'figura', titulo: 'Perfil de caída acumulada', svg: svgPerfilCaida(d, r), pie: 'Caída de tensión acumulada al final de cada tramo; en gris, la caída aguas arriba.' },
      ...(r.advertencias.length ? [{ tipo: 'texto' as const, titulo: 'Observaciones', parrafos: r.advertencias }] : []),
    ],
  };
}
