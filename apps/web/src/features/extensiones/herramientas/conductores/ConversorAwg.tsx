import { useState, type FormEvent } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { buscarCalibreAwg, CALIBRES_AWG, convertirMm2, EQUIVALENCIAS_NCH_AWG, resistenciaOhmKm, seccionNchMasCercana } from '@electricos/shared';
import { Alert, Button, Card, CardBody, CardHeader, Input, Table, TBody, Td, Th, THead, Tr } from '@/components/ui';
import { cn } from '@/utils/cn';
import { fmt, fmtSeccion, parseNumero } from '../../utils/numeros';

type Resultado = { tipo: 'ok'; texto: string } | { tipo: 'error'; texto: string };

export function ConversorAwg() {
  const [mm2, setMm2] = useState('6');
  const [awg, setAwg] = useState('AWG 10');
  const [resultado, setResultado] = useState<Resultado | null>(null);

  const desdeMm2 = (e: FormEvent) => {
    e.preventDefault();
    const valor = parseNumero(mm2);
    const r = convertirMm2(valor);
    if (!r) return setResultado({ tipo: 'error', texto: 'Ingresa una sección válida en mm².' });
    const res = resistenciaOhmKm(valor);
    setResultado({
      tipo: 'ok',
      texto: `${fmt(valor, 2)} mm² → sección NCh más cercana ${fmtSeccion(r.nch.nch)} mm² ≈ ${r.nch.awg} (${fmt(r.nch.mm2, 2)} mm²) · AWG más cercano: ${r.awg.awg} (${fmt(r.awg.mm2, 2)} mm²) · R Cu 20 °C ${fmt(res.cu20, 3)} Ω/km · R Cu 70 °C ${fmt(res.cu70, 3)} Ω/km`,
    });
  };

  const desdeAwg = (e: FormEvent) => {
    e.preventDefault();
    const c = buscarCalibreAwg(awg);
    if (!c) return setResultado({ tipo: 'error', texto: `No se encontró «${awg}». Usa formatos como AWG 14, 1/0 o 250 MCM.` });
    const res = resistenciaOhmKm(c.mm2);
    setResultado({
      tipo: 'ok',
      texto: `${c.awg} → ${fmt(c.mm2, 2)} mm² · Ø ${fmt(c.d, 2)} mm · sección NCh más cercana ${fmtSeccion(seccionNchMasCercana(c.mm2))} mm² · R Cu 20 °C ${fmt(res.cu20, 3)} Ω/km · R Cu 70 °C ${fmt(res.cu70, 3)} Ω/km`,
    });
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Conversor mm² ↔ AWG / MCM" />
        <CardBody className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <form onSubmit={desdeMm2} className="flex items-end gap-2">
              <Input label="Sección métrica" sufijo="mm²" value={mm2} onChange={(e) => setMm2(e.target.value)} inputMode="decimal" containerClassName="flex-1" />
              <Button type="submit" variant="secondary" icon={ArrowLeftRight}>
                Convertir
              </Button>
            </form>
            <form onSubmit={desdeAwg} className="flex items-end gap-2">
              <Input label="Calibre AWG / MCM" value={awg} onChange={(e) => setAwg(e.target.value)} containerClassName="flex-1" />
              <Button type="submit" variant="secondary" icon={ArrowLeftRight}>
                Convertir
              </Button>
            </form>
          </div>
          {resultado && <Alert tipo={resultado.tipo === 'ok' ? 'info' : 'error'}>{resultado.texto}</Alert>}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Secciones NCh y su equivalente AWG" description="Diferencia de área entre la sección métrica y el calibre AWG más cercano." />
        <CardBody>
          <Table>
            <THead>
              <tr>
                <Th>NCh</Th>
                <Th>AWG / MCM</Th>
                <Th>Área AWG</Th>
                <Th>Dif.</Th>
                <Th>Ø</Th>
                <Th>R Cu 20 °C</Th>
                <Th>R Cu 70 °C</Th>
                <Th>R Al 20 °C</Th>
              </tr>
            </THead>
            <TBody>
              {EQUIVALENCIAS_NCH_AWG.map((r) => {
                const dif = ((r.mm2 - r.nch) / r.nch) * 100;
                const res = resistenciaOhmKm(r.nch);
                return (
                  <Tr key={r.nch}>
                    <Td className="font-medium">{fmtSeccion(r.nch)} mm²</Td>
                    <Td className="whitespace-nowrap font-semibold text-slate-900">{r.awg}</Td>
                    <Td>{fmt(r.mm2, 2)} mm²</Td>
                    <Td className={cn(Math.abs(dif) > 20 ? 'text-red-600' : Math.abs(dif) > 10 ? 'text-amber-600' : 'text-emerald-700')}>
                      {dif >= 0 ? '+' : ''}
                      {fmt(dif, 1)} %
                    </Td>
                    <Td>{fmt(r.d, 2)} mm</Td>
                    <Td>{fmt(res.cu20, 3)} Ω/km</Td>
                    <Td>{fmt(res.cu70, 3)} Ω/km</Td>
                    <Td>{fmt(res.al20, 3)} Ω/km</Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Tabla completa AWG / MCM" />
        <CardBody>
          <Table>
            <THead>
              <tr>
                <Th>AWG / MCM</Th>
                <Th>Área</Th>
                <Th>Ø</Th>
                <Th>R Cu 20 °C</Th>
                <Th>R Cu 70 °C</Th>
                <Th>NCh más cercana</Th>
              </tr>
            </THead>
            <TBody>
              {CALIBRES_AWG.map((c) => {
                const res = resistenciaOhmKm(c.mm2);
                return (
                  <Tr key={c.awg}>
                    <Td className="whitespace-nowrap font-semibold text-slate-900">{c.awg}</Td>
                    <Td>{fmt(c.mm2, 2)} mm²</Td>
                    <Td>{fmt(c.d, 2)} mm</Td>
                    <Td>{fmt(res.cu20, 3)} Ω/km</Td>
                    <Td>{fmt(res.cu70, 3)} Ω/km</Td>
                    <Td>{fmtSeccion(seccionNchMasCercana(c.mm2))} mm²</Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        </CardBody>
      </Card>
    </div>
  );
}
