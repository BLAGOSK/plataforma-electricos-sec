import { describe, expect, it } from 'vitest';
import { buscarCalibreAwg, convertirMm2, seccionNchMasCercana } from './awg';

describe('equivalencias mm² ↔ AWG', () => {
  it('convierte una sección métrica a su equivalente más cercano', () => {
    const r = convertirMm2(2.5)!;
    expect(r.nch.awg).toBe('AWG 14');
    expect(r.awg.awg).toBe('AWG 14');
    expect(convertirMm2(-1)).toBeNull();
  });

  it('reconoce distintos formatos de calibre', () => {
    expect(buscarCalibreAwg('awg 1/0')?.mm2).toBe(53.48);
    expect(buscarCalibreAwg('1/0')?.mm2).toBe(53.48);
    expect(buscarCalibreAwg('250 kcmil')?.mm2).toBe(126.7);
    expect(buscarCalibreAwg('250MCM')?.mm2).toBe(126.7);
    expect(buscarCalibreAwg('xyz')).toBeNull();
  });

  it('busca la sección NCh más cercana', () => {
    expect(seccionNchMasCercana(13.3)).toBe(16);
    expect(seccionNchMasCercana(126.7)).toBe(120);
  });
});
