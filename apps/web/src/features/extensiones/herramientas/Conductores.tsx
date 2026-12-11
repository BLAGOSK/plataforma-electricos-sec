import { useState } from 'react';
import { ArrowLeftRight, Calculator, ListChecks } from 'lucide-react';
import { Badge, Tabs, useToast } from '@/components/ui';
import { idLocal, useListadoLocal } from '../utils/useListadoLocal';
import { CalculadoraConductores } from './conductores/CalculadoraConductores';
import { CLAVE_LISTADO_CIRCUITOS, type CircuitoGuardado } from './conductores/constantes';
import { ConversorAwg } from './conductores/ConversorAwg';
import { ListadoCircuitos } from './conductores/ListadoCircuitos';

type Pestana = 'calculadora' | 'listado' | 'awg';

/** Dimensionamiento de conductores (calculadora «ABSolute Conductor» v1.0.3 integrada). */
export function Conductores({ proyectoNombre }: { proyectoNombre?: string }) {
  const toast = useToast();
  const [pestana, setPestana] = useState<Pestana>('calculadora');
  const listado = useListadoLocal<CircuitoGuardado>(CLAVE_LISTADO_CIRCUITOS);

  return (
    <div className="space-y-6">
      <Tabs<Pestana>
        value={pestana}
        onChange={setPestana}
        items={[
          { value: 'calculadora', label: 'Calculadora', icon: Calculator },
          {
            value: 'listado',
            label: 'Listado de circuitos',
            icon: ListChecks,
            extra: listado.items.length > 0 && <Badge color="brand">{listado.items.length}</Badge>,
          },
          { value: 'awg', label: 'mm² ↔ AWG', icon: ArrowLeftRight },
        ]}
      />
      {/* La calculadora se mantiene montada para no perder los datos al cambiar de pestaña */}
      <div hidden={pestana !== 'calculadora'}>
        <CalculadoraConductores
          proyectoNombre={proyectoNombre}
          onGuardar={(identificacion, datos, resultado) => {
            listado.agregar({ id: idLocal('cir'), fecha: new Date().toISOString(), identificacion, datos, resultado });
            toast.exito('Circuito agregado al listado', identificacion.numero || undefined);
          }}
        />
      </div>
      {pestana === 'listado' && <ListadoCircuitos circuitos={listado.items} onEliminar={listado.eliminar} onVaciar={listado.vaciar} />}
      {pestana === 'awg' && <ConversorAwg />}
    </div>
  );
}
