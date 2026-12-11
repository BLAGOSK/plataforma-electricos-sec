import { estadoDe, numeroCl, REQUISITOS_ILUMINACION_RIC10, type DatosAlumbrado, type MemoriaCalculo, type ResultadoAlumbrado } from '@electricos/shared';

/** Escala de color de la iluminancia (azul → verde → amarillo). */
export function colorIluminancia(t: number): string {
  const c = Math.min(1, Math.max(0, t));
  const h = 230 - c * 180;
  return `hsl(${h.toFixed(0)} 80% ${(48 + c * 12).toFixed(0)}%)`;
}

/** Vista en planta con mapa de iluminancias calculado y posición de luminarias. */
export function svgPlantaAlumbrado(d: DatosAlumbrado, r: ResultadoAlumbrado): string {
  const ancho = 480;
  const escala = ancho / Math.max(d.largo, d.ancho * 1.4);
  const w = d.largo * escala;
  const h = d.ancho * escala;
  const ox = 40;
  const oy = 16;
  const { nx, ny, puntos, banda } = r.malla;
  const bx = ox + banda * escala;
  const by = oy + banda * escala;
  const cw = (w - 2 * banda * escala) / nx;
  const ch = (h - 2 * banda * escala) / ny;
  const min = r.emin;
  const max = r.emax;
  const celdas = puntos
    .map((p, k) => {
      const i = k % nx;
      const j = Math.floor(k / nx);
      const t = max > min ? (p.e - min) / (max - min) : 0.5;
      return `<rect x="${(bx + i * cw).toFixed(2)}" y="${(by + j * ch).toFixed(2)}" width="${(cw + 0.4).toFixed(2)}" height="${(ch + 0.4).toFixed(2)}" fill="${colorIluminancia(t)}"/>`;
    })
    .join('');
  const etiquetas =
    nx * ny <= 120
      ? puntos
          .map((p, k) => {
            const i = k % nx;
            const j = Math.floor(k / nx);
            return `<text x="${(bx + (i + 0.5) * cw).toFixed(1)}" y="${(by + (j + 0.5) * ch + 3.5).toFixed(1)}" text-anchor="middle" font-size="${Math.min(10, cw / 3).toFixed(1)}" fill="#0f172a" opacity="0.75">${Math.round(p.e)}</text>`;
          })
          .join('')
      : '';
  const lado = Math.max(8, Math.min(18, Math.min(r.separacionX, r.separacionY) * escala * 0.3));
  const lums = r.luminarias
    .map((l) => {
      const x = ox + l.x * escala;
      const y = oy + l.y * escala;
      return `<rect x="${(x - lado / 2).toFixed(1)}" y="${(y - lado / 2).toFixed(1)}" width="${lado.toFixed(1)}" height="${lado.toFixed(1)}" fill="#fff" stroke="#1e3a8a" stroke-width="1.8"/><path d="M${(x - lado / 2).toFixed(1)} ${(y - lado / 2).toFixed(1)} l${lado.toFixed(1)} ${lado.toFixed(1)} M${(x + lado / 2).toFixed(1)} ${(y - lado / 2).toFixed(1)} l${(-lado).toFixed(1)} ${lado.toFixed(1)}" stroke="#1e3a8a" stroke-width="1"/>`;
    })
    .join('');
  const ly = oy + h + 44;
  const leyenda = Array.from({ length: 30 }, (_, k) => `<rect x="${ox + k * 8}" y="${ly}" width="8.5" height="10" fill="${colorIluminancia(k / 29)}"/>`).join('');
  const H = ly + 34;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ox + w + 20} ${H}" width="${ox + w + 20}" height="${H}" font-family="Inter, Arial, sans-serif" role="img" aria-label="Planta del recinto con mapa de iluminancias">
 <rect x="${ox}" y="${oy}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="#f1f5f9"/>${celdas}${etiquetas}<rect x="${ox}" y="${oy}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="none" stroke="#0f172a" stroke-width="2.5"/>${lums}
<text x="${(ox + w / 2).toFixed(1)}" y="${(oy + h + 20).toFixed(1)}" text-anchor="middle" font-size="12" fill="#334155">${numeroCl(d.largo, 2)} m</text>
<text x="${ox - 12}" y="${(oy + h / 2).toFixed(1)}" text-anchor="middle" font-size="12" fill="#334155" transform="rotate(-90 ${ox - 12} ${(oy + h / 2).toFixed(1)})">${numeroCl(d.ancho, 2)} m</text>
${leyenda}<text x="${ox}" y="${ly + 24}" font-size="11" fill="#475569">${Math.round(min)} lx</text><text x="${ox + 240}" y="${ly + 24}" text-anchor="end" font-size="11" fill="#475569">${Math.round(max)} lx</text>
<text x="${ox + 256}" y="${ly + 9}" font-size="11" fill="#334155">Ēm ${Math.round(r.em)} lx · U0 ${numeroCl(r.uniformidad, 2)} · ${r.filas}×${r.columnas} luminarias</text>
</svg>`;
}

export function cumpleAlumbrado(r: ResultadoAlumbrado): boolean {
  return r.cumpleIluminancia && r.cumpleUniformidad !== false;
}

export function memoriaAlumbrado(titulo: string, requisitoId: string, d: DatosAlumbrado, r: ResultadoAlumbrado): MemoriaCalculo {
  const req = REQUISITOS_ILUMINACION_RIC10.find((x) => x.id === requisitoId);
  const refl = d.reflectancias;
  return {
    extension: 'alumbrado',
    herramienta: 'Cálculo de alumbrado',
    titulo: titulo || 'Cálculo de alumbrado interior',
    resumen: `${r.cantidad} × ${d.luminaria.nombre} · Ēm ${Math.round(r.em)} lx · U0 ${numeroCl(r.uniformidad, 2)} · ${numeroCl(r.potenciaTotal, 0)} W`,
    cumple: cumpleAlumbrado(r),
    normativa: [
      'Pliego Técnico Normativo RIC N°10 «Instalaciones de uso general», §5.3 y Anexo 10.1 (niveles de iluminación, basado en UNE-EN 12464-1).',
      'RIC N°10 §5.1.4 (capacidad y cantidad de centros por circuito de alumbrado).',
      'UNE-EN 12464-1:2021 §4.4 (malla de cálculo) · CIE 40 / método de los lúmenes.',
    ],
    bloques: [
      {
        tipo: 'datos',
        titulo: 'Recinto y requisitos',
        filas: [
          { etiqueta: 'Actividad (RIC N°10 Anexo 10.1)', valor: req ? `${req.grupo} · ${req.recinto}` : 'Personalizado' },
          { etiqueta: 'Dimensiones (largo × ancho × alto)', valor: `${numeroCl(d.largo, 2)} × ${numeroCl(d.ancho, 2)} × ${numeroCl(d.altura, 2)}`, unidad: 'm' },
          { etiqueta: 'Superficie', valor: r.area, unidad: 'm²', decimales: 2 },
          { etiqueta: 'Plano de trabajo / suspensión', valor: `${numeroCl(d.planoTrabajo, 2)} / ${numeroCl(d.suspension, 2)}`, unidad: 'm' },
          { etiqueta: 'Reflectancias techo / paredes / suelo', valor: `${Math.round(refl.techo * 100)} / ${Math.round(refl.paredes * 100)} / ${Math.round(refl.suelo * 100)}`, unidad: '%' },
          { etiqueta: 'Iluminancia media mantenida requerida Ēm', valor: d.iluminanciaObjetivo, unidad: 'lx', decimales: 0 },
          ...(req ? [{ etiqueta: 'UGRL / Ra exigidos', valor: `${req.ugr ?? '—'} / ${req.ra}` }] : []),
          { etiqueta: 'Uniformidad mínima U0', valor: d.uniformidadMinima ?? '—', decimales: 2 },
        ],
      },
      {
        tipo: 'datos',
        titulo: 'Luminaria',
        filas: [
          { etiqueta: 'Modelo', valor: d.luminaria.nombre },
          { etiqueta: 'Flujo luminoso', valor: d.luminaria.flujo, unidad: 'lm', decimales: 0 },
          { etiqueta: 'Potencia (con equipo auxiliar)', valor: d.luminaria.potencia, unidad: 'W', decimales: 0 },
          { etiqueta: 'Eficacia', valor: d.luminaria.flujo / d.luminaria.potencia, unidad: 'lm/W', decimales: 0 },
          { etiqueta: 'Apertura del haz', valor: d.luminaria.apertura, unidad: '°', decimales: 0 },
          { etiqueta: 'Factor de mantenimiento fm', valor: d.factorMantenimiento, decimales: 2 },
        ],
      },
      {
        tipo: 'tabla',
        titulo: 'Desarrollo del cálculo',
        columnas: ['Paso', 'Expresión', 'Resultado'],
        decimales: [null, null, null],
        filas: [
          ['Altura de montaje h', 'H − suspensión − plano de trabajo', `${numeroCl(r.alturaMontaje, 2)} m`],
          ['Índice del local K', 'L·A / (h·(L + A))', numeroCl(r.indiceLocal, 2)],
          ['Factor de utilización CU', r.factorUtilizacionTabla ? 'Tabla genérica (referencial)' : 'Dato del fabricante', numeroCl(r.factorUtilizacion, 3)],
          ['Cantidad teórica', 'Em·S / (Φ·CU·fm)', numeroCl(r.cantidadTeorica, 2)],
          ['Distribución adoptada', 'filas × columnas', `${r.filas} × ${r.columnas} = ${r.cantidad}`],
          ['Separación entre luminarias', 'L / columnas · A / filas', `${numeroCl(r.separacionX, 2)} m · ${numeroCl(r.separacionY, 2)} m (máx. ${numeroCl(r.separacionMaxima, 2)} m)`],
          ['Ēm método de los lúmenes', 'N·Φ·CU·fm / S', `${numeroCl(r.emLumenes, 0)} lx`],
          ['Malla de cálculo', 'EN 12464-1 §4.4', `${r.malla.nx} × ${r.malla.ny} puntos (banda perimetral ${numeroCl(r.malla.banda, 1)} m)`],
          ['Ēm / Emín / Emáx (malla)', 'punto a punto + indirecta', `${numeroCl(r.em, 0)} / ${numeroCl(r.emin, 0)} / ${numeroCl(r.emax, 0)} lx`],
          ['Uniformidad U0', 'Emín / Ēm', numeroCl(r.uniformidad, 2)],
          ['Potencia instalada', 'N · P', `${numeroCl(r.potenciaTotal, 0)} W (${numeroCl(r.densidadPotencia, 2)} W/m²)`],
          ['VEEI', 'P·100 / (S·Ēm)', `${numeroCl(r.veei, 2)} W/m²·100 lx`],
          ['Circuitos', `0,9 · ${numeroCl(d.circuito.tension, 0)} V · ${numeroCl(d.circuito.proteccion, 0)} A`, `${r.circuitos} circuito${r.circuitos === 1 ? '' : 's'} (máx. ${r.luminariasPorCircuito} luminarias c/u)`],
        ],
      },
      {
        tipo: 'verificaciones',
        titulo: 'Verificación',
        items: [
          { criterio: 'Iluminancia media mantenida', valor: `${numeroCl(r.em, 0)} lx`, exigencia: `≥ ${numeroCl(d.iluminanciaObjetivo, 0)} lx`, estado: estadoDe(r.cumpleIluminancia), referencia: 'RIC N°10 Anexo 10.1' },
          {
            criterio: 'Uniformidad',
            valor: numeroCl(r.uniformidad, 2),
            exigencia: d.uniformidadMinima !== undefined ? `≥ ${numeroCl(d.uniformidadMinima, 2)}` : '—',
            estado: estadoDe(r.cumpleUniformidad),
            referencia: 'RIC N°10 Anexo 10.1',
          },
          {
            criterio: 'Separación entre luminarias',
            valor: `${numeroCl(Math.max(r.separacionX, r.separacionY), 2)} m`,
            exigencia: `≤ ${numeroCl(r.separacionMaxima, 2)} m (recomendado)`,
            estado: estadoDe(Math.max(r.separacionX, r.separacionY) <= r.separacionMaxima * 1.001),
            referencia: 'Criterio de diseño',
          },
        ],
      },
      { tipo: 'figura', titulo: 'Planta y mapa de iluminancias', svg: svgPlantaAlumbrado(d, r), pie: 'Iluminancia mantenida (lx) en el plano de trabajo (sin la banda perimetral de 0,5 m) y ubicación de las luminarias.' },
      ...(r.advertencias.length ? [{ tipo: 'texto' as const, titulo: 'Observaciones', parrafos: r.advertencias }] : []),
    ],
  };
}
