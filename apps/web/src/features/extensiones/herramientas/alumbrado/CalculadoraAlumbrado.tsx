import { useMemo, useState } from 'react';
import { calcularAlumbrado, ErrorCalculo, REQUISITOS_ILUMINACION_RIC10, type DatosAlumbrado, type ResultadoAlumbrado } from '@electricos/shared';
import { Alert, Input, Select, Switch } from '@/components/ui';
import { ReferencialAviso } from '@/components/ReferencialAviso';
import { FiguraSvg } from '../../components/FiguraSvg';
import { HerramientaLayout, Indicador } from '../../components/HerramientaLayout';
import { ResumenResultado } from '../../components/ResumenResultado';
import { SeccionFormulario } from '../../components/SeccionFormulario';
import { Verificacion } from '../../components/Verificacion';
import { fmt } from '../../utils/numeros';
import {
  aDatosAlumbrado,
  FORMULARIO_ALUMBRADO_INICIAL,
  LUMINARIAS_GENERICAS,
  OPCIONES_LUMINARIA,
  OPCIONES_PAREDES,
  OPCIONES_PROTECCION_ALUMBRADO,
  OPCIONES_REQUISITO,
  OPCIONES_SUELO,
  OPCIONES_TECHO,
  type FormularioAlumbrado,
} from './constantes';
import { cumpleAlumbrado, memoriaAlumbrado, svgPlantaAlumbrado } from './memoria';

export function CalculadoraAlumbrado({ proyectoNombre }: { proyectoNombre?: string }) {
  const [f, setF] = useState<FormularioAlumbrado>(FORMULARIO_ALUMBRADO_INICIAL);
  const [calculo, setCalculo] = useState<{ datos: DatosAlumbrado; resultado: ResultadoAlumbrado; titulo: string; requisito: string } | null>(null);

  const set = (k: keyof FormularioAlumbrado) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));
  const requisito = REQUISITOS_ILUMINACION_RIC10.find((r) => r.id === f.requisito);

  const cambiarRequisito = (e: { target: { value: string } }) => {
    const req = REQUISITOS_ILUMINACION_RIC10.find((r) => r.id === e.target.value);
    setF((p) => ({ ...p, requisito: e.target.value, ...(req ? { iluminancia: String(req.em), uniformidad: String(req.u0).replace('.', ',') } : {}) }));
  };

  const cambiarLuminaria = (e: { target: { value: string } }) => {
    const l = LUMINARIAS_GENERICAS.find((x) => x.id === e.target.value);
    setF((p) => ({
      ...p,
      luminaria: e.target.value,
      ...(l ? { nombreLuminaria: l.nombre, flujo: String(l.flujo), potencia: String(l.potencia), apertura: String(l.apertura) } : { nombreLuminaria: '' }),
    }));
  };

  const calcular = (): string | null => {
    try {
      const datos = aDatosAlumbrado(f);
      setCalculo({ datos, resultado: calcularAlumbrado(datos), titulo: f.identificacion.trim(), requisito: f.requisito });
      return null;
    } catch (e) {
      if (e instanceof ErrorCalculo) return e.message;
      throw e;
    }
  };

  const memoria = useMemo(() => (calculo ? memoriaAlumbrado(calculo.titulo, calculo.requisito, calculo.datos, calculo.resultado) : null), [calculo]);
  const r = calculo?.resultado;
  const d = calculo?.datos;

  return (
    <HerramientaLayout
      proyectoNombre={proyectoNombre}
      onCalcular={calcular}
      onLimpiar={() => setCalculo(null)}
      memoria={memoria}
      entradas={
        <div className="space-y-6">
          <SeccionFormulario titulo="Recinto y actividad" referencia="RIC N°10 Anexo 10.1">
            <Input label="Identificación del recinto" value={f.identificacion} onChange={set('identificacion')} placeholder="Oficina 201" />
            <Select label="Actividad / tipo de recinto" value={f.requisito} onChange={cambiarRequisito} opciones={OPCIONES_REQUISITO} />
            {requisito && (
              <div className="flex flex-wrap gap-2 text-xs">
                {[
                  ['Ēm', `${requisito.em} lx`],
                  ['UGRL', requisito.ugr ?? '—'],
                  ['U0', fmt(requisito.u0, 2)],
                  ['Ra', requisito.ra],
                ].map(([k, v]) => (
                  <span key={k} className="rounded-full bg-brand-50 px-2.5 py-1 font-medium text-brand-800">
                    {k} {v}
                  </span>
                ))}
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-3">
              <Input label="Largo" sufijo="m" value={f.largo} onChange={set('largo')} inputMode="decimal" />
              <Input label="Ancho" sufijo="m" value={f.ancho} onChange={set('ancho')} inputMode="decimal" />
              <Input label="Altura" sufijo="m" value={f.altura} onChange={set('altura')} inputMode="decimal" />
              <Input label="Plano de trabajo" sufijo="m" value={f.planoTrabajo} onChange={set('planoTrabajo')} inputMode="decimal" hint="0,85 m escritorios · 0 m pisos" />
              <Input label="Suspensión" sufijo="m" value={f.suspension} onChange={set('suspension')} inputMode="decimal" hint="0 = embutida o adosada" />
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Select label="Reflectancia techo" value={f.techo} onChange={set('techo')} opciones={OPCIONES_TECHO} />
              <Select label="Reflectancia paredes" value={f.paredes} onChange={set('paredes')} opciones={OPCIONES_PAREDES} />
              <Select label="Reflectancia suelo" value={f.suelo} onChange={set('suelo')} opciones={OPCIONES_SUELO} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Iluminancia requerida Ēm" sufijo="lx" value={f.iluminancia} onChange={set('iluminancia')} inputMode="decimal" />
              <Input label="Uniformidad mínima U0" value={f.uniformidad} onChange={set('uniformidad')} inputMode="decimal" />
            </div>
          </SeccionFormulario>

          <SeccionFormulario titulo="Luminaria">
            <Select label="Luminaria" value={f.luminaria} onChange={cambiarLuminaria} opciones={OPCIONES_LUMINARIA} />
            <div className="grid gap-4 sm:grid-cols-3">
              {f.luminaria === 'personalizada' && <Input label="Marca y modelo" value={f.nombreLuminaria} onChange={set('nombreLuminaria')} containerClassName="sm:col-span-3" />}
              <Input label="Flujo luminoso" sufijo="lm" value={f.flujo} onChange={set('flujo')} inputMode="decimal" />
              <Input label="Potencia" sufijo="W" value={f.potencia} onChange={set('potencia')} inputMode="decimal" />
              <Input label="Apertura del haz" sufijo="°" value={f.apertura} onChange={set('apertura')} inputMode="decimal" />
              <Input label="Factor de mantenimiento" value={f.mantenimiento} onChange={set('mantenimiento')} inputMode="decimal" hint="LED, ambiente limpio: 0,8" />
              <Input label="CU del fabricante" value={f.cuFabricante} onChange={set('cuFabricante')} inputMode="decimal" placeholder="Tabla genérica" hint="Opcional (UF de la ficha o DIALux)" containerClassName="sm:col-span-2" />
            </div>
            <Switch checked={f.forzarDistribucion} onChange={(v) => setF((p) => ({ ...p, forzarDistribucion: v }))} label="Definir la distribución manualmente" descripcion="Por defecto se calcula la grilla con la menor cantidad que cumple." />
            {f.forzarDistribucion && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Filas (a lo ancho)" value={f.filas} onChange={set('filas')} inputMode="numeric" />
                <Input label="Columnas (a lo largo)" value={f.columnas} onChange={set('columnas')} inputMode="numeric" />
              </div>
            )}
          </SeccionFormulario>

          <SeccionFormulario titulo="Circuitos de alumbrado" referencia="RIC N°10 §5.1.4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Tensión" sufijo="V" value={f.tension} onChange={set('tension')} inputMode="decimal" />
              <Select label="Protección del circuito" value={f.proteccion} onChange={set('proteccion')} opciones={OPCIONES_PROTECCION_ALUMBRADO} />
            </div>
          </SeccionFormulario>
        </div>
      }
      resultados={
        r &&
        d && (
          <>
            <ResumenResultado
              cumple={cumpleAlumbrado(r)}
              titulo={cumpleAlumbrado(r) ? 'El diseño cumple el nivel exigido' : 'El diseño no cumple el nivel exigido'}
              detalle={`${r.cantidad} luminarias (${r.filas} × ${r.columnas}) · Ēm ${fmt(r.em, 0)} lx (mín. ${fmt(d.iluminanciaObjetivo, 0)} lx) · U0 ${fmt(r.uniformidad, 2)}${d.uniformidadMinima !== undefined ? ` (mín. ${fmt(d.uniformidadMinima, 2)})` : ''}`}
            />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Indicador label="Luminarias" valor={String(r.cantidad)} unidad={`(${r.filas} × ${r.columnas})`} destacado />
              <Indicador label="Ēm mantenida" valor={fmt(r.em, 0)} unidad="lx" estado={r.cumpleIluminancia ? 'ok' : 'error'} />
              <Indicador label="Uniformidad U0" valor={fmt(r.uniformidad, 2)} estado={r.cumpleUniformidad === null ? undefined : r.cumpleUniformidad ? 'ok' : 'error'} />
              <Indicador label="Potencia instalada" valor={fmt(r.potenciaTotal, 0)} unidad="W" />
              <Indicador label="Densidad / VEEI" valor={`${fmt(r.densidadPotencia, 1)} · ${fmt(r.veei, 2)}`} unidad="W/m²" />
              <Indicador label="Circuitos" valor={String(r.circuitos)} unidad={`de ${fmt(d.circuito.proteccion, 0)} A`} />
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <p className="mb-1 text-sm font-semibold text-slate-900">Planta y mapa de iluminancias (lx)</p>
              <FiguraSvg svg={svgPlantaAlumbrado(d, r)} className="[&>svg]:h-auto [&>svg]:w-full" />
            </div>

            <dl className="grid gap-x-6 gap-y-2 rounded-lg border border-slate-200 p-4 text-sm sm:grid-cols-2">
              {[
                ['Índice del local K', fmt(r.indiceLocal, 2)],
                [`Factor de utilización${r.factorUtilizacionTabla ? ' (tabla)' : ''}`, fmt(r.factorUtilizacion, 3)],
                ['Altura de montaje', `${fmt(r.alturaMontaje, 2)} m`],
                ['Cantidad teórica', fmt(r.cantidadTeorica, 2)],
                ['Separación', `${fmt(r.separacionX, 2)} × ${fmt(r.separacionY, 2)} m`],
                ['Emín / Emáx', `${fmt(r.emin, 0)} / ${fmt(r.emax, 0)} lx`],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b border-slate-100 pb-1.5">
                  <dt className="text-slate-500">{k}</dt>
                  <dd className="font-medium text-slate-900">{v}</dd>
                </div>
              ))}
            </dl>

            <div className="flex flex-wrap gap-4 text-sm">
              <span className="inline-flex items-center gap-2">
                Iluminancia <Verificacion ok={r.cumpleIluminancia} texto />
              </span>
              <span className="inline-flex items-center gap-2">
                Uniformidad <Verificacion ok={r.cumpleUniformidad} texto />
              </span>
              <span className="inline-flex items-center gap-2">
                Separación <Verificacion ok={Math.max(r.separacionX, r.separacionY) <= r.separacionMaxima * 1.001} texto />
              </span>
            </div>

            {r.advertencias.some((a) => !a.startsWith('Factor de utilización')) && (
              <Alert tipo="alerta" titulo="Observaciones">
                <ul className="list-disc space-y-1 pl-4">
                  {r.advertencias.filter((a) => !a.startsWith('Factor de utilización')).map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </Alert>
            )}
            {r.factorUtilizacionTabla && (
              <ReferencialAviso>
                El factor de utilización proviene de una tabla genérica y la distribución luminosa se modela como I0·cosᵐγ. Para la memoria definitiva usa la fotometría del fabricante (CU o archivo
                LDT/IES en DIALux/Relux).
              </ReferencialAviso>
            )}
          </>
        )
      }
    />
  );
}
