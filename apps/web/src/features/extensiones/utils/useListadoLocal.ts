import { useCallback, useEffect, useState } from 'react';

/**
 * Listado de resultados guardados por el usuario en este navegador (localStorage).
 * Cuando exista el endpoint de memorias de cálculo se reemplazará por el servicio del proyecto.
 */
export function useListadoLocal<T extends { id: string }>(clave: string) {
  const [items, setItems] = useState<T[]>(() => {
    try {
      const raw = localStorage.getItem(clave);
      return raw ? (JSON.parse(raw) as T[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(clave, JSON.stringify(items));
    } catch {
      /* sin persistencia: el listado vive solo en memoria */
    }
  }, [clave, items]);

  const agregar = useCallback((item: T) => setItems((xs) => [...xs, item]), []);
  const eliminar = useCallback((id: string) => setItems((xs) => xs.filter((x) => x.id !== id)), []);
  const vaciar = useCallback(() => setItems([]), []);

  return { items, agregar, eliminar, vaciar };
}

/** Identificador con prefijo para elementos del listado. */
export function idLocal(prefijo: string): string {
  return `${prefijo}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
