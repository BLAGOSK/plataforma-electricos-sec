import { Plus, Trash2 } from 'lucide-react';
import type { BloqueHorario } from '@/types/asesoria';
import { Button } from '@/components/ui';

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
/** Orden de la semana chilena: lunes primero */
const ORDEN = [1, 2, 3, 4, 5, 6, 0];

/** Bloques de atención semanal (día, hora de inicio y término). */
export function EditorHorario({ value, onChange }: { value: BloqueHorario[]; onChange: (v: BloqueHorario[]) => void }) {
  const cambiar = (i: number, parcial: Partial<BloqueHorario>) => onChange(value.map((x, j) => (j === i ? { ...x, ...parcial } : x)));
  return (
    <div className="space-y-2">
      {value.map((b, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          <select className="form-control w-full sm:w-auto sm:min-w-[8.5rem]" value={b.diaSemana} onChange={(e) => cambiar(i, { diaSemana: Number(e.target.value) })} aria-label="Día">
            {ORDEN.map((n) => (
              <option key={n} value={n}>
                {DIAS[n]}
              </option>
            ))}
          </select>
          <input type="time" className="form-control min-w-0 flex-1 sm:w-28 sm:flex-none" value={b.inicio} onChange={(e) => cambiar(i, { inicio: e.target.value })} aria-label="Inicio" />
          <input type="time" className="form-control min-w-0 flex-1 sm:w-28 sm:flex-none" value={b.fin} onChange={(e) => cambiar(i, { fin: e.target.value })} aria-label="Término" />
          <Button variant="ghost" size="icon" aria-label="Quitar bloque" onClick={() => onChange(value.filter((_, j) => j !== i))}>
            <Trash2 className="h-4 w-4 text-red-500" />
          </Button>
        </div>
      ))}
      <Button variant="outline" size="sm" icon={Plus} onClick={() => onChange([...value, { diaSemana: 1, inicio: '09:00', fin: '13:00' }])}>
        Agregar bloque
      </Button>
    </div>
  );
}
