import { useState } from 'react';
import { BookOpen, Calculator, ListChecks } from 'lucide-react';
import { Badge, Tabs, useToast } from '@/components/ui';
import { idLocal, useListadoLocal } from '../utils/useListadoLocal';
import { CalculadoraTablero } from './disipacion/CalculadoraTablero';
import { CLAVE_LISTADO_TABLEROS, type TableroGuardado } from './disipacion/constantes';
import { FundamentoNormativo } from './disipacion/FundamentoNormativo';
import { ListadoTableros } from './disipacion/ListadoTableros';

type Pestana = 'calculadora' | 'listado' | 'fundamento';

/** Disipación térmica de tableros según IEC TR 60890 (calculadora «ABSolute Conductor» v1.0.3 integrada). */
export function DisipacionTermica({ proyectoNombre }: { proyectoNombre?: string }) {
  const toast = useToast();
  const [pestana, setPestana] = useState<Pestana>('calculadora');
  const listado = useListadoLocal<TableroGuardado>(CLAVE_LISTADO_TABLEROS);

  return (
    <div className="space-y-6">
      <Tabs<Pestana>
        value={pestana}
        onChange={setPestana}
        items={[
          { value: 'calculadora', label: 'Calculadora', icon: Calculator },
          {
            value: 'listado',
            label: 'Listado de tableros',
            icon: ListChecks,
            extra: listado.items.length > 0 && <Badge color="brand">{listado.items.length}</Badge>,
          },
          { value: 'fundamento', label: 'Fundamento normativo', icon: BookOpen },
        ]}
      />
      <div hidden={pestana !== 'calculadora'}>
        <CalculadoraTablero
          proyectoNombre={proyectoNombre}
          onGuardar={(identificacion, datos, resultado) => {
            listado.agregar({ id: idLocal('tab'), fecha: new Date().toISOString(), identificacion, datos, resultado });
            toast.exito('Tablero agregado al listado', identificacion.tag || undefined);
          }}
        />
      </div>
      {pestana === 'listado' && <ListadoTableros tableros={listado.items} onEliminar={listado.eliminar} onVaciar={listado.vaciar} />}
      {pestana === 'fundamento' && <FundamentoNormativo />}
    </div>
  );
}
