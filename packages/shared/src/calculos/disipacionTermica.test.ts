import { describe, expect, it } from 'vitest';
import {
  calcularDisipacionTablero,
  casoIec,
  dtEnAltura,
  factorAltitud,
  perdidaEquipo,
  potenciaMaximaCaso,
  type DatosTablero,
} from './disipacionTermica';

const base: DatosTablero = {
  alto: 2000,
  ancho: 800,
  profundidad: 600,
  montaje: 2,
  tabiques: 0,
  material: 'acero',
  temperaturaAmbiente: 35,
  temperaturaMaxima: 55,
  alturaVerificacion: 1,
  altitud: 0,
  gananciaSolar: 0,
  ventilacion: { tipo: 'ninguna' },
  perdidas: { modo: 'total', total: 300 },
};

describe('IEC TR 60890 — núcleo del método', () => {
  it('reproduce el Ejemplo 1 del Anexo A (Ae = 6,64 m², P = 300 W, n = 0)', () => {
    const cs = casoIec({ ae: 6.64, f: 5.8, g: 1, curva: 1, tabiques: 0 }, 300);
    expect(cs.k).toBeCloseTo(0.1336, 3);
    expect(cs.d).toBe(1);
    expect(cs.x).toBe(0.804);
    // Δt0,5 ≈ 13,2 K y Δt1,0 = c·Δt0,5 ≈ 19,1 K (c ≈ 1,44)
    expect(cs.dt05).toBeGreaterThan(13);
    expect(cs.dt05).toBeLessThan(13.4);
    expect(cs.c).toBeCloseTo(1.44, 2);
    expect(cs.dt10).toBeGreaterThan(18.8);
    expect(cs.dt10).toBeLessThan(19.4);
  });

  it('en envolventes pequeñas Δt0,75 = Δt1,0 (Fig. 2)', () => {
    const cs = casoIec({ ae: 0.5, f: 3, g: 1.2, curva: 1, tabiques: 0 }, 50);
    expect(cs.pequeno).toBe(true);
    expect(cs.dt075).toBe(cs.dt10);
  });

  it('la potencia máxima produce exactamente el calentamiento admisible', () => {
    for (const altura of [0.5, 0.75, 1] as const) {
      const cs = casoIec({ ae: 4, f: 4, g: 2, curva: 3, tabiques: 1 }, 100);
      const pmax = potenciaMaximaCaso(cs, altura, 20);
      const conPmax = casoIec({ ae: 4, f: 4, g: 2, curva: 3, tabiques: 1 }, pmax);
      expect(dtEnAltura(conPmax, altura)).toBeCloseTo(20, 6);
    }
  });

  it('las aberturas reducen el calentamiento', () => {
    const geo = { ae: 5, f: 4, g: 2, curva: 3 as const, tabiques: 0 };
    expect(casoIec(geo, 600, 300).dt10).toBeLessThan(casoIec(geo, 600).dt10);
  });
});

describe('pérdidas', () => {
  it('P = n·Pn·(Ib/In)² (Anexo G.2)', () => {
    expect(perdidaEquipo({ descripcion: 'MCCB', cantidad: 1, potenciaNominal: 25, corrienteNominal: 63, corrienteOperacion: 40 })).toBeCloseTo(25 * (40 / 63) ** 2, 9);
    expect(perdidaEquipo({ descripcion: 'x', cantidad: 2, potenciaNominal: 10, corrienteNominal: 0, corrienteOperacion: 1 })).toBe(0);
  });
});

describe('calcularDisipacionTablero', () => {
  it('calcula la superficie efectiva con los factores b de la Tabla 3 (montaje 2)', () => {
    const r = calcularDisipacionTablero(base);
    // techo 0,48·1,4 + frente 1,6·0,9 + fondo 1,6·0,5 + laterales 2·1,2·0,9
    expect(r.ae).toBeCloseTo(0.672 + 1.44 + 0.8 + 2.16, 9);
    expect(r.f).toBeCloseTo(Math.pow(2, 1.35) / 0.48, 9);
    expect(r.principal.descripcion).toContain('sin aberturas');
  });

  it('tablero hermético que cumple informa el margen disponible', () => {
    const r = calcularDisipacionTablero({ ...base, perdidas: { modo: 'total', total: 250 } });
    expect(r.cumple).toBe(true);
    expect(r.margen).toBeCloseTo(r.potenciaMaxima - 250, 9);
    expect(r.margen).toBeGreaterThan(0);
    expect(r.recomendaciones).toBeNull();
    expect(r.ventilacion).toEqual({ tipo: 'hermetico', cumple: true });
  });

  it('tablero hermético que no cumple entrega alternativas', () => {
    const r = calcularDisipacionTablero({ ...base, perdidas: { modo: 'total', total: 1500 } });
    expect(r.cumple).toBe(false);
    expect(r.recomendaciones).not.toBeNull();
    expect(r.recomendaciones!.caudalForzadoM3h).toBeGreaterThan(0);
    expect(r.recomendaciones!.climatizacionW).toBeGreaterThan(0);
  });

  it('dimensiona la ventilación natural mínima', () => {
    const r = calcularDisipacionTablero({ ...base, perdidas: { modo: 'total', total: 700 }, ventilacion: { tipo: 'natural', condicion: 'dimensionar' } });
    expect(r.ventilacion.tipo).toBe('natural_dimensionada');
    if (r.ventilacion.tipo === 'natural_dimensionada') {
      expect(r.ventilacion.salidaMinimaCm2).toBe(Math.ceil(r.ventilacion.entradaMinimaCm2 * 1.1));
      expect(r.ventilacion.temperaturaResultante).toBeLessThanOrEqual(55);
    }
    expect(r.cumple).toBe(true);
  });

  it('verifica un ventilador existente con el balance del Anexo K', () => {
    const datos: DatosTablero = { ...base, perdidas: { modo: 'total', total: 1500 }, ventilacion: { tipo: 'forzada', condicion: 'existente', caudalM3h: 50 } };
    const r = calcularDisipacionTablero(datos);
    if (r.ventilacion.tipo !== 'forzada_existente') throw new Error('tipo inesperado');
    const conMinimo = calcularDisipacionTablero({ ...datos, ventilacion: { tipo: 'forzada', condicion: 'existente', caudalM3h: r.ventilacion.caudalMinimoM3h! } });
    if (conMinimo.ventilacion.tipo !== 'forzada_existente') throw new Error('tipo inesperado');
    // Con el caudal mínimo calculado se llega justo a la T° admisible
    expect(conMinimo.ventilacion.temperaturaAire).toBeCloseTo(55, 6);
  });

  it('suma pérdidas por equipo, conductores, otras y ganancia solar', () => {
    const r = calcularDisipacionTablero({
      ...base,
      gananciaSolar: 50,
      perdidas: {
        modo: 'detalle',
        porcentajeConductores: 30,
        otras: 10,
        equipos: [{ descripcion: 'VDF', cantidad: 1, potenciaNominal: 200, corrienteNominal: 1, corrienteOperacion: 1 }],
      },
    });
    expect(r.perdidas).toEqual({ equipos: 200, conductores: 60, otras: 10, solar: 50, total: 320 });
    expect(r.advertencias.some((a) => a.includes('radiación solar'))).toBe(true);
  });

  it('el factor del Anexo K aumenta con la altitud', () => {
    expect(factorAltitud(0)).toBeCloseTo(3.1, 9);
    expect(factorAltitud(2500)).toBeGreaterThan(4);
  });

  it('rechaza dimensiones inválidas', () => {
    expect(() => calcularDisipacionTablero({ ...base, alto: 0 })).toThrow('alto');
  });
});
