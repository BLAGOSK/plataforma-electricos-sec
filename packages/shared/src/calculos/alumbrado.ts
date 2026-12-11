/**
 * Alumbrado interior: método de los lúmenes + verificación punto a punto (módulo puro).
 *
 * 1. Índice del local K = L·A / (h·(L + A)), h = altura de montaje sobre el plano de trabajo.
 * 2. Factor de utilización CU de la tabla genérica (o el del fabricante), según K y reflectancias.
 * 3. N = Em · S / (Φ · CU · fm) → se redondea a una grilla filas × columnas.
 * 4. Iluminancia punto a punto (componente directa) con distribución I(γ) = I0·cosᵐγ, más una componente
 *    indirecta uniforme que completa el flujo útil del método de los lúmenes. De la grilla se obtienen
 *    Em, Emín y U0 = Emín/Em. Malla de cálculo según EN 12464-1:2021 §4.4 (p = 0,2·5^log10(d)),
 *    excluyendo una banda perimetral de 0,5 m.
 * 5. Requisitos del RIC N°10 Anexo 10.1 (Em, UGRL, U0, Ra; basado en UNE-EN 12464-1) y cantidad de circuitos
 *    según RIC N°10 §5.1.4.4 (suma de potencias ≤ 90 % de la capacidad del circuito).
 */
import { ErrorCalculo, interpolarLineal } from './interpolacion';

export type DistribucionLuminaria = 'extensiva' | 'intensiva';

export interface Reflectancias {
  techo: number;
  paredes: number;
  suelo: number;
}

export interface LuminariaAlumbrado {
  nombre: string;
  /** Flujo luminoso de la luminaria (lm). */
  flujo: number;
  /** Potencia eléctrica (W), incluido el equipo auxiliar. */
  potencia: number;
  /** Ángulo de apertura total al 50 % de I0 (°). */
  apertura: number;
}

export interface DatosAlumbrado {
  largo: number;
  ancho: number;
  /** Altura del recinto (m). */
  altura: number;
  /** Altura del plano de trabajo (m). */
  planoTrabajo: number;
  /** Distancia de suspensión desde el techo (m); 0 = adosada/embutida. */
  suspension: number;
  reflectancias: Reflectancias;
  /** Iluminancia media mantenida requerida (lx). */
  iluminanciaObjetivo: number;
  /** Uniformidad mínima exigida U0 (opcional). */
  uniformidadMinima?: number;
  luminaria: LuminariaAlumbrado;
  /** Factor de mantenimiento fm (0 < fm ≤ 1). */
  factorMantenimiento: number;
  /** Factor de utilización del fabricante; si se omite se usa la tabla genérica. */
  factorUtilizacion?: number;
  /** Fuerza una distribución filas × columnas (si se omite se calcula). */
  distribucion?: { filas: number; columnas: number };
  /** Circuitos de alumbrado (RIC N°10 §5.1.4). */
  circuito: { tension: number; proteccion: number };
  /** Banda perimetral excluida de la malla de cálculo (m); EN 12464-1: 0,5 m. */
  bandaPerimetral?: number;
}

export interface PuntoMalla {
  x: number;
  y: number;
  e: number;
}

export interface ResultadoAlumbrado {
  area: number;
  alturaMontaje: number;
  indiceLocal: number;
  factorUtilizacion: number;
  factorUtilizacionTabla: boolean;
  distribucionLuz: DistribucionLuminaria;
  /** Cantidad teórica (sin redondear). */
  cantidadTeorica: number;
  filas: number;
  columnas: number;
  cantidad: number;
  /** Posiciones de las luminarias (m, origen en una esquina). */
  luminarias: { x: number; y: number }[];
  separacionX: number;
  separacionY: number;
  /** Separación máxima recomendada (m) = relación de espaciamiento · altura de montaje. */
  separacionMaxima: number;
  /** Em por el método de los lúmenes (lx). */
  emLumenes: number;
  /** Resultados de la malla de cálculo. */
  em: number;
  emin: number;
  emax: number;
  uniformidad: number;
  /** Malla de cálculo (puntos en coordenadas del recinto) y banda perimetral excluida. */
  malla: { nx: number; ny: number; banda: number; puntos: PuntoMalla[] };
  potenciaTotal: number;
  densidadPotencia: number;
  /** VEEI = P·100 / (S·Em) (W/m² por cada 100 lx). */
  veei: number;
  luminariasPorCircuito: number;
  circuitos: number;
  cumpleIluminancia: boolean;
  cumpleUniformidad: boolean | null;
  advertencias: string[];
}

/** Índices del local tabulados. */
export const INDICES_K = [0.6, 0.8, 1, 1.25, 1.5, 2, 2.5, 3, 4, 5] as const;

/**
 * Factores de utilización genéricos (referenciales) por tipo de distribución y combinación de reflectancias
 * techo/paredes/suelo. Deben reemplazarse por la tabla del fabricante cuando esté disponible.
 */
export const TABLA_CU: Record<DistribucionLuminaria, { reflectancias: Reflectancias; cu: readonly number[] }[]> = {
  extensiva: [
    { reflectancias: { techo: 0.8, paredes: 0.5, suelo: 0.3 }, cu: [0.43, 0.52, 0.58, 0.64, 0.68, 0.74, 0.78, 0.81, 0.85, 0.87] },
    { reflectancias: { techo: 0.7, paredes: 0.5, suelo: 0.2 }, cu: [0.4, 0.48, 0.54, 0.6, 0.64, 0.69, 0.73, 0.76, 0.79, 0.81] },
    { reflectancias: { techo: 0.5, paredes: 0.3, suelo: 0.1 }, cu: [0.32, 0.4, 0.46, 0.51, 0.55, 0.61, 0.65, 0.68, 0.72, 0.75] },
    { reflectancias: { techo: 0.3, paredes: 0.1, suelo: 0.1 }, cu: [0.28, 0.35, 0.41, 0.46, 0.5, 0.56, 0.6, 0.63, 0.67, 0.7] },
  ],
  intensiva: [
    { reflectancias: { techo: 0.8, paredes: 0.5, suelo: 0.3 }, cu: [0.5, 0.59, 0.65, 0.7, 0.74, 0.79, 0.82, 0.85, 0.88, 0.9] },
    { reflectancias: { techo: 0.7, paredes: 0.5, suelo: 0.2 }, cu: [0.47, 0.55, 0.61, 0.66, 0.7, 0.74, 0.77, 0.8, 0.83, 0.85] },
    { reflectancias: { techo: 0.5, paredes: 0.3, suelo: 0.1 }, cu: [0.4, 0.48, 0.54, 0.59, 0.63, 0.68, 0.71, 0.74, 0.77, 0.79] },
    { reflectancias: { techo: 0.3, paredes: 0.1, suelo: 0.1 }, cu: [0.37, 0.45, 0.51, 0.56, 0.6, 0.65, 0.68, 0.71, 0.74, 0.76] },
  ],
};

/** Relación de espaciamiento máxima (separación / altura de montaje). */
export const RELACION_ESPACIAMIENTO: Record<DistribucionLuminaria, number> = { extensiva: 1.5, intensiva: 1.0 };

export interface RequisitoIluminacion {
  id: string;
  grupo: string;
  recinto: string;
  em: number;
  ugr: number | null;
  u0: number;
  ra: number;
}

/** Selección del Anexo 10.1 del RIC N°10 (Ēm, UGRL, U0, Ra). Fuente: Pliego Técnico Normativo RIC N°10. */
export const REQUISITOS_ILUMINACION_RIC10: readonly RequisitoIluminacion[] = [
  { id: '1.1-circulacion', grupo: 'Zonas de tráfico', recinto: 'Áreas de circulación y pasillos', em: 100, ugr: 28, u0: 0.4, ra: 40 },
  { id: '1.1-escaleras', grupo: 'Zonas de tráfico', recinto: 'Escaleras, escaleras mecánicas, cintas transportadoras', em: 150, ugr: 25, u0: 0.4, ra: 40 },
  { id: '1.2-descanso', grupo: 'Salas de descanso y sanitarias', recinto: 'Salas de descanso', em: 100, ugr: 22, u0: 0.4, ra: 80 },
  { id: '1.2-banos', grupo: 'Salas de descanso y sanitarias', recinto: 'Vestuarios, baños y servicios', em: 200, ugr: 25, u0: 0.4, ra: 80 },
  { id: '1.4-almacen', grupo: 'Almacenes', recinto: 'Almacenes y cuartos de almacén (bodegas)', em: 100, ugr: 25, u0: 0.4, ra: 60 },
  { id: '1.4-despacho', grupo: 'Almacenes', recinto: 'Manipulación de paquetes y expedición', em: 300, ugr: 25, u0: 0.6, ra: 60 },
  { id: '2.6-basto', grupo: 'Industria eléctrica', recinto: 'Ensamblaje basto (p. ej. transformadores grandes)', em: 300, ugr: 25, u0: 0.6, ra: 80 },
  { id: '2.6-medio', grupo: 'Industria eléctrica', recinto: 'Ensamblaje medio (p. ej. tableros)', em: 500, ugr: 22, u0: 0.6, ra: 80 },
  { id: '2.6-fino', grupo: 'Industria eléctrica', recinto: 'Ensamblaje fino (p. ej. equipos TI)', em: 750, ugr: 19, u0: 0.7, ra: 80 },
  { id: '2.6-precision', grupo: 'Industria eléctrica', recinto: 'Ensamblaje de precisión', em: 1000, ugr: 16, u0: 0.7, ra: 80 },
  { id: '2.13-basto', grupo: 'Metalmecánica', recinto: 'Montaje basto', em: 200, ugr: 25, u0: 0.6, ra: 80 },
  { id: '2.13-medio', grupo: 'Metalmecánica', recinto: 'Montaje medio', em: 300, ugr: 25, u0: 0.6, ra: 80 },
  { id: '2.13-fino', grupo: 'Metalmecánica', recinto: 'Montaje fino', em: 500, ugr: 22, u0: 0.6, ra: 80 },
  { id: '2.15-maquinas', grupo: 'Centrales eléctricas', recinto: 'Salas de máquinas', em: 200, ugr: 25, u0: 0.4, ra: 80 },
  { id: '2.15-tableros', grupo: 'Centrales eléctricas', recinto: 'Salas laterales y de tableros', em: 200, ugr: 25, u0: 0.4, ra: 60 },
  { id: '2.15-control', grupo: 'Centrales eléctricas', recinto: 'Salas de control', em: 500, ugr: 16, u0: 0.7, ra: 80 },
  { id: '3-archivo-copias', grupo: 'Oficinas', recinto: 'Archivo, copias, etc.', em: 300, ugr: 19, u0: 0.4, ra: 80 },
  { id: '3-escritura', grupo: 'Oficinas', recinto: 'Escritura, lectura, tratamiento de datos', em: 500, ugr: 19, u0: 0.6, ra: 80 },
  { id: '3-dibujo', grupo: 'Oficinas', recinto: 'Dibujo técnico', em: 750, ugr: 16, u0: 0.7, ra: 80 },
  { id: '3-reuniones', grupo: 'Oficinas', recinto: 'Salas de conferencias y reuniones', em: 500, ugr: 19, u0: 0.6, ra: 80 },
  { id: '3-recepcion', grupo: 'Oficinas', recinto: 'Mostrador de recepción', em: 300, ugr: 22, u0: 0.6, ra: 80 },
  { id: '4.1-ventas', grupo: 'Comercio', recinto: 'Área de ventas', em: 300, ugr: 22, u0: 0.4, ra: 80 },
  { id: '4.1-cajas', grupo: 'Comercio', recinto: 'Área de cajas', em: 500, ugr: 19, u0: 0.6, ra: 80 },
  { id: '5.2-cocinas', grupo: 'Restaurantes y hoteles', recinto: 'Cocinas', em: 500, ugr: 22, u0: 0.6, ra: 80 },
  { id: '5.2-autoservicio', grupo: 'Restaurantes y hoteles', recinto: 'Restaurante autoservicio', em: 200, ugr: 22, u0: 0.4, ra: 80 },
  { id: '5.2-buffet', grupo: 'Restaurantes y hoteles', recinto: 'Buffet', em: 300, ugr: 22, u0: 0.6, ra: 80 },
  { id: '5.7-circulacion', grupo: 'Estacionamientos interiores', recinto: 'Calles de circulación', em: 75, ugr: 25, u0: 0.4, ra: 40 },
  { id: '5.7-estacionamiento', grupo: 'Estacionamientos interiores', recinto: 'Áreas de estacionamiento', em: 75, ugr: null, u0: 0.4, ra: 40 },
  { id: '5.7-rampas-dia', grupo: 'Estacionamientos interiores', recinto: 'Rampas de acceso/salida (día)', em: 300, ugr: 25, u0: 0.4, ra: 40 },
  { id: '6.2-aulas', grupo: 'Edificios educativos', recinto: 'Aulas, aulas de tutoría', em: 300, ugr: 19, u0: 0.6, ra: 80 },
  { id: '6.2-pizarras', grupo: 'Edificios educativos', recinto: 'Pizarras', em: 500, ugr: 19, u0: 0.7, ra: 80 },
  { id: '6.2-laboratorios', grupo: 'Edificios educativos', recinto: 'Aulas de prácticas y laboratorios', em: 500, ugr: 19, u0: 0.6, ra: 80 },
  { id: '6.2-dibujo', grupo: 'Edificios educativos', recinto: 'Aulas de dibujo técnico', em: 750, ugr: 16, u0: 0.7, ra: 80 },
  { id: '7.1-espera', grupo: 'Establecimientos sanitarios', recinto: 'Salas de espera', em: 200, ugr: 22, u0: 0.4, ra: 80 },
  { id: '7.1-pasillos', grupo: 'Establecimientos sanitarios', recinto: 'Pasillos (día)', em: 100, ugr: 22, u0: 0.4, ra: 80 },
  { id: '7.4-examen', grupo: 'Establecimientos sanitarios', recinto: 'Salas de examen, alumbrado general', em: 500, ugr: 19, u0: 0.6, ra: 90 },
  { id: '7.4-tratamiento', grupo: 'Establecimientos sanitarios', recinto: 'Salas de examen, examen y tratamiento', em: 1000, ugr: 19, u0: 0.7, ra: 90 },
];

/** Distribución según la apertura del haz: ≤ 70° intensiva, mayor extensiva. */
export function distribucionPorApertura(apertura: number): DistribucionLuminaria {
  return apertura <= 70 ? 'intensiva' : 'extensiva';
}

/** Índice del local K. */
export function indiceLocal(largo: number, ancho: number, alturaMontaje: number): number {
  return (largo * ancho) / (alturaMontaje * (largo + ancho));
}

/** Factor de utilización de la tabla genérica (interpolado en K, combinación de reflectancias más cercana). */
export function factorUtilizacionTabla(distribucion: DistribucionLuminaria, k: number, r: Reflectancias): number {
  const filas = TABLA_CU[distribucion];
  const dist = (a: Reflectancias) => 2 * Math.abs(a.techo - r.techo) + 1.5 * Math.abs(a.paredes - r.paredes) + Math.abs(a.suelo - r.suelo);
  const fila = filas.reduce((m, f) => (dist(f.reflectancias) < dist(m.reflectancias) ? f : m), filas[0]!);
  return interpolarLineal(INDICES_K, fila.cu, k);
}

/** Exponente m de I(γ) = I0·cosᵐγ tal que I(apertura/2) = I0/2. */
export function exponenteCoseno(apertura: number): number {
  const mitad = Math.min(Math.max(apertura, 10), 170) / 2;
  return Math.log(0.5) / Math.log(Math.cos((mitad * Math.PI) / 180));
}

/** Lado de malla de cálculo EN 12464-1 §4.4: p = 0,2·5^log10(d), n = ⌈d/p⌉ (mín. 3, máx. 60). */
export function puntosMalla(d: number): number {
  const p = 0.2 * 5 ** Math.log10(d);
  return Math.min(60, Math.max(3, Math.ceil(d / p)));
}

/** Elige filas × columnas con al menos n luminarias, cercanas a la proporción del recinto. */
export function distribuirLuminarias(n: number, largo: number, ancho: number): { filas: number; columnas: number } {
  let mejor = { filas: 1, columnas: n, costo: Infinity };
  for (let columnas = 1; columnas <= n; columnas++) {
    const filas = Math.ceil(n / columnas);
    const total = filas * columnas;
    const desproporcion = Math.abs(Math.log(largo / columnas / (ancho / filas)));
    const costo = (total - n) * 1.2 + desproporcion;
    if (costo < mejor.costo) mejor = { filas, columnas, costo };
  }
  return { filas: mejor.filas, columnas: mejor.columnas };
}

function validar(d: DatosAlumbrado) {
  const pos = (v: number | undefined, c: string) => {
    if (v === undefined || !Number.isFinite(v) || v <= 0) throw new ErrorCalculo(`${c} debe ser un número mayor que cero.`);
  };
  pos(d.largo, 'El largo');
  pos(d.ancho, 'El ancho');
  pos(d.altura, 'La altura del recinto');
  if (!(d.planoTrabajo >= 0)) throw new ErrorCalculo('La altura del plano de trabajo no puede ser negativa.');
  if (!(d.suspension >= 0)) throw new ErrorCalculo('La suspensión no puede ser negativa.');
  if (d.altura - d.suspension - d.planoTrabajo <= 0.2) throw new ErrorCalculo('La luminaria debe quedar sobre el plano de trabajo: revisa altura, suspensión y plano de trabajo.');
  for (const [k, v] of Object.entries(d.reflectancias)) {
    if (!(v >= 0 && v < 1)) throw new ErrorCalculo(`La reflectancia de ${k} debe estar entre 0 y 0,95.`);
  }
  pos(d.iluminanciaObjetivo, 'La iluminancia objetivo');
  pos(d.luminaria.flujo, 'El flujo de la luminaria');
  pos(d.luminaria.potencia, 'La potencia de la luminaria');
  pos(d.luminaria.apertura, 'La apertura del haz');
  if (!(d.factorMantenimiento > 0 && d.factorMantenimiento <= 1)) throw new ErrorCalculo('El factor de mantenimiento debe estar entre 0 y 1.');
  if (d.factorUtilizacion !== undefined && !(d.factorUtilizacion > 0 && d.factorUtilizacion <= 1.2)) {
    throw new ErrorCalculo('El factor de utilización debe estar entre 0 y 1,2.');
  }
  if (d.bandaPerimetral !== undefined && !(d.bandaPerimetral >= 0)) throw new ErrorCalculo('La banda perimetral no puede ser negativa.');
  if (d.distribucion) {
    const { filas, columnas } = d.distribucion;
    if (!Number.isInteger(filas) || !Number.isInteger(columnas) || filas < 1 || columnas < 1) throw new ErrorCalculo('Filas y columnas deben ser enteros ≥ 1.');
  }
  pos(d.circuito.tension, 'La tensión del circuito');
  pos(d.circuito.proteccion, 'La protección del circuito');
}

export function calcularAlumbrado(d: DatosAlumbrado): ResultadoAlumbrado {
  validar(d);
  const advertencias: string[] = [];
  const area = d.largo * d.ancho;
  const h = d.altura - d.suspension - d.planoTrabajo;
  const k = indiceLocal(d.largo, d.ancho, h);
  const distribucionLuz = distribucionPorApertura(d.luminaria.apertura);
  const cuTabla = d.factorUtilizacion === undefined;
  const cu = d.factorUtilizacion ?? factorUtilizacionTabla(distribucionLuz, k, d.reflectancias);
  if (cuTabla && (k < INDICES_K[0] || k > INDICES_K[INDICES_K.length - 1]!)) {
    advertencias.push(`El índice del local K = ${k.toFixed(2)} está fuera de la tabla (0,6 a 5); se usó el valor del extremo.`);
  }

  const fm = d.factorMantenimiento;
  const cantidadTeorica = (d.iluminanciaObjetivo * area) / (d.luminaria.flujo * cu * fm);
  const { filas, columnas } = d.distribucion ?? distribuirLuminarias(Math.max(1, Math.ceil(cantidadTeorica - 1e-9)), d.largo, d.ancho);
  const cantidad = filas * columnas;
  const separacionX = d.largo / columnas;
  const separacionY = d.ancho / filas;
  const luminarias = Array.from({ length: cantidad }, (_, i) => ({
    x: ((i % columnas) + 0.5) * separacionX,
    y: (Math.floor(i / columnas) + 0.5) * separacionY,
  }));

  const emLumenes = (cantidad * d.luminaria.flujo * cu * fm) / area;

  // Componente directa punto a punto.
  const m = exponenteCoseno(d.luminaria.apertura);
  const i0 = (d.luminaria.flujo * (m + 1)) / (2 * Math.PI);
  const bandaPedida = d.bandaPerimetral ?? 0.5;
  const banda = Math.min(d.largo, d.ancho) - 2 * bandaPedida >= 1 ? bandaPedida : 0;
  const lx = d.largo - 2 * banda;
  const ly = d.ancho - 2 * banda;
  const nx = puntosMalla(lx);
  const ny = puntosMalla(ly);
  const directa: PuntoMalla[] = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const x = banda + ((i + 0.5) * lx) / nx;
      const y = banda + ((j + 0.5) * ly) / ny;
      let e = 0;
      for (const l of luminarias) {
        const d2 = (l.x - x) ** 2 + (l.y - y) ** 2 + h * h;
        const cos = h / Math.sqrt(d2);
        e += (i0 * cos ** (m + 1)) / d2;
      }
      directa.push({ x, y, e: e * fm });
    }
  }
  const directaMedia = directa.reduce((s, p) => s + p.e, 0) / directa.length;
  const indirecta = Math.max(0, emLumenes - directaMedia);
  const puntos = directa.map((p) => ({ ...p, e: p.e + indirecta }));
  const em = puntos.reduce((s, p) => s + p.e, 0) / puntos.length;
  const emin = Math.min(...puntos.map((p) => p.e));
  const emax = Math.max(...puntos.map((p) => p.e));
  const uniformidad = emin / em;

  const separacionMaxima = RELACION_ESPACIAMIENTO[distribucionLuz] * h;
  if (Math.max(separacionX, separacionY) > separacionMaxima * 1.001) {
    advertencias.push(
      `La separación entre luminarias (${Math.max(separacionX, separacionY).toFixed(2)} m) supera la máxima recomendada (${separacionMaxima.toFixed(2)} m = ${RELACION_ESPACIAMIENTO[distribucionLuz]} × h): la uniformidad puede ser baja.`,
    );
  }
  if (cuTabla) advertencias.push('Factor de utilización de una tabla genérica referencial: usa la tabla del fabricante (o el UF de DIALux/Relux) para la memoria definitiva.');

  const potenciaTotal = cantidad * d.luminaria.potencia;
  const capacidad = d.circuito.tension * d.circuito.proteccion;
  const luminariasPorCircuito = Math.floor((0.9 * capacidad) / d.luminaria.potencia);
  if (luminariasPorCircuito < 1) throw new ErrorCalculo('La potencia de una luminaria supera el 90 % de la capacidad del circuito: aumenta la protección del circuito.');
  const circuitos = Math.ceil(cantidad / luminariasPorCircuito);

  return {
    area,
    alturaMontaje: h,
    indiceLocal: k,
    factorUtilizacion: cu,
    factorUtilizacionTabla: cuTabla,
    distribucionLuz,
    cantidadTeorica,
    filas,
    columnas,
    cantidad,
    luminarias,
    separacionX,
    separacionY,
    separacionMaxima,
    emLumenes,
    em,
    emin,
    emax,
    uniformidad,
    malla: { nx, ny, banda, puntos },
    potenciaTotal,
    densidadPotencia: potenciaTotal / area,
    veei: (potenciaTotal * 100) / (area * em),
    luminariasPorCircuito,
    circuitos,
    cumpleIluminancia: em >= d.iluminanciaObjetivo * 0.999,
    cumpleUniformidad: d.uniformidadMinima === undefined ? null : uniformidad >= d.uniformidadMinima,
    advertencias,
  };
}
