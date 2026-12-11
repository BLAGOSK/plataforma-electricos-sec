import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Observable, type Subscriber } from 'rxjs';

/** Temas que la web vuelve a cargar al recibir el evento (mismos nombres que en apps/web/src/services/eventos.ts). */
export type TemaEvento = 'usuarios' | 'extensiones' | 'notificaciones' | 'proyectos' | 'asesorias' | 'chat' | 'empresas';

export interface EventoServidor {
  temas: TemaEvento[];
  /** Datos mínimos para la vista (p. ej. conversacionId); nunca datos sensibles */
  datos?: Record<string, string>;
}

interface MensajeSse {
  data: string | object;
  type?: string;
}

const LATIDO_MS = 25_000;
const MAX_CONEXIONES_POR_USUARIO = 10;

/**
 * Eventos en tiempo real por Server-Sent Events: avisan a la web qué temas cambiaron para que vuelva
 * a cargar solo esas vistas (chat, notificaciones, reuniones…). Las conexiones viven en la memoria de
 * esta instancia de la API: con varias instancias, la web sigue funcionando gracias a la consulta
 * periódica de respaldo (ver docs/backend).
 */
@Injectable()
export class EventosService implements OnModuleDestroy {
  private readonly logger = new Logger(EventosService.name);
  private readonly conexiones = new Map<string, Set<Subscriber<MensajeSse>>>();

  /** Flujo de eventos de un usuario; se cierra solo en `hasta` (cuando vence el token de acceso). */
  suscribir(usuarioId: string, hasta: Date): Observable<MensajeSse> {
    return new Observable<MensajeSse>((sub) => {
      let propias = this.conexiones.get(usuarioId);
      if (!propias) this.conexiones.set(usuarioId, (propias = new Set()));
      if (propias.size >= MAX_CONEXIONES_POR_USUARIO) {
        // La conexión más antigua cede su lugar (pestañas olvidadas)
        const [antigua] = propias;
        antigua?.complete();
        propias.delete(antigua!);
      }
      propias.add(sub);
      sub.next({ type: 'conectado', data: { ok: true } });
      const latido = setInterval(() => sub.next({ type: 'latido', data: { t: Date.now() } }), LATIDO_MS);
      const cierre = setTimeout(() => sub.complete(), Math.max(1_000, hasta.getTime() - Date.now()));
      return () => {
        clearInterval(latido);
        clearTimeout(cierre);
        propias!.delete(sub);
        if (!propias!.size) this.conexiones.delete(usuarioId);
      };
    });
  }

  emitir(usuarioIds: Iterable<string | null | undefined>, evento: EventoServidor): void {
    const enviados = new Set<string>();
    for (const id of usuarioIds) {
      if (!id || enviados.has(id)) continue;
      enviados.add(id);
      this.conexiones.get(id)?.forEach((s) => s.next({ type: 'cambio', data: evento }));
    }
  }

  /** Conexiones abiertas (salud y pruebas). */
  get totalConexiones(): number {
    let n = 0;
    this.conexiones.forEach((s) => (n += s.size));
    return n;
  }

  onModuleDestroy() {
    this.conexiones.forEach((s) => s.forEach((x) => x.complete()));
    this.conexiones.clear();
    this.logger.log('Conexiones de eventos cerradas');
  }
}
