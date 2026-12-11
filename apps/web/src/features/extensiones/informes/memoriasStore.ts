import { useEffect, useSyncExternalStore } from 'react';
import type { MemoriaCalculo } from '@electricos/shared';
import { useAuth } from '@/features/auth/context/AuthContext';
import { suscribirCambios } from '@/services/eventos';
import { memoriasService, type ProyectoMemoria } from '@/services/memoriasService';
import type { MemoriaGuardada } from '@/types/memoria';

export type { MemoriaGuardada };

/**
 * Caché compartida de los cálculos guardados del usuario en sesión, para que todas las
 * extensiones (pestañas, contadores, listado) lean la misma lista sin pedirla varias veces.
 * La persistencia la resuelve memoriasService (cuenta en el servidor o navegador en la demo).
 * Al cargar por primera vez en una sesión se suben a la cuenta los cálculos del navegador.
 */
export interface EstadoMemorias {
  items: MemoriaGuardada[];
  cargando: boolean;
  error: string | null;
  /** Cálculos del navegador que se subieron a la cuenta en esta sesión (para avisar). */
  migradas: number;
}

const INICIAL: EstadoMemorias = { items: [], cargando: false, error: null, migradas: 0 };
let estado: EstadoMemorias = INICIAL;
let usuarioCargado: string | null = null;
let migrado: string | null = null;
let solicitud = 0;
let cargadoAt = 0;
let enCurso: Promise<void> | null = null;
/** Al volver a una vista se recarga si pasó este tiempo (cambios hechos desde otro equipo). */
const VIGENCIA_MS = 30_000;
const oyentes = new Set<() => void>();

function actualizar(cambios: Partial<EstadoMemorias>) {
  estado = { ...estado, ...cambios };
  oyentes.forEach((f) => f());
}

async function cargar(usuarioId: string) {
  const n = ++solicitud;
  if (usuarioCargado !== usuarioId) estado = { ...INICIAL };
  usuarioCargado = usuarioId;
  actualizar({ cargando: true, error: null });
  try {
    if (migrado !== usuarioId) {
      migrado = usuarioId;
      const { importadas } = await memoriasService.migrarDesdeNavegador();
      if (importadas) actualizar({ migradas: estado.migradas + importadas });
    }
    const items = await memoriasService.listar();
    if (n === solicitud) {
      cargadoAt = Date.now();
      actualizar({ items, cargando: false });
    }
  } catch (e) {
    // Si la subida falló se reintenta en la próxima carga (el servidor no duplica)
    migrado = null;
    if (n === solicitud) actualizar({ cargando: false, error: (e as Error).message });
  }
}

function recargar(usuarioId: string): Promise<void> {
  enCurso ??= cargar(usuarioId).finally(() => {
    enCurso = null;
  });
  return enCurso;
}

/** Carga si cambió el usuario o si la lista quedó antigua; varias vistas montadas comparten la carga. */
function asegurar(usuarioId: string) {
  if (usuarioCargado !== usuarioId) {
    enCurso = null;
    void recargar(usuarioId);
  } else if (!enCurso && Date.now() - cargadoAt > VIGENCIA_MS) {
    void recargar(usuarioId);
  }
}

// Guardar o eliminar desde cualquier vista recarga la lista compartida
suscribirCambios('memorias', () => {
  if (usuarioCargado) {
    enCurso = null;
    void recargar(usuarioCargado);
  }
});

export const memoriasStore = {
  estado: () => estado,
  suscribir(f: () => void) {
    oyentes.add(f);
    return () => oyentes.delete(f);
  },
  guardar(memoria: MemoriaCalculo, proyecto?: ProyectoMemoria): Promise<MemoriaGuardada> {
    return memoriasService.guardar(memoria, proyecto);
  },
  eliminar(ids: string[]): Promise<void> {
    return memoriasService.eliminar(ids);
  },
  descartarAvisoMigracion() {
    actualizar({ migradas: 0 });
  },
};

/**
 * Estado de los cálculos guardados del usuario. Se recarga al cambiar de usuario, cuando
 * cualquier vista guarda o elimina un cálculo (tema «memorias») y al volver a una vista si
 * la lista tiene más de 30 s.
 */
export function useEstadoMemorias(): EstadoMemorias {
  const { usuario } = useAuth();
  const usuarioId = usuario?.id ?? null;
  useEffect(() => {
    if (usuarioId) asegurar(usuarioId);
  }, [usuarioId]);
  return useSyncExternalStore(memoriasStore.suscribir, memoriasStore.estado);
}

/** Memorias guardadas, opcionalmente filtradas por extensión. */
export function useMemorias(extension?: string): MemoriaGuardada[] {
  const { items } = useEstadoMemorias();
  return extension ? items.filter((m) => m.memoria.extension === extension) : items;
}
