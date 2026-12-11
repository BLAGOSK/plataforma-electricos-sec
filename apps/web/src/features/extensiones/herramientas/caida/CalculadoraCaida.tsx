import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { calcularCaidaTension, ErrorCalculo, NOMBRE_TIPO_TRAMO, type DatosCaidaTension, type ResultadoCaidaTension, type SistemaElectrico } from '@electricos/shared';
import { Alert, Badge, Button, Input, Select, Table, TBody, Td, Th, THead, Tr } from '@/components/ui';
import { cn } from '@/utils/cn';
import { FiguraSvg } from '../../components/FiguraSvg';
import { HerramientaLayout, Indicador } from '../../components/HerramientaLayout';
import { ResumenResultado } from '../../components/ResumenResultado';
import { SeccionFormulario } from '../../components/SeccionFormulario';
import { Verificacion } from '../../components/Verificacion';
import { fmt } from '../../utils/numeros';
import {
  aDatosCaida,
  FORMULARIO_CAIDA_INICIAL,
  OPCIONES_MATERIAL,
  OPCIONES_SECCION,
  OPCIONES_SISTEMA_CAIDA,
  OPCIONES_TEMPERATURA,
  OPCIONES_TIPO_TRAMO,
  TENSION_POR_SISTEMA,
  tramoNuevo,
  type FormularioCaida,
  type FormularioTramo,
} from './constantes';
import { memoriaCaida, svgPerfilCaida, textoSeccionMm2 } from './memoria';

export function CalculadoraCaida({ proyectoNombre }: { proyectoNombre?: string }) {
  const [f, setF] = useState<FormularioCaida>(FORMULARIO_CAIDA_INICIAL);
  const [calculo, setCalculo] = useState<{ datos: DatosCaidaTension; resultado: ResultadoCaidaTension; titulo: string } | null>(null);

  const setTramo = (i: number, cambio: Partial<FormularioTramo>) => setF((p) => ({ ...p, tramos: p.tramos.map((t, k) => (k === i ? { ...t, ...cambio } : t)) }));
  const campo = (i: number, k: keyof FormularioTramo) => (e: { target: { value: string } }) => setTramo(i, { [k]: e.target.value } as Partial<FormularioTramo>);
  const mover = (i: number, delta: number) =>
    setF((p) => {
      const tramos = [...p.tramos];
      const [t] = tramos.splice(i, 1);
      tramos.splice(i + delta, 0, t!);
      return { ...p, tramos };
    });

  const calcular = (): string | null => {
    try {
      const datos = aDatosCaida(f);
      setCalculo({ datos, resultado: calcularCaidaTension(datos), titulo: f.identificacion.trim() });
      return null;
    } catch (e) {
      if (e instanceof ErrorCalculo) return e.message;
      throw e;
    }
  };

  const memoria = useMemo(() => (calculo ? memoriaCaida(calculo.titulo, calculo.datos, calculo.resultado) : null), [calculo]);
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
          <SeccionFormulario titulo="Identificación y criterios" referencia="RIC N°03 §5.1.3">
            <Input label="Identificación del cálculo" value={f.identificacion} onChange={(e) => setF({ ...f, identificacion: e.target.value })} placeholder="Ruta crítica TG → C-12" />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Límite por alimentador" sufijo="%" value={f.limiteTramo} onChange={(e) => setF({ ...f, limiteTramo: e.target.value })} inputMode="decimal" hint="RIC N°03: 3 % (alimentadores y subalimentadores)" />
              <Input label="Límite total" sufijo="%" value={f.limiteTotal} onChange={(e) => setF({ ...f, limiteTotal: e.target.value })} inputMode="decimal" hint="RIC N°03: 5 % en el punto más desfavorable" />
            </div>
          </SeccionFormulario>

          <SeccionFormulario
            titulo="Tramos en serie (desde el empalme)"
            acciones={
              <Button size="sm" variant="secondary" icon={Plus} onClick={() => setF((p) => ({ ...p, tramos: [...p.tramos, tramoNuevo({ nombre: `Tramo ${p.tramos.length + 1}` })] }))}>
                Agregar tramo
              </Button>
            }
          >
            <ol className="space-y-4">
              {f.tramos.map((t, i) => (
                <li key={t.clave} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-700 text-xs font-bold text-white">{i + 1}</span>
                    <Input aria-label={`Nombre del tramo ${i + 1}`} value={t.nombre} onChange={campo(i, 'nombre')} placeholder="TG → TDA-1" containerClassName="flex-1" />
                    <Button size="sm" variant="ghost" icon={ArrowUp} aria-label="Subir tramo" disabled={i === 0} onClick={() => mover(i, -1)} />
                    <Button size="sm" variant="ghost" icon={ArrowDown} aria-label="Bajar tramo" disabled={i === f.tramos.length - 1} onClick={() => mover(i, 1)} />
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Trash2}
                      aria-label="Eliminar tramo"
                      disabled={f.tramos.length === 1}
                      onClick={() => setF((p) => ({ ...p, tramos: p.tramos.filter((_, k) => k !== i) }))}
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Select label="Tipo" value={t.tipo} onChange={campo(i, 'tipo')} opciones={OPCIONES_TIPO_TRAMO} />
                    <Select
                      label="Sistema"
                      value={t.sistema}
                      onChange={(e) => setTramo(i, { sistema: e.target.value as SistemaElectrico, tension: TENSION_POR_SISTEMA[e.target.value as SistemaElectrico] })}
                      opciones={OPCIONES_SISTEMA_CAIDA}
                    />
                    <Input label="Tensión" sufijo="V" value={t.tension} onChange={campo(i, 'tension')} inputMode="decimal" />
                    <Select
                      label="Carga expresada en"
                      value={t.tipoEntrada}
                      onChange={campo(i, 'tipoEntrada')}
                      opciones={[
                        { value: 'corriente', label: 'Corriente' },
                        { value: 'potencia', label: 'Potencia' },
                      ]}
                    />
                    {t.tipoEntrada === 'corriente' ? (
                      <Input label="Corriente" sufijo="A" value={t.corriente} onChange={campo(i, 'corriente')} inputMode="decimal" />
                    ) : (
                      <Input label="Potencia" sufijo="kW" value={t.potencia} onChange={campo(i, 'potencia')} inputMode="decimal" />
                    )}
                    <Input label="cos φ" value={t.factorPotencia} onChange={campo(i, 'factorPotencia')} inputMode="decimal" />
                    <Input label="Longitud" sufijo="m" value={t.longitud} onChange={campo(i, 'longitud')} inputMode="decimal" />
                    <Select label="Sección" value={t.seccion} onChange={campo(i, 'seccion')} opciones={OPCIONES_SECCION} />
                    <Select label="Material" value={t.material} onChange={campo(i, 'material')} opciones={OPCIONES_MATERIAL} />
                    <Select label="Temperatura del conductor" value={t.temperatura} onChange={campo(i, 'temperatura')} opciones={OPCIONES_TEMPERATURA} containerClassName="sm:col-span-2" />
                    <Input label="En paralelo" sufijo="por fase" value={t.paralelos} onChange={campo(i, 'paralelos')} inputMode="numeric" />
                  </div>
                </li>
              ))}
            </ol>
          </SeccionFormulario>
        </div>
      }
      resultados={
        r &&
        d && (
          <>
            <ResumenResultado
              cumple={r.cumpleTodo}
              titulo={r.cumpleTodo ? 'La ruta cumple los límites del RIC N°03' : 'La ruta no cumple los límites del RIC N°03'}
              detalle={`Caída total ${fmt(r.caidaTotalPct, 2)} % (máx. ${fmt(d.limiteTotal, 1)} %). Tramo crítico: ${d.tramos[r.tramoCritico]!.nombre} con ${fmt(r.tramos[r.tramoCritico]!.caidaPct, 2)} %.`}
            />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Indicador label="Caída total" valor={fmt(r.caidaTotalPct, 2)} unidad="%" destacado estado={r.cumpleTotal ? 'ok' : 'error'} />
              <Indicador label="Tensión en el extremo" valor={fmt(r.tramos.at(-1)!.tensionFinal, 1)} unidad="V" />
              <Indicador label="Margen disponible" valor={fmt(d.limiteTotal - r.caidaTotalPct, 2)} unidad="%" estado={r.cumpleTotal ? undefined : 'error'} />
              <Indicador label="Pérdidas Joule" valor={fmt(r.tramos.reduce((s, t) => s + t.perdidasW, 0), 0)} unidad="W" />
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <p className="mb-1 text-sm font-semibold text-slate-900">Perfil de caída acumulada</p>
              <FiguraSvg svg={svgPerfilCaida(d, r)} className="[&>svg]:h-auto [&>svg]:w-full" />
            </div>

            <div>
              <p className="mb-2 text-sm font-semibold text-slate-900">Resultados por tramo</p>
              <Table>
                <THead>
                  <tr>
                    <Th>Tramo</Th>
                    <Th>I</Th>
                    <Th>ΔV</Th>
                    <Th>Acum.</Th>
                    <Th>S mín.</Th>
                    <Th className="text-center">RIC</Th>
                  </tr>
                </THead>
                <TBody>
                  {r.tramos.map((t, i) => {
                    const tr = d.tramos[i]!;
                    const ok = t.cumpleTramo !== false && t.cumpleTotal;
                    return (
                      <Tr key={i} className={cn(i === r.tramoCritico && 'bg-amber-50/60')}>
                        <Td>
                          <p className="font-medium text-slate-900">{tr.nombre}</p>
                          <p className="text-xs text-slate-500">
                            {NOMBRE_TIPO_TRAMO[tr.tipo]} · {fmt(tr.tension, 0)} V · {tr.paralelos > 1 && `${tr.paralelos}× `}
                            {textoSeccionMm2(tr.seccion).replace(/ \(.*\)/, '')} · {fmt(tr.longitud, 0)} m
                          </p>
                        </Td>
                        <Td className="whitespace-nowrap">{fmt(t.corriente, 1)} A</Td>
                        <Td className="whitespace-nowrap">
                          {fmt(t.caidaPct, 2)} %<span className="block text-xs text-slate-500">{fmt(t.caidaV, 2)} V</span>
                        </Td>
                        <Td className={cn('whitespace-nowrap font-semibold', t.cumpleTotal ? 'text-slate-900' : 'text-red-600')}>{fmt(t.acumuladaPct, 2)} %</Td>
                        <Td className="whitespace-nowrap">
                          {t.seccionMinima !== null && t.seccionMinima > tr.seccion ? <Badge color="orange">{textoSeccionMm2(t.seccionMinima).replace(/ \(.*\)/, '')}</Badge> : textoSeccionMm2(t.seccionMinima).replace(/ \(.*\)/, '')}
                        </Td>
                        <Td className="text-center">
                          <Verificacion ok={ok} />
                        </Td>
                      </Tr>
                    );
                  })}
                </TBody>
              </Table>
              <p className="mt-2 text-xs text-slate-500">
                «S mín.» es la menor sección milimétrica que cumple el límite disponible del tramo (3 % para alimentadores; para el circuito final, lo que resta del 5 %).
              </p>
            </div>

            {r.advertencias.length > 0 && (
              <Alert tipo="alerta" titulo="Observaciones">
                <ul className="list-disc space-y-1 pl-4">
                  {r.advertencias.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </Alert>
            )}
          </>
        )
      }
    />
  );
}
