import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/features/auth/context/AuthContext';
import { listadosService } from '@/services/listadosService';

/** Espera antes de enviar los cambios al servidor (agrupa ediciones seguidas). */
const ESPERA_GUARDADO_MS = 600;

/**
 * Listado de resultados guardados por el usuario (circuitos, tableros…). Se guarda en su cuenta
 * con la API o en este navegador en la demostración. Los cambios se envían agrupados.
 */
export function useListadoGuardado<T extends { id: string }>(clave: string) {
  const { usuario } = useAuth();
  const [items, setItems] = useState<T[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** Evita guardar antes de cargar (sobrescribiría el listado de la cuenta con uno vacío). */
  const cargado = useRef(false);

  useEffect(() => {
    let cancelado = false;
    cargado.current = false;
    setCargando(true);
    listadosService
      .obtener<T>(clave)
      .then((xs) => {
        if (cancelado) return;
        setItems(xs);
        setError(null);
        cargado.current = true;
      })
      .catch((e: Error) => !cancelado && setError(e.message))
      .finally(() => !cancelado && setCargando(false));
    return () => {
      cancelado = true;
    };
  }, [clave, usuario?.id]);

  useEffect(() => {
    if (!cargado.current) return;
    const t = setTimeout(() => {
      listadosService.guardar(clave, items).then(
        () => setError(null),
        (e: Error) => setError(`No se pudo guardar el listado: ${e.message}`),
      );
    }, ESPERA_GUARDADO_MS);
    return () => clearTimeout(t);
  }, [clave, items]);

  const agregar = useCallback((item: T) => setItems((xs) => [...xs, item]), []);
  const eliminar = useCallback((id: string) => setItems((xs) => xs.filter((x) => x.id !== id)), []);
  const vaciar = useCallback(() => setItems([]), []);

  return { items, agregar, eliminar, vaciar, cargando, error };
}

/** Identificador con prefijo para elementos del listado. */
export function idLocal(prefijo: string): string {
  return `${prefijo}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
