import type { Extension, SolicitudExtension } from '@/types/extension';

export const extensionesSeed: Extension[] = [
  {
    id: 'ext-001',
    slug: 'conductores',
    nombre: 'Dimensionamiento de conductores',
    descripcionCorta: 'Sección de conductores por capacidad de corriente, caída de tensión, protección y cortocircuito (NCh Elec 4/2003 · RIC).',
    descripcion:
      'Calcula la sección de alimentadores y circuitos a partir de la potencia o corriente de diseño, según el RIC N°04 (método de instalación, temperatura y cantidad de conductores), la caída de tensión, la coordinación con la protección y el esfuerzo térmico de cortocircuito. Incluye listado de circuitos exportable y conversor mm² ↔ AWG.',
    caracteristicas: [
      'Sistemas monofásicos, bifásicos y trifásicos; cobre en series mm² y AWG',
      'Tabla Nº4.4 del RIC N°04 (métodos A1 a F) con factores fn y ft',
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
    descripcionCorta: 'Caída de tensión por tramo y acumulada desde el empalme (RIC N°03 §5.1.3: 3 % alimentadores, 5 % total).',
    descripcion:
      'Verifica la caída de tensión de alimentadores, subalimentadores y circuitos en serie, con resistencia a temperatura de servicio y reactancia, conductores de cobre o aluminio y conductores en paralelo. Sugiere la sección mínima por tramo y genera la memoria de cálculo en Excel o PDF.',
    caracteristicas: [
      'Ruta completa empalme → tablero → circuito, en 1Ø, 2Ø y 3Ø',
      'Límites del RIC N°03 (3 % por alimentador, 5 % total) configurables',
      'Sección mínima sugerida y perfil de caída acumulada',
      'Guardado de cálculos, Excel e informe con datos del instalador',
    ],
  },
  {
    id: 'ext-003',
    slug: 'cortocircuito',
    nombre: 'Corriente de cortocircuito',
    descripcionCorta: 'Corrientes de falla máximas y mínimas por punto y verificación de protecciones (IEC 60909-0).',
    descripcion:
      'Calcula I"k3, I"k2, I"k1 y la corriente de cresta en bornes del transformador o del empalme y al final de cada tramo, y verifica el poder de corte y el disparo magnético de cada protección. Incluye diagrama unifilar y memoria de cálculo.',
    caracteristicas: [
      'Transformador propio (con red MT) o nivel de falla del empalme',
      'Método de las impedancias de IEC 60909-0 con factor KT',
      'Verificación de poder de corte (Icu) y disparo magnético (curvas B, C, D o regulable)',
      'Diagrama unifilar, Excel e informe PDF',
    ],
  },
  {
    id: 'ext-004',
    slug: 'alumbrado',
    nombre: 'Cálculo de alumbrado',
    descripcionCorta: 'Alumbrado interior por el método de los lúmenes con mapa de iluminancias y requisitos del RIC N°10.',
    descripcion:
      'Determina la cantidad y distribución de luminarias para la iluminancia exigida por el Anexo 10.1 del RIC N°10, verifica Ēm y uniformidad en una malla de cálculo punto a punto, y calcula potencia, VEEI y circuitos de alumbrado.',
    caracteristicas: [
      'Requisitos Ēm, UGRL, U0 y Ra del RIC N°10 Anexo 10.1',
      'Método de los lúmenes + verificación punto a punto (malla EN 12464-1)',
      'Mapa de iluminancias en planta y circuitos según RIC N°10 §5.1.4',
      'Guardado de cálculos, Excel e informe PDF',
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
    estado: 'activa',
    comentario: 'Necesito verificar protecciones en un tablero industrial.',
    fechaSolicitud: '2026-10-20T15:30:00.000Z',
    fechaResolucion: '2026-10-21T09:00:00.000Z',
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
  {
    id: 'sol-007',
    usuarioId: 'u-001',
    extensionId: 'ext-004',
    estado: 'activa',
    comentario: 'Cálculo de alumbrado de oficinas y bodegas.',
    fechaSolicitud: '2026-11-20T10:00:00.000Z',
    fechaResolucion: '2026-11-21T09:00:00.000Z',
  },
];
