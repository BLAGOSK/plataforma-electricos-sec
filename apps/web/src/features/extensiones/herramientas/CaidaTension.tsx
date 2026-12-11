import { FundamentoTabla } from '../components/FundamentoTabla';
import { PestanasHerramienta } from '../components/PestanasHerramienta';
import { CalculadoraCaida } from './caida/CalculadoraCaida';
import { FORMULAS_CAIDA } from './caida/constantes';

/** Caída de tensión en alimentadores, subalimentadores y circuitos (RIC N°03 §5.1.3). */
export function CaidaTension({ proyectoNombre }: { proyectoNombre?: string }) {
  return (
    <PestanasHerramienta
      extension="caida-tension"
      calculadora={<CalculadoraCaida proyectoNombre={proyectoNombre} />}
      fundamento={<FundamentoTabla descripcion="RIC N°03 «Alimentadores y demanda de una instalación» e IEC 60364-5-52 Anexo G." filas={FORMULAS_CAIDA} />}
    />
  );
}
