import { FileDown, ListChecks, Trash2 } from 'lucide-react';
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, Table, TBody, Td, Th, THead, Tr } from '@/components/ui';
import { descargarCsv, fechaArchivo } from '../../utils/exportarCsv';
import { fmt } from '../../utils/numeros';
import type { TableroGuardado } from './constantes';
import { filasCsvTableros } from './csv';

interface Props {
  tableros: TableroGuardado[];
  onEliminar: (id: string) => void;
  onVaciar: () => void;
}

export function ListadoTableros({ tableros, onEliminar, onVaciar }: Props) {
  return (
    <Card>
      <CardHeader
        title="Listado de tableros"
        description="Verificaciones térmicas guardadas en este navegador."
        actions={
          tableros.length > 0 && (
            <>
              <Button size="sm" variant="ghost" icon={Trash2} onClick={onVaciar}>
                Vaciar
              </Button>
              <Button size="sm" variant="outline" icon={FileDown} onClick={() => descargarCsv(`listado_tableros_${fechaArchivo()}`, filasCsvTableros(tableros))}>
                Exportar a Excel (CSV)
              </Button>
            </>
          )
        }
      />
      <CardBody>
        {tableros.length === 0 ? (
          <EmptyState icon={ListChecks} titulo="Sin tableros guardados" descripcion="Calcula un tablero y presiona «Agregar al listado»." />
        ) : (
          <Table>
            <THead>
              <tr>
                <Th>Tablero</Th>
                <Th>Dimensiones (h×w×d)</Th>
                <Th>Montaje</Th>
                <Th>P</Th>
                <Th>T verificación</Th>
                <Th>P máx.</Th>
                <Th>Estado</Th>
                <Th className="relative">
                  <span className="sr-only">Acciones</span>
                </Th>
              </tr>
            </THead>
            <TBody>
              {tableros.map(({ id, identificacion: i, datos: d, resultado: r }) => (
                <Tr key={id}>
                  <Td>
                    <p className="font-medium text-slate-900">{i.tag || 'Sin TAG'}</p>
                    {i.descripcion && <p className="text-xs text-slate-500">{i.descripcion}</p>}
                  </Td>
                  <Td className="whitespace-nowrap">
                    {fmt(d.alto, 0)} × {fmt(d.ancho, 0)} × {fmt(d.profundidad, 0)} mm
                  </Td>
                  <Td>Tipo {d.montaje}</Td>
                  <Td>{fmt(r.perdidas.total, 0)} W</Td>
                  <Td>
                    {fmt(r.temperaturaVerificacion, 1)} / {fmt(d.temperaturaMaxima, 0)} °C
                  </Td>
                  <Td>{fmt(r.potenciaMaxima, 0)} W</Td>
                  <Td>
                    <Badge color={r.cumple ? 'green' : 'red'}>{r.cumple ? 'Cumple' : 'No cumple'}</Badge>
                  </Td>
                  <Td>
                    <Button size="sm" variant="ghost" icon={Trash2} aria-label="Eliminar tablero" onClick={() => onEliminar(id)} />
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
      </CardBody>
    </Card>
  );
}
