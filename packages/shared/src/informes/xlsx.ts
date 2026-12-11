/**
 * Generador mínimo de libros Excel (.xlsx, Office Open XML) sin dependencias.
 * Empaqueta las partes XML en un ZIP sin compresión (método «store»), con estilos
 * básicos (títulos, encabezados, bordes, formatos numéricos y colores de verificación).
 */

export type EstiloXlsx = 'normal' | 'titulo' | 'subtitulo' | 'seccion' | 'encabezado' | 'etiqueta' | 'texto' | 'numero' | 'cumple' | 'no_cumple' | 'parrafo' | 'nota';

export interface CeldaObjeto {
  v: string | number | null;
  estilo?: EstiloXlsx;
  /** Decimales para números (0 a 4). */
  decimales?: number;
}

export type CeldaXlsx = string | number | null | undefined | CeldaObjeto;

export interface HojaXlsx {
  nombre: string;
  filas: CeldaXlsx[][];
  /** Ancho de columnas (caracteres). */
  anchos?: number[];
  /** Rangos combinados, p. ej. «A1:F1». */
  combinar?: string[];
}

// ───────────── ZIP (store) ─────────────

const TABLA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(datos: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < datos.length; i++) c = TABLA_CRC[(c ^ datos[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function utf8(texto: string): Uint8Array {
  return new TextEncoder().encode(texto);
}

/** Crea un archivo ZIP sin compresión con las entradas indicadas. */
export function crearZip(entradas: { nombre: string; datos: Uint8Array }[]): Uint8Array {
  const locales: Uint8Array[] = [];
  const centrales: Uint8Array[] = [];
  let offset = 0;
  for (const e of entradas) {
    const nombre = utf8(e.nombre);
    const crc = crc32(e.datos);
    const local = new Uint8Array(30 + nombre.length);
    const vl = new DataView(local.buffer);
    vl.setUint32(0, 0x04034b50, true);
    vl.setUint16(4, 20, true);
    vl.setUint16(6, 0x0800, true); // nombres UTF-8
    vl.setUint16(8, 0, true); // store
    vl.setUint16(10, 0, true);
    vl.setUint16(12, 0x21, true); // 1980-01-01
    vl.setUint32(14, crc, true);
    vl.setUint32(18, e.datos.length, true);
    vl.setUint32(22, e.datos.length, true);
    vl.setUint16(26, nombre.length, true);
    vl.setUint16(28, 0, true);
    local.set(nombre, 30);

    const central = new Uint8Array(46 + nombre.length);
    const vc = new DataView(central.buffer);
    vc.setUint32(0, 0x02014b50, true);
    vc.setUint16(4, 20, true);
    vc.setUint16(6, 20, true);
    vc.setUint16(8, 0x0800, true);
    vc.setUint16(10, 0, true);
    vc.setUint16(12, 0, true);
    vc.setUint16(14, 0x21, true);
    vc.setUint32(16, crc, true);
    vc.setUint32(20, e.datos.length, true);
    vc.setUint32(24, e.datos.length, true);
    vc.setUint16(28, nombre.length, true);
    vc.setUint32(42, offset, true);
    central.set(nombre, 46);

    locales.push(local, e.datos);
    centrales.push(central);
    offset += local.length + e.datos.length;
  }
  const tamCentral = centrales.reduce((s, c) => s + c.length, 0);
  const fin = new Uint8Array(22);
  const vf = new DataView(fin.buffer);
  vf.setUint32(0, 0x06054b50, true);
  vf.setUint16(8, entradas.length, true);
  vf.setUint16(10, entradas.length, true);
  vf.setUint32(12, tamCentral, true);
  vf.setUint32(16, offset, true);

  const total = new Uint8Array(offset + tamCentral + 22);
  let p = 0;
  for (const parte of [...locales, ...centrales, fin]) {
    total.set(parte, p);
    p += parte.length;
  }
  return total;
}

// ───────────── SpreadsheetML ─────────────

const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    // caracteres de control no válidos en XML 1.0
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');

/** Letra(s) de columna a partir del índice (0 → A). */
export function columnaXlsx(i: number): string {
  let s = '';
  let n = i + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** Índice de estilo (cellXfs) para cada estilo y decimales. */
const XF_BASE: Record<Exclude<EstiloXlsx, 'numero'>, number> = {
  normal: 0,
  titulo: 1,
  subtitulo: 2,
  seccion: 3,
  encabezado: 4,
  etiqueta: 5,
  texto: 6,
  cumple: 7,
  no_cumple: 8,
  parrafo: 9,
  nota: 10,
};
/** numero con 0..4 decimales → 11..15 */
const xfNumero = (dec: number) => 11 + Math.min(4, Math.max(0, Math.round(dec)));

const ESTILOS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="5"><numFmt numFmtId="164" formatCode="#,##0"/><numFmt numFmtId="165" formatCode="#,##0.0"/><numFmt numFmtId="166" formatCode="#,##0.00"/><numFmt numFmtId="167" formatCode="#,##0.000"/><numFmt numFmtId="168" formatCode="#,##0.0000"/></numFmts>
<fonts count="7">
<font><sz val="10"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="15"/><color rgb="FF1E3A8A"/><name val="Calibri"/><family val="2"/></font>
<font><sz val="10"/><color rgb="FF475569"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="11"/><color rgb="FF1E3A8A"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="10"/><name val="Calibri"/><family val="2"/></font>
<font><i/><sz val="9"/><color rgb="FF64748B"/><name val="Calibri"/><family val="2"/></font>
</fonts>
<fills count="6">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF1E40AF"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFD1FAE5"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFFEE2E2"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="3">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left style="thin"><color rgb="FFCBD5E1"/></left><right style="thin"><color rgb="FFCBD5E1"/></right><top style="thin"><color rgb="FFCBD5E1"/></top><bottom style="thin"><color rgb="FFCBD5E1"/></bottom><diagonal/></border>
<border><left/><right/><top/><bottom style="medium"><color rgb="FF1E40AF"/></bottom><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="16">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1"/>
<xf numFmtId="0" fontId="4" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="5" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="5" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="0" fontId="5" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="6" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="167" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="168" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

function celdaXml(c: CeldaXlsx, ref: string): string {
  if (c === null || c === undefined) return '';
  const o: CeldaObjeto = typeof c === 'object' ? c : { v: c };
  if (o.v === null || o.v === undefined || o.v === '') {
    return o.estilo && o.estilo !== 'normal' ? `<c r="${ref}" s="${XF_BASE[o.estilo === 'numero' ? 'texto' : o.estilo]}"/>` : '';
  }
  if (typeof o.v === 'number') {
    if (!Number.isFinite(o.v)) return `<c r="${ref}" t="inlineStr" s="${XF_BASE.texto}"><is><t>—</t></is></c>`;
    const s = o.estilo && o.estilo !== 'numero' ? XF_BASE[o.estilo] : xfNumero(o.decimales ?? 2);
    return `<c r="${ref}" s="${s}"><v>${o.v}</v></c>`;
  }
  const s = XF_BASE[o.estilo && o.estilo !== 'numero' ? o.estilo : 'normal'];
  return `<c r="${ref}" t="inlineStr"${s ? ` s="${s}"` : ''}><is><t xml:space="preserve">${esc(o.v)}</t></is></c>`;
}

function hojaXml(h: HojaXlsx): string {
  const cols = h.anchos?.length
    ? `<cols>${h.anchos.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
    : '';
  const filas = h.filas
    .map((f, i) => {
      const celdas = f.map((c, j) => celdaXml(c, `${columnaXlsx(j)}${i + 1}`)).join('');
      return `<row r="${i + 1}">${celdas}</row>`;
    })
    .join('');
  const merge = h.combinar?.length ? `<mergeCells count="${h.combinar.length}">${h.combinar.map((r) => `<mergeCell ref="${r}"/>`).join('')}</mergeCells>` : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews><sheetFormatPr defaultRowHeight="14"/>${cols}<sheetData>${filas}</sheetData>${merge}<pageMargins left="0.6" right="0.6" top="0.7" bottom="0.7" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}

/** Nombre de hoja válido (≤ 31 caracteres, sin []:*?/\) y único dentro del libro. */
export function nombresHojaUnicos(nombres: string[]): string[] {
  const usados = new Set<string>();
  return nombres.map((n) => {
    const base = (n.replace(/[[\]:*?/\\]/g, ' ').trim() || 'Hoja').slice(0, 31);
    let nombre = base;
    let i = 2;
    while (usados.has(nombre.toLowerCase())) {
      const suf = ` (${i++})`;
      nombre = base.slice(0, 31 - suf.length) + suf;
    }
    usados.add(nombre.toLowerCase());
    return nombre;
  });
}

/** Genera el libro .xlsx como bytes. */
export function generarXlsx(hojas: HojaXlsx[]): Uint8Array {
  if (hojas.length === 0) throw new Error('El libro debe tener al menos una hoja.');
  const nombres = nombresHojaUnicos(hojas.map((h) => h.nombre));
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${hojas
    .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
    .join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;
  const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>Memoria de cálculo</dc:title><dc:creator>Plataforma Eléctricos SEC</dc:creator></cp:coreProperties>`;
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nombres
    .map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join('')}</sheets></workbook>`;
  const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hojas
    .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
    .join('')}<Relationship Id="rId${hojas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

  return crearZip([
    { nombre: '[Content_Types].xml', datos: utf8(contentTypes) },
    { nombre: '_rels/.rels', datos: utf8(rels) },
    { nombre: 'docProps/core.xml', datos: utf8(core) },
    { nombre: 'xl/workbook.xml', datos: utf8(workbook) },
    { nombre: 'xl/_rels/workbook.xml.rels', datos: utf8(wbRels) },
    { nombre: 'xl/styles.xml', datos: utf8(ESTILOS) },
    ...hojas.map((h, i) => ({ nombre: `xl/worksheets/sheet${i + 1}.xml`, datos: utf8(hojaXml(h)) })),
  ]);
}
