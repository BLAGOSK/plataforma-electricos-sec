import type { ReactNode } from 'react';
import type { ResultadoTablero } from '@electricos/shared';
import { Indicador } from '../../components/HerramientaLayout';
import { fmt } from '../../utils/numeros';

function Fila({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{children}</div>;
}

function Forzada({ r }: { r: ResultadoTablero }) {
  const v = r.ventilacion;
  const forzada = v.tipo === 'forzada_dimensionada' || v.tipo === 'natural_insuficiente' ? v.forzada : null;
  if (!forzada) return null;
  if (forzada.caudalMinimoM3h === null) {
    return (
      <p className="text-sm">
        <strong>Climatización requerida:</strong> {fmt(forzada.climatizacion, 0)} W de capacidad frigorífica (T° ambiente ≥ T° admisible).
      </p>
    );
  }
  return (
    <div className="space-y-2">
      <Fila>
        <Indicador label="Caudal mínimo del ventilador" valor={fmt(forzada.caudalMinimoM3h, 0)} unidad="m³/h" destacado />
        <Indicador label="Calor disipado por superficie" valor={fmt(forzada.calorSuperficie, 0)} unidad="W" />
        <Indicador label="Alternativa: climatizador" valor={fmt(forzada.climatizacion, 0)} unidad="W" />
      </Fila>
      <p className="text-xs text-slate-500">
        V = f·(P − Q<sub>sup</sub>)/ΔT con ΔT = {fmt(r.dtAdmisible, 1)} K y f = {fmt(r.factorAltitud, 2)} m³·K/(W·h) (Anexo K, corregido por altitud). G = {fmt(r.conductancia, 1)} W/K (
        {r.origenConductancia === 'iec' ? 'capacidad IEC hermética / ΔT' : 'k del material · Ae'}, criterio conservador). Selecciona el ventilador por su caudal{' '}
        <strong>con filtros montados</strong> (Anexo F), con margen ≥ 20 %.
      </p>
    </div>
  );
}

/** Resultado de la verificación o dimensionamiento de la ventilación. */
export function VentilacionResultado({ r, temperaturaMaxima }: { r: ResultadoTablero; temperaturaMaxima: number }) {
  const v = r.ventilacion;
  switch (v.tipo) {
    case 'hermetico':
      if (v.cumple) {
        return (
          <p className="text-sm text-emerald-800">
            El tablero hermético disipa sus pérdidas sin ventilación. Margen disponible: <strong>{fmt(r.margen, 0)} W</strong> antes de alcanzar {fmt(temperaturaMaxima, 0)} °C.
          </p>
        );
      }
      return r.recomendaciones ? (
        <div className="space-y-2 text-sm">
          <p className="font-semibold text-red-700">El tablero hermético no cumple. Opciones:</p>
          <ul className="list-disc space-y-1 pl-5 text-slate-700">
            {r.recomendaciones.naturalAplica && (
              <li>
                Ventilación natural:{' '}
                {r.recomendaciones.naturalEntradaCm2 !== null ? (
                  <>
                    entrada ≥ <strong>{r.recomendaciones.naturalEntradaCm2} cm²</strong> y salida ≥ <strong>{Math.ceil(r.recomendaciones.naturalEntradaCm2 * 1.1)} cm²</strong> (Fig. 5 y 6).
                  </>
                ) : (
                  'no alcanza dentro del rango de curvas (≤ 700 cm²).'
                )}
              </li>
            )}
            <li>
              Ventilación forzada:{' '}
              {r.recomendaciones.caudalForzadoM3h !== null ? (
                <>
                  caudal ≥ <strong>{fmt(r.recomendaciones.caudalForzadoM3h, 0)} m³/h</strong> (Anexo K).
                </>
              ) : (
                'no aplicable (T° ambiente ≥ admisible).'
              )}
            </li>
            <li>
              Climatizador o intercambiador: capacidad ≥ <strong>{fmt(r.recomendaciones.climatizacionW, 0)} W</strong> para mantener {fmt(temperaturaMaxima, 0)} °C.
            </li>
            <li>Aumentar dimensiones, cambiar el montaje (más caras libres), reducir pérdidas o reubicar los equipos sensibles en la parte baja.</li>
          </ul>
        </div>
      ) : null;
    case 'natural_fuera_de_alcance':
      return <p className="text-sm">Con Ae ≤ 1,25 m² el método no entrega curvas para aberturas. El resultado hermético mostrado es conservador.</p>;
    case 'natural_existente':
      return (
        <Fila>
          <Indicador label="Entrada / salida" valor={`${fmt(v.entradaCm2, 0)} / ${fmt(v.salidaCm2, 0)}`} unidad="cm²" />
          <Indicador label="T° techo sin aberturas" valor={fmt(v.temperaturaTechoHermetico, 1)} unidad="°C" />
          <Indicador label="T° techo con aberturas" valor={fmt(v.temperaturaTechoVentilado, 1)} unidad="°C" destacado />
        </Fila>
      );
    case 'natural_dimensionada':
      return (
        <div className="space-y-2">
          <Fila>
            <Indicador label="Área mínima de entrada" valor={String(v.entradaMinimaCm2)} unidad="cm²" estado="ok" />
            <Indicador label="Área mínima de salida (× 1,1)" valor={String(v.salidaMinimaCm2)} unidad="cm²" estado="ok" />
            <Indicador label="T° resultante" valor={fmt(v.temperaturaResultante, 1)} unidad="°C" />
          </Fila>
          <p className="text-xs text-slate-500">
            Entrada en la parte baja y salida en la parte alta (Anexo E). Las rejillas con filtro reducen la sección libre efectiva: usa el área libre real del fabricante.
          </p>
        </div>
      );
    case 'natural_insuficiente':
      return (
        <div className="space-y-3">
          <p className="text-sm">
            <strong className="text-red-700">La ventilación natural no alcanza</strong> aun con 700 cm² de entrada (límite de las curvas): T° = {fmt(v.temperaturaCon700, 1)} °C.
          </p>
          <Forzada r={r} />
        </div>
      );
    case 'forzada_existente':
      return (
        <div className="space-y-2">
          <Fila>
            <Indicador label="Caudal efectivo" valor={fmt(v.caudalM3h, 0)} unidad="m³/h" />
            <Indicador label="T° del aire con ventilador" valor={fmt(v.temperaturaAire, 1)} unidad="°C" estado={v.cumple ? 'ok' : 'error'} />
            <Indicador label="Caudal mínimo requerido" valor={fmt(v.caudalMinimoM3h, 0)} unidad="m³/h" />
          </Fila>
          <p className="text-xs text-slate-500">
            ΔT = P / (G + V/f), G = {fmt(r.conductancia, 1)} W/K · f = {fmt(r.factorAltitud, 2)} m³·K/(W·h).{' '}
            {v.cumple ? 'El ventilador existente es suficiente.' : 'El ventilador existente no es suficiente.'}
          </p>
        </div>
      );
    case 'forzada_dimensionada':
      return <Forzada r={r} />;
  }
}
