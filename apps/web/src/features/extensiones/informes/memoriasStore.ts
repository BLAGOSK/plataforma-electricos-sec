import { useSyncExternalStore } from 'react';
import type { MemoriaCalculo } from '@electricos/shared';
import { idLocal } from '../utils/useListadoLocal';

/**
 * Cálculos guardados por el usuario (memorias de cálculo) en este navegador.
 * Compartido por todas las extensiones; cuando exista el endpoint de memorias del proyecto
 * se reemplaza la persistencia en localStorage por el servicio, sin cambiar esta interfaz.
 */
export interface MemoriaGuardada {
  id: string;
  /** ISO */
  fecha: string;
  proyectoId?: string;
  proyectoNombre?: string;
  memoria: MemoriaCalculo;
}

const CLAVE = 'electricos:memorias-calculo:v1';
const oyentes = new Set<() => void>();

function leer(): MemoriaGuardada[] {
  try {
    const raw = localStorage.getItem(CLAVE);
    return raw ? (JSON.parse(raw) as MemoriaGuardada[]) : [];
  } catch {
    return [];
  }
}

let cache: MemoriaGuardada[] = leer();

function escribir(items: MemoriaGuardada[]) {
  cache = items;
  try {
    localStorage.setItem(CLAVE, JSON.stringify(items));
  } catch {
    /* sin persistencia: se mantiene en memoria */
  }
  oyentes.forEach((f) => f());
}

export const memoriasStore = {
  todas: () => cache,
  guardar(memoria: MemoriaCalculo, proyecto?: { id: string; nombre: string }): MemoriaGuardada {
    const item: MemoriaGuardada = { id: idLocal('mem'), fecha: new Date().toISOString(), proyectoId: proyecto?.id, proyectoNombre: proyecto?.nombre, memoria };
    escribir([item, ...cache]);
    return item;
  },
  eliminar(ids: string[]) {
    const set = new Set(ids);
    escribir(cache.filter((m) => !set.has(m.id)));
  },
  suscribir(f: () => void) {
    oyentes.add(f);
    return () => oyentes.delete(f);
  },
};

/** Memorias guardadas, opcionalmente filtradas por extensión. */
export function useMemorias(extension?: string): MemoriaGuardada[] {
  const todas = useSyncExternalStore(memoriasStore.suscribir, memoriasStore.todas);
  return extension ? todas.filter((m) => m.memoria.extension === extension) : todas;
}
