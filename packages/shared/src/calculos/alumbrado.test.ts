import { describe, expect, it } from 'vitest';
import { calcularAlumbrado, distribuirLuminarias, exponenteCoseno, factorUtilizacionTabla, indiceLocal, puntosMalla, type DatosAlumbrado } from './alumbrado';
import { ErrorCalculo } from './interpolacion';

const base: DatosAlumbrado = {
  largo: 12,
  ancho: 8,
  altura: 2.8,
  planoTrabajo: 0.85,
  suspension: 0,
  reflectancias: { techo: 0.7, paredes: 0.5, suelo: 0.2 },
  iluminanciaObjetivo: 500,
  uniformidadMinima: 0.6,
  luminaria: { nombre: 'Panel LED 60×60', flujo: 4000, potencia: 36, apertura: 110 },
  factorMantenimiento: 0.8,
  circuito: { tension: 220, proteccion: 10 },
};

describe('alumbrado interior (método de los lúmenes)', () => {
  it('índice del local y factor de utilización', () => {
    expect(indiceLocal(12, 8, 1.95)).toBeCloseTo(2.462, 3);
    expect(factorUtilizacionTabla('extensiva', 2.5, { techo: 0.7, paredes: 0.5, suelo: 0.2 })).toBeCloseTo(0.73, 9);
    expect(factorUtilizacionTabla('extensiva', 10, { techo: 0.7, paredes: 0.5, suelo: 0.2 })).toBeCloseTo(0.81, 9);
  });

  it('cantidad de luminarias y Em ≥ objetivo', () => {
    const r = calcularAlumbrado(base);
    // N = 500·96 / (4000·CU·0,8)
    expect(r.cantidadTeorica).toBeCloseTo((500 * 96) / (4000 * r.factorUtilizacion * 0.8), 9);
    expect(r.cantidad).toBeGreaterThanOrEqual(Math.ceil(r.cantidadTeorica));
    expect(r.cantidad).toBe(r.filas * r.columnas);
    expect(r.em).toBeGreaterThanOrEqual(500);
    expect(r.uniformidad).toBeGreaterThan(0);
    expect(r.uniformidad).toBeLessThanOrEqual(1);
    expect(r.potenciaTotal).toBe(r.cantidad * 36);
    expect(r.veei).toBeCloseTo((r.potenciaTotal * 100) / (96 * r.em), 9);
    // 0,9·220·10 / 36 = 55 luminarias por circuito
    expect(r.luminariasPorCircuito).toBe(55);
    expect(r.circuitos).toBe(1);
  });

  it('respeta una distribución forzada y el factor de utilización del fabricante', () => {
    const r = calcularAlumbrado({ ...base, distribucion: { filas: 2, columnas: 3 }, factorUtilizacion: 0.6 });
    expect(r.cantidad).toBe(6);
    expect(r.factorUtilizacionTabla).toBe(false);
    expect(r.emLumenes).toBeCloseTo((6 * 4000 * 0.6 * 0.8) / 96, 9);
    expect(r.cumpleIluminancia).toBe(false);
  });

  it('auxiliares', () => {
    expect(exponenteCoseno(120)).toBeCloseTo(1, 9);
    expect(puntosMalla(1)).toBe(5);
    expect(distribuirLuminarias(12, 12, 8)).toEqual({ filas: 3, columnas: 4 });
  });

  it('valida datos', () => {
    expect(() => calcularAlumbrado({ ...base, planoTrabajo: 2.7 })).toThrow(ErrorCalculo);
    expect(() => calcularAlumbrado({ ...base, factorMantenimiento: 1.5 })).toThrow(/mantenimiento/);
  });
});
