/**
 * Directorio de asesores de demostración (mismos perfiles que el modo simulado de la web).
 * El primero queda vinculado a la cuenta demo `asesor@demo.cl`, que responde el chat y las solicitudes.
 */
import type { Modalidad } from '@prisma/client';

export interface SeedAsesor {
  nombre: string;
  titulo: string;
  email: string;
  bio: string;
  especialidades: string[];
  /** Códigos de TipoTE */
  tiposTE: string[];
  aniosExperiencia: number;
  region: string;
  comuna: string;
  modalidades: Modalidad[];
  tarifaHora: number;
  /** diaSemana: 0 = domingo … 6 = sábado */
  horario: { diaSemana: number; inicio: string; fin: string }[];
  resenas: { autor: string; calificacion: number; comentario: string; aspectos: string[]; hace: number }[];
}

/** Cuenta demo vinculada al primer asesor */
export const cuentaAsesorDemo = { nombreCompleto: 'Roberto Saavedra Muñoz', rut: '15.678.234-3', email: 'asesor@demo.cl' };

const horaHabil = [
  { diaSemana: 1, inicio: '09:00', fin: '13:00' },
  { diaSemana: 2, inicio: '15:00', fin: '19:00' },
  { diaSemana: 3, inicio: '09:00', fin: '13:00' },
  { diaSemana: 4, inicio: '15:00', fin: '19:00' },
  { diaSemana: 5, inicio: '09:00', fin: '12:00' },
];

export const asesoresDemo: SeedAsesor[] = [
  {
    nombre: 'Roberto Saavedra Muñoz',
    titulo: 'Ingeniero Civil Electricista',
    email: cuentaAsesorDemo.email,
    bio: 'Más de 18 años diseñando y declarando instalaciones de consumo en baja y media tensión. Ex inspector de una empresa distribuidora. Me especializo en resolver observaciones de la SEC y en proyectos fotovoltaicos de autoconsumo.',
    especialidades: ['Declaraciones TE1', 'Fotovoltaica', 'Puesta a tierra', 'Observaciones SEC'],
    tiposTE: ['TE1', 'TE4'],
    aniosExperiencia: 18,
    region: 'Metropolitana de Santiago',
    comuna: 'Providencia',
    modalidades: ['VIDEOLLAMADA', 'PRESENCIAL'],
    tarifaHora: 45000,
    horario: horaHabil,
    resenas: [
      { autor: 'Carolina M.', calificacion: 5, comentario: 'Excelente asesoría para mi primer sistema fotovoltaico.', aspectos: ['Dominio técnico', 'Material de apoyo'], hace: 45 },
      { autor: 'Valentina C.', calificacion: 5, comentario: 'Me ayudó a resolver las observaciones de la SEC en una tarde. Muy claro y práctico.', aspectos: ['Dominio técnico', 'Claridad', 'Puntualidad'], hace: 20 },
      { autor: 'Pedro R.', calificacion: 4, comentario: 'Muy buena disposición. La reunión se extendió un poco más de lo agendado.', aspectos: ['Claridad'], hace: 80 },
    ],
  },
  {
    nombre: 'Camila Herrera Ortiz',
    titulo: 'Ingeniera Eléctrica, Instaladora clase A',
    email: 'cherrera@asesores.cl',
    bio: 'Especialista en subestaciones particulares, salas eléctricas y coordinación de protecciones. Apoyo a instaladores en proyectos industriales TE1 alimentados en media tensión.',
    especialidades: ['Subestaciones', 'Media tensión', 'Coordinación de protecciones'],
    tiposTE: ['TE1'],
    aniosExperiencia: 12,
    region: 'Metropolitana de Santiago',
    comuna: 'Las Condes',
    modalidades: ['VIDEOLLAMADA', 'PRESENCIAL'],
    tarifaHora: 60000,
    horario: [
      { diaSemana: 1, inicio: '15:00', fin: '18:00' },
      { diaSemana: 3, inicio: '15:00', fin: '18:00' },
      { diaSemana: 5, inicio: '10:00', fin: '13:00' },
    ],
    resenas: [
      { autor: 'Carolina M.', calificacion: 5, comentario: 'Gran conocimiento en coordinación de protecciones. Recomendada.', aspectos: ['Dominio técnico', 'Puntualidad'], hace: 30 },
      { autor: 'Juan P.', calificacion: 5, comentario: 'Clara y ordenada. Me envió material de referencia después de la reunión.', aspectos: ['Material de apoyo', 'Claridad'], hace: 60 },
    ],
  },
  {
    nombre: 'Felipe Araya Contreras',
    titulo: 'Ingeniero de Ejecución en Electricidad',
    email: 'faraya@asesores.cl',
    bio: 'Diseño de alumbrado público y de interiores, cálculo lumínico y eficiencia energética. Uso avanzado de software de cálculo de iluminación.',
    especialidades: ['Alumbrado público', 'Cálculo lumínico', 'Eficiencia energética'],
    tiposTE: ['TE2', 'TE1'],
    aniosExperiencia: 9,
    region: 'Valparaíso',
    comuna: 'Viña del Mar',
    modalidades: ['VIDEOLLAMADA'],
    tarifaHora: 35000,
    horario: horaHabil,
    resenas: [{ autor: 'Carolina M.', calificacion: 5, comentario: 'Buen apoyo con el cálculo lumínico del proyecto.', aspectos: ['Dominio técnico'], hace: 15 }],
  },
  {
    nombre: 'Patricia Valdés Rojas',
    titulo: 'Técnico Electricista, Instaladora clase B',
    email: 'pvaldes@asesores.cl',
    bio: 'Acompaño a instaladores que están preparando sus primeras declaraciones: planos, cuadros de carga y memoria de cálculo paso a paso.',
    especialidades: ['Primeras declaraciones', 'Cuadros de carga', 'Planos'],
    tiposTE: ['TE1'],
    aniosExperiencia: 7,
    region: 'Biobío',
    comuna: 'Concepción',
    modalidades: ['VIDEOLLAMADA', 'PRESENCIAL'],
    tarifaHora: 25000,
    horario: [
      { diaSemana: 2, inicio: '09:00', fin: '13:00' },
      { diaSemana: 4, inicio: '09:00', fin: '13:00' },
      { diaSemana: 6, inicio: '10:00', fin: '13:00' },
    ],
    resenas: [{ autor: 'Pedro R.', calificacion: 4, comentario: 'Paciente y didáctica para explicar los cuadros de carga.', aspectos: ['Claridad'], hace: 10 }],
  },
  {
    nombre: 'Hernán Fuentealba Soto',
    titulo: 'Ingeniero Civil Electricista, MBA',
    email: 'hfuentealba@asesores.cl',
    bio: 'Proyectos de electromovilidad, cargadores de vehículos eléctricos y sistemas de almacenamiento con baterías.',
    especialidades: ['Electromovilidad', 'Almacenamiento', 'Fotovoltaica'],
    tiposTE: ['TE4', 'TE6'],
    aniosExperiencia: 14,
    region: 'Metropolitana de Santiago',
    comuna: 'Vitacura',
    modalidades: ['VIDEOLLAMADA'],
    tarifaHora: 55000,
    horario: [{ diaSemana: 4, inicio: '17:00', fin: '20:00' }],
    resenas: [{ autor: 'Juan P.', calificacion: 5, comentario: 'Muy actualizado en normativa de electromovilidad.', aspectos: ['Dominio técnico'], hace: 25 }],
  },
  {
    nombre: 'Gonzalo Pizarro Lillo',
    titulo: 'Ingeniero Eléctrico',
    email: 'gpizarro@asesores.cl',
    bio: 'Instalaciones industriales y ambientes explosivos. Actualmente sin agenda disponible.',
    especialidades: ['Industrial', 'Ambientes explosivos'],
    tiposTE: ['TE1'],
    aniosExperiencia: 21,
    region: 'Antofagasta',
    comuna: 'Antofagasta',
    modalidades: ['VIDEOLLAMADA', 'PRESENCIAL'],
    tarifaHora: 70000,
    horario: [],
    resenas: [],
  },
];
