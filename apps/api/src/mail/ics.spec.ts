import { escaparIcs, generarIcs, plegarLinea } from './ics';

describe('generarIcs', () => {
  const base = { uid: 'reu-1@electricos-sec', inicio: new Date('2026-12-15T13:00:00Z'), duracionMin: 60, titulo: 'Asesoría: empalme, TE1' };

  it('genera un evento con fechas UTC, fin según la duración y texto escapado', () => {
    const ics = generarIcs({ ...base, descripcion: 'Línea 1\nLínea 2; fin', ubicacion: 'https://meet.jit.si/ElectricosSEC-1' });
    expect(ics).toContain('BEGIN:VCALENDAR\r\n');
    expect(ics).toContain('DTSTART:20261215T130000Z');
    expect(ics).toContain('DTEND:20261215T140000Z');
    expect(ics).toContain('SUMMARY:Asesoría: empalme\\, TE1');
    expect(ics).toContain('DESCRIPTION:Línea 1\\nLínea 2\; fin');
    expect(ics).toContain('METHOD:PUBLISH');
    expect(ics).toContain('BEGIN:VALARM');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });

  it('marca la cancelación', () => {
    const ics = generarIcs({ ...base, cancelado: true, secuencia: 1 });
    expect(ics).toContain('METHOD:CANCEL');
    expect(ics).toContain('STATUS:CANCELLED');
    expect(ics).toContain('SEQUENCE:1');
    expect(ics).not.toContain('VALARM');
  });

  it('pliega líneas largas a 75 octetos sin cortar caracteres', () => {
    const linea = 'DESCRIPTION:' + 'ñ'.repeat(100);
    const plegada = plegarLinea(linea);
    for (const l of plegada.split('\r\n')) expect(Buffer.byteLength(l)).toBeLessThanOrEqual(75);
    expect(plegada.split('\r\n').map((l, i) => (i ? l.slice(1) : l)).join('')).toBe(linea);
    expect(escaparIcs('a\\b')).toBe('a\\\\b');
  });
});
