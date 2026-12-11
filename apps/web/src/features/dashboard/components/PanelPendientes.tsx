import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, ChevronRight, CircleCheckBig, FileWarning, Inbox, MessageSquareReply, MessagesSquare, Puzzle, Send, Star, UserCheck, type LucideIcon } from 'lucide-react';
import { useAuth, useUsuario } from '@/features/auth/context/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { adminService } from '@/services/adminService';
import { asesoriasService } from '@/services/asesoriasService';
import { chatService } from '@/services/chatService';
import { useVersion } from '@/services/eventos';
import { proyectosService } from '@/services/proyectosService';
import { Button, Card, CardHeader, Cargando, EmptyState } from '@/components/ui';
import { calcularPendientes, type PrioridadPendiente, type TipoPendiente } from '../pendientes';

const ICONO: Record<TipoPendiente, LucideIcon> = {
  validar_cuentas: UserCheck,
  solicitudes_extension: Puzzle,
  responder_solicitud: MessageSquareReply,
  reunion_proxima: CalendarClock,
  mensajes: MessagesSquare,
  declarar: Send,
  documentos_faltantes: FileWarning,
  calificar: Star,
};

const COLOR: Record<PrioridadPendiente, string> = {
  alta: 'bg-red-50 text-red-700',
  media: 'bg-accent-50 text-accent-700',
  baja: 'bg-slate-100 text-slate-600',
};

const ETIQUETA_PRIORIDAD: Record<PrioridadPendiente, string> = { alta: 'Urgente', media: 'Pendiente', baja: 'Por completar' };

const VISIBLES = 6;

/** Lista priorizada de lo que la persona tiene por hacer, con enlace directo a cada acción. */
export function PanelPendientes() {
  const usuario = useUsuario();
  const { esAdmin } = useAuth();
  const [verTodos, setVerTodos] = useState(false);
  const vProyectos = useVersion('proyectos');
  const vAsesorias = useVersion('asesorias');
  const vChat = useVersion('chat');
  const vUsuarios = useVersion('usuarios');
  const vExtensiones = useVersion('extensiones');

  const { data: pendientes, loading } = useAsync(async () => {
    const [proyectos, reuniones, conversaciones, metricas] = await Promise.all([
      proyectosService.listar(usuario),
      asesoriasService.listarReuniones(usuario.id),
      chatService.listarConversaciones(usuario.id),
      esAdmin ? adminService.metricas() : Promise.resolve(null),
    ]);
    return calcularPendientes({
      usuarioId: usuario.id,
      ahora: new Date(),
      // El administrador ve todos los proyectos: en su panel solo cuentan los propios
      proyectos: esAdmin ? proyectos.filter((p) => p.usuarioId === usuario.id) : proyectos,
      reuniones,
      conversaciones,
      admin: metricas ? { cuentasPendientes: metricas.usuariosPorEstado.pendiente, solicitudesExtension: metricas.solicitudesPendientes } : undefined,
    });
  }, [usuario, esAdmin, vProyectos, vAsesorias, vChat, vUsuarios, vExtensiones]);

  const lista = pendientes ?? [];
  const visibles = verTodos ? lista : lista.slice(0, VISIBLES);

  return (
    <Card>
      <CardHeader
        title={
          <span className="inline-flex items-center gap-2">
            <Inbox className="h-4 w-4 text-brand-600" aria-hidden /> Pendientes
            {lista.length > 0 && <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-800">{lista.length}</span>}
          </span>
        }
        description="Lo que requiere tu atención, de lo más urgente a lo menos."
      />
      {loading && !pendientes ? (
        <Cargando className="py-8" />
      ) : lista.length === 0 ? (
        <EmptyState icon={CircleCheckBig} titulo="Estás al día" descripcion="No tienes tareas pendientes. Aquí aparecerán documentos faltantes, reuniones próximas y mensajes por responder." className="py-8" />
      ) : (
        <>
          <ul className="divide-y divide-slate-100">
            {visibles.map((p) => {
              const Icono = ICONO[p.tipo];
              return (
                <li key={p.id}>
                  <Link to={p.to} className="group flex items-center gap-3 px-5 py-3 hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500">
                    <span className={`shrink-0 rounded-lg p-2 ${COLOR[p.prioridad]}`}>
                      <Icono className="h-4 w-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 block text-sm font-medium text-slate-900 sm:line-clamp-1">{p.titulo}</span>
                      <span className="block truncate text-xs text-slate-500">
                        <span className="sr-only">{ETIQUETA_PRIORIDAD[p.prioridad]}: </span>
                        {p.detalle}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
          {lista.length > VISIBLES && (
            <div className="border-t border-slate-100 px-5 py-2">
              <Button variant="ghost" size="sm" onClick={() => setVerTodos((v) => !v)} aria-expanded={verTodos}>
                {verTodos ? 'Ver menos' : `Ver los ${lista.length} pendientes`}
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
