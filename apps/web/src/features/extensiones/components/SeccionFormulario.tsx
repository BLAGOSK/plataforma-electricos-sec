import type { ReactNode } from 'react';

/** Grupo de campos de una calculadora con título y referencia normativa opcional. */
export function SeccionFormulario({ titulo, referencia, acciones, children }: { titulo: string; referencia?: string; acciones?: ReactNode; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 space-y-4">
      <legend className="mb-3 flex w-full flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand-800">
        {titulo}
        {referencia && <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium normal-case tracking-normal text-slate-500">{referencia}</span>}
        {acciones && <span className="ml-auto normal-case tracking-normal">{acciones}</span>}
      </legend>
      {children}
    </fieldset>
  );
}
