/** Evento de calendario iCalendar (RFC 5545) para adjuntar a los correos de reuniones. */
export interface EventoCalendario {
  uid: string;
  inicio: Date;
  duracionMin: number;
  titulo: string;
  descripcion?: string;
  ubicacion?: string;
  url?: string;
  /** Sube con cada cambio del evento para que el calendario reemplace la versión anterior. */
  secuencia?: number;
  cancelado?: boolean;
  organizador?: { nombre: string; email: string };
}

const fechaUtc = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/** Escapa texto según RFC 5545 (barra invertida, punto y coma, coma y saltos de línea). */
export function escaparIcs(v: string): string {
  return v.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Pliega las líneas a 75 octetos (UTF-8) sin cortar caracteres multibyte. */
export function plegarLinea(linea: string): string {
  const partes: string[] = [];
  let actual = '';
  let bytes = 0;
  for (const c of linea) {
    const n = Buffer.byteLength(c);
    const limite = partes.length === 0 ? 75 : 74; // las continuaciones empiezan con un espacio
    if (bytes + n > limite) {
      partes.push(actual);
      actual = '';
      bytes = 0;
    }
    actual += c;
    bytes += n;
  }
  partes.push(actual);
  return partes.join('\r\n ');
}

export function generarIcs(e: EventoCalendario): string {
  const fin = new Date(e.inicio.getTime() + e.duracionMin * 60_000);
  const lineas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Plataforma Electricos SEC//Asesorias//ES',
    'CALSCALE:GREGORIAN',
    `METHOD:${e.cancelado ? 'CANCEL' : 'PUBLISH'}`,
    'BEGIN:VEVENT',
    `UID:${e.uid}`,
    `DTSTAMP:${fechaUtc(new Date())}`,
    `DTSTART:${fechaUtc(e.inicio)}`,
    `DTEND:${fechaUtc(fin)}`,
    `SEQUENCE:${e.secuencia ?? 0}`,
    `STATUS:${e.cancelado ? 'CANCELLED' : 'CONFIRMED'}`,
    `SUMMARY:${escaparIcs(e.titulo)}`,
    ...(e.descripcion ? [`DESCRIPTION:${escaparIcs(e.descripcion)}`] : []),
    ...(e.ubicacion ? [`LOCATION:${escaparIcs(e.ubicacion)}`] : []),
    ...(e.url ? [`URL:${e.url}`] : []),
    ...(e.organizador ? [`ORGANIZER;CN=${escaparIcs(e.organizador.nombre)}:mailto:${e.organizador.email}`] : []),
    ...(e.cancelado
      ? []
      : ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Recordatorio de asesoría', 'TRIGGER:-PT30M', 'END:VALARM']),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lineas.map(plegarLinea).join('\r\n') + '\r\n';
}
