import { CheckCircle2, MinusCircle, XCircle } from 'lucide-react';

/** Ícono de cumplimiento: ✓ cumple, ✗ no cumple, – no aplica. */
export function Verificacion({ ok, texto }: { ok: boolean | null; texto?: boolean }) {
  if (ok === null)
    return (
      <span className="inline-flex items-center gap-1 text-slate-400">
        <MinusCircle className="h-4 w-4" aria-label="No aplica" />
        {texto && 'No aplica'}
      </span>
    );
  return ok ? (
    <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
      <CheckCircle2 className="h-4 w-4" aria-label="Cumple" />
      {texto && 'Cumple'}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 font-medium text-red-600">
      <XCircle className="h-4 w-4" aria-label="No cumple" />
      {texto && 'No cumple'}
    </span>
  );
}
