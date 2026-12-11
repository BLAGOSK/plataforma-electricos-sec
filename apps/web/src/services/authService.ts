import { db, guardarDb, nuevoId } from '@/mocks/db';
import { preferenciasDefecto } from '@/mocks/usuarios';
import { formatearRut, mismoRut } from '@/features/auth/utils/rut';
import type { DatosRegistroOAuth, PerfilPayload, PreferenciasNotificacion, ProveedorOAuth, RegistroPayload, Sesion, Usuario } from '@/types/usuario';
import { archivoDesdeFile } from './archivos';
import { emitirCambio } from './eventos';
import { usuarioDesdeApi, type UsuarioApi } from './api/usuarios';
import { API_URL, cerrarSesionHttp, http, refrescarSesion, setToken, USE_MOCKS, type RespuestaSesion } from './http';
import { clonar, delay, ServiceError } from './mockDelay';

const SESION_KEY = 'sec-demo-sesion';
/** Enlaces de recuperación y verificación simulados (en la demo no se envían correos). */
const ENLACES_KEY = 'sec-demo-enlaces';

interface EnlaceDemo {
  tipo: 'recuperar' | 'verificar';
  usuarioId: string;
  email: string;
  expira: number;
}

function enlacesDemo(): Record<string, EnlaceDemo> {
  try {
    return JSON.parse(sessionStorage.getItem(ENLACES_KEY) ?? '{}') as Record<string, EnlaceDemo>;
  } catch {
    return {};
  }
}

/** Crea un enlace de un solo uso (invalida los anteriores del mismo tipo) y devuelve su ruta. */
function crearEnlaceDemo(tipo: EnlaceDemo['tipo'], usuario: Usuario, minutos: number): string {
  const enlaces = Object.fromEntries(Object.entries(enlacesDemo()).filter(([, e]) => !(e.tipo === tipo && e.usuarioId === usuario.id)));
  const token = `demo-${crypto.randomUUID()}`;
  enlaces[token] = { tipo, usuarioId: usuario.id, email: usuario.email, expira: Date.now() + minutos * 60_000 };
  sessionStorage.setItem(ENLACES_KEY, JSON.stringify(enlaces));
  return `${tipo === 'recuperar' ? '/restablecer' : '/verificar-correo'}?token=${token}`;
}

function usarEnlaceDemo(tipo: EnlaceDemo['tipo'], token: string, mensaje: string): EnlaceDemo {
  const enlaces = enlacesDemo();
  const e = enlaces[token];
  if (!e || e.tipo !== tipo || e.expira < Date.now()) throw new ServiceError(mensaje, 400);
  delete enlaces[token];
  sessionStorage.setItem(ENLACES_KEY, JSON.stringify(enlaces));
  return e;
}

function usuarioPorId(id: string): Usuario {
  const u = db.usuarios.find((x) => x.id === id);
  if (!u) throw new ServiceError('Usuario no encontrado', 404);
  return u;
}

/** Implementación sobre la base simulada (VITE_USE_MOCKS distinto de "false"). */
const authMock = {
  /** Proveedores de ingreso externo habilitados en el servidor (la demostración no tiene). */
  async proveedoresOAuth(): Promise<ProveedorOAuth[]> {
    return [];
  },

  /** Dirección que inicia el ingreso con Google o Microsoft (navegación completa, no fetch). */
  urlIngresoOAuth(proveedor: ProveedorOAuth): string {
    return `${API_URL}/auth/oauth/${proveedor}`;
  },

  async datosRegistroOAuth(_token: string): Promise<DatosRegistroOAuth> {
    throw new ServiceError('El ingreso con Google o Microsoft requiere el servidor', 400);
  },

  /** Ingreso con RUT o correo electrónico. */
  async login(identificador: string, password: string): Promise<Sesion> {
    await delay(400);
    const id = identificador.trim();
    const usuario = id.includes('@')
      ? db.usuarios.find((u) => u.email.toLowerCase() === id.toLowerCase())
      : db.usuarios.find((u) => mismoRut(u.rut, id));

    if (!usuario || db.credenciales[usuario.id] !== password) {
      throw new ServiceError('RUT/correo o contraseña incorrectos', 401);
    }
    const token = `mock-token-${usuario.id}-${Date.now()}`;
    localStorage.setItem(SESION_KEY, usuario.id);
    setToken(token);
    return { usuario: clonar(usuario), token };
  },

  async sesionActual(): Promise<Usuario | null> {
    await delay(100);
    const id = localStorage.getItem(SESION_KEY);
    const usuario = id ? db.usuarios.find((u) => u.id === id) : undefined;
    return usuario ? clonar(usuario) : null;
  },

  logout(): void {
    localStorage.removeItem(SESION_KEY);
    setToken(null);
  },

  /** Crea la cuenta en estado "pendiente" e inicia sesión con ella. */
  async registrar(payload: RegistroPayload): Promise<Usuario> {
    await delay(700);
    // Una cuenta rechazada puede volver a registrarse: la solicitud anterior se reemplaza.
    db.usuarios = db.usuarios.filter(
      (u) =>
        !(u.estado === 'rechazado' && (mismoRut(u.rut, payload.rut) || u.email.toLowerCase() === payload.email.toLowerCase())),
    );
    if (db.usuarios.some((u) => mismoRut(u.rut, payload.rut))) {
      throw new ServiceError('Ya existe una cuenta registrada con este RUT', 409);
    }
    if (db.usuarios.some((u) => u.email.toLowerCase() === payload.email.toLowerCase())) {
      throw new ServiceError('Ya existe una cuenta registrada con este correo', 409);
    }
    const usuario: Usuario = {
      id: nuevoId('u'),
      nombre: payload.nombre.trim(),
      rut: formatearRut(payload.rut),
      email: payload.email.trim().toLowerCase(),
      emailVerificado: false,
      rol: 'electrico',
      estado: 'pendiente',
      licencia: payload.licencia,
      certificado: archivoDesdeFile(payload.certificado),
      fechaRegistro: new Date().toISOString(),
    };
    db.usuarios.push(usuario);
    db.credenciales[usuario.id] = payload.password;
    db.notificaciones.unshift({
      id: nuevoId('not'),
      usuarioId: 'u-002',
      tipo: 'alerta',
      titulo: 'Nuevo registro por validar',
      mensaje: `${usuario.nombre} se registró y espera validación de su certificado SEC.`,
      fecha: new Date().toISOString(),
      leida: false,
      enlace: `/admin/usuarios/${usuario.id}`,
    });
    guardarDb();
    emitirCambio('usuarios', 'notificaciones');
    localStorage.setItem(SESION_KEY, usuario.id);
    setToken(`mock-token-${usuario.id}`);
    return clonar(usuario);
  },

  async actualizarPerfil(usuarioId: string, datos: PerfilPayload): Promise<Usuario> {
    await delay();
    const usuario = usuarioPorId(usuarioId);
    if (db.usuarios.some((u) => u.id !== usuarioId && u.email.toLowerCase() === datos.email.toLowerCase())) {
      throw new ServiceError('El correo ya está en uso por otra cuenta', 409);
    }
    // Un correo nuevo debe confirmarse otra vez
    if (usuario.email.toLowerCase() !== datos.email.trim().toLowerCase()) usuario.emailVerificado = false;
    Object.assign(usuario, datos);
    guardarDb();
    emitirCambio('usuarios');
    return clonar(usuario);
  },

  async cambiarPassword(usuarioId: string, actual: string, nueva: string): Promise<void> {
    await delay(500);
    if (db.credenciales[usuarioId] !== actual) throw new ServiceError('La contraseña actual no es correcta');
    db.credenciales[usuarioId] = nueva;
    guardarDb();
  },

  async obtenerPreferencias(usuarioId: string): Promise<PreferenciasNotificacion> {
    await delay(150);
    return clonar(db.preferencias[usuarioId] ?? preferenciasDefecto);
  },

  async guardarPreferencias(usuarioId: string, prefs: PreferenciasNotificacion): Promise<void> {
    await delay();
    db.preferencias[usuarioId] = clonar(prefs);
    guardarDb();
  },

  /**
   * Pide el enlace para restablecer la contraseña. Responde igual exista o no la cuenta.
   * En la demo no se envían correos: devuelve la ruta del enlace para abrirlo directamente.
   */
  async solicitarRecuperacion(email: string): Promise<string | null> {
    await delay(500);
    const usuario = db.usuarios.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    return usuario ? crearEnlaceDemo('recuperar', usuario, 60) : null;
  },

  async restablecerPassword(token: string, password: string): Promise<void> {
    await delay(500);
    const e = usarEnlaceDemo('recuperar', token, 'El enlace no es válido o ya venció. Solicita uno nuevo');
    db.credenciales[e.usuarioId] = password;
    const usuario = db.usuarios.find((u) => u.id === e.usuarioId);
    if (usuario) usuario.emailVerificado = true;
    guardarDb();
    emitirCambio('usuarios');
  },

  /** Confirma el correo con el enlace recibido y devuelve el correo confirmado. */
  async verificarCorreo(token: string): Promise<string> {
    await delay(400);
    const mensaje = 'El enlace no es válido o ya venció. Pide uno nuevo desde tu cuenta';
    const e = usarEnlaceDemo('verificar', token, mensaje);
    const usuario = db.usuarios.find((u) => u.id === e.usuarioId);
    if (!usuario || usuario.email !== e.email) throw new ServiceError(mensaje, 400);
    usuario.emailVerificado = true;
    guardarDb();
    emitirCambio('usuarios');
    return usuario.email;
  },

  /** Reenvía el enlace de verificación del correo del usuario en sesión (en la demo devuelve la ruta). */
  async reenviarVerificacion(usuarioId: string): Promise<string | null> {
    await delay(400);
    const usuario = usuarioPorId(usuarioId);
    if (usuario.emailVerificado !== false) throw new ServiceError('Tu correo ya está verificado', 400);
    return crearEnlaceDemo('verificar', usuario, 48 * 60);
  },
};

/** Implementación sobre la API (VITE_USE_MOCKS=false): cuentas y sesiones en el servidor. */
const authApi: typeof authMock = {
  async proveedoresOAuth() {
    return http<ProveedorOAuth[]>('/auth/oauth/proveedores').catch(() => []);
  },

  urlIngresoOAuth: authMock.urlIngresoOAuth,

  async datosRegistroOAuth(token) {
    return http<DatosRegistroOAuth>(`/auth/oauth/registro?token=${encodeURIComponent(token)}`);
  },

  async login(identificador, password) {
    const r = await http<RespuestaSesion<UsuarioApi>>('/auth/login', { method: 'POST', body: JSON.stringify({ identificador: identificador.trim(), password }) });
    setToken(r.accessToken);
    return { usuario: usuarioDesdeApi(r.usuario), token: r.accessToken };
  },

  async sesionActual() {
    const r = await refrescarSesion<UsuarioApi>();
    return r ? usuarioDesdeApi(r.usuario) : null;
  },

  logout() {
    void cerrarSesionHttp();
  },

  async registrar(payload) {
    const datos = new FormData();
    datos.set('nombre', payload.nombre.trim());
    datos.set('rut', payload.rut);
    datos.set('email', payload.email.trim());
    if (payload.password) datos.set('password', payload.password);
    if (payload.oauthToken) datos.set('oauth', payload.oauthToken);
    datos.set('licenciaNumero', payload.licencia.numero);
    datos.set('licenciaClase', payload.licencia.clase);
    // El formulario de registro exige aceptar los términos antes de enviar
    datos.set('consentimiento', 'true');
    datos.set('certificado', payload.certificado);
    const r = await http<RespuestaSesion<UsuarioApi>>('/auth/registro', { method: 'POST', body: datos });
    setToken(r.accessToken);
    emitirCambio('usuarios');
    return usuarioDesdeApi(r.usuario);
  },

  async actualizarPerfil(_usuarioId, datos) {
    const u = await http<UsuarioApi>('/usuarios/me', { method: 'PATCH', body: JSON.stringify(datos) });
    return usuarioDesdeApi(u);
  },

  async cambiarPassword(_usuarioId, actual, nueva) {
    // El servidor cierra las sesiones de los demás equipos y entrega una nueva para este
    const r = await http<RespuestaSesion<UsuarioApi>>('/usuarios/me/password', { method: 'POST', body: JSON.stringify({ actual, nueva }) });
    setToken(r.accessToken);
  },

  async obtenerPreferencias() {
    return http<PreferenciasNotificacion>('/usuarios/me/preferencias');
  },

  async guardarPreferencias(_usuarioId, prefs) {
    await http('/usuarios/me/preferencias', { method: 'PUT', body: JSON.stringify(prefs) });
  },

  async solicitarRecuperacion(email) {
    await http('/auth/recuperar', { method: 'POST', body: JSON.stringify({ email: email.trim() }) });
    return null;
  },

  async restablecerPassword(token, password) {
    await http('/auth/restablecer', { method: 'POST', body: JSON.stringify({ token, password }) });
  },

  async verificarCorreo(token) {
    const r = await http<{ email: string }>('/auth/verificar-correo', { method: 'POST', body: JSON.stringify({ token }) });
    emitirCambio('usuarios');
    return r.email;
  },

  async reenviarVerificacion() {
    await http('/auth/reenviar-verificacion', { method: 'POST' });
    return null;
  },
};

export const authService = USE_MOCKS ? authMock : authApi;
