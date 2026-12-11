import { MAX_MEMORIAS_IMPORTACION, type EncabezadoInforme, type MemoriaCalculo } from '@electricos/shared';
import type { MemoriaGuardada } from '@/types/memoria';
import { emitirCambio } from './eventos';
import { http, USE_MOCKS } from './http';
import { clonar, delay, ServiceError } from './mockDelay';

/** Cálculos guardados en este navegador (antes de existir cuentas en el servidor). */
const CLAVE_LOCAL = 'electricos:memorias-calculo:v1';
const CLAVE_ENCABEZADO = 'electricos:encabezado-informe:v1';

function leerLocal(): MemoriaGuardada[] {
  try {
    const raw = localStorage.getItem(CLAVE_LOCAL);
    return raw ? (JSON.parse(raw) as MemoriaGuardada[]) : [];
  } catch {
    return [];
  }
}

function escribirLocal(items: MemoriaGuardada[]) {
  try {
    if (items.length) localStorage.setItem(CLAVE_LOCAL, JSON.stringify(items));
    else localStorage.removeItem(CLAVE_LOCAL);
  } catch {
    /* sin persistencia */
  }
}

function leerEncabezadoLocal(): Partial<EncabezadoInforme> | null {
  try {
    const raw = localStorage.getItem(CLAVE_ENCABEZADO);
    return raw ? (JSON.parse(raw) as Partial<EncabezadoInforme>) : null;
  } catch {
    return null;
  }
}

function idLocal(): string {
  return `mem-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export interface ProyectoMemoria {
  id: string;
  nombre: string;
}

/** Resultado de subir a la cuenta los cálculos que estaban en el navegador. */
export interface ResultadoMigracion {
  importadas: number;
  omitidas: number;
}

/** Persistencia en el navegador (modo demostración). */
const memoriasMock = {
  async listar(): Promise<MemoriaGuardada[]> {
    return clonar(leerLocal());
  },
  async guardar(memoria: MemoriaCalculo, proyecto?: ProyectoMemoria): Promise<MemoriaGuardada> {
    await delay(100);
    const item: MemoriaGuardada = { id: idLocal(), fecha: new Date().toISOString(), proyectoId: proyecto?.id, proyectoNombre: proyecto?.nombre, memoria };
    escribirLocal([item, ...leerLocal()]);
    emitirCambio('memorias');
    return clonar(item);
  },
  async eliminar(ids: string[]): Promise<void> {
    const set = new Set(ids);
    escribirLocal(leerLocal().filter((m) => !set.has(m.id)));
    emitirCambio('memorias');
  },
  async compartir(_ids: string[], _empresaId: string | null): Promise<void> {
    throw new ServiceError('Compartir con una empresa requiere cuentas en el servidor');
  },
  /** En modo demostración los cálculos ya están en el navegador: no hay nada que subir. */
  async migrarDesdeNavegador(): Promise<ResultadoMigracion> {
    return { importadas: 0, omitidas: 0 };
  },
  async obtenerEncabezado(): Promise<Partial<EncabezadoInforme> | null> {
    return leerEncabezadoLocal();
  },
  async guardarEncabezado(e: EncabezadoInforme): Promise<void> {
    try {
      localStorage.setItem(CLAVE_ENCABEZADO, JSON.stringify(e));
    } catch {
      /* sin persistencia */
    }
  },
};

/** Persistencia en la cuenta del usuario (API): visible desde cualquier equipo. */
const memoriasApi: typeof memoriasMock = {
  async listar() {
    return http<MemoriaGuardada[]>('/memorias');
  },
  async guardar(memoria, proyecto) {
    const item = await http<MemoriaGuardada>('/memorias', { method: 'POST', body: JSON.stringify({ memoria, proyecto }) });
    emitirCambio('memorias');
    return item;
  },
  async compartir(ids, empresaId) {
    await http('/memorias/compartir', { method: 'POST', body: JSON.stringify({ ids, organizacionId: empresaId }) });
    emitirCambio('memorias');
  },
  async eliminar(ids) {
    await http('/memorias/eliminar', { method: 'POST', body: JSON.stringify({ ids }) });
    emitirCambio('memorias');
  },
  /**
   * Sube a la cuenta los cálculos guardados en este navegador y, si todo se subió, los borra del
   * navegador. Es idempotente en el servidor (por id local): si falla a medias, se reintenta en
   * el próximo inicio de sesión sin duplicar.
   */
  async migrarDesdeNavegador() {
    const locales = leerLocal();
    const total: ResultadoMigracion = { importadas: 0, omitidas: 0 };
    if (locales.length) {
      for (let i = 0; i < locales.length; i += MAX_MEMORIAS_IMPORTACION) {
        const items = locales.slice(i, i + MAX_MEMORIAS_IMPORTACION).map((m) => ({
          idLocal: m.id,
          fecha: m.fecha,
          proyectoId: m.proyectoId,
          proyectoNombre: m.proyectoNombre,
          memoria: m.memoria,
        }));
        const r = await http<ResultadoMigracion>('/memorias/importar', { method: 'POST', body: JSON.stringify({ items }) });
        total.importadas += r.importadas;
        total.omitidas += r.omitidas;
      }
      escribirLocal([]);
    }
    // Los datos del instalador recordados en el navegador también pasan a la cuenta
    const encabezado = leerEncabezadoLocal();
    if (encabezado) {
      const remoto = await http<EncabezadoInforme | null>('/usuarios/me/encabezado-informe');
      if (!remoto) await http('/usuarios/me/encabezado-informe', { method: 'PUT', body: JSON.stringify(encabezado) }).catch(() => undefined);
      try {
        localStorage.removeItem(CLAVE_ENCABEZADO);
      } catch {
        /* ignorar */
      }
    }
    return total;
  },
  async obtenerEncabezado() {
    return http<EncabezadoInforme | null>('/usuarios/me/encabezado-informe');
  },
  async guardarEncabezado(e) {
    await http('/usuarios/me/encabezado-informe', { method: 'PUT', body: JSON.stringify(e) });
  },
};

/**
 * Cálculos guardados (memorias de cálculo) de las extensiones. Con la API quedan en la cuenta del
 * usuario y se ven desde cualquier equipo; en modo demostración, en este navegador.
 */
export const memoriasService = USE_MOCKS ? memoriasMock : memoriasApi;
