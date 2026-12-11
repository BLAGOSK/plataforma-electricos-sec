import { describe, expect, it } from 'vitest';
import { calcularCaidaTension, corrienteTramo, resistenciaConductorOhmKm, type DatosCaidaTension, type TramoCaida } from './caidaTension';
import { ErrorCalculo } from './interpolacion';

const tramo = (p: Partial<TramoCaida> = {}): TramoCaida => ({
  nombre: 'TG → TDA',
  tipo: 'alimentador',
  sistema: 'trifasico',
  tension: 380,
  entrada: { tipo: 'corriente', corriente: 20 },
  factorPotencia: 0.9,
  longitud: 50,
  seccion: 6,
  material: 'cu',
  temperaturaConductor: 70,
  paralelos: 1,
  ...p,
});

const datos = (tramos: TramoCaida[]): DatosCaidaTension => ({ tramos, limiteTramo: 3, limiteTotal: 5 });

describe('caída de tensión (RIC N°03 §5.1.3)', () => {
  it('resistencia del cobre a temperatura de servicio', () => {
    expect(resistenciaConductorOhmKm('cu', 6, 20)).toBeCloseTo(2.976, 3);
    expect(resistenciaConductorOhmKm('cu', 6, 70)).toBeCloseTo(3.561, 3);
    expect(resistenciaConductorOhmKm('al', 16, 20)).toBeCloseTo(1.786, 3);
  });

  it('calcula un tramo trifásico con R y X (valor de control)', () => {
    const r = calcularCaidaTension(datos([tramo()]));
    const t = r.tramos[0]!;
    // ΔV = √3 · 20 · 0,05 · (3,561·0,9 + 0,1·0,436) = 5,63 V → 1,48 %
    expect(t.caidaV).toBeCloseTo(5.627, 2);
    expect(t.caidaPct).toBeCloseTo(1.481, 2);
    expect(t.cumpleTramo).toBe(true);
    expect(r.cumpleTodo).toBe(true);
  });

  it('monofásico usa el factor 2 (ida y vuelta)', () => {
    const r = calcularCaidaTension(datos([tramo({ sistema: 'monofasico', tension: 220, tipo: 'circuito', factorPotencia: 1 })]));
    // 2 · 20 · 0,05 · 3,561 = 7,12 V → 3,24 %
    expect(r.tramos[0]!.caidaPct).toBeCloseTo(3.237, 2);
    expect(r.tramos[0]!.limiteTramo).toBeNull();
    expect(r.tramos[0]!.cumpleTramo).toBeNull();
  });

  it('acumula la caída y verifica el 5 % total', () => {
    const r = calcularCaidaTension(
      datos([
        tramo({ longitud: 100, seccion: 4 }),
        tramo({ nombre: 'C1', tipo: 'circuito', sistema: 'monofasico', tension: 220, entrada: { tipo: 'corriente', corriente: 10 }, longitud: 40, seccion: 2.5 }),
      ]),
    );
    expect(r.tramos[1]!.acumuladaPct).toBeCloseTo(r.tramos[0]!.caidaPct + r.tramos[1]!.caidaPct, 9);
    expect(r.caidaTotalPct).toBeGreaterThan(5);
    expect(r.cumpleTotal).toBe(false);
    expect(r.tramos[0]!.cumpleTramo).toBe(false);
    // La sección mínima del alimentador cumple el 3 %
    expect(r.tramos[0]!.seccionMinima).toBe(6);
  });

  it('corriente desde potencia', () => {
    expect(corrienteTramo({ sistema: 'trifasico', tension: 380, factorPotencia: 0.85, entrada: { tipo: 'potencia', potenciaKw: 15 } })).toBeCloseTo(26.81, 2);
    expect(corrienteTramo({ sistema: 'monofasico', tension: 220, factorPotencia: 1, entrada: { tipo: 'potencia', potenciaKw: 2.2 } })).toBeCloseTo(10, 6);
  });

  it('conductores en paralelo reducen la caída a la mitad', () => {
    const uno = calcularCaidaTension(datos([tramo({ seccion: 70 })])).tramos[0]!;
    const dos = calcularCaidaTension(datos([tramo({ seccion: 70, paralelos: 2 })])).tramos[0]!;
    expect(dos.caidaV).toBeCloseTo(uno.caidaV / 2, 9);
  });

  it('valida datos', () => {
    expect(() => calcularCaidaTension(datos([]))).toThrow(ErrorCalculo);
    expect(() => calcularCaidaTension(datos([tramo({ longitud: 0 })]))).toThrow(/longitud/);
    expect(() => calcularCaidaTension(datos([tramo({ factorPotencia: 1.2 })]))).toThrow(/factor de potencia/);
  });
});
