import { Building2 } from 'lucide-react';

/** Indica que el proyecto se comparte con una empresa. */
export function EmpresaEtiqueta({ nombre }: { nombre: string }) {
  return (
    <span className="mt-1 inline-flex max-w-full items-center gap-1 text-xs font-medium text-purple-700">
      <Building2 className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">{nombre}</span>
    </span>
  );
}
