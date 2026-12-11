import { ESTADO_VERIFICACION_TEXTO, numeroCl, type BloqueInforme, type EncabezadoInforme, type MemoriaCalculo, type ValorInforme } from '@electricos/shared';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function valor(v: ValorInforme, decimales?: number | null): string {
  if (v === null || v === '') return '—';
  if (typeof v === 'number') return decimales === null ? String(v) : numeroCl(v, decimales ?? 2);
  return esc(v);
}

function fechaLarga(iso: string): string {
  const [a, m, d] = iso.split('-').map(Number);
  if (!a || !m || !d) return esc(iso);
  return new Date(a, m - 1, d).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** El SVG lo generan las propias herramientas; se eliminan scripts y manejadores por seguridad. */
function svgSeguro(svg: string): string {
  return svg.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son\w+="[^"]*"/gi, '');
}

function bloqueHtml(b: BloqueInforme): string {
  const titulo = `<h3>${esc(b.titulo)}</h3>`;
  switch (b.tipo) {
    case 'datos':
      return `${titulo}<table class="datos"><tbody>${b.filas
        .map((f) => `<tr><th>${esc(f.etiqueta)}</th><td>${valor(f.valor, f.decimales)}${f.unidad ? ` <span class="u">${esc(f.unidad)}</span>` : ''}</td></tr>`)
        .join('')}</tbody></table>`;
    case 'tabla':
      return `${titulo}<table class="tabla"><thead><tr>${b.columnas.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${b.filas
        .map(
          (f, i) =>
            `<tr${b.destacar?.includes(i) ? ' class="dest"' : ''}>${f
              .map((v, j) => {
                const cls = v === 'Cumple' ? ' class="ok"' : v === 'No cumple' ? ' class="ko"' : typeof v === 'number' ? ' class="n"' : '';
                return `<td${cls}>${valor(v, b.decimales?.[j])}</td>`;
              })
              .join('')}</tr>`,
        )
        .join('')}</tbody></table>`;
    case 'verificaciones':
      return `${titulo}<table class="tabla"><thead><tr><th>Criterio</th><th>Valor</th><th>Exigencia</th><th>Resultado</th></tr></thead><tbody>${b.items
        .map(
          (it) =>
            `<tr><td>${esc(it.criterio)}${it.referencia ? `<div class="ref">${esc(it.referencia)}</div>` : ''}</td><td>${esc(it.valor)}</td><td>${esc(it.exigencia)}</td><td class="${
              it.estado === 'cumple' ? 'ok' : it.estado === 'no_cumple' ? 'ko' : 'na'
            }">${ESTADO_VERIFICACION_TEXTO[it.estado]}</td></tr>`,
        )
        .join('')}</tbody></table>`;
    case 'texto':
      return `${titulo}${b.parrafos.map((p) => `<p>${esc(p)}</p>`).join('')}`;
    case 'figura':
      return `${titulo}<figure>${svgSeguro(b.svg)}${b.pie ? `<figcaption>${esc(b.pie)}</figcaption>` : ''}</figure>`;
  }
}

function filaDato(etiqueta: string, v: string) {
  return `<tr><th>${esc(etiqueta)}</th><td>${v ? esc(v) : '—'}</td></tr>`;
}

const ESTILOS = `
@page { size: A4; margin: 16mm 14mm 18mm; @bottom-right { content: "Página " counter(page) " de " counter(pages); font: 8pt Inter, Arial, sans-serif; color: #64748b; } }
* { box-sizing: border-box; }
body { font: 9.5pt/1.45 Inter, "Segoe UI", Arial, sans-serif; color: #0f172a; margin: 0; background: #e2e8f0; }
.hoja { background: #fff; max-width: 210mm; margin: 0 auto; padding: 14mm; }
.barra { position: sticky; top: 0; display: flex; gap: 8px; justify-content: center; padding: 10px; background: #0f172a; z-index: 1; }
.barra button { font: 600 10pt Inter, Arial, sans-serif; padding: 8px 16px; border-radius: 8px; border: 0; cursor: pointer; background: #1d4ed8; color: #fff; }
.barra button.sec { background: #334155; }
.cab { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #1e40af; padding-bottom: 10px; margin-bottom: 14px; }
.marca { display: flex; gap: 10px; align-items: center; }
.logo { width: 38px; height: 38px; border-radius: 9px; background: linear-gradient(135deg, #1e40af, #f59e0b); display: grid; place-items: center; color: #fff; font-weight: 800; font-size: 18pt; }
.cab h1 { font-size: 15pt; margin: 0; color: #1e3a8a; letter-spacing: .3px; }
.cab .sub { color: #475569; font-size: 9pt; }
.doc { text-align: right; font-size: 8.5pt; color: #334155; }
.doc b { color: #0f172a; }
h2 { font-size: 12pt; color: #1e3a8a; margin: 18px 0 6px; padding: 6px 10px; background: #eff6ff; border-left: 4px solid #1e40af; break-after: avoid; }
h3 { font-size: 10pt; margin: 12px 0 5px; color: #0f172a; break-after: avoid; }
table { width: 100%; border-collapse: collapse; margin-bottom: 6px; break-inside: auto; }
tr { break-inside: avoid; }
th, td { border: 1px solid #cbd5e1; padding: 4px 7px; text-align: left; vertical-align: top; }
table.datos th { width: 42%; background: #f8fafc; font-weight: 600; color: #334155; }
table.tabla thead th { background: #1e40af; color: #fff; font-weight: 600; font-size: 8.5pt; }
table.tabla td.n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
tr.dest td { background: #eff6ff; font-weight: 600; }
td.ok { background: #d1fae5; color: #065f46; font-weight: 700; text-align: center; }
td.ko { background: #fee2e2; color: #991b1b; font-weight: 700; text-align: center; }
td.na { color: #64748b; text-align: center; }
.u { color: #64748b; }
.ref { color: #64748b; font-size: 8pt; }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.grid2 table.datos th { width: 38%; }
.resumen { display: flex; gap: 10px; align-items: center; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 12px; margin: 6px 0 4px; }
.sello { font-weight: 800; padding: 3px 10px; border-radius: 999px; font-size: 8.5pt; white-space: nowrap; }
.sello.ok { background: #d1fae5; color: #065f46; } .sello.ko { background: #fee2e2; color: #991b1b; } .sello.na { background: #f1f5f9; color: #475569; }
figure { margin: 6px 0; text-align: center; break-inside: avoid; } figure svg { max-width: 100%; height: auto; max-height: 120mm; }
figcaption { font-size: 8pt; color: #64748b; }
.normas { font-size: 8.5pt; color: #334155; margin: 4px 0 0 16px; padding: 0; }
.memoria { break-before: page; } .memoria.primera { break-before: auto; }
.indice td:first-child { width: 28px; text-align: center; }
.firma { display: grid; grid-template-columns: 1fr 1fr; gap: 30px; margin-top: 40px; break-inside: avoid; }
.firma div { border-top: 1px solid #0f172a; padding-top: 5px; text-align: center; font-size: 8.5pt; }
.aviso { margin-top: 14px; font-size: 7.5pt; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 6px; }
p { margin: 3px 0 6px; }
@media print { body { background: #fff; } .barra { display: none; } .hoja { padding: 0; max-width: none; } }
`;

/** Documento HTML autónomo del informe (portada con datos + una sección por memoria). */
export function generarInformeHtml(memorias: MemoriaCalculo[], e: EncabezadoInforme): string {
  const { instalador: i, proyecto: p, documento: d } = e;
  const titulo = memorias.length === 1 ? `Memoria de cálculo — ${memorias[0]!.herramienta}` : 'Memoria de cálculo eléctrico';
  const licencia = [i.licenciaClase && `Clase ${i.licenciaClase}`, i.licenciaNumero && `N° ${i.licenciaNumero}`].filter(Boolean).join(' · ');

  const indice =
    memorias.length > 1
      ? `<h2>Índice de cálculos</h2><table class="tabla indice"><thead><tr><th>N°</th><th>Herramienta</th><th>Identificación</th><th>Resultado</th><th>Estado</th></tr></thead><tbody>${memorias
          .map(
            (m, k) =>
              `<tr><td>${k + 1}</td><td>${esc(m.herramienta)}</td><td>${esc(m.titulo)}</td><td>${esc(m.resumen)}</td><td class="${m.cumple === null ? 'na' : m.cumple ? 'ok' : 'ko'}">${
                m.cumple === null ? 'No aplica' : m.cumple ? 'Cumple' : 'No cumple'
              }</td></tr>`,
          )
          .join('')}</tbody></table>`
      : '';

  const secciones = memorias
    .map(
      (m, k) => `<section class="memoria${k === 0 ? ' primera' : ''}">
<h2>${memorias.length > 1 ? `${k + 1}. ` : ''}${esc(m.herramienta)} — ${esc(m.titulo)}</h2>
<div class="resumen"><span class="sello ${m.cumple === null ? 'na' : m.cumple ? 'ok' : 'ko'}">${m.cumple === null ? 'RESULTADO' : m.cumple ? 'CUMPLE' : 'NO CUMPLE'}</span><span>${esc(m.resumen)}</span></div>
${m.bloques.map(bloqueHtml).join('\n')}
<h3>Normativa aplicada</h3><ul class="normas">${m.normativa.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
</section>`,
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)}${p.nombre ? ` · ${esc(p.nombre)}` : ''}</title><style>${ESTILOS}</style></head>
<body>
<div class="barra"><button onclick="window.print()">Imprimir / guardar como PDF</button><button class="sec" onclick="window.close()">Cerrar</button></div>
<main class="hoja">
<header class="cab">
  <div class="marca"><div class="logo">⚡</div><div><h1>${esc(titulo)}</h1><div class="sub">Instalación de consumo de energía eléctrica · Normativa SEC (Decreto N°8/2019 y pliegos RIC)</div></div></div>
  <div class="doc">${d.numero ? `Documento <b>${esc(d.numero)}</b><br>` : ''}Revisión <b>${esc(d.revision || 'A')}</b><br>${fechaLarga(d.fecha)}</div>
</header>
<div class="grid2">
  <div><h3>Proyecto</h3><table class="datos"><tbody>
    ${filaDato('Proyecto', p.nombre)}${filaDato('Código', p.codigo)}${filaDato('Dirección', p.direccion)}${filaDato('Comuna / región', [p.comuna, p.region].filter(Boolean).join(', '))}${filaDato('Propietario', p.propietario)}${filaDato('RUT propietario', p.rutPropietario)}
  </tbody></table></div>
  <div><h3>Instalador responsable</h3><table class="datos"><tbody>
    ${filaDato('Nombre', i.nombre)}${filaDato('RUT', i.rut)}${filaDato('Licencia SEC', licencia)}${i.empresa ? filaDato('Empresa', i.empresa) : ''}${filaDato('Correo', i.email)}${filaDato('Teléfono', i.telefono)}
  </tbody></table></div>
</div>
${d.observaciones ? `<h3>Observaciones</h3><p>${esc(d.observaciones)}</p>` : ''}
${indice}
${secciones}
<div class="firma"><div>${esc(i.nombre || 'Instalador eléctrico')}<br>Instalador eléctrico autorizado SEC${licencia ? ` · ${esc(licencia)}` : ''}</div><div>Revisado por / V°B° mandante</div></div>
<p class="aviso">Memoria generada con la Plataforma Eléctricos SEC. Los cálculos aplican los pliegos técnicos RIC citados en cada sección y métodos IEC reconocidos; las tablas genéricas
marcadas como referenciales deben reemplazarse por datos del fabricante. Este documento no reemplaza el proyecto eléctrico firmado por un instalador autorizado ni la declaración ante la SEC.</p>
</main></body></html>`;
}
