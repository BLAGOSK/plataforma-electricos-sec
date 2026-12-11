import { Card, CardBody, CardHeader, Table, TBody, Td, Th, THead, Tr } from '@/components/ui';
import { FORMULAS_DISIPACION } from './constantes';

/** Tabla de fórmulas y referencias de IEC TR 60890:2022 usadas por el módulo. */
export function FundamentoNormativo() {
  return (
    <Card>
      <CardHeader title="Fundamento normativo y fórmulas" description="IEC TR 60890:2022 — Cálculo del calentamiento de conjuntos de aparamenta de baja tensión." />
      <CardBody>
        <Table>
          <THead>
            <tr>
              <Th>Concepto</Th>
              <Th>Expresión</Th>
              <Th>Referencia</Th>
              <Th>Notas</Th>
            </tr>
          </THead>
          <TBody>
            {FORMULAS_DISIPACION.map((x) => (
              <Tr key={x.concepto}>
                <Td className="min-w-40 font-medium text-slate-900">{x.concepto}</Td>
                <Td className="min-w-56 whitespace-pre-line font-mono text-xs">{x.expresion}</Td>
                <Td className="min-w-40 text-xs">{x.referencia}</Td>
                <Td className="min-w-72 text-xs text-slate-600">{x.notas}</Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      </CardBody>
    </Card>
  );
}
