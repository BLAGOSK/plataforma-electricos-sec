import { useMemo, useState, type ReactNode } from 'react';
import { CheckCircle2, ListPlus, XCircle } from 'lucide-react';
import {
  calcularDisipacionTablero,
  desglosarPerdidas,
  ErrorCalculo,
  MATERIALES_ENVOLVENTE,
  MONTAJES,
  type DatosTablero,
  type ResultadoTablero,
  type TipoMontaje,
} from '@electricos/shared';
import { Alert, Button, Input, Select, Switch, Table, TBody, Td, Th, THead, Tr } from '@/components/ui';
import { ReferencialAviso } from '@/components/ReferencialAviso';
import { cn } from '@/utils/cn';
import { HerramientaLayout, Indicador } from '../../components/HerramientaLayout';
import { descargarCsv, fechaArchivo } from '../../utils/exportarCsv';
import { fmt } from '../../utils/numeros';
import {
  aDatosTablero,
  ETIQUETA_ALTURA,
  FORMULARIO_TABLERO_INICIAL,
  OPCIONES_ALTURA,
  OPCIONES_CONDICION,
  OPCIONES_MATERIAL_ENVOLVENTE,
  OPCIONES_MONTAJE,
  OPCIONES_VENTILACION,
  type FormularioTablero,
  type IdentificacionTablero,
} from './constantes';
import { CurvaTemperatura } from './CurvaTemperatura';
import { filasCsvTableros } from './csv';
import { memoriaTablero } from './memoria';
import { TablaPerdidas } from './TablaPerdidas';
import { VentilacionResultado } from './VentilacionResultado';

interface Props {
  proyectoNombre?: string;
  onGuardar: (identificacion: IdentificacionTablero, datos: DatosTablero, resultado: ResultadoTablero) => void;
}

function Seccion({ titulo, referencia, children }: { titulo: string; referencia?: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 space-y-4">
      <legend className="mb-3 flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand-800">
        {titulo}
        {referencia && <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium normal-case tracking-normal text-slate-500">{referencia}</span>}
      </legend>
      {children}
    </fieldset>
  );
}

export function CalculadoraTablero({ proyectoNombre, onGuardar }: Props) {
  const [f, setF] = useState<FormularioTablero>(FORMULARIO_TABLERO_INICIAL);
  const [calculo, setCalculo] = useState<{ datos: DatosTablero; resultado: ResultadoTablero; identificacion: IdentificacionTablero } | null>(null);

  const set =
    <K extends keyof FormularioTablero>(k: K) =>
    (e: { target: { value: string } }) =>
      setF((prev) => ({ ...prev, [k]: e.target.value }));
  const setId = (k: keyof IdentificacionTablero) => (e: { target: { value: string } }) =>
    setF((prev) => ({ ...prev, identificacion: { ...prev.identificacion, [k]: e.target.value } }));

  const perdidasPrevias = useMemo(() => {
    const d = aDatosTablero(f);
    return desglosarPerdidas(d.perdidas, d.gananciaSolar);
  }, [f]);

  const calcular = (): string | null => {
    try {
      const datos = aDatosTablero(f);
      setCalculo({ datos, resultado: calcularDisipacionTablero(datos), identificacion: { ...f.identificacion } });
      return null;
    } catch (e) {
      if (e instanceof ErrorCalculo) return e.message;
      throw e;
    }
  };

  const memoria = useMemo(() => (calculo ? memoriaTablero(calculo.identificacion, calculo.datos, calculo.resultado) : null), [calculo]);
  const r = calculo?.resultado;
  const d = calculo?.datos;
  const cs = r?.principal;

  return (
    <HerramientaLayout
      proyectoNombre={proyectoNombre}
      onCalcular={calcular}
      onLimpiar={() => setCalculo(null)}
      memoria={memoria}
      onExportar={() => calculo && descargarCsv(`tablero_${calculo.identificacion.tag || 'disipacion'}_${fechaArchivo()}`, filasCsvTableros([{ ...calculo, id: '', fecha: new Date().toISOString() }]))}
      accionesResultados={
        calculo && (
          <Button size="sm" variant="secondary" icon={ListPlus} onClick={() => onGuardar(calculo.identificacion, calculo.datos, calculo.resultado)}>
            Agregar al listado
          </Button>
        )
      }
      entradas={
        <div className="space-y-6">
          <Seccion titulo="Identificación del tablero">
            <div className="grid gap-4 sm:grid-cols-3">
              <Input label="TAG" placeholder="TD-01" value={f.identificacion.tag} onChange={setId('tag')} />
              <Input label="Descripción" placeholder="Tablero VDF" value={f.identificacion.descripcion} onChange={setId('descripcion')} />
              <Input label="Ubicación" placeholder="Sala eléctrica" value={f.identificacion.ubicacion} onChange={setId('ubicacion')} />
            </div>
          </Seccion>

          <Seccion titulo="1. Envolvente y montaje" referencia="cl. 5.3.2 · Tabla 3">
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="Tipo de montaje"
                value={f.montaje}
                onChange={set('montaje')}
                opciones={OPCIONES_MONTAJE}
                containerClassName="sm:col-span-2"
                hint={MONTAJES[Number(f.montaje) as TipoMontaje].descripcion}
              />
              <Input label="Alto (h)" sufijo="mm" value={f.alto} onChange={set('alto')} inputMode="decimal" />
              <Input label="Ancho (w)" sufijo="mm" value={f.ancho} onChange={set('ancho')} inputMode="decimal" />
              <Input label="Profundidad (d)" sufijo="mm" value={f.profundidad} onChange={set('profundidad')} inputMode="decimal" />
              <Select
                label="Tabiques horizontales"
                value={f.tabiques}
                onChange={set('tabiques')}
                opciones={['0', '1', '2', '3'].map((v) => ({ value: v, label: v }))}
                hint="Máximo 3 (Tablas 4 y 5)"
              />
              <Select
                label="Material de la envolvente"
                value={f.material}
                onChange={set('material')}
                opciones={OPCIONES_MATERIAL_ENVOLVENTE}
                containerClassName="sm:col-span-2"
                hint="El método IEC no usa el material; se usa en el balance de ventilación forzada y climatización."
              />
            </div>
          </Seccion>

          <Seccion titulo="2. Condiciones de servicio" referencia="cl. 1 · cl. 5.4 · cl. 7">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="T° ambiente media diaria máx." sufijo="°C" value={f.temperaturaAmbiente} onChange={set('temperaturaAmbiente')} inputMode="decimal" hint="Rango del método: 10–50 °C" />
              <Input
                label="T° máx. admisible del aire interior"
                sufijo="°C"
                value={f.temperaturaMaxima}
                onChange={set('temperaturaMaxima')}
                inputMode="decimal"
                hint="Según el equipo más sensible (dato del fabricante)"
              />
              <Select label="Altura de verificación" value={f.alturaVerificacion} onChange={set('alturaVerificacion')} opciones={OPCIONES_ALTURA} hint="Donde está el equipo crítico" />
              <Input label="Altitud de instalación" sufijo="msnm" value={f.altitud} onChange={set('altitud')} inputMode="numeric" hint="Afecta el caudal de ventilación forzada" />
            </div>
            <Switch
              checked={f.expuestoSol}
              onChange={(v) => setF((p) => ({ ...p, expuestoSol: v }))}
              label="Expuesto a radiación solar"
              descripcion="La ganancia solar se suma a las pérdidas (cl. 6.3 · Anexo C)."
            />
            {f.expuestoSol && <Input label="Ganancia térmica solar estimada" sufijo="W" value={f.gananciaSolar} onChange={set('gananciaSolar')} inputMode="decimal" />}
          </Seccion>

          <Seccion titulo="3. Ventilación" referencia="Fig. 5 · Fig. 6 · Anexos E, F y K">
            <div className="grid gap-4 sm:grid-cols-2">
              <Select label="Tipo de ventilación" value={f.ventilacion} onChange={set('ventilacion')} opciones={OPCIONES_VENTILACION} />
              {f.ventilacion !== 'ninguna' && <Select label="Condición" value={f.condicion} onChange={set('condicion')} opciones={OPCIONES_CONDICION} />}
              {f.ventilacion === 'natural' && f.condicion === 'existente' && (
                <>
                  <Input label="Área de entrada de aire" sufijo="cm²" value={f.entrada} onChange={set('entrada')} inputMode="decimal" hint="Sección libre efectiva (50–700 cm²)" />
                  <Input label="Área de salida de aire" sufijo="cm²" value={f.salida} onChange={set('salida')} inputMode="decimal" hint="Debe ser ≥ 1,1 × entrada" />
                </>
              )}
              {f.ventilacion === 'forzada' && f.condicion === 'existente' && (
                <Input label="Caudal efectivo del ventilador" sufijo="m³/h" value={f.caudal} onChange={set('caudal')} inputMode="decimal" hint="Con filtros de entrada y salida montados" />
              )}
            </div>
            {f.ventilacion !== 'ninguna' && f.condicion === 'dimensionar' && (
              <p className="text-xs text-slate-500">
                {f.ventilacion === 'natural'
                  ? 'Se calculará el área mínima de entrada (50–700 cm²) para no superar la T° admisible. La salida debe ser ≥ 1,1 × entrada.'
                  : 'Se calculará el caudal mínimo del ventilador según el balance térmico del Anexo K, corregido por altitud.'}
              </p>
            )}
          </Seccion>

          <Seccion titulo="4. Pérdidas de potencia" referencia="cl. 5.2 · Anexos G e I">
            <Select
              label="Forma de ingreso"
              value={f.modoPerdidas}
              onChange={set('modoPerdidas')}
              opciones={[
                { value: 'detalle', label: 'Detalle por equipo' },
                { value: 'total', label: 'Pérdida total conocida' },
              ]}
            />
            {f.modoPerdidas === 'total' ? (
              <Input label="Pérdida total" sufijo="W" value={f.perdidaTotal} onChange={set('perdidaTotal')} inputMode="decimal" />
            ) : (
              <>
                <TablaPerdidas filas={f.filas} onChange={(filas) => setF((p) => ({ ...p, filas }))} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Pérdidas en conductores y barras"
                    sufijo="%"
                    value={f.porcentajeConductores}
                    onChange={set('porcentajeConductores')}
                    inputMode="decimal"
                    hint="% de las pérdidas de equipos (estimación práctica)"
                  />
                  <Input label="Otras pérdidas" sufijo="W" value={f.otras} onChange={set('otras')} inputMode="decimal" hint="Calefactores, iluminación interior…" />
                </div>
              </>
            )}
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
              P total estimada: <strong className="text-slate-900">{fmt(perdidasPrevias.total, 0)} W</strong>
            </p>
          </Seccion>
        </div>
      }
      resultados={
        r &&
        d &&
        cs && (
          <>
            <div
              className={cn(
                'flex items-start gap-3 rounded-lg border p-4',
                r.cumple ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-red-200 bg-red-50 text-red-900',
              )}
            >
              {r.cumple ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" /> : <XCircle className="mt-0.5 h-5 w-5 shrink-0" />}
              <div className="text-sm">
                <p className="font-semibold">{r.cumple ? 'Cumple' : 'No cumple'}</p>
                <p>
                  T° del aire a {ETIQUETA_ALTURA[d.alturaVerificacion]}: <strong>{fmt(r.temperaturaVerificacion, 1)} °C</strong> (admisible {fmt(d.temperaturaMaxima, 0)} °C)
                  {d.ventilacion.tipo === 'forzada' && ' · valor hermético de referencia'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Indicador label="Pérdidas totales P" valor={fmt(r.perdidas.total, 0)} unidad="W" />
              <Indicador label="Capacidad máx. de disipación" valor={fmt(r.potenciaMaxima, 0)} unidad="W" destacado />
              <Indicador label="Margen" valor={fmt(r.margen, 0)} unidad="W" estado={r.margen >= 0 ? 'ok' : 'error'} />
              <Indicador label="Uso de capacidad" valor={fmt(r.usoCapacidad, 0)} unidad="%" />
            </div>
            <p className="text-xs text-slate-500">
              Equipos {fmt(r.perdidas.equipos, 0)} W · conductores {fmt(r.perdidas.conductores, 0)} W · otras {fmt(r.perdidas.otras, 0)} W
              {r.perdidas.solar > 0 && ` · solar ${fmt(r.perdidas.solar, 0)} W`} · {MATERIALES_ENVOLVENTE[d.material].nombre} · montaje {d.montaje}
            </p>

            <div>
              <p className="mb-2 text-sm font-semibold text-slate-900">Calentamiento del aire interior</p>
              <div className="grid gap-4 2xl:grid-cols-2">
                <div className="space-y-2">
                  <Table>
                    <THead>
                      <tr>
                        <Th>Altura</Th>
                        <Th>Δt</Th>
                        <Th>T aire</Th>
                      </tr>
                    </THead>
                    <TBody>
                      {(
                        [
                          [1, cs.dt10, 'Fórmula (3)'],
                          [0.75, cs.dt075, 'cl. 5.3.5'],
                          [0.5, cs.dt05, 'Fórmula (2)'],
                        ] as const
                      ).map(([alt, dt, ref]) => {
                        const t = d.temperaturaAmbiente + dt;
                        return (
                          <Tr key={alt} className={cn(d.alturaVerificacion === alt && 'bg-brand-50/60 font-semibold')}>
                            <Td className="whitespace-nowrap">
                              {ETIQUETA_ALTURA[alt]} <span className="text-xs font-normal text-slate-400">{ref}</span>
                            </Td>
                            <Td className="whitespace-nowrap">{fmt(dt, 1)} K</Td>
                            <Td className={cn('whitespace-nowrap', t > d.temperaturaMaxima ? 'text-red-600' : 'text-emerald-700')}>{fmt(t, 1)} °C</Td>
                          </Tr>
                        );
                      })}
                    </TBody>
                  </Table>
                  <p className="text-xs text-slate-500">
                    Δt0,5 = {fmt(cs.k, 4)} × {fmt(cs.d, 2)} × {fmt(r.perdidas.total, 0)}
                    <sup>{fmt(cs.x, 3)}</sup> = {fmt(cs.dt05, 2)} K · Δt1,0 = {fmt(cs.c, 3)} × {fmt(cs.dt05, 2)} = {fmt(cs.dt10, 2)} K
                  </p>
                </div>
                <CurvaTemperatura caso={cs} temperaturaAmbiente={d.temperaturaAmbiente} temperaturaMaxima={d.temperaturaMaxima} />
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 p-4">
              <p className="mb-3 text-sm font-semibold text-slate-900">Ventilación y climatización</p>
              <VentilacionResultado r={r} temperaturaMaxima={d.temperaturaMaxima} />
            </div>

            <details className="rounded-lg border border-slate-200 p-4">
              <summary className="cursor-pointer text-sm font-semibold text-slate-900">Superficie efectiva y factores del método</summary>
              <div className="mt-3 space-y-3">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Indicador label="Ae" valor={fmt(r.ae, 3)} unidad="m²" />
                  <Indicador label={cs.pequeno ? 'g = h / w' : 'f = h^1,35 / Ab'} valor={fmt(cs.pequeno ? r.g : r.f, 2)} />
                  <Indicador label={`k (${cs.figuraK})`} valor={fmt(cs.k, 4)} />
                  <Indicador label={`c (${cs.figuraC})`} valor={fmt(cs.c, 3)} />
                  <Indicador label={`d (${cs.tablaD})`} valor={fmt(cs.d, 2)} />
                  <Indicador label="x (Tabla 1)" valor={fmt(cs.x, 3)} />
                </div>
                <p className="text-xs text-slate-500">Caso de cálculo: {cs.descripcion}.</p>
                <Table>
                  <THead>
                    <tr>
                      <Th>Cara</Th>
                      <Th>A₀ (m²)</Th>
                      <Th>b (Tabla 3)</Th>
                      <Th>A₀·b (m²)</Th>
                    </tr>
                  </THead>
                  <TBody>
                    {r.caras.map((c) => (
                      <Tr key={c.nombre}>
                        <Td>{c.nombre}</Td>
                        <Td>{fmt(c.area, 3)}</Td>
                        <Td>{c.b ? fmt(c.b, 1) : 'No se considera'}</Td>
                        <Td>{fmt(c.area * c.b, 3)}</Td>
                      </Tr>
                    ))}
                  </TBody>
                </Table>
              </div>
            </details>

            {r.advertencias.length > 0 && (
              <Alert tipo="alerta" titulo="Advertencias">
                <ul className="list-disc space-y-1 pl-4">
                  {r.advertencias.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </Alert>
            )}

            <ReferencialAviso>
              Método de IEC TR 60890:2022 (cl. 5.3) con factores k y c interpolados de las curvas de las Fig. 3 a 8. La verificación de calentamiento según IEC 61439-1 §10.10 la define
              el fabricante del tablero; este cálculo no reemplaza el ensayo ni la validación de un profesional.
            </ReferencialAviso>
          </>
        )
      }
    />
  );
}
