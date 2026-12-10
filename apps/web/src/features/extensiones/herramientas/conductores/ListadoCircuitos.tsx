import { FileDown, ListChecks, Trash2 } from 'lucide-react';
import { NOMBRE_SISTEMA } from '@electricos/shared';
import { Button, Card, CardBody, CardHeader, EmptyState, Table, TBody, Td, Th, THead, Tr } from '@/components/ui';
import { descargarCsv, fechaArchivo } from '../../utils/exportarCsv';
import { fmt } from '../../utils/numeros';
import { AISLACION_CORTA, textoSeccion, type CircuitoGuardado } from './constantes';
import { filasCsvCircuitos } from './csv';

interface Props {
  circuitos: CircuitoGuardado[];
  onEliminar: (id: string) => void;
  onVaciar: () => void;
}

export function ListadoCircuitos({ circuitos, onEliminar, onVaciar }: Props) {
  return (
    <Card>
      <CardHeader
        title="Listado de circuitos"
        description="Cuadro de alimentadores y circuitos calculados, guardado en este navegador."
        actions={
          circuitos.length > 0 && (
            <>
              <Button size="sm" variant="ghost" icon={Trash2} onClick={onVaciar}>
                Vaciar
              </Button>
              <Button size="sm" variant="outline" icon={FileDown} onClick={() => descargarCsv(`listado_circuitos_${fechaArchivo()}`, filasCsvCircuitos(circuitos))}>
                Exportar a Excel (CSV)
              </Button>
            </>
          )
        }
      />
      <CardBody>
        {circuitos.length === 0 ? (
          <EmptyState icon={ListChecks} titulo="Sin circuitos guardados" descripcion="Calcula un circuito y presiona «Agregar al listado»." />
        ) : (
          <Table>
            <THead>
              <tr>
                <Th>Circuito</Th>
                <Th>Desde → hasta</Th>
                <Th>Sistema</Th>
                <Th>Conductor</Th>
                <Th>Long.</Th>
                <Th>Ib</Th>
                <Th>S recomendada</Th>
                <Th>ΔV</Th>
                <Th>Protección</Th>
                <Th className="relative">
                  <span className="sr-only">Acciones</span>
                </Th>
              </tr>
            </THead>
            <TBody>
              {circuitos.map(({ id, identificacion: i, datos: d, resultado: r }) => (
                <Tr key={id}>
                  <Td>
                    <p className="font-medium text-slate-900">{[i.numero, i.tag].filter(Boolean).join(' · ') || 'Sin identificar'}</p>
                    <p className="text-xs text-slate-500">{i.tipo}</p>
                  </Td>
                  <Td className="whitespace-nowrap">
                    {i.desde || '—'} → {i.hasta || '—'}
                  </Td>
                  <Td className="whitespace-nowrap">
                    {NOMBRE_SISTEMA[d.sistema]} · {fmt(d.tension, 0)} V
                  </Td>
                  <Td className="whitespace-nowrap">
                    Cu {AISLACION_CORTA[d.aislacion]} / {d.metodo}
                  </Td>
                  <Td>{fmt(d.longitud, 0)} m</Td>
                  <Td className="whitespace-nowrap">{fmt(r.corrienteDiseno, 1)} A</Td>
                  <Td className="whitespace-nowrap font-semibold text-slate-900">{textoSeccion(r.seccionRecomendada)}</Td>
                  <Td className="whitespace-nowrap">{fmt(r.seleccion?.caidaPct, 2)} %</Td>
                  <Td>{r.proteccionSugerida ? `${r.proteccionSugerida} A` : '—'}</Td>
                  <Td>
                    <Button size="sm" variant="ghost" icon={Trash2} aria-label="Eliminar circuito" onClick={() => onEliminar(id)} />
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
