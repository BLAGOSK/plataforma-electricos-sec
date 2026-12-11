import type { ReunionDetalle } from '@/services/asesoriasService';
import type { ConversacionResumen } from '@/types/asesoria';
import type { ProyectoResumen } from '@/types/proyecto';

export type PrioridadPendiente = 'alta' | 'media' | 'baja';
export type TipoPendiente = 'validar_cuentas' | 'solicitudes_extension' | 'responder_solicitud' | 'reunion_proxima' | 'mensajes' | 'declarar' | 'documentos_faltantes' | 'calificar';

export interface Pendiente {
  id: string;
  tipo: TipoPendiente;
  prioridad: PrioridadPendiente;
  titulo: string;
  detalle: string;
  to: string;
}

export interface DatosPendientes {
  usuarioId: string;
  ahora: Date;
  proyectos: ProyectoResumen[];
  reuniones: ReunionDetalle[];
  conversaciones: ConversacionResumen[];
  /** Solo administradores */
  admin?: { cuentasPendientes: number; solicitudesExtension: number };
}

const HORAS_REUNION_PROXIMA = 48;
const ORDEN: Record<PrioridadPendiente, number> = { alta: 0, media: 1, baja: 2 };
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/**
 * Lo que la persona tiene por hacer, de lo más urgente a lo menos: cuentas por validar (admin),
 * solicitudes de asesoría por responder (asesor), reuniones en las próximas 48 h, mensajes sin leer,
 * proyectos listos para declarar o con documentos obligatorios faltantes y asesorías por calificar.
 */
export function calcularPendientes(d: DatosPendientes): Pendiente[] {
  const lista: Pendiente[] = [];
  const ahora = d.ahora.getTime();

  if (d.admin?.cuentasPendientes) {
    lista.push({
      id: 'admin-cuentas',
      tipo: 'validar_cuentas',
      prioridad: 'alta',
      titulo: `${plural(d.admin.cuentasPendientes, 'cuenta', 'cuentas')} por validar`,
      detalle: 'Revisa el certificado SEC y aprueba o rechaza el registro',
      to: '/admin/usuarios?estado=pendiente',
    });
  }
  if (d.admin?.solicitudesExtension) {
    lista.push({
      id: 'admin-extensiones',
      tipo: 'solicitudes_extension',
      prioridad: 'media',
      titulo: `${plural(d.admin.solicitudesExtension, 'solicitud', 'solicitudes')} de extensiones`,
      detalle: 'Usuarios que pidieron activar herramientas de cálculo',
      to: '/admin/solicitudes-extensiones',
    });
  }

  for (const c of d.conversaciones) {
    if (c.comoAsesor && c.solicitud?.estado === 'enviada') {
      lista.push({
        id: `sol-${c.id}`,
        tipo: 'responder_solicitud',
        prioridad: 'alta',
        titulo: `Responder solicitud de ${c.usuarioNombre ?? 'un usuario'}`,
        detalle: c.asunto,
        to: `/asesorias/chat/${c.id}`,
      });
    } else if (c.noLeidos > 0) {
      lista.push({
        id: `msg-${c.id}`,
        tipo: 'mensajes',
        prioridad: 'media',
        titulo: `${plural(c.noLeidos, 'mensaje', 'mensajes')} de ${(c.comoAsesor ? c.usuarioNombre : c.asesorNombre) ?? 'tu asesor'}`,
        detalle: c.asunto,
        to: `/asesorias/chat/${c.id}`,
      });
    }
  }

  for (const r of d.reuniones) {
    const inicio = new Date(r.fechaInicio).getTime();
    if (r.estado === 'agendada' && inicio + r.duracionMin * 60_000 >= ahora && inicio - ahora <= HORAS_REUNION_PROXIMA * 3_600_000) {
      lista.push({
        id: `reu-${r.id}`,
        tipo: 'reunion_proxima',
        prioridad: 'alta',
        titulo: `Reunión: ${r.tema}`,
        detalle: `${(r.comoAsesor ? r.usuarioNombre : r.asesorNombre) ?? ''} · ${r.modalidad === 'videollamada' ? 'videollamada' : 'presencial'}`,
        to: r.modalidad === 'videollamada' ? `/asesorias/videollamada/${r.id}` : '/asesorias/reuniones',
      });
    }
    if (r.estado === 'finalizada' && !r.calificada && r.usuarioId === d.usuarioId) {
      lista.push({
        id: `cal-${r.id}`,
        tipo: 'calificar',
        prioridad: 'baja',
        titulo: `Califica la asesoría «${r.tema}»`,
        detalle: `Tu opinión ayuda a otros eléctricos a elegir a ${r.asesorNombre}`,
        to: `/asesorias/reuniones/${r.id}/calificar`,
      });
    }
  }

  for (const p of d.proyectos) {
    if (p.estado === 'listo_para_declarar') {
      lista.push({
        id: `dec-${p.id}`,
        tipo: 'declarar',
        prioridad: 'media',
        titulo: `Declarar «${p.nombre}» ante la SEC`,
        detalle: `${p.codigo} · documentación completa`,
        to: `/proyectos/${p.id}/resumen`,
      });
    } else if (p.estado !== 'declarado' && p.docsRequeridos > p.docsCargados) {
      const faltan = p.docsRequeridos - p.docsCargados;
      lista.push({
        id: `doc-${p.id}`,
        tipo: 'documentos_faltantes',
        prioridad: 'baja',
        titulo: `${plural(faltan, 'documento obligatorio falta', 'documentos obligatorios faltan')} en «${p.nombre}»`,
        detalle: `${p.codigo} · ${p.docsCargados} de ${p.docsRequeridos} cargados`,
        to: `/proyectos/${p.id}/documentos`,
      });
    }
  }

  return lista.map((p, i) => ({ p, i })).sort((a, b) => ORDEN[a.p.prioridad] - ORDEN[b.p.prioridad] || a.i - b.i).map(({ p }) => p);
}
