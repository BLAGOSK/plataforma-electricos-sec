import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type Asesor, type Modalidad } from '@prisma/client';
import { ENV } from '../../config/config.module';
import type { Env } from '../../config/env';
import { generarIcs } from '../../mail/ics';
import { correoAviso } from '../../mail/plantillas';
import { PrismaService } from '../../prisma/prisma.service';
import type { ArchivoSubido } from '../auth/auth.service';
import type { UsuarioToken } from '../auth/usuario-actual.decorator';
import { EventosService } from '../eventos/eventos.service';
import { AvisosService, type ExtraCorreo } from '../notificaciones/avisos.service';
import { NotificacionesService } from '../notificaciones/notificaciones.service';
import { ProyectosService } from '../proyectos/proyectos.service';
import { calcularAgenda, DIAS_AGENDA, diaBloqueado, DURACION_SLOT_MIN, fechaLocal, resumenDisponibilidad, type BloqueHorario, type BloqueoAgenda } from './agenda';
import type { AsesorDto, FiltrosAsesoresDto, MiPerfilAsesorDto, ResenaDto, ReunionDto, SolicitudDto } from './asesorias.schemas';
import { ChatService } from './chat.service';

const INCLUIR_REUNION = {
  asesor: { select: { nombre: true, usuarioId: true, email: true } },
  usuario: { select: { nombreCompleto: true, email: true } },
  proyecto: { select: { nombre: true } },
  resena: { select: { id: true } },
} satisfies Prisma.ReunionInclude;
type ReunionCompleta = Prisma.ReunionGetPayload<{ include: typeof INCLUIR_REUNION }>;

const bloqueosDe = (a: Asesor) => (a.bloqueos ?? []) as unknown as BloqueoAgenda[];

const modalidadTexto = (m: Modalidad) => (m === 'VIDEOLLAMADA' ? 'videollamada' : 'presencial');

/** "Juan Pérez Soto" → "Juan P." (las reseñas son públicas) */
function nombreCorto(nombre: string) {
  const [n, a] = nombre.trim().split(/\s+/);
  return a ? `${n} ${a[0]}.` : (n ?? 'Usuario');
}

const quitarAcentos = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/**
 * Directorio de asesores, agenda (disponibilidad calculada en el servidor), solicitudes,
 * reuniones y reseñas. La calificación del asesor es siempre el promedio de sus reseñas.
 */
@Injectable()
export class AsesoriasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly chat: ChatService,
    private readonly proyectos: ProyectosService,
    private readonly notificaciones: NotificacionesService,
    private readonly avisos: AvisosService,
    private readonly eventos: EventosService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  // ───────── Directorio ─────────

  async listarAsesores(f: FiltrosAsesoresDto) {
    const asesores = await this.prisma.asesor.findMany({
      where: {
        activo: true,
        ...(f.especialidad ? { especialidades: { has: f.especialidad } } : {}),
        ...(f.tipoTEId ? { tiposTE: { has: f.tipoTEId } } : {}),
        ...(f.modalidad ? { modalidades: { has: f.modalidad } } : {}),
      },
    });
    const q = f.q ? quitarAcentos(f.q) : '';
    const filtrados = q ? asesores.filter((a) => quitarAcentos([a.nombre, a.titulo, a.comuna, ...a.especialidades].join(' ')).includes(q)) : asesores;
    let lista = await this.conResumen(filtrados);
    if (f.soloDisponibles) lista = lista.filter((a) => a.disponibilidad !== 'SIN_CUPOS');
    lista.sort((a, b) =>
      f.orden === 'experiencia' ? b.aniosExperiencia - a.aniosExperiencia : f.orden === 'tarifa' ? a.tarifaHora - b.tarifaHora : b.calificacion - a.calificacion,
    );
    return lista;
  }

  async especialidades() {
    const filas = await this.prisma.asesor.findMany({ where: { activo: true }, select: { especialidades: true } });
    return [...new Set(filas.flatMap((f) => f.especialidades))].sort((a, b) => a.localeCompare(b, 'es'));
  }

  async obtenerAsesor(u: UsuarioToken, id: string) {
    const [a] = await this.conResumen([await this.cargarAsesor(u, id)]);
    return a!;
  }

  async resenas(u: UsuarioToken, asesorId: string) {
    await this.cargarAsesor(u, asesorId);
    const lista = await this.prisma.resena.findMany({ where: { asesorId }, orderBy: { createdAt: 'desc' }, take: 100 });
    return lista.map((r) => ({
      id: r.id,
      asesorId: r.asesorId,
      usuarioId: r.usuarioId,
      autorNombre: r.autorNombre,
      reunionId: r.reunionId,
      calificacion: r.calificacion,
      comentario: r.comentario,
      aspectos: r.aspectos,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async disponibilidad(u: UsuarioToken, asesorId: string) {
    return this.agenda(await this.cargarAsesor(u, asesorId));
  }

  /** Perfil de asesor vinculado a la cuenta (null si la cuenta no es asesor). */
  async miPerfil(u: UsuarioToken) {
    const a = await this.prisma.asesor.findUnique({ where: { usuarioId: u.id } });
    if (!a) return { asesor: null };
    const [conResumen] = await this.conResumen([a]);
    return { asesor: conResumen! };
  }

  /**
   * El asesor edita su perfil, horario y días bloqueados. Los bloqueos ya terminados se descartan.
   * Las reuniones ya agendadas no se cancelan solas: se informa cuántas caen en días bloqueados.
   */
  async actualizarMiPerfil(u: UsuarioToken, d: MiPerfilAsesorDto) {
    const a = await this.prisma.asesor.findUnique({ where: { usuarioId: u.id } });
    if (!a) throw new ForbiddenException('Tu cuenta no está vinculada a un perfil de asesor');
    await this.validarTipos(d.tiposTE);
    const hoy = fechaLocal(this.env.ZONA_HORARIA, new Date());
    const bloqueos = this.ordenarBloqueos(d.bloqueos).filter((b) => b.hasta >= hoy);
    const actualizado = await this.prisma.asesor.update({
      where: { id: a.id },
      data: { ...d, horario: d.horario as unknown as Prisma.InputJsonValue, bloqueos: bloqueos as unknown as Prisma.InputJsonValue },
    });
    const futuras = await this.prisma.reunion.findMany({ where: { asesorId: a.id, estado: 'AGENDADA', fechaInicio: { gte: new Date() } }, select: { fechaInicio: true } });
    const reunionesEnBloqueos = futuras.filter((r) => diaBloqueado(fechaLocal(this.env.ZONA_HORARIA, r.fechaInicio), bloqueos)).length;
    const [conResumen] = await this.conResumen([actualizado]);
    return { asesor: conResumen!, reunionesEnBloqueos };
  }

  // ───────── Solicitudes ─────────

  async solicitar(u: UsuarioToken, d: SolicitudDto, archivos: ArchivoSubido[]) {
    const asesor = await this.asesorReservable(u, d.asesorId);
    if (d.proyectoId) await this.proyectos.cargar(u, d.proyectoId);
    const conv = await this.prisma.conversacion.create({ data: { usuarioId: u.id, asesorId: asesor.id, proyectoId: d.proyectoId, asunto: d.asunto } });
    let guardados: Awaited<ReturnType<ChatService['subirAdjuntos']>> = [];
    try {
      guardados = await this.chat.subirAdjuntos(conv.id, archivos);
      const solicitud = await this.prisma.$transaction(async (tx) => {
        const mensaje = await this.chat.crearMensaje(tx, {
          conversacionId: conv.id,
          autorId: u.id,
          deAsesor: false,
          texto: `Solicitud de asesoría (${modalidadTexto(d.modalidadPreferida)}): ${d.asunto}\n\n${d.descripcion}`,
          adjuntos: guardados,
        });
        const s = await tx.solicitudAsesoria.create({
          data: {
            usuarioId: u.id,
            asesorId: asesor.id,
            proyectoId: d.proyectoId,
            asunto: d.asunto,
            descripcion: d.descripcion,
            modalidadPreferida: d.modalidadPreferida,
            conversacionId: conv.id,
            mensajeId: mensaje.id,
          },
          include: { mensaje: { include: { adjuntos: true } } },
        });
        if (asesor.usuarioId) {
          await this.notificaciones.crear(
            { usuarioId: asesor.usuarioId, tipo: 'INFO', titulo: 'Nueva solicitud de asesoría', mensaje: `«${d.asunto}»: revisa la solicitud y respóndela desde el chat.`, enlace: `/asesorias/chat/${conv.id}` },
            tx,
          );
        }
        return s;
      });
      this.eventos.emitir([u.id, asesor.usuarioId], { temas: ['chat', 'asesorias'], datos: { conversacionId: conv.id } });
      if (asesor.usuarioId) {
        const solicitante = await this.prisma.user.findUniqueOrThrow({ where: { id: u.id }, select: { nombreCompleto: true } });
        this.avisos.avisar(
          {
            usuarioId: asesor.usuarioId,
            titulo: 'Nueva solicitud de asesoría',
            mensaje: `${solicitante.nombreCompleto} te envió una solicitud de asesoría. Revísala y respóndela desde el chat.`,
            enlace: `/asesorias/chat/${conv.id}`,
          },
          'asesorias',
          { detalle: [['Asunto', d.asunto], ['Modalidad preferida', modalidadTexto(d.modalidadPreferida)], ['Adjuntos', String(guardados.length)]] },
        );
      }
      return this.solicitudDto(solicitud);
    } catch (e) {
      await this.chat.borrarArchivos(guardados);
      await this.prisma.conversacion.delete({ where: { id: conv.id } }).catch(() => undefined);
      throw e;
    }
  }

  /** El asesor acepta o rechaza; la respuesta queda como mensaje en la conversación. */
  async responderSolicitud(u: UsuarioToken, id: string, aceptar: boolean, mensaje?: string) {
    const s = await this.prisma.solicitudAsesoria.findFirst({ where: { id, asesor: { usuarioId: u.id } }, include: { asesor: { select: { nombre: true } } } });
    if (!s) throw new NotFoundException('Solicitud no encontrada');
    if (s.estado !== 'ENVIADA') throw new ConflictException('Esta solicitud ya fue respondida');
    const texto =
      mensaje ||
      (aceptar
        ? 'Hola, gracias por tu solicitud. Acepto la asesoría. Puedes agendar una reunión en los horarios disponibles de mi calendario.'
        : 'Hola, gracias por escribirme. Por ahora no puedo tomar esta asesoría; te sugiero consultar con otro asesor del directorio.');
    const aviso = {
      usuarioId: s.usuarioId,
      tipo: aceptar ? ('EXITO' as const) : ('INFO' as const),
      titulo: aceptar ? 'Solicitud de asesoría aceptada' : 'Solicitud de asesoría no aceptada',
      mensaje: `${s.asesor.nombre} ${aceptar ? 'aceptó' : 'no pudo aceptar'} tu solicitud «${s.asunto}».`,
      enlace: `/asesorias/chat/${s.conversacionId}`,
    };
    const actualizada = await this.prisma.$transaction(async (tx) => {
      const r = await tx.solicitudAsesoria.update({
        where: { id },
        data: { estado: aceptar ? 'ACEPTADA' : 'RECHAZADA', respondidaAt: new Date() },
        include: { mensaje: { include: { adjuntos: true } } },
      });
      await this.chat.crearMensaje(tx, { conversacionId: s.conversacionId, autorId: u.id, deAsesor: true, texto });
      await this.notificaciones.crear(aviso, tx);
      return r;
    });
    this.eventos.emitir([s.usuarioId, u.id], { temas: ['chat', 'asesorias'], datos: { conversacionId: s.conversacionId } });
    this.avisos.avisar(
      { ...aviso, mensaje: `${aviso.mensaje}${aceptar ? ' Ya puedes agendar una reunión en su calendario.' : ''}` },
      'asesorias',
      { detalle: [['Respuesta', texto]] },
    );
    return this.solicitudDto(actualizada);
  }

  // ───────── Reuniones ─────────

  async listarReuniones(u: UsuarioToken) {
    await this.cerrarVencidas();
    const lista = await this.prisma.reunion.findMany({
      where: { OR: [{ usuarioId: u.id }, { asesor: { usuarioId: u.id } }] },
      include: INCLUIR_REUNION,
      orderBy: { fechaInicio: 'asc' },
      take: 500,
    });
    return lista.map((r) => this.reunionDto(u, r));
  }

  async obtenerReunion(u: UsuarioToken, id: string) {
    await this.cerrarVencidas();
    return this.reunionDto(u, await this.cargarReunion(u, id));
  }

  async agendar(u: UsuarioToken, d: ReunionDto) {
    const asesor = await this.asesorReservable(u, d.asesorId);
    if (!asesor.modalidades.includes(d.modalidad)) throw new BadRequestException('El asesor no ofrece esta modalidad');
    if (d.proyectoId) await this.proyectos.cargar(u, d.proyectoId);
    const inicio = new Date(d.fechaInicio);
    const libre = (await this.agenda(asesor)).some((dia) => dia.slots.some((s) => s.disponible && new Date(s.inicio).getTime() === inicio.getTime()));
    if (!libre) throw new ConflictException('El bloque seleccionado ya no está disponible');

    try {
      const reunion = await this.prisma.$transaction(async (tx) => {
        const r = await tx.reunion.create({
          data: {
            usuarioId: u.id,
            asesorId: asesor.id,
            proyectoId: d.proyectoId,
            tema: d.tema,
            fechaInicio: inicio,
            duracionMin: DURACION_SLOT_MIN,
            modalidad: d.modalidad,
            direccion: d.modalidad === 'PRESENCIAL' ? d.direccion : null,
          },
          include: INCLUIR_REUNION,
        });
        const quien = d.modalidad === 'VIDEOLLAMADA' ? 'Videollamada' : 'Reunión presencial';
        await this.notificaciones.crear({ usuarioId: u.id, tipo: 'EXITO', titulo: 'Reunión agendada', mensaje: `${quien} con ${asesor.nombre}.`, enlace: '/asesorias/reuniones' }, tx);
        if (asesor.usuarioId) {
          await this.notificaciones.crear(
            { usuarioId: asesor.usuarioId, tipo: 'INFO', titulo: 'Nueva reunión agendada', mensaje: `${quien} con ${r.usuario.nombreCompleto}: «${d.tema}».`, enlace: '/asesorias/reuniones' },
            tx,
          );
        }
        return r;
      });
      this.avisarReunion(reunion, 'agendada');
      return this.reunionDto(u, reunion);
    } catch (e) {
      // Índice único parcial: otra persona reservó el mismo bloque en paralelo
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('El bloque seleccionado ya no está disponible');
      throw e;
    }
  }

  async cancelar(u: UsuarioToken, id: string) {
    const r = await this.cargarReunion(u, id);
    if (r.estado !== 'AGENDADA') throw new BadRequestException('Solo se pueden cancelar reuniones agendadas');
    const porAsesor = r.usuarioId !== u.id;
    await this.prisma.$transaction(async (tx) => {
      await tx.reunion.update({ where: { id }, data: { estado: 'CANCELADA', canceladaPorAsesor: porAsesor } });
      const otro = porAsesor ? r.usuarioId : r.asesor.usuarioId;
      if (otro) {
        await this.notificaciones.crear(
          {
            usuarioId: otro,
            tipo: 'ALERTA',
            titulo: 'Reunión cancelada',
            mensaje: `${porAsesor ? r.asesor.nombre : r.usuario.nombreCompleto} canceló la reunión «${r.tema}».`,
            enlace: '/asesorias/reuniones',
          },
          tx,
        );
      }
    });
    this.avisarReunion({ ...r, estado: 'CANCELADA' }, 'cancelada', porAsesor ? 'asesor' : 'usuario');
  }

  /** Al cerrar la videollamada. Las reuniones también se cierran solas al terminar su horario. */
  async finalizar(u: UsuarioToken, id: string) {
    const r = await this.cargarReunion(u, id);
    if (r.estado !== 'AGENDADA') return;
    if (r.fechaInicio.getTime() - 15 * 60_000 > Date.now()) throw new BadRequestException('La reunión aún no comienza');
    await this.prisma.reunion.update({ where: { id }, data: { estado: 'FINALIZADA' } });
  }

  async calificar(u: UsuarioToken, reunionId: string, d: ResenaDto) {
    await this.cerrarVencidas();
    const r = await this.prisma.reunion.findFirst({ where: { id: reunionId, usuarioId: u.id }, include: INCLUIR_REUNION });
    if (!r) throw new NotFoundException('Reunión no encontrada');
    if (r.estado !== 'FINALIZADA') throw new BadRequestException('Solo puedes calificar reuniones finalizadas');
    if (r.resena) throw new ConflictException('Esta asesoría ya fue calificada');
    const usuario = await this.prisma.user.findUniqueOrThrow({ where: { id: u.id }, select: { nombreCompleto: true } });
    try {
      const resena = await this.prisma.resena.create({
        data: { asesorId: r.asesorId, usuarioId: u.id, autorNombre: nombreCorto(usuario.nombreCompleto), reunionId, calificacion: d.calificacion, comentario: d.comentario, aspectos: d.aspectos },
      });
      if (r.asesor.usuarioId) {
        const aviso = { usuarioId: r.asesor.usuarioId, titulo: 'Nueva reseña', mensaje: `Recibiste ${d.calificacion} ★ por «${r.tema}».`, enlace: `/asesorias/asesores/${r.asesorId}` };
        await this.notificaciones.crear({ ...aviso, tipo: 'INFO' });
        this.avisos.avisar(aviso, 'asesorias');
      }
      return { id: resena.id, calificacion: resena.calificacion, createdAt: resena.createdAt.toISOString() };
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Esta asesoría ya fue calificada');
      throw e;
    }
  }

  // ───────── Administración ─────────

  async listarTodos() {
    const asesores = await this.prisma.asesor.findMany({ orderBy: { nombre: 'asc' } });
    const calif = await this.calificaciones(asesores.map((a) => a.id));
    return asesores.map((a) => this.asesorDto(a, calif.get(a.id)));
  }

  async crearAsesor(d: AsesorDto) {
    await this.validarTipos(d.tiposTE);
    try {
      const a = await this.prisma.asesor.create({
        data: {
          ...d,
          horario: d.horario as unknown as Prisma.InputJsonValue,
          bloqueos: this.ordenarBloqueos(d.bloqueos ?? []) as unknown as Prisma.InputJsonValue,
          usuarioId: await this.cuentaPorEmail(d.email),
        },
      });
      return this.asesorDto(a);
    } catch (e) {
      throw this.errorEmail(e);
    }
  }

  async actualizarAsesor(id: string, d: AsesorDto) {
    const actual = await this.prisma.asesor.findUnique({ where: { id } });
    if (!actual) throw new NotFoundException('Asesor no encontrado');
    await this.validarTipos(d.tiposTE);
    try {
      const usuarioId = d.email === actual.email && actual.usuarioId ? actual.usuarioId : await this.cuentaPorEmail(d.email, id);
      const a = await this.prisma.asesor.update({
        where: { id },
        data: {
          ...d,
          horario: d.horario as unknown as Prisma.InputJsonValue,
          bloqueos: d.bloqueos ? (this.ordenarBloqueos(d.bloqueos) as unknown as Prisma.InputJsonValue) : undefined,
          usuarioId,
        },
      });
      const calif = await this.calificaciones([id]);
      return this.asesorDto(a, calif.get(id));
    } catch (e) {
      throw this.errorEmail(e);
    }
  }

  /** Solo se elimina un asesor sin historial; con historial se desactiva. */
  async eliminarAsesor(id: string) {
    const a = await this.prisma.asesor.findUnique({ where: { id }, include: { _count: { select: { reuniones: true, conversaciones: true } } } });
    if (!a) throw new NotFoundException('Asesor no encontrado');
    if (a._count.reuniones || a._count.conversaciones) throw new ConflictException('El asesor tiene reuniones o conversaciones. Desactívalo en su lugar.');
    await this.prisma.asesor.delete({ where: { id } });
  }

  // ───────── Internos ─────────

  /** Marca como finalizadas las reuniones agendadas cuyo horario ya terminó. */
  private async cerrarVencidas() {
    await this.prisma.$executeRaw`UPDATE "Reunion" SET "estado" = 'FINALIZADA', "updatedAt" = now()
      WHERE "estado" = 'AGENDADA' AND "fechaInicio" + ("duracionMin" * interval '1 minute') < now()`;
  }

  private async cargarAsesor(u: UsuarioToken, id: string): Promise<Asesor> {
    const a = await this.prisma.asesor.findUnique({ where: { id } });
    if (!a || (!a.activo && u.rol !== 'ADMIN')) throw new NotFoundException('Asesor no encontrado');
    return a;
  }

  private async asesorReservable(u: UsuarioToken, id: string): Promise<Asesor> {
    const a = await this.prisma.asesor.findFirst({ where: { id, activo: true } });
    if (!a) throw new NotFoundException('Asesor no encontrado');
    if (a.usuarioId === u.id) throw new BadRequestException('No puedes solicitar una asesoría a tu propio perfil');
    return a;
  }

  private async cargarReunion(u: UsuarioToken, id: string): Promise<ReunionCompleta> {
    const r = await this.prisma.reunion.findFirst({ where: { id, OR: [{ usuarioId: u.id }, { asesor: { usuarioId: u.id } }] }, include: INCLUIR_REUNION });
    if (!r) throw new NotFoundException('Reunión no encontrada');
    return r;
  }

  private async agenda(a: Asesor) {
    const reservadas = await this.prisma.reunion.findMany({ where: { asesorId: a.id, estado: 'AGENDADA', fechaInicio: { gte: new Date() } }, select: { fechaInicio: true } });
    return calcularAgenda(a.horario as unknown as BloqueHorario[], reservadas.map((r) => r.fechaInicio), this.env.ZONA_HORARIA, new Date(), DIAS_AGENDA, bloqueosDe(a));
  }

  private async calificaciones(ids: string[]) {
    const grupos = await this.prisma.resena.groupBy({ by: ['asesorId'], where: { asesorId: { in: ids } }, _avg: { calificacion: true }, _count: { _all: true } });
    return new Map(grupos.map((g) => [g.asesorId, { promedio: g._avg.calificacion ?? 0, total: g._count._all }]));
  }

  private async conResumen(asesores: Asesor[]) {
    if (!asesores.length) return [];
    const ids = asesores.map((a) => a.id);
    const [calif, reservadas] = await Promise.all([
      this.calificaciones(ids),
      this.prisma.reunion.findMany({ where: { asesorId: { in: ids }, estado: 'AGENDADA', fechaInicio: { gte: new Date() } }, select: { asesorId: true, fechaInicio: true } }),
    ]);
    return asesores.map((a) => {
      const agenda = calcularAgenda(
        a.horario as unknown as BloqueHorario[],
        reservadas.filter((r) => r.asesorId === a.id).map((r) => r.fechaInicio),
        this.env.ZONA_HORARIA,
        new Date(),
        DIAS_AGENDA,
        bloqueosDe(a),
      );
      return { ...this.asesorDto(a, calif.get(a.id)), ...resumenDisponibilidad(agenda) };
    });
  }

  private asesorDto(a: Asesor, c?: { promedio: number; total: number }) {
    return {
      id: a.id,
      nombre: a.nombre,
      titulo: a.titulo,
      email: a.email,
      bio: a.bio,
      especialidades: a.especialidades,
      tiposTE: a.tiposTE,
      aniosExperiencia: a.aniosExperiencia,
      region: a.region,
      comuna: a.comuna,
      modalidades: a.modalidades,
      tarifaHora: a.tarifaHora,
      horario: a.horario as unknown as BloqueHorario[],
      bloqueos: bloqueosDe(a),
      activo: a.activo,
      cuentaVinculada: !!a.usuarioId,
      calificacion: Math.round((c?.promedio ?? 0) * 10) / 10,
      totalResenas: c?.total ?? 0,
    };
  }

  private ordenarBloqueos(b: BloqueoAgenda[]): BloqueoAgenda[] {
    return [...b].sort((x, y) => x.desde.localeCompare(y.desde));
  }

  // ───────── Avisos por correo ─────────

  /**
   * Reuniones agendadas que empiezan dentro de las próximas 24 h y aún no tienen recordatorio.
   * Se marca antes de enviar (condicional) para que dos instancias no envíen dos veces.
   * No se recuerdan las reservadas con menos de 2 h de anticipación (ya recibieron la confirmación).
   */
  async enviarRecordatorios(ahora = new Date()): Promise<number> {
    const candidatas = await this.prisma.reunion.findMany({
      where: { estado: 'AGENDADA', recordatorioAt: null, fechaInicio: { gt: ahora, lte: new Date(ahora.getTime() + 24 * 3_600_000) } },
      include: INCLUIR_REUNION,
      take: 200,
    });
    let enviadas = 0;
    for (const r of candidatas) {
      const { count } = await this.prisma.reunion.updateMany({ where: { id: r.id, recordatorioAt: null }, data: { recordatorioAt: ahora } });
      if (count === 0) continue;
      if (r.fechaInicio.getTime() - r.createdAt.getTime() < 2 * 3_600_000) continue;
      const mensaje = `Tu reunión «${r.tema}» es ${this.avisos.fechaHora(r.fechaInicio)}.`;
      for (const usuarioId of [r.usuarioId, r.asesor.usuarioId]) {
        if (usuarioId) await this.notificaciones.crear({ usuarioId, tipo: 'INFO', titulo: 'Recordatorio de reunión', mensaje, enlace: '/asesorias/reuniones' });
      }
      this.avisarReunion(r, 'recordatorio');
      enviadas++;
    }
    return enviadas;
  }

  /** Correo con el evento de calendario (.ics) a ambas partes de la reunión. */
  private avisarReunion(r: ReunionCompleta, tipo: 'agendada' | 'cancelada' | 'recordatorio', canceladaPor?: 'usuario' | 'asesor') {
    const enlaceVideo = this.enlaceVideo(r);
    const lugar = r.modalidad === 'VIDEOLLAMADA' ? (enlaceVideo ?? 'Videollamada (enlace en la plataforma)') : (r.direccion ?? 'Presencial');
    const detalle: [string, string][] = [
      ['Tema', r.tema],
      ['Fecha', this.avisos.fechaHora(r.fechaInicio)],
      ['Duración', `${r.duracionMin} min`],
      ['Modalidad', r.modalidad === 'VIDEOLLAMADA' ? 'Videollamada' : 'Presencial'],
      [r.modalidad === 'VIDEOLLAMADA' ? 'Enlace' : 'Dirección', lugar],
      ...(r.proyecto ? ([['Proyecto', r.proyecto.nombre]] as [string, string][]) : []),
    ];
    const ics = generarIcs({
      uid: `reunion-${r.id}@electricos-sec`,
      inicio: r.fechaInicio,
      duracionMin: r.duracionMin,
      titulo: `Asesoría: ${r.tema}`,
      descripcion: `Asesoría entre ${r.usuario.nombreCompleto} y ${r.asesor.nombre}.${enlaceVideo ? `\nVideollamada: ${enlaceVideo}` : ''}`,
      ubicacion: lugar,
      url: this.avisos.url('/asesorias/reuniones'),
      secuencia: tipo === 'cancelada' ? 1 : 0,
      cancelado: tipo === 'cancelada',
    });
    const extra: ExtraCorreo = {
      detalle,
      adjuntos: [{ nombre: tipo === 'cancelada' ? 'cancelacion.ics' : 'reunion.ics', contenido: ics, tipo: `text/calendar; charset=utf-8; method=${tipo === 'cancelada' ? 'CANCEL' : 'PUBLISH'}` }],
    };
    const titulos = { agendada: 'Reunión agendada', cancelada: 'Reunión cancelada', recordatorio: 'Recordatorio: tu reunión es mañana' };
    const titulo = tipo === 'recordatorio' && r.fechaInicio.getTime() - Date.now() < 12 * 3_600_000 ? 'Recordatorio: tu reunión es pronto' : titulos[tipo];
    const mensajePara = (otro: string) =>
      tipo === 'agendada'
        ? `Quedó agendada tu reunión con ${otro}. Agrégala a tu calendario con el archivo adjunto.`
        : tipo === 'cancelada'
          ? `${canceladaPor === 'asesor' ? r.asesor.nombre : r.usuario.nombreCompleto} canceló la reunión. El archivo adjunto la quita de tu calendario.`
          : `Te recordamos tu reunión con ${otro}.`;

    // Al cancelar se avisa solo a la otra parte
    if (canceladaPor !== 'usuario') {
      this.avisos.avisar({ usuarioId: r.usuarioId, titulo, mensaje: mensajePara(r.asesor.nombre), enlace: '/asesorias/reuniones' }, 'asesorias', extra);
    }
    if (canceladaPor !== 'asesor') {
      const aviso = { titulo, mensaje: mensajePara(r.usuario.nombreCompleto), enlace: '/asesorias/reuniones' };
      if (r.asesor.usuarioId) this.avisos.avisar({ ...aviso, usuarioId: r.asesor.usuarioId }, 'asesorias', extra);
      else this.avisos.enviarA(r.asesor.email, { ...correoAviso(r.asesor.nombre, aviso.titulo, aviso.mensaje, null, detalle), adjuntos: extra.adjuntos });
    }
  }

  private enlaceVideo(r: { id: string; modalidad: Modalidad }) {
    return r.modalidad === 'VIDEOLLAMADA' && this.env.VIDEO_URL_BASE ? `${this.env.VIDEO_URL_BASE.replace(/\/+$/, '')}/ElectricosSEC-${r.id}` : null;
  }

  private reunionDto(u: UsuarioToken, r: ReunionCompleta) {
    const comoAsesor = r.usuarioId !== u.id;
    return {
      id: r.id,
      usuarioId: r.usuarioId,
      asesorId: r.asesorId,
      proyectoId: r.proyectoId,
      // El asesor no tiene acceso al proyecto: solo ve su nombre
      proyectoNombre: r.proyecto?.nombre ?? null,
      tema: r.tema,
      fechaInicio: r.fechaInicio.toISOString(),
      duracionMin: r.duracionMin,
      modalidad: r.modalidad,
      direccion: r.direccion,
      estado: r.estado,
      calificada: !!r.resena,
      canceladaPorAsesor: r.canceladaPorAsesor,
      enlaceVideo: this.enlaceVideo(r),
      comoAsesor,
      asesorNombre: r.asesor.nombre,
      usuarioNombre: r.usuario.nombreCompleto,
    };
  }

  private solicitudDto(s: Prisma.SolicitudAsesoriaGetPayload<{ include: { mensaje: { include: { adjuntos: true } } } }>) {
    return {
      id: s.id,
      usuarioId: s.usuarioId,
      asesorId: s.asesorId,
      proyectoId: s.proyectoId,
      asunto: s.asunto,
      descripcion: s.descripcion,
      modalidadPreferida: s.modalidadPreferida,
      estado: s.estado,
      conversacionId: s.conversacionId,
      createdAt: s.createdAt.toISOString(),
      adjuntos: (s.mensaje?.adjuntos ?? []).map((a) => ({ id: a.id, nombreOriginal: a.nombreOriginal, mimeType: a.mimeType, tamano: a.tamano })),
    };
  }

  private async validarTipos(ids: string[]) {
    if (!ids.length) return;
    const n = await this.prisma.tipoTE.count({ where: { id: { in: ids } } });
    if (n !== new Set(ids).size) throw new BadRequestException('Hay tipos de declaración que no existen');
  }

  /** Vincula el perfil con la cuenta que tenga ese correo (si existe y no es de otro asesor). */
  private async cuentaPorEmail(email: string, asesorId?: string): Promise<string | null> {
    const u = await this.prisma.user.findUnique({ where: { email }, select: { id: true, perfilAsesor: { select: { id: true } } } });
    if (!u) return null;
    if (u.perfilAsesor && u.perfilAsesor.id !== asesorId) throw new ConflictException('Esa cuenta ya está vinculada a otro asesor');
    return u.id;
  }

  private errorEmail(e: unknown) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return new ConflictException('Ya existe un asesor con ese correo');
    return e instanceof Error ? e : new ForbiddenException();
  }
}
