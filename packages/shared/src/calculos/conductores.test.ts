import { describe, expect, it } from 'vitest';
import { calcularConductor, proteccionNormalizada, type DatosConductor } from './conductores';
import { ErrorCalculo } from './interpolacion';

/** Valores por defecto de la calculadora v1.0.3. */
const base: DatosConductor = {
  sistema: 'trifasico',
  tension: 380,
  entrada: { tipo: 'potencia', potenciaKw: 15 },
  factorPotencia: 0.85,
  factorDemanda: 1,
  factorServicio: 1,
  material: 'Cu',
  aislacion: 'PVC70',
  metodo: 'B2',
  circuitosAgrupados: 1,
  temperatura: 30,
  longitud: 50,
  caidaMaxima: 5,
};

describe('calcularConductor', () => {
  it('calcula la corriente trifásica I = P / (√3·V·cosφ)', () => {
    const r = calcularConductor(base);
    expect(r.corrienteCarga).toBeCloseTo(26.81, 2);
    expect(r.corrienteDiseno).toBeCloseTo(26.81, 2);
    expect(r.factorTotal).toBe(1);
  });

  it('selecciona 6 mm² por capacidad de corriente (caso por defecto de la v1.0.3)', () => {
    const r = calcularConductor(base);
    expect(r.seccionPorAmpacidad).toBe(6);
    expect(r.seccionRecomendada).toBe(6);
    expect(r.seleccion?.izCorregida).toBe(31);
    expect(r.seleccion?.caidaPct).toBeCloseTo(1.88, 2);
  });

  it('monofásico usa I = P/(V·cosφ) y ΔV = 2·I·Z', () => {
    const r = calcularConductor({ ...base, sistema: 'monofasico', tension: 220, entrada: { tipo: 'potencia', potenciaKw: 3.3 }, factorPotencia: 1, longitud: 30 });
    expect(r.corrienteCarga).toBeCloseTo(15, 6);
    const fila = r.filas.find((f) => f.seccion === 2.5)!;
    // R = 0,02138·30/2,5 = 0,25656 Ω; ΔV = 2·15·0,25656 = 7,697 V → 3,50 %
    expect(fila.caidaV).toBeCloseTo(7.697, 2);
    expect(fila.caidaPct).toBeCloseTo(3.5, 2);
  });

  it('aplica factores de temperatura y agrupamiento interpolados', () => {
    const r = calcularConductor({ ...base, temperatura: 37.5, circuitosAgrupados: 3 });
    expect(r.factorTemperatura).toBeCloseTo((0.94 + 0.87) / 2, 6);
    expect(r.factorAgrupamiento).toBeCloseTo(0.7, 6);
    expect(r.corrienteMinimaTabla).toBeCloseTo(r.corrienteDiseno / (0.905 * 0.7), 6);
  });

  it('usa las tablas de suelo (base 20 °C) en el método D', () => {
    const r = calcularConductor({ ...base, metodo: 'D', temperatura: 20, circuitosAgrupados: 2 });
    expect(r.factorTemperatura).toBe(1);
    expect(r.factorAgrupamiento).toBe(0.75);
  });

  it('aumenta la sección cuando la caída de tensión lo exige', () => {
    const r = calcularConductor({ ...base, longitud: 300, caidaMaxima: 3 });
    expect(r.seccionPorAmpacidad).toBe(6);
    expect(r.seccionPorCaida).toBeGreaterThan(6);
    expect(r.seccionRecomendada).toBe(r.seccionPorCaida);
    expect(r.seleccion!.caidaPct).toBeLessThanOrEqual(3);
  });

  it('verifica la coordinación Ib ≤ In ≤ Iz con la protección normalizada', () => {
    const r = calcularConductor({ ...base, verificarProteccion: true });
    expect(r.proteccionSugerida).toBe(32);
    // 6 mm² (31 A) no alcanza a In = 32 A → 10 mm² (42 A)
    expect(r.seccionPorProteccion).toBe(10);
    expect(r.seccionRecomendada).toBe(10);
  });

  it('verifica el esfuerzo térmico de cortocircuito S ≥ Icc·√t / k', () => {
    const r = calcularConductor({ ...base, cortocircuito: { corrienteKa: 10, tiempoS: 0.5 } });
    expect(r.seccionMinimaCortocircuito).toBeCloseTo((10000 * Math.sqrt(0.5)) / 115, 6);
    expect(r.seccionPorCortocircuito).toBe(70);
    expect(r.seccionRecomendada).toBe(70);
  });

  it('informa cuando ninguna sección cumple', () => {
    const r = calcularConductor({ ...base, entrada: { tipo: 'corriente', corriente: 900 } });
    expect(r.seccionRecomendada).toBeNull();
    expect(r.advertencias.some((a) => a.includes('Ninguna sección'))).toBe(true);
  });

  it('rechaza datos inválidos con mensajes en español', () => {
    expect(() => calcularConductor({ ...base, tension: 0 })).toThrow(ErrorCalculo);
    expect(() => calcularConductor({ ...base, factorPotencia: 1.2 })).toThrow('factor de potencia');
    expect(() => calcularConductor({ ...base, circuitosAgrupados: 0 })).toThrow('circuitos agrupados');
  });
});

describe('proteccionNormalizada', () => {
  it('devuelve la corriente asignada inmediatamente superior', () => {
    expect(proteccionNormalizada(16)).toBe(16);
    expect(proteccionNormalizada(16.1)).toBe(20);
    expect(proteccionNormalizada(5000)).toBeNull();
  });
});
