import { useState } from 'react';
import { ArrowLeftRight, Calculator, FolderOpen, ListChecks } from 'lucide-react';
import { Alert, Badge, Tabs, useToast } from '@/components/ui';
import { MemoriasGuardadas } from '../informes/MemoriasGuardadas';
import { useMemorias } from '../informes/memoriasStore';
import { idLocal, useListadoGuardado } from '../utils/useListadoGuardado';
import { CalculadoraConductores } from './conductores/CalculadoraConductores';
import { CLAVE_LISTADO_CIRCUITOS, type CircuitoGuardado } from './conductores/constantes';
import { ConversorAwg } from './conductores/ConversorAwg';
import { ListadoCircuitos } from './conductores/ListadoCircuitos';

type Pestana = 'calculadora' | 'listado' | 'guardados' | 'awg';

/** Dimensionamiento de conductores (calculadora «ABSolute Conductor» v1.0.3 integrada). */
export function Conductores({ proyectoNombre }: { proyectoNombre?: string }) {
  const toast = useToast();
  const [pestana, setPestana] = useState<Pestana>('calculadora');
  const guardados = useMemorias('conductores').length;
  const listado = useListadoGuardado<CircuitoGuardado>(CLAVE_LISTADO_CIRCUITOS);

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
          { value: 'guardados', label: 'Cálculos guardados', icon: FolderOpen, extra: guardados > 0 && <Badge color="brand">{guardados}</Badge> },
          { value: 'awg', label: 'mm² ↔ AWG', icon: ArrowLeftRight },
        ]}
      />
      {listado.error && <Alert tipo="error">{listado.error}</Alert>}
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
      {pestana === 'guardados' && <MemoriasGuardadas extension="conductores" />}
      {pestana === 'listado' && <ListadoCircuitos circuitos={listado.items} onEliminar={listado.eliminar} onVaciar={listado.vaciar} />}
      {pestana === 'awg' && <ConversorAwg />}
    </div>
  );
}
