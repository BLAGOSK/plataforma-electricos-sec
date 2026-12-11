import { REQUISITOS_ILUMINACION_RIC10 } from '@electricos/shared';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui';
import { FundamentoTabla } from '../components/FundamentoTabla';
import { PestanasHerramienta } from '../components/PestanasHerramienta';
import { CalculadoraAlumbrado } from './alumbrado/CalculadoraAlumbrado';
import { FORMULAS_ALUMBRADO } from './alumbrado/constantes';

/** Alumbrado interior: método de los lúmenes + punto a punto (RIC N°10). */
export function Alumbrado({ proyectoNombre }: { proyectoNombre?: string }) {
  return (
    <PestanasHerramienta
      extension="alumbrado"
      calculadora={<CalculadoraAlumbrado proyectoNombre={proyectoNombre} />}
      fundamento={
        <FundamentoTabla descripcion="RIC N°10 «Instalaciones de uso general» §5.1.4, §5.3 y Anexo 10.1; método de los lúmenes y verificación punto a punto." filas={FORMULAS_ALUMBRADO}>
          <div>
            <p className="mb-2 text-sm font-semibold text-slate-900">Requisitos incluidos del Anexo 10.1 (RIC N°10)</p>
            <Table>
              <THead>
                <tr>
                  <Th>Recinto / tarea</Th>
                  <Th>Ēm (lx)</Th>
                  <Th>UGRL</Th>
                  <Th>U0</Th>
                  <Th>Ra</Th>
                </tr>
              </THead>
              <TBody>
                {REQUISITOS_ILUMINACION_RIC10.map((r) => (
                  <Tr key={r.id}>
                    <Td>
                      <p className="font-medium text-slate-900">{r.recinto}</p>
                      <p className="text-xs text-slate-500">{r.grupo}</p>
                    </Td>
                    <Td>{r.em}</Td>
                    <Td>{r.ugr ?? '—'}</Td>
                    <Td>{r.u0.toLocaleString('es-CL')}</Td>
                    <Td>{r.ra}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          </div>
        </FundamentoTabla>
      }
    />
  );
}
