/**
 * Catálogo de tipos de declaración TE.
 * CONTENIDO REFERENCIAL A VALIDAR: los nombres de los formularios y los documentos
 * se tomaron de fuentes públicas (ver docs/contenido/fuentes-sec.md) y deben
 * contrastarse con la normativa SEC vigente. Refleja apps/api/prisma/seed-data/catalogo.ts.
 */
import type { TipoTE } from '@/types/tipoTE';

export const tiposTESeed: TipoTE[] = [
  {
    id: 'te-1',
    codigo: 'TE1',
    nombre: 'Declaración de instalación eléctrica interior',
    descripcion:
      'Declaración de instalaciones eléctricas interiores de consumo (viviendas, locales comerciales, oficinas e industrias), incluidas las alimentadas en media tensión con subestación particular. Se ingresa en e-Declarador; sin costo y con respuesta de la SEC en 10 días hábiles.',
    activo: true,
    referencial: true,
    documentosRequeridos: [
      { id: 'req-te1-1', nombre: 'Plano de planta de la instalación', categoria: 'planos', obligatorio: true, descripcion: 'Ubicación de tableros, circuitos, enchufes y alumbrado.' },
      { id: 'req-te1-2', nombre: 'Diagrama unilineal', categoria: 'planos', obligatorio: true, descripcion: 'En instalaciones con subestación, incluye el lado de media tensión.' },
      { id: 'req-te1-3', nombre: 'Cuadro de cargas', categoria: 'cuadros_carga', obligatorio: true },
      { id: 'req-te1-4', nombre: 'Memoria explicativa y de cálculo', categoria: 'memoria_calculo', obligatorio: true, descripcion: 'Descripción de la obra y dimensionamiento de alimentadores, protecciones, caída de tensión y puesta a tierra.' },
      { id: 'req-te1-5', nombre: 'Fotografías del tablero y empalme', categoria: 'fotografias', obligatorio: true },
      { id: 'req-te1-6', nombre: 'Medición de resistencia de puesta a tierra', categoria: 'certificados', obligatorio: false },
      { id: 'req-te1-7', nombre: 'Antecedentes de la subestación', categoria: 'certificados', obligatorio: false, descripcion: 'Solo con alimentación en media tensión: protocolos del transformador y medición de la malla de tierra.' },
    ],
    guia: [
      { titulo: 'Reúne los antecedentes del proyecto', descripcion: 'Datos del propietario, dirección exacta, número de cliente de la distribuidora y potencia a declarar.' },
      { titulo: 'Elabora planos y cuadro de cargas', descripcion: 'Plano de planta, diagrama unilineal y cuadro de cargas por circuito, con simbología normalizada.' },
      { titulo: 'Redacta la memoria explicativa', descripcion: 'Justifica secciones de conductores, protecciones, caída de tensión y puesta a tierra.' },
      { titulo: 'Subestación, si corresponde', descripcion: 'Con alimentación en media tensión, diseña la subestación o sala eléctrica y reúne sus protocolos de ensayo.' },
      { titulo: 'Realiza inspección y mediciones', descripcion: 'Verifica continuidad, aislación y resistencia de puesta a tierra. Registra fotografías.' },
      { titulo: 'Ingresa la declaración en e-Declarador', descripcion: 'Completa el formulario TE1 con tu clave de instalador y adjunta planos, memoria y los documentos que pida el sistema.' },
      { titulo: 'Seguimiento y respuesta a observaciones', descripcion: 'La SEC responde en 10 días hábiles. Atiende sus observaciones y guarda el comprobante de la declaración.' },
    ],
    requisitos: [
      { id: 'chk-te1-1', texto: 'Licencia SEC vigente acorde a la potencia y tipo de instalación' },
      { id: 'chk-te1-2', texto: 'Planos firmados por el instalador responsable' },
      { id: 'chk-te1-3', texto: 'Protecciones diferenciales en circuitos de enchufes' },
      { id: 'chk-te1-4', texto: 'Puesta a tierra de protección medida y registrada' },
      { id: 'chk-te1-5', texto: 'Documentos en formato PDF legible' },
    ],
    materialApoyo: [
      { titulo: 'Cómo preparar una declaración TE1 paso a paso', tipo: 'video', to: '/aprendizaje/videos/vid-01' },
      { titulo: 'Simbología eléctrica para planos', tipo: 'video', to: '/aprendizaje/videos/vid-03' },
      { titulo: 'Subestaciones particulares: conceptos clave', tipo: 'video', to: '/aprendizaje/videos/vid-04' },
      { titulo: 'Declaración de instalaciones en e-Declarador (ChileAtiende)', tipo: 'enlace', to: 'https://www.chileatiende.gob.cl/fichas/2656' },
    ],
  },
  {
    id: 'te-2',
    codigo: 'TE2',
    nombre: 'Puesta en servicio de obras de alumbrado público',
    descripcion:
      'Declaración de puesta en servicio de obras de alumbrado público. Se ingresa en e-Declarador; sin costo y con respuesta de la SEC en 10 días hábiles.',
    activo: true,
    referencial: true,
    documentosRequeridos: [
      { id: 'req-te2-1', nombre: 'Plano de ubicación de luminarias', categoria: 'planos', obligatorio: true },
      { id: 'req-te2-2', nombre: 'Memoria explicativa y cálculo lumínico', categoria: 'memoria_calculo', obligatorio: true },
      { id: 'req-te2-3', nombre: 'Cuadro de cargas por circuito', categoria: 'cuadros_carga', obligatorio: true },
      { id: 'req-te2-4', nombre: 'Certificados de luminarias', categoria: 'certificados', obligatorio: true },
    ],
    guia: [
      { titulo: 'Levantamiento del área', descripcion: 'Define vías, clases de iluminación y postación existente.' },
      { titulo: 'Cálculo lumínico', descripcion: 'Determina luminarias, alturas e interdistancias para cumplir los niveles requeridos.' },
      { titulo: 'Diseño eléctrico', descripcion: 'Circuitos, protecciones, control y medida.' },
      { titulo: 'Declaración TE2 en e-Declarador', descripcion: 'Ingresa la declaración con planos, memoria y certificados.' },
    ],
    requisitos: [
      { id: 'chk-te2-1', texto: 'Luminarias con certificación vigente' },
      { id: 'chk-te2-2', texto: 'Cálculo lumínico con software reconocido' },
      { id: 'chk-te2-3', texto: 'Autorización municipal cuando corresponda' },
    ],
    materialApoyo: [
      { titulo: 'Fundamentos de cálculo de alumbrado', tipo: 'video', to: '/aprendizaje/videos/vid-05' },
      { titulo: 'Declaración de instalaciones en e-Declarador (ChileAtiende)', tipo: 'enlace', to: 'https://www.chileatiende.gob.cl/fichas/2656' },
    ],
  },
  {
    id: 'te-3',
    codigo: 'TE3',
    nombre: 'Declaración de instalación de cerco eléctrico',
    descripcion:
      'Comunicación de puesta en servicio de cercos eléctricos. Se ingresa en e-Declarador; sin costo y con respuesta de la SEC en 10 días hábiles.',
    activo: true,
    referencial: true,
    documentosRequeridos: [
      { id: 'req-te3-1', nombre: 'Plano de ubicación del cerco', categoria: 'planos', obligatorio: true, descripcion: 'Trazado del cerco, energizador, puesta a tierra y letreros de advertencia.' },
      { id: 'req-te3-2', nombre: 'Memoria explicativa', categoria: 'memoria_calculo', obligatorio: true },
      { id: 'req-te3-3', nombre: 'Certificado del energizador', categoria: 'certificados', obligatorio: true },
      { id: 'req-te3-4', nombre: 'Fotografías de la instalación', categoria: 'fotografias', obligatorio: true, descripcion: 'Energizador, aisladores, puesta a tierra y letreros.' },
    ],
    guia: [
      { titulo: 'Levantamiento del perímetro', descripcion: 'Define el trazado, la altura y la distancia a zonas de tránsito.' },
      { titulo: 'Diseño e instalación', descripcion: 'Selecciona el energizador, la puesta a tierra y la señalética de advertencia.' },
      { titulo: 'Declaración TE3 en e-Declarador', descripcion: 'Ingresa la declaración con plano, memoria, certificado y fotografías.' },
    ],
    requisitos: [
      { id: 'chk-te3-1', texto: 'Energizador con certificación vigente' },
      { id: 'chk-te3-2', texto: 'Letreros de advertencia a lo largo del cerco' },
      { id: 'chk-te3-3', texto: 'Puesta a tierra propia del energizador' },
    ],
    materialApoyo: [{ titulo: 'Declaración de instalaciones en e-Declarador (ChileAtiende)', tipo: 'enlace', to: 'https://www.chileatiende.gob.cl/fichas/2656' }],
  },
  {
    id: 'te-4',
    codigo: 'TE4',
    nombre: 'Puesta en servicio de generadoras residenciales',
    descripcion:
      'Comunicación de puesta en servicio de equipamiento de generación conectado a la red de distribución (generación distribuida para autoconsumo, por ejemplo fotovoltaica), previa solicitud de conexión a la distribuidora.',
    activo: true,
    referencial: true,
    documentosRequeridos: [
      { id: 'req-te4-1', nombre: 'Formulario de solicitud de conexión', categoria: 'otros', obligatorio: true, descripcion: 'Solicitud de conexión enviada a la empresa distribuidora.' },
      { id: 'req-te4-2', nombre: 'Formulario de respuesta de conexión', categoria: 'otros', obligatorio: true, descripcion: 'Respuesta de la distribuidora a la solicitud de conexión.' },
      { id: 'req-te4-3', nombre: 'Diagrama unilineal del sistema de generación', categoria: 'planos', obligatorio: true, descripcion: 'Planos de la instalación de generación.' },
      { id: 'req-te4-4', nombre: 'Declaración del propietario', categoria: 'otros', obligatorio: true },
      { id: 'req-te4-5', nombre: 'Fotografías de la instalación', categoria: 'fotografias', obligatorio: true },
      { id: 'req-te4-6', nombre: 'Memoria explicativa', categoria: 'memoria_calculo', obligatorio: false, descripcion: 'Cuando la SEC la exija según la instalación.' },
      { id: 'req-te4-7', nombre: 'Memoria de cálculo estructural', categoria: 'memoria_calculo', obligatorio: false, descripcion: 'Cuando corresponda por la estructura de montaje.' },
      { id: 'req-te4-8', nombre: 'Protocolo de pruebas', categoria: 'certificados', obligatorio: false, descripcion: 'Informe de ensayos de la unidad de generación.' },
      { id: 'req-te4-9', nombre: 'Lista de autoverificación', categoria: 'otros', obligatorio: false },
    ],
    guia: [
      { titulo: 'Solicitud de conexión a la distribuidora', descripcion: 'Envía la solicitud de información y conexión con la capacidad a instalar y guarda la respuesta.' },
      { titulo: 'Diseño del sistema', descripcion: 'Dimensiona arreglo fotovoltaico, inversor, protecciones CC/CA y puesta a tierra.' },
      { titulo: 'Instalación y pruebas', descripcion: 'Ejecuta la instalación, realiza las pruebas y completa la lista de autoverificación.' },
      { titulo: 'Comunicación TE4 a la SEC', descripcion: 'Declara la puesta en servicio adjuntando formularios de conexión, planos, declaración del propietario y fotografías.' },
      { titulo: 'Notificación a la distribuidora', descripcion: 'Coordina el cambio de medidor y la conexión definitiva.' },
    ],
    requisitos: [
      { id: 'chk-te4-1', texto: 'Inversores y paneles autorizados por la SEC' },
      { id: 'chk-te4-2', texto: 'Protecciones de corriente continua y alterna' },
      { id: 'chk-te4-3', texto: 'Señalética de doble alimentación' },
      { id: 'chk-te4-4', texto: 'Respuesta de la distribuidora a la solicitud de conexión' },
    ],
    materialApoyo: [
      { titulo: 'Sistemas fotovoltaicos de autoconsumo', tipo: 'video', to: '/aprendizaje/videos/vid-02' },
      { titulo: 'Pliego RIC N°09 - Autogeneración', tipo: 'documento', to: '/aprendizaje/pliegos/ric-09' },
      { titulo: 'Puesta en servicio de generadoras residenciales (ChileAtiende)', tipo: 'enlace', to: 'https://www.chileatiende.gob.cl/fichas/48597' },
    ],
  },
  {
    id: 'te-6',
    codigo: 'TE6',
    nombre: 'Infraestructura de recarga de vehículos eléctricos',
    descripcion:
      'Comunicación de energización de infraestructura para la carga de vehículos eléctricos (Res. Ex. SEC N°26.339 de 2018). Las conexiones en media tensión solo las puede declarar un instalador clase A.',
    activo: false,
    referencial: true,
    documentosRequeridos: [
      { id: 'req-te6-1', nombre: 'Planos de la instalación', categoria: 'planos', obligatorio: true },
      { id: 'req-te6-2', nombre: 'Memoria explicativa', categoria: 'memoria_calculo', obligatorio: true, descripcion: 'Incluye el dimensionamiento del alimentador dedicado.' },
      { id: 'req-te6-3', nombre: 'Certificados del cargador', categoria: 'certificados', obligatorio: true },
      { id: 'req-te6-4', nombre: 'Manual de incorporación de usuario', categoria: 'otros', obligatorio: true, descripcion: 'Instrucciones para activar la carga.' },
      { id: 'req-te6-5', nombre: 'Informe de imágenes de la instalación', categoria: 'fotografias', obligatorio: true },
      { id: 'req-te6-6', nombre: 'Manual de mantenimiento', categoria: 'otros', obligatorio: false },
    ],
    guia: [
      { titulo: 'Evaluación de capacidad', descripcion: 'Verifica la capacidad del empalme y del tablero existente.' },
      { titulo: 'Diseño e instalación', descripcion: 'Diseña el alimentador dedicado y las protecciones del punto de carga.' },
      { titulo: 'Comunicación TE6', descripcion: 'Adjunta planos, memoria, certificados del cargador, manual de usuario e informe de imágenes.' },
    ],
    requisitos: [
      { id: 'chk-te6-1', texto: 'Cargador con certificación SEC' },
      { id: 'chk-te6-2', texto: 'Instalador clase A si la conexión es en media tensión' },
    ],
    materialApoyo: [{ titulo: 'Pliego RIC N°15 - Recarga de vehículos eléctricos', tipo: 'documento', to: '/aprendizaje/pliegos/ric-15' }],
  },
];
