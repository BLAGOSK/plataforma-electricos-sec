import { useMemo, useState, type ReactNode } from 'react';
import { CheckCircle2, ListPlus, MinusCircle, XCircle } from 'lucide-react';
import { calcularConductor, ErrorCalculo, K_CORTOCIRCUITO, metodosDisponibles, NOMBRE_SISTEMA, type Aislacion, type DatosConductor, type ResultadoConductor, type SistemaElectrico } from '@electricos/shared';
import { Alert, Button, Input, Select, Switch, Table, TBody, Td, Th, THead, Tr } from '@/components/ui';
import { ReferencialAviso } from '@/components/ReferencialAviso';
import { cn } from '@/utils/cn';
import { HerramientaLayout, Indicador } from '../../components/HerramientaLayout';
import { descargarCsv, fechaArchivo } from '../../utils/exportarCsv';
import { fmt } from '../../utils/numeros';
import { filasCsvCircuitos } from './csv';
import { memoriaConductor } from './memoria';
import {
  aDatosConductor,
  AISLACION_CORTA,
  CONDUCTORES_POR_SISTEMA,
  DESCRIPCION_METODO,
  FORMULARIO_INICIAL,
  OPCIONES_AISLACION,
  OPCIONES_CAIDA,
  OPCIONES_SERIE,
  OPCIONES_SISTEMA,
  OPCIONES_TIPO_CARGA,
  OPCIONES_TIPO_CIRCUITO,
  opcionesMetodo,
  PRESET_TIPO_CARGA,
  textoSeccion,
  type FormularioConductor,
  type IdentificacionCircuito,
  type TipoCarga,
} from './constantes';

interface Props {
  proyectoNombre?: string;
  onGuardar: (identificacion: IdentificacionCircuito, datos: DatosConductor, resultado: ResultadoConductor) => void;
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 space-y-4">
      <legend className="mb-3 text-xs font-semibold uppercase tracking-wide text-brand-800">{titulo}</legend>
      {children}
    </fieldset>
  );
}

function Verificacion({ ok }: { ok: boolean | null }) {
  if (ok === null) return <MinusCircle className="h-4 w-4 text-slate-300" aria-label="No aplica" />;
  return ok ? <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-label="Cumple" /> : <XCircle className="h-4 w-4 text-red-500" aria-label="No cumple" />;
}

export function CalculadoraConductores({ proyectoNombre, onGuardar }: Props) {
  const [f, setF] = useState<FormularioConductor>(FORMULARIO_INICIAL);
  const [calculo, setCalculo] = useState<{ datos: DatosConductor; resultado: ResultadoConductor; identificacion: IdentificacionCircuito } | null>(null);

  const set =
    <K extends keyof FormularioConductor>(k: K) =>
    (e: { target: { value: string } }) =>
      setF((prev) => ({ ...prev, [k]: e.target.value }));
  const setId = (k: keyof IdentificacionCircuito) => (e: { target: { value: string } }) =>
    setF((prev) => ({ ...prev, identificacion: { ...prev.identificacion, [k]: e.target.value } }));

  const cambiarTipoCarga = (e: { target: { value: string } }) => {
    const tipo = e.target.value as TipoCarga;
    const preset = PRESET_TIPO_CARGA[tipo];
    setF((prev) => ({ ...prev, tipoCarga: tipo, factorServicio: preset.factorServicio, factorPotencia: preset.factorPotencia ?? prev.factorPotencia }));
  };

  const cambiarSistema = (e: { target: { value: string } }) => {
    const sistema = e.target.value as SistemaElectrico;
    setF((prev) => ({ ...prev, sistema, conductoresActivos: CONDUCTORES_POR_SISTEMA[sistema] }));
  };

  const cambiarAislacion = (e: { target: { value: string } }) => {
    const aislacion = e.target.value as Aislacion;
    const metodos = metodosDisponibles(aislacion);
    setF((prev) => ({ ...prev, aislacion, metodo: metodos.includes(prev.metodo) ? prev.metodo : metodos[0]! }));
  };

  const enterrado = f.metodo === 'D1' || f.metodo === 'D2';

  const calcular = (): string | null => {
    try {
      const datos = aDatosConductor(f);
      setCalculo({ datos, resultado: calcularConductor(datos), identificacion: { ...f.identificacion } });
      return null;
    } catch (e) {
      if (e instanceof ErrorCalculo) return e.message;
      throw e;
    }
  };

  const exportar = () => {
    if (!calculo) return;
    descargarCsv(`conductor_${calculo.identificacion.numero || 'circuito'}_${fechaArchivo()}`, filasCsvCircuitos([{ ...calculo, id: '', fecha: new Date().toISOString() }]));
  };

  const memoria = useMemo(() => (calculo ? memoriaConductor(calculo.identificacion, calculo.datos, calculo.resultado) : null), [calculo]);
  const r = calculo?.resultado;
  const d = calculo?.datos;

  return (
    <HerramientaLayout
      proyectoNombre={proyectoNombre}
      onCalcular={calcular}
      onLimpiar={() => setCalculo(null)}
      onExportar={exportar}
      memoria={memoria}
      accionesResultados={
        calculo && (
          <Button size="sm" variant="secondary" icon={ListPlus} onClick={() => onGuardar(calculo.identificacion, calculo.datos, calculo.resultado)}>
            Agregar al listado
          </Button>
        )
      }
      entradas={
        <div className="space-y-6">
          <Seccion titulo="Identificación del circuito">
            <div className="grid gap-4 sm:grid-cols-3">
              <Input label="N° circuito" placeholder="C-01" value={f.identificacion.numero} onChange={setId('numero')} />
              <Input label="TAG" placeholder="M-101" value={f.identificacion.tag} onChange={setId('tag')} />
              <Select label="Tipo" value={f.identificacion.tipo} onChange={setId('tipo')} opciones={OPCIONES_TIPO_CIRCUITO} />
              <Input label="Desde" placeholder="TG-01" value={f.identificacion.desde} onChange={setId('desde')} />
              <Input label="Hasta" placeholder="TD-05" value={f.identificacion.hasta} onChange={setId('hasta')} />
              <Input label="Canalización" placeholder="Bandeja metálica" value={f.identificacion.canalizacion} onChange={setId('canalizacion')} />
            </div>
          </Seccion>

          <Seccion titulo="1. Datos de la carga">
            <div className="grid gap-4 sm:grid-cols-2">
              <Select label="Sistema" value={f.sistema} onChange={cambiarSistema} opciones={OPCIONES_SISTEMA} />
              <Input
                label="Tensión"
                sufijo="V"
                value={f.tension}
                onChange={set('tension')}
                inputMode="decimal"
                hint={f.sistema === 'monofasico' ? 'Tensión fase-neutro (ej. 220 V)' : 'Tensión entre fases (ej. 380 V)'}
              />
              <Select
                label="Tipo de entrada"
                value={f.tipoEntrada}
                onChange={set('tipoEntrada')}
                opciones={[
                  { value: 'potencia', label: 'Potencia activa (kW)' },
                  { value: 'corriente', label: 'Corriente (A)' },
                ]}
              />
              {f.tipoEntrada === 'potencia' ? (
                <Input label="Potencia activa" sufijo="kW" value={f.potencia} onChange={set('potencia')} inputMode="decimal" />
              ) : (
                <Input label="Corriente de la carga" sufijo="A" value={f.corriente} onChange={set('corriente')} inputMode="decimal" />
              )}
              <Input label="Factor de potencia (cos φ)" value={f.factorPotencia} onChange={set('factorPotencia')} inputMode="decimal" />
              <Input label="Factor de demanda" value={f.factorDemanda} onChange={set('factorDemanda')} inputMode="decimal" />
              <Select label="Tipo de carga" value={f.tipoCarga} onChange={cambiarTipoCarga} opciones={OPCIONES_TIPO_CARGA} />
              <Input label="Factor de arranque / servicio" value={f.factorServicio} onChange={set('factorServicio')} inputMode="decimal" hint="Motores: 1,25 · servicio continuo: 1,15" />
            </div>
          </Seccion>

          <Seccion titulo="2. Conductor y canalización">
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="Aislación (conductor de cobre)"
                value={f.aislacion}
                onChange={cambiarAislacion}
                opciones={OPCIONES_AISLACION}
                containerClassName="sm:col-span-2"
                hint={f.aislacion === 'T70' ? 'Para 70 °C la tabla Nº4.4 solo indica los métodos A1, B1 y E.' : undefined}
              />
              <Select
                label="Método de instalación"
                value={f.metodo}
                onChange={set('metodo')}
                opciones={opcionesMetodo(f.aislacion)}
                containerClassName="sm:col-span-2"
                hint={DESCRIPCION_METODO[f.metodo]}
              />
              <Select label="Serie de secciones" value={f.serie} onChange={set('serie')} opciones={OPCIONES_SERIE} />
              <Input
                label="Conductores activos en el ducto"
                value={f.conductoresActivos}
                onChange={set('conductoresActivos')}
                inputMode="numeric"
                hint="Sin contar el neutro de un trifásico ni la tierra (tabla Nº4.6)"
              />
              <Input
                label={enterrado ? 'Temperatura del suelo' : 'Temperatura ambiente'}
                sufijo="°C"
                value={f.temperatura}
                onChange={set('temperatura')}
                inputMode="decimal"
                hint={enterrado ? 'Base de la tabla: 20 °C (tabla Nº4.7)' : 'Base de la tabla: 30 °C (tabla Nº4.7)'}
              />
              <Input label="Longitud del tramo" sufijo="m" value={f.longitud} onChange={set('longitud')} inputMode="decimal" />
            </div>
          </Seccion>

          <Seccion titulo="3. Límites y verificaciones">
            <div className="grid gap-4 sm:grid-cols-2">
              <Select label="Caída de tensión máxima" value={f.caida} onChange={set('caida')} opciones={OPCIONES_CAIDA} />
              {f.caida === 'otra' && <Input label="Caída máxima personalizada" sufijo="%" value={f.caidaOtra} onChange={set('caidaOtra')} inputMode="decimal" />}
            </div>
            <Switch
              checked={f.verificarProteccion}
              onChange={(v) => setF((p) => ({ ...p, verificarProteccion: v }))}
              label="Coordinar con la protección (Ib ≤ In ≤ Iz)"
              descripcion="Elige el interruptor normalizado inmediatamente superior a Ib y exige Iz ≥ In (IEC 60364-4-43 §433.1)."
            />
            <Switch
              checked={f.incluirCortocircuito}
              onChange={(v) => setF((p) => ({ ...p, incluirCortocircuito: v }))}
              label="Verificar esfuerzo térmico de cortocircuito"
              descripcion="S ≥ Icc·√t / k (IEC 60364-4-43 §434.5.2)."
            />
            {f.incluirCortocircuito && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Corriente de cortocircuito" sufijo="kA" value={f.cortocircuitoKa} onChange={set('cortocircuitoKa')} inputMode="decimal" />
                <Input label="Tiempo de despeje" sufijo="s" value={f.tiempoDespeje} onChange={set('tiempoDespeje')} inputMode="decimal" />
              </div>
            )}
          </Seccion>
        </div>
      }
      resultados={
        r &&
        d && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Indicador label="Corriente de la carga" valor={fmt(r.corrienteCarga, 2)} unidad="A" />
              <Indicador label="Corriente de diseño Ib" valor={fmt(r.corrienteDiseno, 2)} unidad="A" />
              <Indicador label="fn × ft" valor={fmt(r.factorTotal, 3)} />
              <Indicador label="I mínima de tabla" valor={fmt(r.corrienteMinimaTabla, 1)} unidad="A" />
            </div>
            <p className="text-xs text-slate-500">
              {NOMBRE_SISTEMA[d.sistema]} · {fmt(d.tension, 0)} V · cos φ {fmt(d.factorPotencia, 2)} · ft {fmt(r.factorTemperatura, 2)} ({fmt(d.temperatura, 0)} °C) · fn {fmt(r.factorCantidad, 2)} ({d.conductoresActivos}{' '}
              cond.) · Cu {AISLACION_CORTA[d.aislacion]} · método {d.metodo}
            </p>

            <div className="grid grid-cols-2 gap-3">
              <Indicador label="Sección recomendada" valor={textoSeccion(r.seccionRecomendada)} destacado estado={r.seccionRecomendada === null ? 'error' : undefined} />
              <Indicador
                label="Protección sugerida"
                valor={r.proteccionSugerida !== null ? String(r.proteccionSugerida) : '—'}
                unidad={r.proteccionSugerida !== null ? 'A' : undefined}
                destacado
              />
            </div>

            <dl className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
              {[
                ['Por capacidad de corriente', r.seccionPorAmpacidad, true],
                [`Por caída de tensión (≤ ${fmt(d.caidaMaxima, 1)} %)`, r.seccionPorCaida, true],
                [`Por coordinación con protección (In = ${r.proteccionSugerida ?? '—'} A)`, r.seccionPorProteccion, !!d.verificarProteccion],
                [
                  d.cortocircuito
                    ? `Por cortocircuito (${fmt(d.cortocircuito.corrienteKa, 1)} kA · ${fmt(d.cortocircuito.tiempoS, 2)} s · k = ${K_CORTOCIRCUITO[d.aislacion]} → ${fmt(r.seccionMinimaCortocircuito, 1)} mm²)`
                    : 'Por cortocircuito',
                  r.seccionPorCortocircuito,
                  !!d.cortocircuito,
                ],
              ]
                .filter(([, , aplica]) => aplica)
                .map(([label, s]) => (
                  <div key={String(label)} className="flex items-center justify-between gap-4 px-3 py-2">
                    <dt className="text-slate-600">{label}</dt>
                    <dd className="text-right font-semibold text-slate-900">{textoSeccion(s as number | null)}</dd>
                  </div>
                ))}
              {r.seleccion && (
                <div className="flex items-center justify-between gap-4 bg-brand-50/60 px-3 py-2">
                  <dt className="text-slate-600">Sección elegida</dt>
                  <dd className="text-slate-900">
                    Ic = {fmt(r.seleccion.izCorregida, 1)} A · ΔV {fmt(r.seleccion.caidaPct, 2)} % ({fmt(r.seleccion.caidaV, 1)} V)
                  </dd>
                </div>
              )}
            </dl>

            {r.advertencias.length > 0 && (
              <Alert tipo="alerta" titulo="Advertencias">
                <ul className="list-disc space-y-1 pl-4">
                  {r.advertencias.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </Alert>
            )}

            <div>
              <p className="mb-2 text-sm font-semibold text-slate-900">Secciones evaluadas</p>
              <Table>
                <THead>
                  <tr>
                    <Th>Sección</Th>
                    <Th>It tabla</Th>
                    <Th>Ic corregida</Th>
                    <Th>ΔV</Th>
                    <Th className="text-center">Amp.</Th>
                    <Th className="text-center">ΔV</Th>
                    {d.verificarProteccion && <Th className="text-center">Prot.</Th>}
                    {d.cortocircuito && <Th className="text-center">Icc</Th>}
                  </tr>
                </THead>
                <TBody>
                  {r.filas.map((fila) => {
                    const elegida = fila.seccion === r.seccionRecomendada;
                    return (
                      <Tr key={fila.seccion} className={cn(elegida && 'bg-brand-50/60 font-semibold')}>
                        <Td className="whitespace-nowrap">
                          {textoSeccion(fila.seccion)}
                          {elegida && ' ✓'}
                        </Td>
                        <Td className="whitespace-nowrap">{fila.izTabla === null ? '—' : `${fmt(fila.izTabla, 0)} A`}</Td>
                        <Td className="whitespace-nowrap">{fila.izTabla === null ? '—' : `${fmt(fila.izCorregida, 1)} A`}</Td>
                        <Td className={cn('whitespace-nowrap', fila.cumpleCaida ? 'text-emerald-700' : 'text-red-600')}>{fmt(fila.caidaPct, 2)} %</Td>
                        <Td>
                          <span className="flex justify-center">
                            <Verificacion ok={fila.cumpleAmpacidad} />
                          </span>
                        </Td>
                        <Td>
                          <span className="flex justify-center">
                            <Verificacion ok={fila.cumpleCaida} />
                          </span>
                        </Td>
                        {d.verificarProteccion && (
                          <Td>
                            <span className="flex justify-center">
                              <Verificacion ok={fila.cumpleProteccion} />
                            </span>
                          </Td>
                        )}
                        {d.cortocircuito && (
                          <Td>
                            <span className="flex justify-center">
                              <Verificacion ok={fila.cumpleCortocircuito} />
                            </span>
                          </Td>
                        )}
                      </Tr>
                    );
                  })}
                </TBody>
              </Table>
            </div>

            <ReferencialAviso>
              Capacidad de corriente según RIC N°04, tabla Nº4.4 (cobre, hasta tres conductores con carga), corregida con fn (tabla Nº4.6) y ft (tabla Nº4.7): Ic = It · fn · ft. La caída de
              tensión considera resistencia a temperatura de servicio y reactancia típica. Este resultado no reemplaza el proyecto eléctrico firmado por un profesional habilitado.
            </ReferencialAviso>
          </>
        )
      }
    />
  );
}
