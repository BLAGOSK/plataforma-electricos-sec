import { armarExpediente, nombreZipExpediente, type ArchivoExpediente, type DatosExpediente } from '@electricos/shared';
import { db, guardarDb, nuevoId } from '@/mocks/db';
import type { CategoriaDocumento, Documento, EsquemaRevision, NuevaRevisionPayload, NuevoDocumentoPayload } from '@/types/documento';
import { estadosProyecto } from '@/utils/estados';
import { archivoDesdeFile, archivoDisponible } from './archivos';
import { categoriaApi, documentoDesdeApi, esquemaApi, type DocumentoApi } from './api/proyectos';
import { emitirCambio } from './eventos';
import { http, httpArchivo, USE_MOCKS } from './http';
import { clonar, delay, ServiceError } from './mockDelay';

function porId(id: string): Documento {
  const d = db.documentos.find((x) => x.id === id);
  if (!d) throw new ServiceError('Documento no encontrado', 404);
  return d;
}

function nombreAutor(usuarioId: string): string {
  return db.usuarios.find((u) => u.id === usuarioId)?.nombre ?? 'Usuario';
}

function tocarProyecto(proyectoId: string) {
  const p = db.proyectos.find((x) => x.id === proyectoId);
  if (p) {
    p.fechaActualizacion = new Date().toISOString();
    // Subir documentación a un borrador lo pasa a "en desarrollo".
    if (p.estado === 'borrador') p.estado = 'en_desarrollo';
  }
}

/** Revisión inicial según el esquema: "A" o "0". */
export function revisionInicial(esquema: EsquemaRevision): string {
  return esquema === 'letras' ? 'A' : '0';
}

/** Siguiente revisión sugerida: A→B…Z→AA, 0→1… */
export function siguienteRevision(esquema: EsquemaRevision, actual?: string): string {
  if (!actual) return revisionInicial(esquema);
  if (esquema === 'numeros') return String((Number(actual) || 0) + 1);
  const letras = actual.toUpperCase().split('');
  let i = letras.length - 1;
  while (i >= 0) {
    if (letras[i] !== 'Z') {
      letras[i] = String.fromCharCode(letras[i]!.charCodeAt(0) + 1);
      return letras.join('');
    }
    letras[i] = 'A';
    i--;
  }
  return 'A' + letras.join('');
}

export function revisionValida(esquema: EsquemaRevision, numero: string): boolean {
  return esquema === 'letras' ? /^[A-Z]{1,2}$/.test(numero) : /^\d{1,3}$/.test(numero);
}

/** Expediente descargable: archivo ZIP y nombre sugerido. */
export interface ArchivoDescarga {
  blob: Blob;
  nombre: string;
}

const ETIQUETA_CATEGORIA: Record<CategoriaDocumento, string> = {
  planos: 'Planos',
  memoria_calculo: 'Memoria de cálculo',
  fotografias: 'Fotografías',
  cuadros_carga: 'Cuadros de carga',
  certificados: 'Certificados',
  otros: 'Otros',
};
const ORDEN_CATEGORIA = Object.keys(ETIQUETA_CATEGORIA) as CategoriaDocumento[];

async function leerArchivoMock(url: string): Promise<ArchivoExpediente> {
  if (!archivoDisponible({ url })) return null;
  try {
    const r = await fetch(url);
    return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

const documentosMock = {
  /** Expediente ZIP del proyecto (revisión vigente de cada documento + índice). */
  async expediente(proyectoId: string): Promise<ArchivoDescarga> {
    await delay(200);
    const p = db.proyectos.find((x) => x.id === proyectoId);
    if (!p) throw new ServiceError('Proyecto no encontrado', 404);
    const tipo = db.tiposTE.find((t) => t.id === p.tipoTEId);
    const docs = db.documentos
      .filter((d) => d.proyectoId === proyectoId && d.revisiones.length)
      .sort((a, b) => ORDEN_CATEGORIA.indexOf(a.categoria) - ORDEN_CATEGORIA.indexOf(b.categoria));
    const datos: DatosExpediente = {
      codigo: p.codigo,
      nombre: p.nombre,
      tipoTE: tipo ? `${tipo.codigo} · ${tipo.nombre}` : '',
      estado: estadosProyecto[p.estado].label,
      propietario: nombreAutor(p.usuarioId),
      cliente: [p.cliente.nombre, p.cliente.rut].filter(Boolean).join(' · '),
      direccion: `${p.direccion}, ${p.comuna}, ${p.region}`,
      potenciaKw: p.potenciaKw,
      folioSec: p.folioSec,
      requisitos: (tipo?.documentosRequeridos ?? []).map((r) => ({ nombre: r.nombre, obligatorio: r.obligatorio, documento: docs.find((d) => d.requisitoId === r.id)?.nombre })),
      documentos: docs.map((d) => {
        const r = d.revisiones.at(-1)!;
        return {
          nombre: d.nombre,
          categoria: ETIQUETA_CATEGORIA[d.categoria],
          revision: r.numero,
          comentario: r.comentario,
          archivoNombre: r.archivo.nombre,
          fecha: r.fecha,
          autor: r.autorNombre,
          tamano: r.archivo.tamano,
          requisito: tipo?.documentosRequeridos.find((x) => x.id === d.requisitoId)?.nombre,
        };
      }),
      generado: new Date(),
    };
    const archivos = await Promise.all(docs.map((d) => leerArchivoMock(d.revisiones.at(-1)!.archivo.url)));
    return { blob: new Blob([armarExpediente(datos, archivos)], { type: 'application/zip' }), nombre: nombreZipExpediente(datos) };
  },


  async listarPorProyecto(proyectoId: string): Promise<Documento[]> {
    await delay(150);
    return clonar(db.documentos.filter((d) => d.proyectoId === proyectoId));
  },

  async obtener(id: string): Promise<Documento> {
    await delay(120);
    return clonar(porId(id));
  },

  async crear(proyectoId: string, usuarioId: string, payload: NuevoDocumentoPayload): Promise<Documento> {
    await delay(600);
    const numero = payload.numeroRevision.trim().toUpperCase();
    if (!revisionValida(payload.esquemaRevision, numero)) throw new ServiceError('Número de revisión no válido');
    const ahora = new Date().toISOString();
    const documento: Documento = {
      id: nuevoId('doc'),
      proyectoId,
      nombre: payload.nombre.trim(),
      categoria: payload.categoria,
      requisitoId: payload.requisitoId || undefined,
      esquemaRevision: payload.esquemaRevision,
      fechaCreacion: ahora,
      revisiones: [
        {
          id: nuevoId('rev'),
          numero,
          comentario: payload.comentario.trim() || 'Emisión inicial.',
          archivo: archivoDesdeFile(payload.archivo),
          fecha: ahora,
          autorNombre: nombreAutor(usuarioId),
        },
      ],
    };
    db.documentos.push(documento);
    tocarProyecto(proyectoId);
    guardarDb();
    emitirCambio('proyectos');
    return clonar(documento);
  },

  async subirRevision(documentoId: string, usuarioId: string, payload: NuevaRevisionPayload): Promise<Documento> {
    await delay(600);
    const doc = porId(documentoId);
    const numero = payload.numero.trim().toUpperCase();
    if (!revisionValida(doc.esquemaRevision, numero)) throw new ServiceError('Número de revisión no válido');
    if (doc.revisiones.some((r) => r.numero === numero)) {
      throw new ServiceError(`La revisión ${numero} ya existe para este documento`, 409);
    }
    if (!payload.comentario.trim()) throw new ServiceError('Describe los cambios de esta revisión');
    doc.revisiones.push({
      id: nuevoId('rev'),
      numero,
      comentario: payload.comentario.trim(),
      archivo: archivoDesdeFile(payload.archivo),
      fecha: new Date().toISOString(),
      autorNombre: nombreAutor(usuarioId),
    });
    tocarProyecto(doc.proyectoId);
    guardarDb();
    emitirCambio('proyectos');
    return clonar(doc);
  },

  async eliminar(documentoId: string): Promise<void> {
    await delay(300);
    const doc = porId(documentoId);
    db.documentos = db.documentos.filter((d) => d.id !== documentoId);
    tocarProyecto(doc.proyectoId);
    guardarDb();
    emitirCambio('proyectos');
  },
};

/** Documentos en la API: los archivos se guardan en el almacenamiento S3 y se ven con URLs temporales. */
const documentosApi: typeof documentosMock = {
  async expediente(proyectoId) {
    return httpArchivo(`/proyectos/${encodeURIComponent(proyectoId)}/expediente`, 'expediente.zip');
  },
  async listarPorProyecto(proyectoId) {
    return (await http<DocumentoApi[]>(`/proyectos/${encodeURIComponent(proyectoId)}/documentos`)).map(documentoDesdeApi);
  },
  async obtener(id) {
    return documentoDesdeApi(await http<DocumentoApi>(`/documentos/${encodeURIComponent(id)}`));
  },
  async crear(proyectoId, _usuarioId, payload) {
    const f = new FormData();
    f.set('nombre', payload.nombre.trim());
    f.set('categoria', categoriaApi(payload.categoria));
    if (payload.requisitoId) f.set('documentoRequeridoId', payload.requisitoId);
    f.set('esquemaRevision', esquemaApi(payload.esquemaRevision));
    f.set('codigo', payload.numeroRevision.trim().toUpperCase());
    f.set('comentario', payload.comentario.trim());
    f.set('archivo', payload.archivo);
    const d = documentoDesdeApi(await http<DocumentoApi>(`/proyectos/${encodeURIComponent(proyectoId)}/documentos`, { method: 'POST', body: f }));
    emitirCambio('proyectos');
    return d;
  },
  async subirRevision(documentoId, _usuarioId, payload) {
    const f = new FormData();
    f.set('codigo', payload.numero.trim().toUpperCase());
    f.set('comentario', payload.comentario.trim());
    f.set('archivo', payload.archivo);
    const d = documentoDesdeApi(await http<DocumentoApi>(`/documentos/${encodeURIComponent(documentoId)}/revisiones`, { method: 'POST', body: f }));
    emitirCambio('proyectos');
    return d;
  },
  async eliminar(documentoId) {
    await http(`/documentos/${encodeURIComponent(documentoId)}`, { method: 'DELETE' });
    emitirCambio('proyectos');
  },
};

export const documentosService = USE_MOCKS ? documentosMock : documentosApi;
