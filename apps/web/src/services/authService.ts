import { db, guardarDb, nuevoId } from '@/mocks/db';
import { preferenciasDefecto } from '@/mocks/usuarios';
import { formatearRut, mismoRut } from '@/features/auth/utils/rut';
import type { PerfilPayload, PreferenciasNotificacion, RegistroPayload, Sesion, Usuario } from '@/types/usuario';
import { archivoDesdeFile } from './archivos';
import { emitirCambio } from './eventos';
import { usuarioDesdeApi, type UsuarioApi } from './api/usuarios';
import { cerrarSesionHttp, http, refrescarSesion, setToken, USE_MOCKS, type RespuestaSesion } from './http';
import { clonar, delay, ServiceError } from './mockDelay';

const SESION_KEY = 'sec-demo-sesion';

function usuarioPorId(id: string): Usuario {
  const u = db.usuarios.find((x) => x.id === id);
  if (!u) throw new ServiceError('Usuario no encontrado', 404);
  return u;
}

/** Implementación sobre la base simulada (VITE_USE_MOCKS distinto de "false"). */
const authMock = {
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
};

/** Implementación sobre la API (VITE_USE_MOCKS=false): cuentas y sesiones en el servidor. */
const authApi: typeof authMock = {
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
    datos.set('password', payload.password);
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
};

export const authService = USE_MOCKS ? authMock : authApi;
