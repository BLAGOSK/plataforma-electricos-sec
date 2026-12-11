import { CheckCircle2, XCircle } from 'lucide-react';
import { cn } from '@/utils/cn';

/** Franja destacada con el veredicto del cálculo. */
export function ResumenResultado({ cumple, titulo, detalle }: { cumple: boolean; titulo: string; detalle?: string }) {
  const Icon = cumple ? CheckCircle2 : XCircle;
  return (
    <div className={cn('flex items-start gap-3 rounded-xl border px-4 py-3', cumple ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-red-200 bg-red-50 text-red-900')}>
      <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', cumple ? 'text-emerald-600' : 'text-red-600')} />
      <div>
        <p className="font-semibold">{titulo}</p>
        {detalle && <p className="text-sm opacity-90">{detalle}</p>}
      </div>
    </div>
  );
}
