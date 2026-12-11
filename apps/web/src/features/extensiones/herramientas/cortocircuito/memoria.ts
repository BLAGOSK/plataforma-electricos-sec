import { C_MAX_BT, C_MIN_BT, estadoDe, numeroCl, PROPIEDADES_MATERIAL, type CurvaDisparo, type DatosCortocircuito, type MemoriaCalculo, type ProteccionTramo, type ResultadoCortocircuito } from '@electricos/shared';
import { textoSeccionMm2 } from '../caida/memoria';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const corta = (s: string) => textoSeccionMm2(Number(s) || null).replace(/ \(.*\)/, '');

export const NOMBRE_CURVA: Record<CurvaDisparo, string> = { B: 'Curva B', C: 'Curva C', D: 'Curva D', regulable: 'Regulable', ninguna: 'Fusible' };

export function textoProteccion(p?: ProteccionTramo): string {
  if (!p) return 'Sin protección';
  return `${p.curva === 'B' || p.curva === 'C' || p.curva === 'D' ? p.curva : ''}${numeroCl(p.corrienteNominal, 0)} A · ${numeroCl(p.poderCorteKa, p.poderCorteKa % 1 ? 1 : 0)} kA${p.curva === 'regulable' ? ` · Im ${numeroCl(p.umbralMagnetico ?? 0, 0)} A` : ''}`;
}

export function textoConductor(t: DatosCortocircuito['tramos'][number]): string {
  return `${t.paralelos > 1 ? `${t.paralelos}× ` : ''}${corta(String(t.seccion))} ${PROPIEDADES_MATERIAL[t.material].nombre.slice(0, 2)}${t.seccionNeutro ? ` (N ${corta(String(t.seccionNeutro))})` : ''} · ${numeroCl(t.longitud, 0)} m`;
}

/** Diagrama unifilar con la corriente de cortocircuito en cada punto. */
export function svgUnifilarCc(d: DatosCortocircuito, r: ResultadoCortocircuito): string {
  const W = 520;
  const paso = 96;
  const H = 96 + paso * d.tramos.length + 20;
  const x = 70;
  const fuente =
    d.fuente.tipo === 'transformador'
      ? `<circle cx="${x}" cy="30" r="15" fill="none" stroke="#0f172a" stroke-width="2"/><circle cx="${x}" cy="50" r="15" fill="none" stroke="#0f172a" stroke-width="2"/>
<text x="${x + 28}" y="36" font-size="14" font-weight="700" fill="#0f172a">${numeroCl(d.fuente.potenciaKva, 0)} kVA · ucc ${numeroCl(d.fuente.ucc, 1)} %</text>
<text x="${x + 28}" y="54" font-size="12" fill="#475569">${d.fuente.sccRedMva ? `Red MT ${numeroCl(d.fuente.sccRedMva, 0)} MVA` : 'Red MT infinita'} · ${numeroCl(d.fuente.tensionSecundaria, 0)} V</text>`
      : `<path d="M${x - 16} 22 h32 M${x - 10} 30 h20 M${x - 4} 38 h8" stroke="#0f172a" stroke-width="2"/><line x1="${x}" y1="38" x2="${x}" y2="65" stroke="#0f172a" stroke-width="2"/>
<text x="${x + 28}" y="36" font-size="14" font-weight="700" fill="#0f172a">Empalme · ${numeroCl(d.fuente.iccKa, 1)} kA</text>
<text x="${x + 28}" y="54" font-size="12" fill="#475569">X/R = ${numeroCl(d.fuente.relacionXR, 1)} · Un ${numeroCl(d.tensionNominal, 0)} V</text>`;

  const barra = (y: number, i: number) => {
    const p = r.puntos[i]!;
    return `<line x1="${x - 34}" y1="${y}" x2="${x + 34}" y2="${y}" stroke="#1e40af" stroke-width="5" stroke-linecap="round"/>
<text x="${x - 44}" y="${y + 5}" text-anchor="end" font-size="13" font-weight="700" fill="#1e40af">P${i}</text>
<rect x="${x + 50}" y="${y - 17}" width="${W - x - 60}" height="34" rx="6" fill="#eff6ff" stroke="#bfdbfe"/>
<text x="${x + 60}" y="${y - 2}" font-size="12" font-weight="700" fill="#0f172a">${esc(p.nombre)}</text>
<text x="${x + 60}" y="${y + 12}" font-size="11.5" fill="#334155">I"k3 ${numeroCl(p.ik3Ka, 2)} kA · I"k1 mín ${numeroCl(p.ik1MinKa, 2)} kA · ip ${numeroCl(p.ipKa, 1)} kA</text>`;
  };

  let y = 80;
  let svg = fuente + `<line x1="${x}" y1="65" x2="${x}" y2="${y}" stroke="#0f172a" stroke-width="2"/>` + barra(y, 0);
  d.tramos.forEach((t, i) => {
    const y0 = y;
    y += paso;
    const v = r.verificaciones.find((vv) => vv.tramo === i);
    const ok = !v || (v.cumplePoderCorte && v.cumpleDisparo !== false);
    const yb = y0 + 22;
    svg += `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y}" stroke="#0f172a" stroke-width="2"/>`;
    if (t.proteccion) {
      svg += `<rect x="${x - 9}" y="${yb}" width="18" height="18" fill="#fff" stroke="${ok ? '#0f172a' : '#dc2626'}" stroke-width="2"/><path d="M${x - 6} ${yb + 3} l12 12 M${x + 6} ${yb + 3} l-12 12" stroke="${ok ? '#0f172a' : '#dc2626'}" stroke-width="1.6"/>`;
      svg += `<text x="${x + 24}" y="${yb + 13}" font-size="12" font-weight="600" fill="${ok ? '#0f172a' : '#dc2626'}">${esc(textoProteccion(t.proteccion))}${ok ? '' : ' ✗'}</text>`;
    }
    svg += `<text x="${x + 24}" y="${yb + 33}" font-size="11.5" fill="#475569">${esc(textoConductor(t))}</text>`;
    svg += barra(y, i + 1);
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Inter, Arial, sans-serif" role="img" aria-label="Diagrama unifilar con corrientes de cortocircuito">${svg}</svg>`;
}

export function cumpleCc(r: ResultadoCortocircuito): boolean | null {
  if (r.verificaciones.length === 0) return null;
  return r.verificaciones.every((v) => v.cumplePoderCorte && v.cumpleDisparo !== false);
}

export function memoriaCortocircuito(titulo: string, d: DatosCortocircuito, r: ResultadoCortocircuito): MemoriaCalculo {
  const f = d.fuente;
  const p0 = r.puntos[0]!;
  const ultimo = r.puntos[r.puntos.length - 1]!;
  return {
    extension: 'cortocircuito',
    herramienta: 'Corriente de cortocircuito',
    titulo: titulo || 'Cálculo de cortocircuito',
    resumen: `I"k3 ${numeroCl(p0.ik3Ka, 2)} kA en P0 · ${numeroCl(ultimo.ik1MinKa * 1000, 0)} A mín. en ${ultimo.nombre}`,
    cumple: cumpleCc(r),
    normativa: [
      'IEC 60909-0:2016 «Corrientes de cortocircuito en sistemas trifásicos de corriente alterna — Cálculo de corrientes».',
      'Pliego Técnico Normativo RIC N°02 «Tableros eléctricos» (capacidad de ruptura de los dispositivos de protección).',
      'Pliego Técnico Normativo RIC N°05 «Medidas de protección contra tensiones peligrosas y descargas eléctricas».',
      'IEC 60898-1 / IEC 60947-2 (curvas de disparo y poder de corte de interruptores automáticos).',
    ],
    bloques: [
      {
        tipo: 'datos',
        titulo: 'Fuente de alimentación',
        filas:
          f.tipo === 'transformador'
            ? [
                { etiqueta: 'Tensión nominal del sistema Un', valor: d.tensionNominal, unidad: 'V', decimales: 0 },
                { etiqueta: 'Transformador SrT', valor: f.potenciaKva, unidad: 'kVA', decimales: 0 },
                { etiqueta: 'Tensión de cortocircuito ukr', valor: f.ucc, unidad: '%', decimales: 2 },
                { etiqueta: 'Tensión secundaria UrT', valor: f.tensionSecundaria, unidad: 'V', decimales: 0 },
                { etiqueta: 'Pérdidas en el cobre PkrT', valor: f.perdidasCobreW ?? 'Valor típico', unidad: f.perdidasCobreW ? 'W' : undefined, decimales: 0 },
                { etiqueta: 'Potencia de cortocircuito red MT', valor: f.sccRedMva ?? 'Infinita', unidad: f.sccRedMva ? 'MVA' : undefined, decimales: 0 },
                { etiqueta: 'Corriente asignada del transformador', valor: r.corrienteNominalTrafo, unidad: 'A', decimales: 1 },
                { etiqueta: 'Factor de corrección KT', valor: r.factorKT, decimales: 4 },
                { etiqueta: 'Impedancia de la fuente R + jX', valor: `${numeroCl(r.zFuente.r, 2)} + j${numeroCl(r.zFuente.x, 2)}`, unidad: 'mΩ' },
                { etiqueta: 'Factores de tensión c máx. / c mín.', valor: `${numeroCl(C_MAX_BT, 2)} / ${numeroCl(C_MIN_BT, 2)}` },
              ]
            : [
                { etiqueta: 'Tensión nominal del sistema Un', valor: d.tensionNominal, unidad: 'V', decimales: 0 },
                { etiqueta: 'Nivel de cortocircuito en el empalme', valor: f.iccKa, unidad: 'kA', decimales: 2 },
                { etiqueta: 'Relación X/R', valor: f.relacionXR, decimales: 1 },
                { etiqueta: 'Impedancia de la fuente R + jX', valor: `${numeroCl(r.zFuente.r, 2)} + j${numeroCl(r.zFuente.x, 2)}`, unidad: 'mΩ' },
                { etiqueta: 'Factores de tensión c máx. / c mín.', valor: `${numeroCl(C_MAX_BT, 2)} / ${numeroCl(C_MIN_BT, 2)}` },
              ],
      },
      {
        tipo: 'tabla',
        titulo: 'Tramos y protecciones',
        columnas: ['Tramo', 'Conductor', 'Protección al inicio', 'Curva'],
        filas: d.tramos.map((t) => [t.nombre, textoConductor(t), textoProteccion(t.proteccion), t.proteccion ? NOMBRE_CURVA[t.proteccion.curva] : '—']),
      },
      {
        tipo: 'tabla',
        titulo: 'Corrientes de cortocircuito por punto',
        columnas: ['Punto', 'R (mΩ)', 'X (mΩ)', 'I"k3 (kA)', 'I"k2 (kA)', 'I"k1 máx. (kA)', 'I"k1 mín. (kA)', 'κ', 'ip (kA)'],
        decimales: [null, 2, 2, 2, 2, 2, 3, 2, 2],
        filas: r.puntos.map((p, i) => [`P${i} · ${p.nombre}`, p.zMax.r, p.zMax.x, p.ik3Ka, p.ik2Ka, p.ik1MaxKa, p.ik1MinKa, p.kappa, p.ipKa]),
      },
      ...(r.verificaciones.length
        ? [
            {
              tipo: 'verificaciones' as const,
              titulo: 'Verificación de protecciones',
              items: r.verificaciones.flatMap((v) => {
                const t = d.tramos[v.tramo]!;
                const items = [
                  {
                    criterio: `Poder de corte · ${t.nombre}`,
                    valor: `Icu ${numeroCl(v.poderCorteKa, 1)} kA`,
                    exigencia: `≥ I"k máx. P${v.tramo} = ${numeroCl(v.ikInstalacionKa, 2)} kA`,
                    estado: estadoDe(v.cumplePoderCorte),
                    referencia: 'RIC N°02 / IEC 60947-2',
                  },
                ];
                if (v.umbralMagnetico !== null) {
                  items.push({
                    criterio: `Disparo magnético · ${t.nombre}`,
                    valor: `I"k1 mín. P${v.tramo + 1} = ${numeroCl(v.ikMinFinal, 0)} A`,
                    exigencia: `≥ Im = ${numeroCl(v.umbralMagnetico, 0)} A`,
                    estado: estadoDe(v.cumpleDisparo),
                    referencia: 'IEC 60898-1 / RIC N°05',
                  });
                }
                return items;
              }),
            },
          ]
        : []),
      { tipo: 'figura', titulo: 'Diagrama unifilar', svg: svgUnifilarCc(d, r), pie: 'Corrientes de cortocircuito máximas (trifásica) y mínimas (fase-neutro) en cada punto.' },
      ...(r.advertencias.length ? [{ tipo: 'texto' as const, titulo: 'Supuestos y observaciones', parrafos: r.advertencias }] : []),
    ],
  };
}
