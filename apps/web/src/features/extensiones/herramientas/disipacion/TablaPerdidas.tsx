import { Plus, Trash2 } from 'lucide-react';
import { perdidaEquipo } from '@electricos/shared';
import { Button, Table, TBody, Td, Th, THead, Tr } from '@/components/ui';
import { idLocal } from '../../utils/useListadoGuardado';
import { fmt } from '../../utils/numeros';
import { aEquipo, type FilaPerdida } from './constantes';

interface Props {
  filas: FilaPerdida[];
  onChange: (filas: FilaPerdida[]) => void;
}

const celdaClase = 'form-control h-9 min-w-0 px-2 py-1 text-sm';

/** Tabla editable de pérdidas por equipo: P = n·Pn·(Ib/In)². */
export function TablaPerdidas({ filas, onChange }: Props) {
  const cambiar = (id: string, campo: keyof FilaPerdida, valor: string) => onChange(filas.map((f) => (f.id === id ? { ...f, [campo]: valor } : f)));

  const numero = (f: FilaPerdida, campo: keyof FilaPerdida, etiqueta: string) => (
    <input className={celdaClase} inputMode="decimal" value={f[campo]} aria-label={`${etiqueta} de ${f.descripcion || 'equipo'}`} onChange={(e) => cambiar(f.id, campo, e.target.value)} />
  );

  return (
    <div className="space-y-2">
      <Table>
        <THead>
          <tr>
            <Th className="px-2">Equipo</Th>
            <Th className="w-16 px-2">Cant.</Th>
            <Th className="w-20 px-2">Pn (W)</Th>
            <Th className="w-20 px-2">In (A)</Th>
            <Th className="w-20 px-2">Ib (A)</Th>
            <Th className="w-20 px-2 text-right">P (W)</Th>
            <Th className="relative w-10 px-2">
              <span className="sr-only">Acciones</span>
            </Th>
          </tr>
        </THead>
        <TBody>
          {filas.map((f) => (
            <Tr key={f.id}>
              <Td className="min-w-40 px-2 py-1.5">
                <input className={celdaClase + ' w-full'} value={f.descripcion} aria-label="Descripción del equipo" onChange={(e) => cambiar(f.id, 'descripcion', e.target.value)} />
              </Td>
              <Td className="px-2 py-1.5">{numero(f, 'cantidad', 'Cantidad')}</Td>
              <Td className="px-2 py-1.5">{numero(f, 'potenciaNominal', 'Pérdida nominal')}</Td>
              <Td className="px-2 py-1.5">{numero(f, 'corrienteNominal', 'Corriente nominal')}</Td>
              <Td className="px-2 py-1.5">{numero(f, 'corrienteOperacion', 'Corriente de operación')}</Td>
              <Td className="px-2 py-1.5 text-right font-semibold text-slate-900">{fmt(perdidaEquipo(aEquipo(f)), 1)}</Td>
              <Td className="px-2 py-1.5">
                <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Eliminar ${f.descripcion || 'equipo'}`} onClick={() => onChange(filas.filter((x) => x.id !== f.id))} />
              </Td>
            </Tr>
          ))}
        </TBody>
      </Table>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          size="sm"
          variant="outline"
          icon={Plus}
          onClick={() => onChange([...filas, { id: idLocal('eq'), descripcion: 'Nuevo equipo', cantidad: '1', potenciaNominal: '0', corrienteNominal: '1', corrienteOperacion: '1' }])}
        >
          Agregar equipo
        </Button>
        <p className="text-xs text-slate-500">P = Cant · Pn · (Ib/In)² (Anexo G.2). Para electrónica (VDF, fuentes) usa In = Ib = 1 e ingresa su pérdida total en Pn.</p>
      </div>
    </div>
  );
}
