/**
 * Eventos en tiempo real del servidor (Server-Sent Events sobre fetch, para enviar el token en la
 * cabecera Authorization). Cada evento indica qué temas cambiaron y se reenvía al bus de cambios
 * (emitirCambio), así las vistas que usan useVersion(tema) se recargan al instante.
 * Si la conexión cae, se reintenta con espera creciente; mientras tanto sigue la consulta periódica.
 */
import { emitirCambio, type Tema } from './eventos';
import { API_URL, obtenerToken, refrescarSesion, USE_MOCKS } from './http';

const TEMAS: readonly Tema[] = ['usuarios', 'extensiones', 'notificaciones', 'proyectos', 'contenidos', 'asesorias', 'chat', 'memorias', 'empresas'];

let controlador: AbortController | null = null;
let conectado = false;
let reintento: number | null = null;
const oyentes = new Set<(c: boolean) => void>();

function cambiarEstado(c: boolean) {
  if (conectado === c) return;
  conectado = c;
  oyentes.forEach((fn) => fn(c));
}

/** true mientras hay un flujo de eventos abierto con el servidor. */
export function tiempoRealConectado(): boolean {
  return conectado;
}

export function escucharConexion(fn: (c: boolean) => void): () => void {
  oyentes.add(fn);
  return () => void oyentes.delete(fn);
}

function procesarBloque(bloque: string) {
  const tipo = /^event: ?(.*)$/m.exec(bloque)?.[1]?.trim() ?? 'message';
  const data = bloque
    .split('\n')
    .filter((l) => l.startsWith('data:'))
    .map((l) => l.slice(5).trimStart())
    .join('\n');
  if (tipo !== 'cambio' || !data) return;
  try {
    const { temas } = JSON.parse(data) as { temas?: string[] };
    const validos = (temas ?? []).filter((t): t is Tema => (TEMAS as readonly string[]).includes(t));
    if (validos.length) emitirCambio(...validos);
  } catch {
    /* evento mal formado: se ignora */
  }
}

async function conectar(intento: number): Promise<void> {
  const ctrl = new AbortController();
  controlador = ctrl;
  let token = obtenerToken();
  if (!token) token = (await refrescarSesion())?.accessToken ?? null;
  if (ctrl.signal.aborted) return;
  if (!token) return programar(intento + 1);
  try {
    const res = await fetch(`${API_URL}/eventos`, { headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' }, credentials: 'include', signal: ctrl.signal });
    if (res.status === 401) {
      // Token vencido: se renueva y se vuelve a intentar enseguida
      await refrescarSesion();
      return programar(intento + 1, 500);
    }
    if (!res.ok || !res.body) return programar(intento + 1);
    cambiarEstado(true);
    // Al reconectar puede haberse perdido algo: se recargan las vistas abiertas una vez
    if (intento > 0) emitirCambio('chat', 'notificaciones');
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += dec.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      let i: number;
      while ((i = buffer.indexOf('\n\n')) >= 0) {
        procesarBloque(buffer.slice(0, i));
        buffer = buffer.slice(i + 2);
      }
    }
    // El servidor cierra el flujo al vencer el token: se reconecta con uno nuevo
    cambiarEstado(false);
    if (!ctrl.signal.aborted) programar(1, 300);
  } catch {
    cambiarEstado(false);
    if (!ctrl.signal.aborted) programar(intento + 1);
  }
}

function programar(intento: number, espera = Math.min(30_000, 1_000 * 2 ** Math.min(intento, 5))) {
  if (controlador?.signal.aborted) return;
  if (reintento) window.clearTimeout(reintento);
  reintento = window.setTimeout(() => void conectar(intento), espera);
}

/** Abre el flujo de eventos (solo con servidor). Idempotente. */
export function iniciarTiempoReal(): void {
  if (USE_MOCKS || (controlador && !controlador.signal.aborted)) return;
  void conectar(0);
}

export function detenerTiempoReal(): void {
  controlador?.abort();
  controlador = null;
  if (reintento) window.clearTimeout(reintento);
  reintento = null;
  cambiarEstado(false);
}
