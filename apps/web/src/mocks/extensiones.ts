import type { Extension, SolicitudExtension } from '@/types/extension';

export const extensionesSeed: Extension[] = [
  {
    id: 'ext-001',
    slug: 'conductores',
    nombre: 'Dimensionamiento de conductores',
    descripcionCorta: 'Sección de conductores por capacidad de corriente, caída de tensión, protección y cortocircuito (NCh Elec 4/2003 · RIC).',
    descripcion:
      'Calcula la sección de alimentadores y circuitos a partir de la potencia o corriente de diseño, considerando el método de instalación, la temperatura, la agrupación de circuitos, la caída de tensión, la coordinación con la protección y el esfuerzo térmico de cortocircuito. Incluye listado de circuitos exportable y conversor mm² ↔ AWG.',
    caracteristicas: [
      'Sistemas monofásicos, bifásicos y trifásicos; cobre o aluminio',
      'Métodos de instalación A1 a F con factores de temperatura y agrupamiento',
      'Verificación de caída de tensión, protección (Ib ≤ In ≤ Iz) y cortocircuito',
      'Listado de circuitos exportable a Excel y conversor mm² ↔ AWG',
    ],
  },
  {
    id: 'ext-005',
    slug: 'disipacion-termica',
    nombre: 'Disipación térmica de tableros',
    descripcionCorta: 'Calentamiento del aire interior de tableros BT y ventilación necesaria (IEC TR 60890).',
    descripcion:
      'Calcula el calentamiento del aire interior de un tablero por las pérdidas de sus equipos, la capacidad máxima de disipación de la envolvente y, si no alcanza, la ventilación natural, forzada o la climatización necesaria.',
    caracteristicas: [
      'Método de IEC TR 60890:2022 con 7 tipos de montaje y tabiques',
      'Pérdidas por equipo a su corriente de operación',
      'Dimensionamiento de ventilación natural, forzada (Anexo K) o climatización',
      'Curva de temperatura por altura y listado exportable',
    ],
  },
  {
    id: 'ext-002',
    slug: 'caida-tension',
    nombre: 'Cálculo de caída de tensión',
    descripcionCorta: 'Verifica la caída de tensión en alimentadores y circuitos.',
    descripcion:
      'Determina la caída de tensión porcentual de un circuito monofásico o trifásico según su longitud, sección, material y corriente, comparándola con el límite admisible.',
    caracteristicas: [
      'Circuitos monofásicos y trifásicos',
      'Conductores de cobre o aluminio',
      'Comparación con límite admisible configurable',
    ],
  },
  {
    id: 'ext-003',
    slug: 'cortocircuito',
    nombre: 'Corriente de cortocircuito',
    descripcionCorta: 'Estimación de la corriente de cortocircuito en el punto de instalación.',
    descripcion:
      'Estima la corriente de cortocircuito trifásica y monofásica a partir de los datos del transformador o empalme y de la impedancia de los conductores.',
    caracteristicas: [
      'Datos de transformador o red',
      'Impedancia de alimentadores',
      'Verificación de capacidad de ruptura de protecciones',
    ],
  },
  {
    id: 'ext-004',
    slug: 'alumbrado',
    nombre: 'Cálculo de alumbrado',
    descripcionCorta: 'Diseño de iluminación interior estilo Dialux con vista de grilla del recinto.',
    descripcion:
      'Define las dimensiones del recinto, el tipo de luminaria y el nivel de iluminación objetivo para obtener la cantidad y distribución de luminarias.',
    caracteristicas: [
      'Dimensiones del recinto y alturas de trabajo',
      'Catálogo de luminarias y reflectancias',
      'Vista en grilla de la distribución',
    ],
  },
];

export const solicitudesExtensionSeed: SolicitudExtension[] = [
  {
    id: 'sol-001',
    usuarioId: 'u-001',
    extensionId: 'ext-001',
    estado: 'activa',
    comentario: 'Para dimensionar alimentadores de proyectos TE1.',
    fechaSolicitud: '2026-04-02T10:00:00.000Z',
    fechaResolucion: '2026-04-03T09:00:00.000Z',
  },
  {
    id: 'sol-002',
    usuarioId: 'u-001',
    extensionId: 'ext-002',
    estado: 'activa',
    fechaSolicitud: '2026-04-02T10:05:00.000Z',
    fechaResolucion: '2026-04-03T09:01:00.000Z',
  },
  {
    id: 'sol-003',
    usuarioId: 'u-001',
    extensionId: 'ext-003',
    estado: 'pendiente',
    comentario: 'Necesito verificar protecciones en un tablero industrial.',
    fechaSolicitud: '2026-10-20T15:30:00.000Z',
  },
  {
    id: 'sol-004',
    usuarioId: 'u-004',
    extensionId: 'ext-004',
    estado: 'pendiente',
    comentario: 'Proyecto de iluminación para oficinas.',
    fechaSolicitud: '2026-10-22T12:00:00.000Z',
  },
  {
    id: 'sol-005',
    usuarioId: 'u-004',
    extensionId: 'ext-003',
    estado: 'rechazada',
    fechaSolicitud: '2026-07-01T12:00:00.000Z',
    fechaResolucion: '2026-07-02T12:00:00.000Z',
    motivoRechazo: 'Extensión en etapa de validación técnica. Vuelve a solicitarla más adelante.',
  },
  {
    id: 'sol-006',
    usuarioId: 'u-001',
    extensionId: 'ext-005',
    estado: 'activa',
    comentario: 'Verificación térmica de tableros de fuerza.',
    fechaSolicitud: '2026-11-02T10:00:00.000Z',
    fechaResolucion: '2026-11-03T09:00:00.000Z',
  },
];
