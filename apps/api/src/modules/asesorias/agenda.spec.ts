import { calcularAgenda, fechaLocal, horarioValido, instanteLocal, resumenDisponibilidad } from './agenda';

const ZONA = 'America/Santiago';

describe('agenda de asesores', () => {
  it('convierte horas locales de Chile a UTC con y sin horario de verano', () => {
    // Enero: UTC-3 · Julio: UTC-4
    expect(instanteLocal(ZONA, 2026, 1, 12, 9, 0).toISOString()).toBe('2026-01-12T12:00:00.000Z');
    expect(instanteLocal(ZONA, 2026, 7, 13, 9, 0).toISOString()).toBe('2026-07-13T13:00:00.000Z');
  });

  it('genera bloques de 60 min solo en los días con horario', () => {
    const ahora = new Date('2026-07-12T15:00:00Z'); // domingo
    const agenda = calcularAgenda([{ diaSemana: 1, inicio: '09:00', fin: '11:30' }], [], ZONA, ahora, 7);
    expect(agenda).toHaveLength(1);
    expect(agenda[0]!.fecha).toBe('2026-07-13');
    expect(agenda[0]!.slots.map((s) => s.inicio)).toEqual(['2026-07-13T13:00:00.000Z', '2026-07-13T14:00:00.000Z']);
    expect(agenda[0]!.slots.every((s) => s.disponible)).toBe(true);
  });

  it('marca como no disponibles los bloques reservados y los muy próximos', () => {
    const ahora = new Date('2026-07-13T12:30:00Z'); // lunes 08:30 en Chile
    const reservado = new Date('2026-07-13T15:00:00Z');
    const [dia] = calcularAgenda([{ diaSemana: 1, inicio: '09:00', fin: '13:00' }], [reservado], ZONA, ahora, 1);
    expect(dia!.slots.map((s) => s.disponible)).toEqual([false, false, false, true]);
  });

  it('omite los días bloqueados (rango inclusivo en fecha local)', () => {
    const ahora = new Date('2026-07-12T15:00:00Z'); // domingo
    const horario = [1, 2, 3].map((diaSemana) => ({ diaSemana, inicio: '09:00', fin: '10:00' }));
    const agenda = calcularAgenda(horario, [], ZONA, ahora, 7, [{ desde: '2026-07-13', hasta: '2026-07-14', motivo: 'Terreno' }]);
    expect(agenda.map((d) => d.fecha)).toEqual(['2026-07-15']);
    // 23:30 del lunes en Chile ya es martes en UTC: cuenta la fecha local
    expect(fechaLocal(ZONA, new Date('2026-07-14T03:30:00Z'))).toBe('2026-07-13');
  });

  it('resume la disponibilidad para el directorio', () => {
    expect(resumenDisponibilidad([]).disponibilidad).toBe('SIN_CUPOS');
    const agenda = calcularAgenda([{ diaSemana: 3, inicio: '09:00', fin: '19:00' }], [], ZONA);
    expect(resumenDisponibilidad(agenda).disponibilidad).toBe('DISPONIBLE');
  });

  it('valida los bloques del horario', () => {
    expect(horarioValido({ diaSemana: 1, inicio: '09:00', fin: '13:00' })).toBe(true);
    expect(horarioValido({ diaSemana: 1, inicio: '13:00', fin: '09:00' })).toBe(false);
    expect(horarioValido({ diaSemana: 1, inicio: '9', fin: '13:00' })).toBe(false);
  });
});
