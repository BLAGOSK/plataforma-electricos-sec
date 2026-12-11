import { CalendarOff, Trash2 } from 'lucide-react';
import type { BloqueoAgenda } from '@/types/asesoria';
import { Button } from '@/components/ui';

const hoyLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Rangos de días sin atención (vacaciones, trabajo en terreno). */
export function EditorBloqueos({ value, onChange }: { value: BloqueoAgenda[]; onChange: (v: BloqueoAgenda[]) => void }) {
  const cambiar = (i: number, parcial: Partial<BloqueoAgenda>) => onChange(value.map((x, j) => (j === i ? { ...x, ...parcial } : x)));
  const hoy = hoyLocal();
  return (
    <div className="space-y-3">
      {value.length === 0 && <p className="text-sm text-slate-500">No tienes días bloqueados.</p>}
      {value.map((b, i) => (
        <div key={i} className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-[auto_auto_1fr_auto] sm:items-end sm:border-0 sm:p-0">
          <label className="text-xs font-medium text-slate-600">
            Desde
            <input type="date" className="form-control mt-1" min={hoy} value={b.desde} onChange={(e) => cambiar(i, { desde: e.target.value, hasta: b.hasta < e.target.value ? e.target.value : b.hasta })} />
          </label>
          <label className="text-xs font-medium text-slate-600">
            Hasta
            <input type="date" className="form-control mt-1" min={b.desde || hoy} value={b.hasta} onChange={(e) => cambiar(i, { hasta: e.target.value })} />
          </label>
          <label className="col-span-2 text-xs font-medium text-slate-600 sm:col-span-1">
            Motivo (opcional)
            <input className="form-control mt-1" maxLength={120} placeholder="Vacaciones, terreno…" value={b.motivo ?? ''} onChange={(e) => cambiar(i, { motivo: e.target.value })} />
          </label>
          <Button variant="ghost" size="icon" className="col-span-2 justify-self-end sm:col-span-1" aria-label="Quitar bloqueo" onClick={() => onChange(value.filter((_, j) => j !== i))}>
            <Trash2 className="h-4 w-4 text-red-500" />
          </Button>
        </div>
      ))}
      <Button variant="outline" size="sm" icon={CalendarOff} onClick={() => onChange([...value, { desde: hoy, hasta: hoy }])}>
        Bloquear días
      </Button>
    </div>
  );
}
