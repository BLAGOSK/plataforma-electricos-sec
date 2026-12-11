/** Conversión de memorias de cálculo a un libro Excel (portada + una hoja por cálculo). */
import { ESTADO_VERIFICACION_TEXTO, type BloqueInforme, type EncabezadoInforme, type MemoriaCalculo } from './memoria';
import { columnaXlsx, type CeldaXlsx, type HojaXlsx } from './xlsx';


function filasEncabezado(e: EncabezadoInforme): CeldaXlsx[][] {
  const et = (t: string): CeldaXlsx => ({ v: t, estilo: 'etiqueta' });
  const tx = (t: string): CeldaXlsx => ({ v: t || '—', estilo: 'texto' });
  const i = e.instalador;
  const p = e.proyecto;
  const d = e.documento;
  return [
    [{ v: 'Proyecto', estilo: 'seccion' }],
    [et('Proyecto'), tx(p.nombre), null, et('Código'), tx(p.codigo)],
    [et('Dirección'), tx(p.direccion), null, et('Comuna / región'), tx([p.comuna, p.region].filter(Boolean).join(', '))],
    [et('Propietario / mandante'), tx(p.propietario), null, et('RUT'), tx(p.rutPropietario)],
    [],
    [{ v: 'Instalador responsable', estilo: 'seccion' }],
    [et('Nombre'), tx(i.nombre), null, et('RUT'), tx(i.rut)],
    [et('Licencia SEC'), tx([i.licenciaClase && `Clase ${i.licenciaClase}`, i.licenciaNumero && `N° ${i.licenciaNumero}`].filter(Boolean).join(' · ')), null, et('Empresa'), tx(i.empresa)],
    [et('Correo'), tx(i.email), null, et('Teléfono'), tx(i.telefono)],
    [],
    [{ v: 'Documento', estilo: 'seccion' }],
    [et('N° documento'), tx(d.numero), null, et('Revisión'), tx(d.revision)],
    [et('Fecha'), tx(d.fecha), null, null, null],
    ...(d.observaciones ? [[et('Observaciones'), { v: d.observaciones, estilo: 'parrafo' as const }]] : []),
  ];
}

const COMBINAR_ENCABEZADO = (inicio: number, n: number) =>
  Array.from({ length: n }, (_, k) => inicio + k).flatMap((r) => [`B${r}:C${r}`, `E${r}:H${r}`]);

/** Columnas de la hoja que ocupa cada columna de una tabla angosta (≤ 4 columnas se reparten en 8). */
function tramosTabla(n: number): number[] {
  if (n > 4) return Array.from({ length: n }, () => 1);
  const base = Math.floor(8 / n);
  return Array.from({ length: n }, (_, j) => base + (j < 8 - base * n ? 1 : 0));
}

function expandir(celdas: CeldaXlsx[], tramos: number[]): CeldaXlsx[] {
  return celdas.flatMap((c, j) => {
    const relleno = typeof c === 'object' && c !== null ? { v: null, estilo: c.estilo === 'numero' ? ('texto' as const) : c.estilo } : null;
    return [c, ...Array.from({ length: (tramos[j] ?? 1) - 1 }, () => relleno)];
  });
}

function filasBloque(b: BloqueInforme): CeldaXlsx[][] {
  const filas: CeldaXlsx[][] = [[{ v: b.titulo, estilo: 'seccion' }]];
  switch (b.tipo) {
    case 'datos':
      for (const f of b.filas) {
        filas.push([
          { v: f.etiqueta, estilo: 'etiqueta' },
          null,
          null,
          typeof f.valor === 'number' ? { v: f.valor, estilo: 'numero', decimales: f.decimales ?? 2 } : { v: f.valor ?? '—', estilo: 'texto' },
          { v: null, estilo: 'texto' },
          { v: null, estilo: 'texto' },
          { v: f.unidad ?? '', estilo: 'texto' },
        ]);
      }
      break;
    case 'tabla': {
      const tramos = tramosTabla(b.columnas.length);
      filas.push(expandir(b.columnas.map((c) => ({ v: c, estilo: 'encabezado' })), tramos));
      for (const f of b.filas) {
        filas.push(expandir(
          f.map((v, j) =>
            typeof v === 'number'
              ? b.decimales?.[j] === null
                ? { v: String(v), estilo: 'texto' }
                : { v, estilo: 'numero', decimales: b.decimales?.[j] ?? 2 }
              : v === 'Cumple' || v === 'No cumple'
                ? { v, estilo: v === 'Cumple' ? 'cumple' : 'no_cumple' }
                : { v: v ?? '—', estilo: 'texto' },
          ),
          tramos,
        ));
      }
      break;
    }
    case 'verificaciones':
      filas.push(['Criterio', null, null, 'Valor', 'Exigencia', null, 'Resultado', 'Referencia'].map((c) => ({ v: c, estilo: 'encabezado' })));
      for (const it of b.items) {
        filas.push([
          { v: it.criterio, estilo: 'texto' },
          { v: null, estilo: 'texto' },
          { v: null, estilo: 'texto' },
          { v: it.valor, estilo: 'texto' },
          { v: it.exigencia, estilo: 'texto' },
          { v: null, estilo: 'texto' },
          { v: ESTADO_VERIFICACION_TEXTO[it.estado], estilo: it.estado === 'cumple' ? 'cumple' : it.estado === 'no_cumple' ? 'no_cumple' : 'texto' },
          { v: it.referencia ?? '', estilo: 'texto' },
        ]);
      }
      break;
    case 'texto':
      for (const p of b.parrafos) filas.push([{ v: p, estilo: 'parrafo' }]);
      break;
    case 'figura':
      if (b.pie) filas.push([{ v: `Figura: ${b.pie} (ver informe PDF)`, estilo: 'nota' }]);
      else return [];
      break;
  }
  filas.push([]);
  return filas;
}

/** Rangos a combinar para que los bloques se lean bien en 8 columnas. */
function combinarBloque(b: BloqueInforme, filaInicio: number): string[] {
  const r: string[] = [];
  let fila = filaInicio + 1; // tras el título
  if (b.tipo === 'datos') {
    for (let k = 0; k < b.filas.length; k++, fila++) r.push(`A${fila}:C${fila}`, `D${fila}:F${fila}`);
  }
  if (b.tipo === 'tabla' && b.columnas.length <= 4) {
    const tramos = tramosTabla(b.columnas.length);
    for (let k = 0; k <= b.filas.length; k++, fila++) {
      let col = 0;
      for (const t of tramos) {
        if (t > 1) r.push(`${columnaXlsx(col)}${fila}:${columnaXlsx(col + t - 1)}${fila}`);
        col += t;
      }
    }
  }
  if (b.tipo === 'verificaciones') {
    for (let k = 0; k <= b.items.length; k++, fila++) r.push(`A${fila}:C${fila}`, `E${fila}:F${fila}`);
  }
  if (b.tipo === 'texto' || b.tipo === 'figura') {
    const n = b.tipo === 'texto' ? b.parrafos.length : b.pie ? 1 : 0;
    for (let k = 0; k < n; k++, fila++) r.push(`A${fila}:H${fila}`);
  }
  return r;
}

export function hojaMemoria(m: MemoriaCalculo, e: EncabezadoInforme): HojaXlsx {
  const filas: CeldaXlsx[][] = [
    [{ v: `${m.herramienta} — ${m.titulo}`, estilo: 'titulo' }],
    [{ v: [e.proyecto.nombre, e.proyecto.direccion, e.documento.numero && `Doc. ${e.documento.numero}`].filter(Boolean).join(' · '), estilo: 'subtitulo' }],
    [{ v: `Resultado: ${m.resumen}`, estilo: 'subtitulo' }],
    [],
  ];
  const combinar = ['A1:H1', 'A2:H2', 'A3:H3'];
  for (const b of m.bloques) {
    const bloque = filasBloque(b);
    combinar.push(...combinarBloque(b, filas.length + 1));
    filas.push(...bloque);
  }
  filas.push([{ v: 'Normativa aplicada', estilo: 'seccion' }]);
  for (const n of m.normativa) {
    filas.push([{ v: `• ${n}`, estilo: 'parrafo' }]);
    combinar.push(`A${filas.length}:H${filas.length}`);
  }
  filas.push([]);
  filas.push([{ v: 'Resultado referencial generado con la Plataforma Eléctricos SEC. No reemplaza el proyecto firmado por un instalador autorizado.', estilo: 'nota' }]);
  combinar.push(`A${filas.length}:H${filas.length}`);
  return { nombre: m.titulo || m.herramienta, filas, anchos: [16, 14, 14, 14, 14, 14, 13, 22], combinar };
}

/** Libro completo: hoja «Portada» con los datos del informe y el índice, y una hoja por memoria. */
export function libroMemorias(memorias: MemoriaCalculo[], e: EncabezadoInforme): HojaXlsx[] {
  const enc = filasEncabezado(e);
  const filas: CeldaXlsx[][] = [
    [{ v: 'Memoria de cálculo eléctrico', estilo: 'titulo' }],
    [{ v: 'Instalación de consumo en baja tensión · Normativa SEC (RIC)', estilo: 'subtitulo' }],
    [],
    ...enc,
    [],
    [{ v: 'Índice de cálculos', estilo: 'seccion' }],
    ['N°', 'Herramienta', null, 'Identificación', null, null, 'Resultado', 'Resumen'].map((c) => ({ v: c, estilo: 'encabezado' as const })),
  ];
  const combinar = ['A1:H1', 'A2:H2', ...COMBINAR_ENCABEZADO(5, 3), ...COMBINAR_ENCABEZADO(10, 3), ...COMBINAR_ENCABEZADO(15, 2)];
  if (e.documento.observaciones) combinar.push('B17:H17');
  combinar.push(`B${filas.length}:C${filas.length}`, `D${filas.length}:F${filas.length}`);
  memorias.forEach((m, i) => {
    filas.push([
      { v: i + 1, estilo: 'numero', decimales: 0 },
      { v: m.herramienta, estilo: 'texto' },
      { v: null, estilo: 'texto' },
      { v: m.titulo, estilo: 'texto' },
      { v: null, estilo: 'texto' },
      { v: null, estilo: 'texto' },
      m.cumple === null ? { v: 'No aplica', estilo: 'texto' } : { v: m.cumple ? 'Cumple' : 'No cumple', estilo: m.cumple ? 'cumple' : 'no_cumple' },
      { v: m.resumen, estilo: 'texto' },
    ]);
    combinar.push(`B${filas.length}:C${filas.length}`, `D${filas.length}:F${filas.length}`);
  });
  const portada: HojaXlsx = { nombre: 'Portada', filas, anchos: [20, 16, 14, 18, 12, 12, 12, 30], combinar };
  return [portada, ...memorias.map((m) => hojaMemoria(m, e))];
}

