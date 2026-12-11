import { describe, expect, it } from 'vitest';
import { calcularCortocircuito, factorKappa, type DatosCortocircuito } from './cortocircuito';
import { ErrorCalculo } from './interpolacion';

const base: DatosCortocircuito = {
  tensionNominal: 400,
  fuente: { tipo: 'transformador', potenciaKva: 500, ucc: 4, perdidasCobreW: 6000, tensionSecundaria: 400 },
  tramos: [],
};

describe('cortocircuito (IEC 60909-0)', () => {
  it('bornes de un transformador de 500 kVA, 4 %, red infinita (valor de control)', () => {
    const r = calcularCortocircuito(base);
    // ZT = 0,04·400²/500 000 = 12,8 mΩ; KT = 0,95·1,1/(1+0,6·0,03816) = 1,0216
    expect(r.factorKT).toBeCloseTo(1.0216, 3);
    expect(r.corrienteNominalTrafo).toBeCloseTo(721.7, 1);
    const p0 = r.puntos[0]!;
    expect(p0.ik3Ka).toBeCloseTo(19.43, 1);
    // En bornes de un Dyn, Z(0)T ≈ ZT → I"k1 = I"k3
    expect(p0.ik1MaxKa).toBeCloseTo(p0.ik3Ka, 6);
    expect(p0.ik2Ka).toBeCloseTo((p0.ik3Ka * Math.sqrt(3)) / 2, 9);
    expect(p0.ipKa).toBeGreaterThan(p0.ik3Ka * Math.SQRT2);
  });

  it('la red MT reduce la corriente y el cable la atenúa aguas abajo', () => {
    const conRed = calcularCortocircuito({ ...base, fuente: { ...base.fuente, sccRedMva: 250 } as DatosCortocircuito['fuente'] });
    expect(conRed.puntos[0]!.ik3Ka).toBeLessThan(19.43);
    const r = calcularCortocircuito({ ...base, tramos: [{ nombre: 'TG → TDA', longitud: 50, seccion: 16, material: 'cu', paralelos: 1 }] });
    const p1 = r.puntos[1]!;
    expect(p1.ik3Ka).toBeLessThan(r.puntos[0]!.ik3Ka);
    // Lazo con R de fase + neutro: la monofásica mínima es bastante menor que la trifásica
    expect(p1.ik1MinKa).toBeLessThan(p1.ik3Ka * 0.6);
    // ZL = 50 m · 1,116 Ω/km (16 mm² a 20 °C) = 55,8 mΩ → I"k3 ≈ 3,9 kA
    expect(p1.ik3Ka).toBeCloseTo(3.9, 0);
  });

  it('nivel de cortocircuito del empalme', () => {
    const r = calcularCortocircuito({ tensionNominal: 380, fuente: { tipo: 'empalme', iccKa: 10, relacionXR: 2 }, tramos: [] });
    expect(r.puntos[0]!.ik3Ka).toBeCloseTo(10, 6);
    expect(r.puntos[0]!.ik1MinKa).toBeCloseTo((10 * 0.95) / 1.1, 6);
  });

  it('verifica poder de corte y disparo magnético', () => {
    const r = calcularCortocircuito({
      ...base,
      tramos: [
        { nombre: 'Alimentador', longitud: 20, seccion: 50, material: 'cu', paralelos: 1, proteccion: { corrienteNominal: 125, poderCorteKa: 25, curva: 'C' } },
        { nombre: 'Circuito', longitud: 80, seccion: 2.5, material: 'cu', paralelos: 1, proteccion: { corrienteNominal: 16, poderCorteKa: 6, curva: 'C' } },
      ],
    });
    const [v1, v2] = r.verificaciones;
    expect(v1!.cumplePoderCorte).toBe(true);
    expect(v1!.umbralMagnetico).toBe(1250);
    expect(v2!.cumplePoderCorte).toBe(v2!.ikInstalacionKa <= 6);
    expect(v2!.umbralMagnetico).toBe(160);
    // 80 m de 2,5 mm²: lazo caliente ≈ 1,7 Ω → I"k1 mín ≈ 0,13 kA < 10·In = 160 A
    expect(v2!.ikMinFinal).toBeLessThan(160);
    expect(v2!.cumpleDisparo).toBe(false);
    expect(v1!.cumpleDisparo).toBe(true);
  });

  it('κ entre 1,02 y 2', () => {
    expect(factorKappa(0, 1)).toBeCloseTo(2, 9);
    expect(factorKappa(1, 0.001)).toBeCloseTo(1.02, 6);
  });

  it('valida datos', () => {
    expect(() => calcularCortocircuito({ ...base, tensionNominal: 0 })).toThrow(ErrorCalculo);
    expect(() => calcularCortocircuito({ ...base, fuente: { ...base.fuente, ucc: 40 } as DatosCortocircuito['fuente'] })).toThrow(/ucc/);
  });
});
