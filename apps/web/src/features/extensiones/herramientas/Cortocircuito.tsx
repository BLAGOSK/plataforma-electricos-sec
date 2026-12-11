import { FundamentoTabla } from '../components/FundamentoTabla';
import { PestanasHerramienta } from '../components/PestanasHerramienta';
import { CalculadoraCortocircuito } from './cortocircuito/CalculadoraCortocircuito';
import { FORMULAS_CC } from './cortocircuito/constantes';

/** Corrientes de cortocircuito y verificación de protecciones (IEC 60909-0). */
export function Cortocircuito({ proyectoNombre }: { proyectoNombre?: string }) {
  return (
    <PestanasHerramienta
      extension="cortocircuito"
      calculadora={<CalculadoraCortocircuito proyectoNombre={proyectoNombre} />}
      fundamento={<FundamentoTabla descripcion="IEC 60909-0:2016 (método de las impedancias) y verificación de protecciones según RIC N°02 y N°05." filas={FORMULAS_CC} />}
    />
  );
}
