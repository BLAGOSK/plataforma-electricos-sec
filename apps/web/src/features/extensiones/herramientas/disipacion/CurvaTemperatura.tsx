import type { CasoIec } from '@electricos/shared';
import { fmt } from '../../utils/numeros';

interface Props {
  caso: CasoIec;
  temperaturaAmbiente: number;
  temperaturaMaxima: number;
}

/** Curva característica de temperatura del aire en función de la altura (cl. 5.3.5). */
export function CurvaTemperatura({ caso, temperaturaAmbiente: Ta, temperaturaMaxima: Tmax }: Props) {
  const puntos: Array<[number, number]> = [
    [0, Ta],
    [0.5, Ta + caso.dt05],
    [0.75, Ta + caso.dt075],
    [1, Ta + caso.dt10],
  ];
  const tMin = Math.floor(Ta - 2);
  const tMaxEje = Math.ceil(Math.max(Ta + caso.dt10, Tmax) + 4);
  const W = 330;
  const H = 230;
  const ml = 42;
  const mr = 12;
  const mt = 12;
  const mb = 34;
  const pw = W - ml - mr;
  const ph = H - mt - mb;
  const X = (t: number) => ml + ((t - tMin) / (tMaxEje - tMin)) * pw;
  const Y = (y: number) => mt + (1 - y) * ph;
  const paso = Math.max(1, Math.round((tMaxEje - tMin) / 6));
  const marcas: number[] = [];
  for (let t = Math.ceil(tMin / paso) * paso; t <= tMaxEje; t += paso) marcas.push(t);

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto block w-full max-w-md" role="img" aria-label="Curva de temperatura del aire interior según la altura del tablero">
        <rect x={ml} y={mt} width={pw} height={ph} className="fill-slate-50 stroke-slate-300" />
        {[0, 0.25, 0.5, 0.75, 1].map((y) => (
          <g key={y}>
            <line x1={ml} x2={ml + pw} y1={Y(y)} y2={Y(y)} className="stroke-slate-200" />
            <text x={ml - 5} y={Y(y) + 3} fontSize="9" textAnchor="end" className="fill-slate-500">
              {fmt(y, 2)}h
            </text>
          </g>
        ))}
        {marcas.map((t) => (
          <text key={t} x={X(t)} y={mt + ph + 13} fontSize="9" textAnchor="middle" className="fill-slate-500">
            {t}
          </text>
        ))}
        <text x={ml + pw / 2} y={H - 4} fontSize="9.5" textAnchor="middle" className="fill-slate-700">
          Temperatura del aire interior (°C)
        </text>
        <line x1={X(Tmax)} x2={X(Tmax)} y1={mt} y2={mt + ph} className="stroke-red-500" strokeDasharray="4 3" strokeWidth={1.5} />
        <text x={X(Tmax) - 3} y={mt + 10} fontSize="9" textAnchor="end" className="fill-red-600">
          T adm {fmt(Tmax, 0)} °C
        </text>
        <line x1={X(Ta)} x2={X(Ta)} y1={mt} y2={mt + ph} className="stroke-sky-400" strokeDasharray="2 3" />
        <polyline fill="none" className="stroke-brand-800" strokeWidth={2.2} points={puntos.map(([y, t]) => `${X(t)},${Y(y)}`).join(' ')} />
        {puntos.slice(1).map(([y, t]) => (
          <g key={y}>
            <circle cx={X(t)} cy={Y(y)} r={3.5} className={t > Tmax ? 'fill-red-500' : 'fill-emerald-600'} />
            <text x={X(t) + 6} y={Y(y) + 3} fontSize="9" className="fill-slate-900">
              {fmt(t, 1)}°
            </text>
          </g>
        ))}
      </svg>
      <figcaption className="mt-1 text-center text-xs text-slate-500">
        Curva característica (cl. 5.3.5 · {caso.pequeno ? 'Fig. 2' : 'Fig. 1'}). Línea celeste: T° ambiente.
      </figcaption>
    </figure>
  );
}
