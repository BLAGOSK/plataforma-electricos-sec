import { describe, expect, it } from 'vitest';
import {
  calcularConductor,
  etiquetaSeccion,
  factorCantidadRic,
  factorTemperaturaRic,
  proteccionNormalizada,
  seccionesSerie,
  type DatosConductor,
} from './conductores';
import { AMPACIDAD_RIC, SECCIONES_RIC } from './conductoresTablas';
import { ErrorCalculo } from './interpolacion';

const base: DatosConductor = {
  sistema: 'trifasico',
  tension: 380,
  entrada: { tipo: 'potencia', potenciaKw: 15 },
  factorPotencia: 0.85,
  factorDemanda: 1,
  factorServicio: 1,
  aislacion: 'T90_TERMOPLASTICO',
  metodo: 'B1',
  serie: 'mm2',
  conductoresActivos: 3,
  temperatura: 30,
  longitud: 50,
  caidaMaxima: 5,
};

describe('tablas RIC N°04', () => {
  it('transcriben la tabla Nº4.4 (valores de control)', () => {
    expect(SECCIONES_RIC).toHaveLength(34);
    const i = (mm2: number) => SECCIONES_RIC.findIndex((s) => s.mm2 === mm2);
    expect(AMPACIDAD_RIC[70].A1![i(2.5)]).toBe(18);
    expect(AMPACIDAD_RIC[70].E![i(300)]).toBe(497);
    expect(AMPACIDAD_RIC[90].A2![i(16)]).toBe(68);
    expect(AMPACIDAD_RIC[90].B2![i(95)]).toBe(233);
    expect(AMPACIDAD_RIC[90].D1![i(50)]).toBe(159);
    expect(AMPACIDAD_RIC[90].D2![i(240)]).toBe(563);
    expect(AMPACIDAD_RIC[90].F![i(2.5)]).toBeNull();
    expect(AMPACIDAD_RIC[90].F![i(300)]).toBe(736);
  });

  it('ft por tramos de la tabla Nº4.7', () => {
    expect(factorTemperaturaRic('T70', 'B1', 30)).toBe(1);
    expect(factorTemperaturaRic('T70', 'B1', 31)).toBe(0.94);
    expect(factorTemperaturaRic('T90_TERMOESTABLE', 'E', 40)).toBe(0.91);
    expect(factorTemperaturaRic('T90_TERMOESTABLE', 'D1', 20)).toBe(1);
    expect(factorTemperaturaRic('T90_TERMOESTABLE', 'D2', 30)).toBe(0.93);
  });

  it('fn por cantidad de conductores de la tabla Nº4.6', () => {
    expect(factorCantidadRic(3)).toBe(1);
    expect(factorCantidadRic(4)).toBe(0.8);
    expect(factorCantidadRic(6)).toBe(0.8);
    expect(factorCantidadRic(7)).toBe(0.7);
    expect(factorCantidadRic(43)).toBe(0.5);
  });

  it('separa la serie milimétrica de la AWG', () => {
    expect(seccionesSerie('mm2').map((s) => s.mm2).slice(0, 4)).toEqual([1.5, 2.5, 4, 6]);
    expect(seccionesSerie('awg').map((s) => s.awg).slice(0, 3)).toEqual(['14', '12', '10']);
    expect(etiquetaSeccion(2.08, '14')).toBe('AWG 14 (2,08 mm²)');
    expect(etiquetaSeccion(126.7, '250')).toBe('250 kcmil (126,7 mm²)');
  });
});

describe('calcularConductor', () => {
  it('calcula la corriente trifásica I = P / (√3·V·cosφ)', () => {
    const r = calcularConductor(base);
    expect(r.corrienteCarga).toBeCloseTo(26.81, 2);
    expect(r.factorTotal).toBe(1);
  });

  it('selecciona la sección por capacidad de corriente (B1, 90 °C)', () => {
    const r = calcularConductor(base);
    // 2,5 mm² = 24 A < 26,8 A; 4 mm² = 37 A
    expect(r.seccionPorAmpacidad).toBe(4);
    expect(r.seccionRecomendada).toBe(4);
    expect(r.seleccion?.izCorregida).toBe(37);
  });

  it('aplica Ic = It · fn · ft', () => {
    const r = calcularConductor({ ...base, temperatura: 38, conductoresActivos: 7 });
    expect(r.factorTemperatura).toBe(0.91);
    expect(r.factorCantidad).toBe(0.7);
    expect(r.corrienteMinimaTabla).toBeCloseTo(r.corrienteDiseno / (0.91 * 0.7), 9);
    expect(r.seccionPorAmpacidad).toBe(6); // 4 mm²: 37 · 0,637 = 23,6 A < 26,8 A → 6 mm²: 48 · 0,637 = 30,6 A
  });

  it('monofásico usa I = P/(V·cosφ) y ΔV = 2·I·Z', () => {
    const r = calcularConductor({ ...base, aislacion: 'T70', sistema: 'monofasico', tension: 220, entrada: { tipo: 'potencia', potenciaKw: 3.3 }, factorPotencia: 1, longitud: 30, conductoresActivos: 2 });
    expect(r.corrienteCarga).toBeCloseTo(15, 9);
    const fila = r.filas.find((f) => f.seccion === 2.5)!;
    const rho = (1 / 56) * (1 + 0.00393 * 50);
    expect(fila.caidaV).toBeCloseTo(2 * 15 * ((rho * 30) / 2.5), 9);
  });

  it('evalúa la serie AWG', () => {
    const r = calcularConductor({ ...base, serie: 'awg' });
    // AWG 12 (3,31 mm²) = 31 A en B1 90 °C
    expect(r.seccionRecomendada).toBe(3.31);
    expect(r.seleccion?.awg).toBe('12');
  });

  it('no usa secciones sin valor en la tabla (método F, < 4 mm²)', () => {
    const r = calcularConductor({ ...base, metodo: 'F', entrada: { tipo: 'corriente', corriente: 5 } });
    expect(r.filas[0]!.izTabla).toBeNull();
    expect(r.filas[0]!.cumpleAmpacidad).toBe(false);
    expect(r.seccionPorAmpacidad).toBe(4);
  });

  it('aumenta la sección cuando la caída de tensión lo exige', () => {
    const r = calcularConductor({ ...base, longitud: 300, caidaMaxima: 3 });
    expect(r.seccionPorCaida).toBeGreaterThan(r.seccionPorAmpacidad!);
    expect(r.seccionRecomendada).toBe(r.seccionPorCaida);
    expect(r.seleccion!.caidaPct).toBeLessThanOrEqual(3);
  });

  it('verifica la coordinación Ib ≤ In ≤ Iz con la protección normalizada', () => {
    const r = calcularConductor({ ...base, metodo: 'A2', verificarProteccion: true });
    expect(r.proteccionSugerida).toBe(32);
    // A2 90 °C: 4 mm² = 30 A (cumple Ib) pero < In 32 A → 6 mm² (38 A)
    expect(r.seccionPorAmpacidad).toBe(4);
    expect(r.seccionPorProteccion).toBe(6);
    expect(r.seccionRecomendada).toBe(6);
  });

  it('verifica el esfuerzo térmico de cortocircuito con k según la aislación', () => {
    const r = calcularConductor({ ...base, cortocircuito: { corrienteKa: 10, tiempoS: 0.5 } });
    expect(r.seccionMinimaCortocircuito).toBeCloseTo((10000 * Math.sqrt(0.5)) / 100, 9);
    expect(r.seccionPorCortocircuito).toBe(95);
    const xlpe = calcularConductor({ ...base, aislacion: 'T90_TERMOESTABLE', cortocircuito: { corrienteKa: 10, tiempoS: 0.5 } });
    expect(xlpe.seccionPorCortocircuito).toBe(50);
  });

  it('informa cuando ninguna sección cumple', () => {
    const r = calcularConductor({ ...base, entrada: { tipo: 'corriente', corriente: 900 } });
    expect(r.seccionRecomendada).toBeNull();
    expect(r.advertencias.some((a) => a.includes('Ninguna sección'))).toBe(true);
  });

  it('rechaza datos inválidos con mensajes en español', () => {
    expect(() => calcularConductor({ ...base, tension: 0 })).toThrow(ErrorCalculo);
    expect(() => calcularConductor({ ...base, factorPotencia: 1.2 })).toThrow('factor de potencia');
    expect(() => calcularConductor({ ...base, conductoresActivos: 0 })).toThrow('conductores activos');
    expect(() => calcularConductor({ ...base, aislacion: 'T70', metodo: 'D1' })).toThrow('método D1');
    expect(() => calcularConductor({ ...base, temperatura: 65 })).toThrow('60 °C');
  });
});

describe('proteccionNormalizada', () => {
  it('devuelve la corriente asignada inmediatamente superior', () => {
    expect(proteccionNormalizada(16)).toBe(16);
    expect(proteccionNormalizada(16.1)).toBe(20);
    expect(proteccionNormalizada(5000)).toBeNull();
  });
});
