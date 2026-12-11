import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { calcularCortocircuito, ErrorCalculo, type CurvaDisparo, type DatosCortocircuito, type ResultadoCortocircuito } from '@electricos/shared';
import { Alert, Input, Select, Switch, Table, TBody, Td, Th, THead, Tr, Button } from '@/components/ui';
import { FiguraSvg } from '../../components/FiguraSvg';
import { HerramientaLayout, Indicador } from '../../components/HerramientaLayout';
import { ResumenResultado } from '../../components/ResumenResultado';
import { SeccionFormulario } from '../../components/SeccionFormulario';
import { Verificacion } from '../../components/Verificacion';
import { fmt } from '../../utils/numeros';
import { OPCIONES_MATERIAL, OPCIONES_SECCION } from '../caida/constantes';
import {
  aDatosCortocircuito,
  FORMULARIO_CC_INICIAL,
  OPCIONES_CURVA,
  OPCIONES_NEUTRO,
  OPCIONES_PODER_CORTE,
  tramoCcNuevo,
  type FormularioCortocircuito,
  type FormularioTramoCc,
} from './constantes';
import { cumpleCc, memoriaCortocircuito, svgUnifilarCc, textoProteccion } from './memoria';

export function CalculadoraCortocircuito({ proyectoNombre }: { proyectoNombre?: string }) {
  const [f, setF] = useState<FormularioCortocircuito>(FORMULARIO_CC_INICIAL);
  const [calculo, setCalculo] = useState<{ datos: DatosCortocircuito; resultado: ResultadoCortocircuito; titulo: string } | null>(null);

  const set = (k: keyof FormularioCortocircuito) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));
  const setTramo = (i: number, cambio: Partial<FormularioTramoCc>) => setF((p) => ({ ...p, tramos: p.tramos.map((t, k) => (k === i ? { ...t, ...cambio } : t)) }));
  const campo = (i: number, k: keyof FormularioTramoCc) => (e: { target: { value: string } }) => setTramo(i, { [k]: e.target.value } as Partial<FormularioTramoCc>);
  const mover = (i: number, delta: number) =>
    setF((p) => {
      const tramos = [...p.tramos];
      const [t] = tramos.splice(i, 1);
      tramos.splice(i + delta, 0, t!);
      return { ...p, tramos };
    });

  const calcular = (): string | null => {
    try {
      const datos = aDatosCortocircuito(f);
      setCalculo({ datos, resultado: calcularCortocircuito(datos), titulo: f.identificacion.trim() });
      return null;
    } catch (e) {
      if (e instanceof ErrorCalculo) return e.message;
      throw e;
    }
  };

  const memoria = useMemo(() => (calculo ? memoriaCortocircuito(calculo.titulo, calculo.datos, calculo.resultado) : null), [calculo]);
  const r = calculo?.resultado;
  const d = calculo?.datos;
  const cumple = r ? cumpleCc(r) : null;

  return (
    <HerramientaLayout
      proyectoNombre={proyectoNombre}
      onCalcular={calcular}
      onLimpiar={() => setCalculo(null)}
      memoria={memoria}
      entradas={
        <div className="space-y-6">
          <SeccionFormulario titulo="Identificación">
            <Input label="Identificación del cálculo" value={f.identificacion} onChange={set('identificacion')} placeholder="Tablero general y distribución" />
          </SeccionFormulario>

          <SeccionFormulario titulo="Fuente de alimentación" referencia="IEC 60909-0 §6">
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="Origen"
                hint={f.tipoFuente === 'empalme' ? 'Nivel de falla informado por la distribuidora' : 'Transformador propio de la instalación'}
                value={f.tipoFuente}
                onChange={set('tipoFuente')}
                opciones={[
                  { value: 'transformador', label: 'Transformador MT/BT' },
                  { value: 'empalme', label: 'Empalme BT' },
                ]}
              />
              <Input label="Tensión nominal Un" sufijo="V" value={f.tensionNominal} onChange={set('tensionNominal')} inputMode="decimal" hint="Entre fases (380 V en Chile)" />
              {f.tipoFuente === 'transformador' ? (
                <>
                  <Input label="Potencia del transformador" sufijo="kVA" value={f.potenciaKva} onChange={set('potenciaKva')} inputMode="decimal" />
                  <Input label="Tensión de cortocircuito ukr" sufijo="%" value={f.ucc} onChange={set('ucc')} inputMode="decimal" hint="Dato de placa (típico 4 % hasta 630 kVA)" />
                  <Input label="Tensión secundaria en vacío" sufijo="V" value={f.tensionSecundaria} onChange={set('tensionSecundaria')} inputMode="decimal" />
                  <Input label="Pérdidas en el cobre" sufijo="W" value={f.perdidasCobre} onChange={set('perdidasCobre')} inputMode="decimal" placeholder="Valor típico" hint="Protocolo de pruebas (opcional)" />
                  <Input
                    label="Potencia de cortocircuito red MT"
                    sufijo="MVA"
                    value={f.sccRed}
                    onChange={set('sccRed')}
                    inputMode="decimal"
                    placeholder="Infinita"
                    hint="Informada por la distribuidora (vacío = red infinita)"
                    containerClassName="sm:col-span-2"
                  />
                </>
              ) : (
                <>
                  <Input label="Icc en el empalme" sufijo="kA" value={f.iccEmpalme} onChange={set('iccEmpalme')} inputMode="decimal" hint="Nivel de cortocircuito informado por la distribuidora" />
                  <Input label="Relación X/R" value={f.relacionXR} onChange={set('relacionXR')} inputMode="decimal" hint="Si no se informa, 1 a 3 en redes BT" />
                </>
              )}
            </div>
          </SeccionFormulario>

          <SeccionFormulario
            titulo="Tramos hasta el punto de falla"
            acciones={
              <Button size="sm" variant="secondary" icon={Plus} onClick={() => setF((p) => ({ ...p, tramos: [...p.tramos, tramoCcNuevo({ nombre: `Tramo ${p.tramos.length + 1}` })] }))}>
                Agregar tramo
              </Button>
            }
          >
            {f.tramos.length === 0 && <p className="text-sm text-slate-500">Sin tramos: se calcula solo en bornes de la fuente.</p>}
            <ol className="space-y-4">
              {f.tramos.map((t, i) => (
                <li key={t.clave} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-700 text-xs font-bold text-white">{i + 1}</span>
                    <Input aria-label={`Nombre del tramo ${i + 1}`} value={t.nombre} onChange={campo(i, 'nombre')} placeholder="TG → TDF-1" containerClassName="flex-1" />
                    <Button size="sm" variant="ghost" icon={ArrowUp} aria-label="Subir tramo" disabled={i === 0} onClick={() => mover(i, -1)} />
                    <Button size="sm" variant="ghost" icon={ArrowDown} aria-label="Bajar tramo" disabled={i === f.tramos.length - 1} onClick={() => mover(i, 1)} />
                    <Button size="sm" variant="ghost" icon={Trash2} aria-label="Eliminar tramo" onClick={() => setF((p) => ({ ...p, tramos: p.tramos.filter((_, k) => k !== i) }))} />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Input label="Longitud" sufijo="m" value={t.longitud} onChange={campo(i, 'longitud')} inputMode="decimal" />
                    <Select label="Sección de fase" value={t.seccion} onChange={campo(i, 'seccion')} opciones={OPCIONES_SECCION} />
                    <Select label="Sección del neutro" value={t.seccionNeutro} onChange={campo(i, 'seccionNeutro')} opciones={OPCIONES_NEUTRO} />
                    <Select label="Material" value={t.material} onChange={campo(i, 'material')} opciones={OPCIONES_MATERIAL} />
                    <Input label="En paralelo" sufijo="por fase" value={t.paralelos} onChange={campo(i, 'paralelos')} inputMode="numeric" />
                  </div>
                  <div className="mt-4 space-y-3 border-t border-slate-200 pt-3">
                    <Switch checked={t.conProteccion} onChange={(v) => setTramo(i, { conProteccion: v })} label="Protección al inicio del tramo" />
                    {t.conProteccion && (
                      <div className="grid gap-3 sm:grid-cols-3">
                        <Input label="In" sufijo="A" value={t.corrienteNominal} onChange={campo(i, 'corrienteNominal')} inputMode="decimal" />
                        <Select label="Poder de corte Icu" value={t.poderCorte} onChange={campo(i, 'poderCorte')} opciones={OPCIONES_PODER_CORTE} />
                        <Select label="Disparo" value={t.curva} onChange={(e) => setTramo(i, { curva: e.target.value as CurvaDisparo })} opciones={OPCIONES_CURVA} />
                        {t.curva === 'regulable' && <Input label="Umbral magnético Im" sufijo="A" value={t.umbralMagnetico} onChange={campo(i, 'umbralMagnetico')} inputMode="decimal" />}
                      </div>
                    )}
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
            {cumple !== null && (
              <ResumenResultado
                cumple={cumple}
                titulo={cumple ? 'Las protecciones son adecuadas a las corrientes de falla' : 'Hay protecciones que no son adecuadas'}
                detalle={
                  cumple
                    ? 'Todas las protecciones tienen poder de corte suficiente y disparan magnéticamente con la falla mínima.'
                    : 'Revisa el poder de corte o la curva/sección de los tramos marcados en rojo.'
                }
              />
            )}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Indicador label={`I"k3 en P0`} valor={fmt(r.puntos[0]!.ik3Ka, 2)} unidad="kA" destacado />
              <Indicador label="ip en P0 (cresta)" valor={fmt(r.puntos[0]!.ipKa, 1)} unidad="kA" />
              <Indicador label={`I"k3 en P${r.puntos.length - 1}`} valor={fmt(r.puntos.at(-1)!.ik3Ka, 2)} unidad="kA" />
              <Indicador label={`I"k1 mín. en P${r.puntos.length - 1}`} valor={fmt(r.puntos.at(-1)!.ik1MinKa * 1000, 0)} unidad="A" />
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <p className="mb-1 text-sm font-semibold text-slate-900">Diagrama unifilar</p>
              <FiguraSvg svg={svgUnifilarCc(d, r)} className="[&>svg]:h-auto [&>svg]:w-full" />
            </div>

            <div>
              <p className="mb-2 text-sm font-semibold text-slate-900">Corrientes por punto</p>
              <Table>
                <THead>
                  <tr>
                    <Th>Punto</Th>
                    <Th>I"k3</Th>
                    <Th>I"k1 máx.</Th>
                    <Th>I"k1 mín.</Th>
                    <Th>ip</Th>
                  </tr>
                </THead>
                <TBody>
                  {r.puntos.map((p, i) => (
                    <Tr key={i}>
                      <Td>
                        <p className="font-medium text-slate-900">
                          P{i} · {p.nombre}
                        </p>
                        <p className="text-xs text-slate-500">
                          Z = {fmt(p.zMax.r, 1)} + j{fmt(p.zMax.x, 1)} mΩ · κ {fmt(p.kappa, 2)}
                        </p>
                      </Td>
                      <Td className="whitespace-nowrap font-semibold">{fmt(p.ik3Ka, 2)} kA</Td>
                      <Td className="whitespace-nowrap">{fmt(p.ik1MaxKa, 2)} kA</Td>
                      <Td className="whitespace-nowrap">{fmt(p.ik1MinKa, 3)} kA</Td>
                      <Td className="whitespace-nowrap">{fmt(p.ipKa, 1)} kA</Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </div>

            {r.verificaciones.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-semibold text-slate-900">Verificación de protecciones</p>
                <Table>
                  <THead>
                    <tr>
                      <Th>Protección</Th>
                      <Th>Poder de corte</Th>
                      <Th>Disparo magnético</Th>
                    </tr>
                  </THead>
                  <TBody>
                    {r.verificaciones.map((v) => (
                      <Tr key={v.tramo}>
                        <Td>
                          <p className="font-medium text-slate-900">{d.tramos[v.tramo]!.nombre}</p>
                          <p className="text-xs text-slate-500">{textoProteccion(d.tramos[v.tramo]!.proteccion)}</p>
                        </Td>
                        <Td className="whitespace-nowrap">
                          <Verificacion ok={v.cumplePoderCorte} texto />
                          <span className="block text-xs text-slate-500">
                            {fmt(v.poderCorteKa, 1)} kA vs {fmt(v.ikInstalacionKa, 2)} kA
                          </span>
                        </Td>
                        <Td className="whitespace-nowrap">
                          <Verificacion ok={v.cumpleDisparo} texto />
                          {v.umbralMagnetico !== null && (
                            <span className="block text-xs text-slate-500">
                              {fmt(v.ikMinFinal, 0)} A vs Im {fmt(v.umbralMagnetico, 0)} A
                            </span>
                          )}
                        </Td>
                      </Tr>
                    ))}
                  </TBody>
                </Table>
              </div>
            )}

            {r.advertencias.length > 0 && (
              <Alert tipo="info" titulo="Supuestos del cálculo">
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
