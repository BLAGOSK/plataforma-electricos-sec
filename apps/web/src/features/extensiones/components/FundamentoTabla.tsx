import type { ReactNode } from 'react';
import { Card, CardBody, CardHeader, Table, TBody, Td, Th, THead, Tr } from '@/components/ui';

export interface FilaFundamento {
  concepto: string;
  expresion: string;
  referencia: string;
  notas: string;
}

/** Tabla de fórmulas y referencias normativas de una herramienta. */
export function FundamentoTabla({ titulo = 'Fundamento normativo y fórmulas', descripcion, filas, children }: { titulo?: string; descripcion: string; filas: FilaFundamento[]; children?: ReactNode }) {
  return (
    <Card>
      <CardHeader title={titulo} description={descripcion} />
      <CardBody className="space-y-6">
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
            {filas.map((x) => (
              <Tr key={x.concepto}>
                <Td className="min-w-40 font-medium text-slate-900">{x.concepto}</Td>
                <Td className="min-w-56 whitespace-pre-line font-mono text-xs">{x.expresion}</Td>
                <Td className="min-w-40 text-xs">{x.referencia}</Td>
                <Td className="min-w-72 text-xs text-slate-600">{x.notas}</Td>
              </Tr>
            ))}
          </TBody>
        </Table>
        {children}
      </CardBody>
    </Card>
  );
}
