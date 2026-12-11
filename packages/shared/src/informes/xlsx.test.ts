import { describe, expect, it } from 'vitest';
import { libroMemorias } from './libro';
import type { EncabezadoInforme, MemoriaCalculo } from './memoria';
import { columnaXlsx, crc32, generarXlsx, nombresHojaUnicos } from './xlsx';

const encabezado: EncabezadoInforme = {
  instalador: { nombre: 'Ana Pérez', rut: '11.111.111-1', licenciaNumero: '123', licenciaClase: 'A', email: 'a@b.cl', telefono: '', empresa: '' },
  proyecto: { nombre: 'Edificio <Norte> & Co', codigo: 'PRY-1', direccion: 'Av. Siempre Viva 123', comuna: 'Santiago', region: 'RM', propietario: '', rutPropietario: '' },
  documento: { numero: 'MC-01', revision: 'A', fecha: '2026-12-11', observaciones: '' },
};

const memoria: MemoriaCalculo = {
  extension: 'caida-tension',
  herramienta: 'Caída de tensión',
  titulo: 'TG → TDA',
  resumen: '2,1 % ≤ 3 %',
  cumple: true,
  normativa: ['RIC N°03 §5.1.3'],
  bloques: [
    { tipo: 'datos', titulo: 'Datos', filas: [{ etiqueta: 'Tensión', valor: 380, unidad: 'V', decimales: 0 }] },
    { tipo: 'tabla', titulo: 'Tramos', columnas: ['Tramo', 'ΔV %'], filas: [['T1', 2.1]] },
    { tipo: 'verificaciones', titulo: 'Verificación', items: [{ criterio: 'ΔV', valor: '2,1 %', exigencia: '≤ 3 %', estado: 'cumple' }] },
  ],
};

describe('xlsx', () => {
  it('crc32 estándar', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('columnas y nombres de hoja', () => {
    expect(columnaXlsx(0)).toBe('A');
    expect(columnaXlsx(27)).toBe('AB');
    expect(nombresHojaUnicos(['TG/TDA', 'TG/TDA', 'x'.repeat(40)])).toEqual(['TG TDA', 'TG TDA (2)', 'x'.repeat(31)]);
  });

  it('genera un ZIP válido con escape XML', () => {
    const bytes = generarXlsx(libroMemorias([memoria], encabezado));
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    const texto = new TextDecoder().decode(bytes);
    expect(texto).toContain('xl/worksheets/sheet2.xml');
    expect(texto).toContain('Edificio &lt;Norte&gt; &amp; Co');
    expect(texto).not.toContain('<Norte>');
    // fin del directorio central
    const fin = bytes.length - 22;
    expect(new DataView(bytes.buffer).getUint32(fin, true)).toBe(0x06054b50);
    expect(new DataView(bytes.buffer).getUint16(fin + 8, true)).toBe(8);
  });
});
