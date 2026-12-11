import { useState } from 'react';
import { BookOpen, Calculator, FolderOpen, ListChecks } from 'lucide-react';
import { Alert, Badge, Tabs, useToast } from '@/components/ui';
import { MemoriasGuardadas } from '../informes/MemoriasGuardadas';
import { useMemorias } from '../informes/memoriasStore';
import { idLocal, useListadoGuardado } from '../utils/useListadoGuardado';
import { CalculadoraTablero } from './disipacion/CalculadoraTablero';
import { CLAVE_LISTADO_TABLEROS, type TableroGuardado } from './disipacion/constantes';
import { FundamentoNormativo } from './disipacion/FundamentoNormativo';
import { ListadoTableros } from './disipacion/ListadoTableros';

type Pestana = 'calculadora' | 'listado' | 'guardados' | 'fundamento';

/** Disipación térmica de tableros según IEC TR 60890 (calculadora «ABSolute Conductor» v1.0.3 integrada). */
export function DisipacionTermica({ proyectoNombre }: { proyectoNombre?: string }) {
  const toast = useToast();
  const [pestana, setPestana] = useState<Pestana>('calculadora');
  const guardados = useMemorias('disipacion-termica').length;
  const listado = useListadoGuardado<TableroGuardado>(CLAVE_LISTADO_TABLEROS);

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
          { value: 'guardados', label: 'Cálculos guardados', icon: FolderOpen, extra: guardados > 0 && <Badge color="brand">{guardados}</Badge> },
          { value: 'fundamento', label: 'Fundamento normativo', icon: BookOpen },
        ]}
      />
      {listado.error && <Alert tipo="error">{listado.error}</Alert>}
      <div hidden={pestana !== 'calculadora'}>
        <CalculadoraTablero
          proyectoNombre={proyectoNombre}
          onGuardar={(identificacion, datos, resultado) => {
            listado.agregar({ id: idLocal('tab'), fecha: new Date().toISOString(), identificacion, datos, resultado });
            toast.exito('Tablero agregado al listado', identificacion.tag || undefined);
          }}
        />
      </div>
      {pestana === 'guardados' && <MemoriasGuardadas extension="disipacion-termica" />}
      {pestana === 'listado' && <ListadoTableros tableros={listado.items} onEliminar={listado.eliminar} onVaciar={listado.vaciar} />}
      {pestana === 'fundamento' && <FundamentoNormativo />}
    </div>
  );
}
