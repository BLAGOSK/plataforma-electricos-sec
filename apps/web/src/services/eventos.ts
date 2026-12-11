/**
 * Bus de cambios mínimo: los servicios avisan cuando mutan datos y las vistas
 * que dependen de ellos (sidebar, badges, contadores) se vuelven a cargar.
 * En la Fase 2 puede alimentarse desde WebSockets/SSE sin cambiar las vistas.
 */
import { useEffect, useState } from 'react';
import { USE_MOCKS } from './http';

export type Tema = 'usuarios' | 'extensiones' | 'notificaciones' | 'proyectos' | 'contenidos' | 'asesorias' | 'chat' | 'memorias' | 'empresas';

const listeners = new Map<Tema, Set<() => void>>();

export function emitirCambio(...temas: Tema[]): void {
  temas.forEach((t) => listeners.get(t)?.forEach((fn) => fn()));
}

/** Escucha los cambios de un tema fuera de React (cachés compartidas). Devuelve la función para dejar de escuchar. */
export function suscribirCambios(tema: Tema, fn: () => void): () => void {
  if (!listeners.has(tema)) listeners.set(tema, new Set());
  listeners.get(tema)!.add(fn);
  return () => {
    listeners.get(tema)!.delete(fn);
  };
}

/** Devuelve un número que cambia cada vez que se emite un cambio del tema. Úsalo como dependencia. */
export function useVersion(tema: Tema): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    return suscribirCambios(tema, () => setVersion((v) => v + 1));
  }, [tema]);
  return version;
}

/**
 * Con servidor, vuelve a cargar periódicamente las vistas del tema mientras la pestaña está visible
 * (mensajes del chat, notificaciones). En la demo no hace nada: los cambios ocurren en el navegador.
 */
export function useSondeo(tema: Tema, intervaloMs: number, activo = true): void {
  useEffect(() => {
    if (USE_MOCKS || !activo) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') emitirCambio(tema);
    }, intervaloMs);
    const alVolver = () => document.visibilityState === 'visible' && emitirCambio(tema);
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [tema, intervaloMs, activo]);
}
