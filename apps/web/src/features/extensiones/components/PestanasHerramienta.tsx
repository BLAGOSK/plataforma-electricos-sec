import { useState, type ReactNode } from 'react';
import { BookOpen, Calculator, FolderOpen } from 'lucide-react';
import { Badge, Tabs } from '@/components/ui';
import { MemoriasGuardadas } from '../informes/MemoriasGuardadas';
import { useMemorias } from '../informes/memoriasStore';

type Pestana = 'calculadora' | 'guardados' | 'fundamento';

/** Pestañas estándar de una herramienta: calculadora, cálculos guardados (informes) y fundamento normativo. */
export function PestanasHerramienta({ extension, calculadora, fundamento }: { extension: string; calculadora: ReactNode; fundamento: ReactNode }) {
  const [pestana, setPestana] = useState<Pestana>('calculadora');
  const guardados = useMemorias(extension).length;
  return (
    <div className="space-y-6">
      <Tabs<Pestana>
        value={pestana}
        onChange={setPestana}
        items={[
          { value: 'calculadora', label: 'Calculadora', icon: Calculator },
          { value: 'guardados', label: 'Cálculos guardados', icon: FolderOpen, extra: guardados > 0 && <Badge color="brand">{guardados}</Badge> },
          { value: 'fundamento', label: 'Fundamento normativo', icon: BookOpen },
        ]}
      />
      {/* La calculadora se mantiene montada para no perder los datos al cambiar de pestaña */}
      <div hidden={pestana !== 'calculadora'}>{calculadora}</div>
      {pestana === 'guardados' && <MemoriasGuardadas extension={extension} />}
      {pestana === 'fundamento' && fundamento}
    </div>
  );
}
