import { describe, expect, it } from 'vitest';
import type { ReunionDetalle } from '@/services/asesoriasService';
import type { ConversacionResumen } from '@/types/asesoria';
import type { ProyectoResumen } from '@/types/proyecto';
import { calcularPendientes } from './pendientes';

const ahora = new Date('2026-12-11T12:00:00Z');
const horas = (h: number) => new Date(ahora.getTime() + h * 3_600_000).toISOString();

const proyecto = (id: string, estado: ProyectoResumen['estado'], docsRequeridos: number, docsCargados: number) =>
  ({ id, codigo: `PRY-${id}`, nombre: `Proyecto ${id}`, estado, docsRequeridos, docsCargados }) as ProyectoResumen;
const reunion = (id: string, estado: ReunionDetalle['estado'], inicio: string, extra: Partial<ReunionDetalle> = {}) =>
  ({ id, usuarioId: 'u1', tema: `Tema ${id}`, estado, fechaInicio: inicio, duracionMin: 60, modalidad: 'videollamada', calificada: false, asesorNombre: 'Roberto', ...extra }) as ReunionDetalle;
const conversacion = (id: string, extra: Partial<ConversacionResumen>) => ({ id, asunto: `Asunto ${id}`, noLeidos: 0, asesorNombre: 'Roberto', ...extra }) as ConversacionResumen;

describe('calcularPendientes', () => {
  it('ordena por prioridad y arma enlaces a la acción', () => {
    const r = calcularPendientes({
      usuarioId: 'u1',
      ahora,
      proyectos: [proyecto('1', 'en_desarrollo', 3, 1), proyecto('2', 'listo_para_declarar', 2, 2), proyecto('3', 'declarado', 3, 0), proyecto('4', 'borrador', 0, 0)],
      reuniones: [
        reunion('a', 'agendada', horas(3)),
        reunion('b', 'agendada', horas(72)),
        reunion('c', 'agendada', horas(-0.5)), // en curso
        reunion('d', 'agendada', horas(-2)), // ya terminó
        reunion('e', 'finalizada', horas(-48)),
        reunion('f', 'finalizada', horas(-48), { calificada: true }),
        reunion('g', 'finalizada', horas(-48), { usuarioId: 'otro', comoAsesor: true }),
      ],
      conversaciones: [conversacion('x', { noLeidos: 2 }), conversacion('y', { comoAsesor: true, usuarioNombre: 'Juan', solicitud: { id: 's', estado: 'enviada' } }), conversacion('z', {})],
      admin: { cuentasPendientes: 1, solicitudesExtension: 0 },
    });
    expect(r.map((p) => p.id)).toEqual(['admin-cuentas', 'sol-y', 'reu-a', 'reu-c', 'msg-x', 'dec-2', 'cal-e', 'doc-1']);
    expect(r.find((p) => p.id === 'admin-cuentas')).toMatchObject({ titulo: '1 cuenta por validar', to: '/admin/usuarios?estado=pendiente' });
    expect(r.find((p) => p.id === 'sol-y')).toMatchObject({ titulo: 'Responder solicitud de Juan', to: '/asesorias/chat/y' });
    expect(r.find((p) => p.id === 'msg-x')?.titulo).toBe('2 mensajes de Roberto');
    expect(r.find((p) => p.id === 'reu-a')?.to).toBe('/asesorias/videollamada/a');
    expect(r.find((p) => p.id === 'doc-1')).toMatchObject({ titulo: '2 documentos obligatorios faltan en «Proyecto 1»', to: '/proyectos/1/documentos' });
    expect(r.find((p) => p.id === 'cal-e')?.to).toBe('/asesorias/reuniones/e/calificar');
  });

  it('sin nada que hacer devuelve una lista vacía', () => {
    expect(calcularPendientes({ usuarioId: 'u1', ahora, proyectos: [], reuniones: [], conversaciones: [] })).toEqual([]);
  });
});
