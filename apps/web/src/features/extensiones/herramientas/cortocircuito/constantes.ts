import { ErrorCalculo, PODERES_CORTE_KA, type CurvaDisparo, type DatosCortocircuito, type MaterialConductor } from '@electricos/shared';
import type { Opcion } from '@/types/common';
import type { FilaFundamento } from '../../components/FundamentoTabla';
import { parseNumero } from '../../utils/numeros';
import { OPCIONES_SECCION } from '../caida/constantes';

export interface FormularioTramoCc {
  clave: string;
  nombre: string;
  longitud: string;
  seccion: string;
  /** '' = igual a la fase */
  seccionNeutro: string;
  material: MaterialConductor;
  paralelos: string;
  conProteccion: boolean;
  corrienteNominal: string;
  poderCorte: string;
  curva: CurvaDisparo;
  umbralMagnetico: string;
}

export interface FormularioCortocircuito {
  identificacion: string;
  tensionNominal: string;
  tipoFuente: 'transformador' | 'empalme';
  potenciaKva: string;
  ucc: string;
  perdidasCobre: string;
  tensionSecundaria: string;
  sccRed: string;
  iccEmpalme: string;
  relacionXR: string;
  tramos: FormularioTramoCc[];
}

let contador = 0;

export function tramoCcNuevo(p: Partial<FormularioTramoCc> = {}): FormularioTramoCc {
  return {
    clave: `cc${++contador}`,
    nombre: '',
    longitud: '20',
    seccion: '2.5',
    seccionNeutro: '',
    material: 'cu',
    paralelos: '1',
    conProteccion: true,
    corrienteNominal: '16',
    poderCorte: '6',
    curva: 'C',
    umbralMagnetico: '',
    ...p,
  };
}

export const FORMULARIO_CC_INICIAL: FormularioCortocircuito = {
  identificacion: 'Tablero general y distribución',
  tensionNominal: '380',
  tipoFuente: 'transformador',
  potenciaKva: '300',
  ucc: '4',
  perdidasCobre: '',
  tensionSecundaria: '400',
  sccRed: '250',
  iccEmpalme: '10',
  relacionXR: '2',
  tramos: [
    tramoCcNuevo({ nombre: 'Trafo → TG', longitud: '15', seccion: '120', corrienteNominal: '400', poderCorte: '36', curva: 'regulable', umbralMagnetico: '4000' }),
    tramoCcNuevo({ nombre: 'TG → TDF-1', longitud: '40', seccion: '25', corrienteNominal: '80', poderCorte: '25', curva: 'C' }),
    tramoCcNuevo({ nombre: 'TDF-1 → C-3', longitud: '30', seccion: '2.5', corrienteNominal: '16', poderCorte: '6', curva: 'C' }),
  ],
};

export const OPCIONES_CURVA: Opcion[] = [
  { value: 'B', label: 'Curva B (5·In)' },
  { value: 'C', label: 'Curva C (10·In)' },
  { value: 'D', label: 'Curva D (20·In)' },
  { value: 'regulable', label: 'Regulable (Im)' },
  { value: 'ninguna', label: 'Fusible' },
];

export const OPCIONES_PODER_CORTE: Opcion[] = PODERES_CORTE_KA.map((k) => ({ value: String(k), label: `${k.toLocaleString('es-CL')} kA` }));

export const OPCIONES_NEUTRO: Opcion[] = [{ value: '', label: 'Igual a la fase' }, ...OPCIONES_SECCION];

function numero(texto: string, campo: string): number {
  const n = parseNumero(texto);
  if (!Number.isFinite(n)) throw new ErrorCalculo(`Ingresa ${campo}.`);
  return n;
}
const opcional = (t: string) => (t.trim() === '' ? undefined : parseNumero(t));

export function aDatosCortocircuito(f: FormularioCortocircuito): DatosCortocircuito {
  return {
    tensionNominal: numero(f.tensionNominal, 'la tensión nominal'),
    fuente:
      f.tipoFuente === 'transformador'
        ? {
            tipo: 'transformador',
            potenciaKva: numero(f.potenciaKva, 'la potencia del transformador'),
            ucc: numero(f.ucc, 'la tensión de cortocircuito'),
            perdidasCobreW: opcional(f.perdidasCobre),
            tensionSecundaria: numero(f.tensionSecundaria, 'la tensión secundaria'),
            sccRedMva: opcional(f.sccRed),
          }
        : { tipo: 'empalme', iccKa: numero(f.iccEmpalme, 'la corriente de cortocircuito del empalme'), relacionXR: numero(f.relacionXR, 'la relación X/R') },
    tramos: f.tramos.map((t, i) => ({
      nombre: t.nombre.trim() || `Tramo ${i + 1}`,
      longitud: numero(t.longitud, `la longitud del tramo ${i + 1}`),
      seccion: numero(t.seccion, `la sección del tramo ${i + 1}`),
      seccionNeutro: opcional(t.seccionNeutro),
      material: t.material,
      paralelos: numero(t.paralelos, `los conductores en paralelo del tramo ${i + 1}`),
      proteccion: t.conProteccion
        ? {
            corrienteNominal: numero(t.corrienteNominal, `la corriente nominal de la protección del tramo ${i + 1}`),
            poderCorteKa: numero(t.poderCorte, `el poder de corte del tramo ${i + 1}`),
            curva: t.curva,
            umbralMagnetico: t.curva === 'regulable' ? numero(t.umbralMagnetico, `el umbral magnético Im del tramo ${i + 1}`) : undefined,
          }
        : undefined,
    })),
  };
}

export const FORMULAS_CC: FilaFundamento[] = [
  { concepto: 'Cortocircuito trifásico', expresion: 'I"k3 = c·Un / (√3·|Zk|)', referencia: 'IEC 60909-0 §7.1', notas: 'c máx. = 1,10 (BT con tolerancia +10 %), c mín. = 0,95. Zk: suma de impedancias desde la fuente hasta el punto de falla.' },
  { concepto: 'Bifásico', expresion: 'I"k2 = (√3/2)·I"k3', referencia: 'IEC 60909-0 §7.2', notas: 'Con Z(2) = Z(1), condición habitual lejos de generadores.' },
  { concepto: 'Monofásico (fase-neutro)', expresion: 'I"k1 = √3·c·Un / |2Z(1) + Z(0)|', referencia: 'IEC 60909-0 §7.4', notas: 'Transformador Dyn: Z(0)T ≈ ZT; la red MT no aporta secuencia cero. Cable: Z(0) ≈ RL + 3RN + j3XL (retorno por neutro).' },
  { concepto: 'Corriente de cresta', expresion: 'ip = κ·√2·I"k3\nκ = 1,02 + 0,98·e^(−3R/X)', referencia: 'IEC 60909-0 §8.1', notas: 'Esfuerzo electrodinámico en barras y poder de cierre (Icm) de los interruptores.' },
  { concepto: 'Red aguas arriba', expresion: 'ZQ = c·Un² / S"kQ\nXQ = 0,995·ZQ · RQ = 0,1·XQ', referencia: 'IEC 60909-0 §6.2', notas: 'S"kQ: potencia de cortocircuito de la red MT informada por la distribuidora. Sin dato: red infinita (conservador).' },
  { concepto: 'Transformador', expresion: 'ZT = ukr·UrT² / (100·SrT)\nRT = PkrT·UrT² / SrT²\nKT = 0,95·cmax / (1 + 0,6·xT)', referencia: 'IEC 60909-0 §6.3', notas: 'PkrT: pérdidas en el cobre a plena carga (placa/protocolo). Sin dato se usa un valor típico.' },
  { concepto: 'Cables', expresion: 'R20 = ρ20·L / S (máx.)\nRθ ≈ 1,5·R20 (mín.)\nX ≈ 0,08–0,10 Ω/km', referencia: 'IEC 60909-0 §6.4 / UTE C 15-105', notas: 'La corriente mínima considera el conductor a la temperatura de fin de cortocircuito.' },
  { concepto: 'Poder de corte', expresion: 'Icu ≥ I"k máx. en el punto de instalación', referencia: 'RIC N°02 / IEC 60947-2 / IEC 60898-1', notas: 'Cada protección debe poder interrumpir la máxima corriente de falla en sus bornes.' },
  { concepto: 'Disparo magnético', expresion: 'I"k1 mín. (final del tramo) ≥ Im\nB: 5·In · C: 10·In · D: 20·In', referencia: 'IEC 60898-1 / RIC N°05', notas: 'Asegura la desconexión instantánea ante una falla al final de la línea protegida.' },
];
