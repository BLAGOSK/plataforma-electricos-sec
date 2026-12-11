/** Correo listo para enviar: asunto, HTML y versión en texto plano. */
export interface Correo {
  asunto: string;
  html: string;
  texto: string;
  adjuntos?: AdjuntoCorreo[];
}

export interface AdjuntoCorreo {
  nombre: string;
  contenido: string;
  tipo: string;
}

const PLATAFORMA = 'Plataforma Eléctricos SEC';

export function escaparHtml(v: string): string {
  return v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

interface Contenido {
  asunto: string;
  saludo: string;
  parrafos: string[];
  /** Pares etiqueta/valor en una tabla (fecha, modalidad, lugar…). */
  detalle?: [string, string][];
  boton?: { texto: string; url: string };
  pie?: string;
}

/** Plantilla común: encabezado, párrafos, botón opcional y pie. Todo el texto variable se escapa. */
export function plantilla({ asunto, saludo, parrafos, detalle, boton, pie }: Contenido): Correo {
  const p = (t: string) => `<p style="margin:0 0 16px;line-height:1.5">${escaparHtml(t)}</p>`;
  const html = `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><title>${escaparHtml(asunto)}</title></head>
<body style="margin:0;background:#f1f5f9;font-family:Inter,Arial,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden">
<tr><td style="background:#1e3a8a;padding:16px 24px;color:#ffffff;font-weight:600">⚡ ${PLATAFORMA}</td></tr>
<tr><td style="padding:24px">
${p(saludo)}
${parrafos.map(p).join('\n')}
${
  detalle?.length
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px;font-size:14px;border-collapse:collapse">${detalle
        .map(([k, v]) => `<tr><td style="padding:4px 16px 4px 0;color:#64748b;vertical-align:top">${escaparHtml(k)}</td><td style="padding:4px 0;font-weight:600">${escaparHtml(v)}</td></tr>`)
        .join('')}</table>`
    : ''
}
${
  boton
    ? `<p style="margin:24px 0"><a href="${escaparHtml(boton.url)}" style="background:#f59e0b;color:#0f172a;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:8px;display:inline-block">${escaparHtml(boton.texto)}</a></p>
<p style="margin:0 0 16px;font-size:13px;color:#475569;line-height:1.5">Si el botón no funciona, copia este enlace en tu navegador:<br><span style="word-break:break-all">${escaparHtml(boton.url)}</span></p>`
    : ''
}
${pie ? `<p style="margin:16px 0 0;font-size:13px;color:#475569;line-height:1.5">${escaparHtml(pie)}</p>` : ''}
</td></tr>
<tr><td style="padding:12px 24px;background:#f8fafc;font-size:12px;color:#64748b">Este es un correo automático de ${PLATAFORMA}. No respondas a este mensaje.</td></tr>
</table></td></tr></table></body></html>`;
  const texto = [saludo, '', ...parrafos.flatMap((t) => [t, '']), ...(detalle?.length ? [...detalle.map(([k, v]) => `${k}: ${v}`), ''] : []), ...(boton ? [`${boton.texto}: ${boton.url}`, ''] : []), ...(pie ? [pie, ''] : []), `— ${PLATAFORMA}`].join('\n');
  return { asunto, html, texto };
}

const nombrePila = (nombre: string) => nombre.trim().split(/\s+/)[0] || nombre;

export function correoVerificacion(nombre: string, url: string, horas: number): Correo {
  return plantilla({
    asunto: 'Confirma tu correo',
    saludo: `Hola ${nombrePila(nombre)}:`,
    parrafos: ['Confirma que este es tu correo para recibir avisos de tus proyectos, asesorías y la recuperación de tu cuenta.'],
    boton: { texto: 'Confirmar mi correo', url },
    pie: `El enlace vence en ${horas} horas. Si no creaste una cuenta en la plataforma, ignora este mensaje.`,
  });
}

export function correoRecuperacion(nombre: string, url: string, minutos: number): Correo {
  return plantilla({
    asunto: 'Restablece tu contraseña',
    saludo: `Hola ${nombrePila(nombre)}:`,
    parrafos: ['Recibimos una solicitud para restablecer la contraseña de tu cuenta.'],
    boton: { texto: 'Crear una contraseña nueva', url },
    pie: `El enlace vence en ${minutos} minutos y solo se puede usar una vez. Si no lo pediste, ignora este correo: tu contraseña no cambia.`,
  });
}

export function correoPasswordCambiada(nombre: string): Correo {
  return plantilla({
    asunto: 'Tu contraseña fue cambiada',
    saludo: `Hola ${nombrePila(nombre)}:`,
    parrafos: [
      'La contraseña de tu cuenta se cambió y se cerraron las sesiones abiertas en otros equipos.',
      'Si no fuiste tú, restablece tu contraseña de inmediato desde "¿Olvidaste tu contraseña?" y avisa al administrador.',
    ],
  });
}

/** Correo de una notificación de la plataforma, con botón al enlace. */
export function correoAviso(nombre: string, titulo: string, mensaje: string, url: string | null, detalle?: [string, string][]): Correo {
  return plantilla({
    asunto: titulo,
    saludo: `Hola ${nombrePila(nombre)}:`,
    parrafos: [mensaje],
    detalle,
    boton: url ? { texto: 'Ver en la plataforma', url } : undefined,
    pie: 'Puedes elegir qué avisos recibir por correo en Configuración → Notificaciones.',
  });
}

/** Invitación a una empresa para alguien que aún no tiene cuenta. */
export function correoInvitacionSinCuenta(empresa: string, invitadoPor: string, url: string, dias: number): Correo {
  return plantilla({
    asunto: `Te invitaron a unirte a ${empresa}`,
    saludo: 'Hola:',
    parrafos: [
      `${invitadoPor} te invitó a unirte a «${empresa}» en la Plataforma Eléctricos SEC, donde el equipo comparte proyectos y cálculos.`,
      'Crea tu cuenta con este mismo correo y encontrarás la invitación en la sección Empresas cuando tu cuenta sea aprobada.',
    ],
    boton: { texto: 'Crear mi cuenta', url },
    pie: `La invitación vence en ${dias} días. Si no esperabas este correo, ignóralo.`,
  });
}
