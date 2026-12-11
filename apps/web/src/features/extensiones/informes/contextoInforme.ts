import { createContext, useContext } from 'react';
import type { ProyectoResumen } from '@/types/proyecto';

/** Proyecto asociado a la herramienta (lo provee ExtensionHostPage). */
export const ContextoInforme = createContext<{ proyecto?: ProyectoResumen }>({});

export function useContextoInforme() {
  return useContext(ContextoInforme);
}
