/**
 * Agenda de los asesores: bloques de 60 minutos a partir del horario semanal, calculados en la
 * zona horaria de la plataforma (ZONA_HORARIA, por defecto America/Santiago) sin depender de la
 * zona del servidor. Funciones puras para poder probarlas.
 */

export interface BloqueHorario {
  /** 0 = domingo … 6 = sábado */
  diaSemana: number;
  /** "HH:mm" */
  inicio: string;
  fin: string;
}

/** Rango de días sin atención, en fechas locales de la plataforma (ambos extremos incluidos). */
export interface BloqueoAgenda {
  desde: string;
  hasta: string;
  motivo?: string;
}

export interface Slot {
  inicio: string;
  disponible: boolean;
}

export interface DiaAgenda {
  /** "YYYY-MM-DD" en la zona horaria de la plataforma */
  fecha: string;
  slots: Slot[];
}

export const DIAS_AGENDA = 21;
export const DURACION_SLOT_MIN = 60;
/** Anticipación mínima para reservar un bloque */
export const ANTICIPACION_MIN = 120;

const formatos = new Map<string, Intl.DateTimeFormat>();

function partes(zona: string, fecha: Date) {
  let f = formatos.get(zona);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zona,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatos.set(zona, f);
  }
  const p = Object.fromEntries(f.formatToParts(fecha).map((x) => [x.type, x.value]));
  return { y: +p.year!, m: +p.month!, d: +p.day!, h: +p.hour!, min: +p.minute!, s: +p.second! };
}

/** Diferencia (min) entre la hora local de `zona` y UTC en ese instante. */
function desfaseMin(zona: string, instante: number): number {
  const p = partes(zona, new Date(instante));
  return (Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s) - Math.floor(instante / 1000) * 1000) / 60_000;
}

/** Instante UTC que corresponde a una fecha y hora locales de `zona`. */
export function instanteLocal(zona: string, y: number, m: number, d: number, h: number, min: number): Date {
  const comoUtc = Date.UTC(y, m - 1, d, h, min);
  let t = comoUtc - desfaseMin(zona, comoUtc) * 60_000;
  const corregido = comoUtc - desfaseMin(zona, t) * 60_000;
  if (corregido !== t) t = corregido;
  return new Date(t);
}

const minutos = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h! * 60 + m!;
};

/** Fecha local "YYYY-MM-DD" de un instante en `zona`. */
export function fechaLocal(zona: string, instante: Date): string {
  const p = partes(zona, instante);
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
}

export const diaBloqueado = (fecha: string, bloqueos: BloqueoAgenda[]) => bloqueos.some((b) => b.desde <= fecha && fecha <= b.hasta);

export function horarioValido(b: BloqueHorario): boolean {
  return /^\d{2}:\d{2}$/.test(b.inicio) && /^\d{2}:\d{2}$/.test(b.fin) && minutos(b.inicio) < minutos(b.fin) && minutos(b.fin) <= 24 * 60;
}

/**
 * Días con atención en los próximos `dias` (desde hoy en la zona) y sus bloques.
 * Un bloque está disponible si empieza con la anticipación mínima y no está reservado.
 * Los días dentro de un bloqueo (vacaciones, terreno) no aparecen.
 */
export function calcularAgenda(
  horario: BloqueHorario[],
  reservados: Date[],
  zona: string,
  ahora = new Date(),
  dias = DIAS_AGENDA,
  bloqueos: BloqueoAgenda[] = [],
): DiaAgenda[] {
  const hoy = partes(zona, ahora);
  const ocupados = new Set(reservados.map((r) => r.getTime()));
  const limite = ahora.getTime() + ANTICIPACION_MIN * 60_000;
  const resultado: DiaAgenda[] = [];
  for (let i = 0; i < dias; i++) {
    // Aritmética de calendario en UTC (sin horas): fecha local de hoy + i días
    const cal = new Date(Date.UTC(hoy.y, hoy.m - 1, hoy.d + i));
    const [y, m, d] = [cal.getUTCFullYear(), cal.getUTCMonth() + 1, cal.getUTCDate()];
    const fecha = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (diaBloqueado(fecha, bloqueos)) continue;
    const bloques = horario.filter((b) => b.diaSemana === cal.getUTCDay()).sort((a, b) => minutos(a.inicio) - minutos(b.inicio));
    if (!bloques.length) continue;
    const slots: Slot[] = [];
    for (const b of bloques) {
      for (let min = minutos(b.inicio); min + DURACION_SLOT_MIN <= minutos(b.fin); min += DURACION_SLOT_MIN) {
        const inicio = instanteLocal(zona, y, m, d, Math.floor(min / 60), min % 60);
        const t = inicio.getTime();
        slots.push({ inicio: inicio.toISOString(), disponible: t > limite && !ocupados.has(t) });
      }
    }
    resultado.push({ fecha, slots });
  }
  return resultado;
}

export type NivelDisponibilidad = 'DISPONIBLE' | 'POCOS_CUPOS' | 'SIN_CUPOS';

/** Resumen para el directorio: cupos libres en las próximas dos semanas. */
export function resumenDisponibilidad(agenda: DiaAgenda[]): { disponibilidad: NivelDisponibilidad; proximoBloque: string | null } {
  const libres = agenda.flatMap((d) => d.slots.filter((s) => s.disponible));
  const hasta = Date.now() + 14 * 86_400_000;
  const enRango = libres.filter((s) => new Date(s.inicio).getTime() <= hasta);
  return {
    disponibilidad: enRango.length === 0 ? 'SIN_CUPOS' : enRango.length < 6 ? 'POCOS_CUPOS' : 'DISPONIBLE',
    proximoBloque: libres[0]?.inicio ?? null,
  };
}
