/**
 * Calentamiento del aire interior de tableros BT — método de IEC TR 60890:2022 (cl. 5.3),
 * capacidad máxima de disipación de la envolvente y dimensionamiento de ventilación
 * natural, forzada (Anexo K) o climatización. Módulo puro, sin dependencias de UI.
 *
 * Portado desde la calculadora «ABSolute Conductor» v1.0.3.
 */
import { ErrorCalculo, interpolarBilineal, interpolarLineal } from './interpolacion';
import {
  CURVA_C4,
  CURVA_C8,
  CURVA_K3,
  CURVA_K7,
  D_CON_ABERTURAS,
  D_SIN_ABERTURAS,
  MATERIALES_ENVOLVENTE,
  MONTAJES,
  TABLA_C6,
  TABLA_K5,
} from './disipacionTermicaTablas';

export type TipoMontaje = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type MaterialEnvolvente = 'acero' | 'inox' | 'aluminio' | 'aluminio_doble' | 'poliester' | 'policarbonato';
/** Altura relativa de verificación (fracción de h). */
export type AlturaVerificacion = 0.5 | 0.75 | 1;

export interface EquipoPerdidas {
  descripcion: string;
  cantidad: number;
  /** Pérdida asignada por unidad a In (W). */
  potenciaNominal: number;
  /** Corriente asignada (A). Para electrónica use In = Ib = 1 e ingrese la pérdida total. */
  corrienteNominal: number;
  /** Corriente de operación (A). */
  corrienteOperacion: number;
}

export type Perdidas =
  | { modo: 'total'; total: number }
  | {
      modo: 'detalle';
      equipos: EquipoPerdidas[];
      /** Pérdidas en conductores y barras, como % de las de equipos. */
      porcentajeConductores: number;
      /** Otras pérdidas (W): calefactores, iluminación interior, etc. */
      otras: number;
    };

export type Ventilacion =
  | { tipo: 'ninguna' }
  | { tipo: 'natural'; condicion: 'existente'; entradaCm2: number; salidaCm2: number }
  | { tipo: 'natural'; condicion: 'dimensionar' }
  | { tipo: 'forzada'; condicion: 'existente'; caudalM3h: number }
  | { tipo: 'forzada'; condicion: 'dimensionar' };

export interface DatosTablero {
  /** Dimensiones exteriores (mm). */
  alto: number;
  ancho: number;
  profundidad: number;
  montaje: TipoMontaje;
  /** N° de tabiques horizontales (0 a 3). */
  tabiques: number;
  material: MaterialEnvolvente;
  /** T° ambiente media diaria máxima (°C). */
  temperaturaAmbiente: number;
  /** T° máxima admisible del aire interior (°C), según el equipo más sensible. */
  temperaturaMaxima: number;
  alturaVerificacion: AlturaVerificacion;
  /** Altitud de instalación (msnm). */
  altitud: number;
  /** Ganancia térmica solar estimada (W), 0 si no está expuesto. */
  gananciaSolar: number;
  ventilacion: Ventilacion;
  perdidas: Perdidas;
}

export interface CasoIec {
  /** Ae ≤ 1,25 m². */
  pequeno: boolean;
  k: number;
  c: number;
  d: number;
  x: number;
  descripcion: string;
  figuraK: string;
  figuraC: string;
  tablaD: string;
  /** Calentamiento a 0,5·h, 0,75·h y 1,0·h (K). */
  dt05: number;
  dt075: number;
  dt10: number;
}

export interface Cara {
  nombre: string;
  area: number;
  b: number;
}

export interface DesglosePerdidas {
  equipos: number;
  conductores: number;
  otras: number;
  solar: number;
  total: number;
}

export type ResultadoVentilacion =
  | { tipo: 'hermetico'; cumple: boolean }
  | { tipo: 'natural_fuera_de_alcance' }
  | { tipo: 'natural_existente'; entradaCm2: number; salidaCm2: number; temperaturaTechoHermetico: number; temperaturaTechoVentilado: number }
  | { tipo: 'natural_dimensionada'; entradaMinimaCm2: number; salidaMinimaCm2: number; temperaturaResultante: number }
  | { tipo: 'natural_insuficiente'; temperaturaCon700: number; forzada: DimensionamientoForzada }
  | { tipo: 'forzada_existente'; caudalM3h: number; temperaturaAire: number; caudalMinimoM3h: number | null; cumple: boolean }
  | { tipo: 'forzada_dimensionada'; forzada: DimensionamientoForzada };

export interface DimensionamientoForzada {
  /** Caudal mínimo del ventilador (m³/h), null si la T° ambiente ≥ T° admisible. */
  caudalMinimoM3h: number | null;
  /** Calor disipado por superficie a la T° admisible (W). */
  calorSuperficie: number;
  /** Capacidad de climatización alternativa (W). */
  climatizacion: number;
}

export interface Recomendaciones {
  /** Ventilación natural mínima (entrada cm²), null si no alcanza o no aplica. */
  naturalEntradaCm2: number | null;
  naturalAplica: boolean;
  caudalForzadoM3h: number | null;
  climatizacionW: number;
}

export interface ResultadoTablero {
  perdidas: DesglosePerdidas;
  caras: Cara[];
  /** Superficie efectiva de enfriamiento (m²). */
  ae: number;
  /** Superficie de base (m²). */
  ab: number;
  /** f = h^1,35 / Ab. */
  f: number;
  /** g = h / w. */
  g: number;
  /** Caso hermético (referencia, siempre calculado). */
  base: CasoIec;
  /** Caso usado para el resultado (hermético o con aberturas). */
  principal: CasoIec;
  /** Calentamiento y T° a la altura de verificación. */
  dtVerificacion: number;
  temperaturaVerificacion: number;
  /** Capacidad máxima de disipación a la T° admisible (W). */
  potenciaMaxima: number;
  margen: number;
  /** Uso de la capacidad (%), null si la capacidad es 0. */
  usoCapacidad: number | null;
  cumple: boolean;
  dtAdmisible: number;
  /** Factor f del Anexo K corregido por altitud (m³·K/(W·h)). */
  factorAltitud: number;
  /** Conductancia pasiva usada en el balance (W/K) y su origen. */
  conductancia: number;
  origenConductancia: 'iec' | 'material';
  ventilacion: ResultadoVentilacion;
  /** Solo cuando el tablero hermético no cumple. */
  recomendaciones: Recomendaciones | null;
  advertencias: string[];
}

/** Pérdida efectiva de un equipo a su corriente de operación: P = n·Pn·(Ib/In)² (Anexo G.2). */
export function perdidaEquipo(e: EquipoPerdidas): number {
  if (!(e.corrienteNominal > 0)) return 0;
  return (e.cantidad || 0) * (e.potenciaNominal || 0) * Math.pow((e.corrienteOperacion || 0) / e.corrienteNominal, 2);
}

export function desglosarPerdidas(p: Perdidas, gananciaSolar: number): DesglosePerdidas {
  const solar = Math.max(0, gananciaSolar || 0);
  if (p.modo === 'total') {
    const t = Math.max(0, p.total || 0);
    return { equipos: t, conductores: 0, otras: 0, solar, total: t + solar };
  }
  const equipos = p.equipos.reduce((s, e) => s + perdidaEquipo(e), 0);
  const conductores = (equipos * (p.porcentajeConductores || 0)) / 100;
  const otras = Math.max(0, p.otras || 0);
  return { equipos, conductores, otras, solar, total: equipos + conductores + otras + solar };
}

interface Geometria {
  ae: number;
  f: number;
  g: number;
  curva: 1 | 2 | 3 | 4 | 5;
  tabiques: number;
}

/** Núcleo del método IEC TR 60890 para una geometría, pérdidas P y aberturas (cm², 0 = hermético). */
export function casoIec(geo: Geometria, potencia: number, entradaCm2 = 0): CasoIec {
  const pequeno = geo.ae <= 1.25;
  const ventilado = entradaCm2 > 0;
  let k: number, c: number, d: number, x: number, descripcion: string, figuraK: string, figuraC: string, tablaD: string;
  if (pequeno) {
    k = interpolarLineal(CURVA_K7.x, CURVA_K7.y, geo.ae);
    c = interpolarLineal(CURVA_C8.x, CURVA_C8.y, geo.g);
    d = 1;
    x = 0.804;
    descripcion = 'Ae ≤ 1,25 m² sin aberturas';
    figuraK = 'Fig. 7';
    figuraC = 'Fig. 8 (g)';
    tablaD = '—';
  } else if (!ventilado) {
    k = interpolarLineal(CURVA_K3.x, CURVA_K3.y, geo.ae);
    c = interpolarLineal(CURVA_C4.x, CURVA_C4[geo.curva], geo.f);
    d = D_SIN_ABERTURAS[geo.tabiques] ?? 1;
    x = 0.804;
    descripcion = 'Ae > 1,25 m² sin aberturas';
    figuraK = 'Fig. 3';
    figuraC = `Fig. 4 (curva ${geo.curva})`;
    tablaD = 'Tabla 4';
  } else {
    k = interpolarBilineal(TABLA_K5, entradaCm2, geo.ae);
    c = interpolarBilineal(TABLA_C6, entradaCm2, geo.f);
    d = D_CON_ABERTURAS[geo.tabiques] ?? 1;
    x = 0.715;
    descripcion = `Ae > 1,25 m² con aberturas (${Math.round(entradaCm2)} cm²)`;
    figuraK = 'Fig. 5';
    figuraC = 'Fig. 6';
    tablaD = 'Tabla 5';
  }
  const dt05 = k * d * Math.pow(Math.max(potencia, 0), x);
  const dt10 = c * dt05;
  const dt075 = pequeno ? dt10 : (dt05 + dt10) / 2;
  return { pequeno, k, c, d, x, descripcion, figuraK, figuraC, tablaD, dt05, dt075, dt10 };
}

/** Calentamiento del aire a la altura indicada (K). */
export function dtEnAltura(cs: CasoIec, altura: AlturaVerificacion): number {
  return altura === 0.5 ? cs.dt05 : altura === 0.75 ? cs.dt075 : cs.dt10;
}

function gammaEnAltura(cs: CasoIec, altura: AlturaVerificacion): number {
  if (altura === 0.5) return 1;
  if (altura === 0.75) return cs.pequeno ? cs.c : (1 + cs.c) / 2;
  return cs.c;
}

/** Potencia máxima disipable (W) para no superar el calentamiento admisible a la altura indicada. */
export function potenciaMaximaCaso(cs: CasoIec, altura: AlturaVerificacion, dtAdmisible: number): number {
  if (dtAdmisible <= 0) return 0;
  return Math.pow(dtAdmisible / (cs.k * cs.d * gammaEnAltura(cs, altura)), 1 / cs.x);
}

/** Factor f del Anexo K (m³·K/(W·h)), corregido por la densidad del aire según la altitud. */
export function factorAltitud(msnm: number): number {
  return 3.1 * Math.exp(Math.max(0, msnm) / 8434);
}

function buscarEntradaMinima(geo: Geometria, potencia: number, d: DatosTablero): { entrada: number; caso: CasoIec } | null {
  for (let a = 50; a <= 700; a += 10) {
    const cs = casoIec(geo, potencia, a);
    if (d.temperaturaAmbiente + dtEnAltura(cs, d.alturaVerificacion) <= d.temperaturaMaxima) return { entrada: a, caso: cs };
  }
  return null;
}

export function validarDatosTablero(d: DatosTablero): void {
  for (const [v, campo] of [
    [d.alto, 'El alto'],
    [d.ancho, 'El ancho'],
    [d.profundidad, 'La profundidad'],
  ] as const) {
    if (!(Number.isFinite(v) && v > 0)) throw new ErrorCalculo(`${campo} del tablero debe ser mayor que cero.`);
  }
  if (!MONTAJES[d.montaje]) throw new ErrorCalculo('Tipo de montaje inválido.');
  if (!MATERIALES_ENVOLVENTE[d.material]) throw new ErrorCalculo('Material de envolvente inválido.');
  if (!(Number.isInteger(d.tabiques) && d.tabiques >= 0 && d.tabiques <= 3)) throw new ErrorCalculo('El número de tabiques debe estar entre 0 y 3.');
  if (!Number.isFinite(d.temperaturaAmbiente) || !Number.isFinite(d.temperaturaMaxima)) throw new ErrorCalculo('Ingresa las temperaturas ambiente y admisible.');
  if (d.ventilacion.tipo === 'natural' && d.ventilacion.condicion === 'existente' && !(d.ventilacion.entradaCm2 > 0)) {
    throw new ErrorCalculo('El área de entrada de aire debe ser mayor que cero.');
  }
  if (d.ventilacion.tipo === 'forzada' && d.ventilacion.condicion === 'existente' && !(d.ventilacion.caudalM3h > 0)) {
    throw new ErrorCalculo('El caudal del ventilador debe ser mayor que cero.');
  }
}

export function calcularDisipacionTablero(d: DatosTablero): ResultadoTablero {
  validarDatosTablero(d);
  const H = d.alto / 1000;
  const W = d.ancho / 1000;
  const D = d.profundidad / 1000;
  const montaje = MONTAJES[d.montaje];
  const kMaterial = MATERIALES_ENVOLVENTE[d.material].k;
  const Ta = d.temperaturaAmbiente;
  const Tmax = d.temperaturaMaxima;
  const alt = d.alturaVerificacion;
  const vent = d.ventilacion;
  const perdidas = desglosarPerdidas(d.perdidas, d.gananciaSolar);
  const P = perdidas.total;
  const advertencias: string[] = [];

  // Superficie efectiva — cl. 5.3.2, Fórmula (1), Tabla 3 (el piso no se considera)
  const caras: Cara[] = [
    { nombre: 'Techo', area: W * D, b: montaje.b.techo },
    { nombre: 'Frente', area: H * W, b: montaje.b.frente },
    { nombre: 'Fondo', area: H * W, b: montaje.b.fondo },
    { nombre: 'Lateral izq.', area: H * D, b: montaje.b.izquierda },
    { nombre: 'Lateral der.', area: H * D, b: montaje.b.derecha },
    { nombre: 'Piso', area: W * D, b: 0 },
  ];
  const ae = caras.reduce((s, c) => s + c.area * c.b, 0);
  const ab = W * D;
  const f = Math.pow(H, 1.35) / ab;
  const g = H / W;
  const geo: Geometria = { ae, f, g, curva: montaje.curva, tabiques: d.tabiques };
  const dtAdmisible = Tmax - Ta;
  const fmt = (v: number, dec = 2) => v.toLocaleString('es-CL', { minimumFractionDigits: dec, maximumFractionDigits: dec });

  // Validez — cl. 1 y cl. 4
  if (Ta < 10 || Ta > 50) advertencias.push('T° ambiente media diaria fuera del rango del método (10–50 °C, IEC TR 60890 cl. 1).');
  if (dtAdmisible <= 0) advertencias.push('La T° admisible interior es menor o igual a la T° ambiente: no es posible disipar en forma pasiva ni con ventilación; se requiere climatización.');
  if (ae <= 1.25 && d.tabiques > 0) advertencias.push('El factor d (tabiques) solo está definido para Ae > 1,25 m² (Tablas 4 y 5); se usó d = 1.');
  if (ae < 0.08) advertencias.push('Ae menor al rango de la Fig. 7 (0,08 m²); k tomado en el extremo de la curva.');
  if (ae > 12.5 && vent.tipo !== 'natural') advertencias.push('Ae mayor al rango tabulado de la Fig. 3 (12,5 m²); k tomado en el extremo de la curva.');
  if (ae > 14 && vent.tipo === 'natural') advertencias.push('Ae mayor al rango tabulado de la Fig. 5 (14 m²); k tomado en el extremo de la curva.');
  if (ae > 1.25 && (f < 0.6 || f > 10)) advertencias.push(`Factor f = ${fmt(f)} fuera del rango de curvas (Fig. 4: 0,6–10; Fig. 6: 1,5–10); c tomado en el extremo.`);
  if (d.altitud > 2000) {
    advertencias.push('Altitud > 2000 msnm: fuera de las condiciones normales de servicio de IEC 61439-1 (§7.1). La menor densidad del aire reduce el enfriamiento por convección; aplicar desclasificación del fabricante.');
  }
  if (perdidas.solar > 0) advertencias.push('Tablero expuesto al sol: el método base no incluye radiación solar (cl. 6.3). Se sumó la ganancia ingresada; verificar con Anexo C.');
  if (d.tabiques > 0) advertencias.push('Con tabiques horizontales, cada tabique debe tener ≥ 50 % de perforación (cl. 4). Con distribución no uniforme de pérdidas, ver cl. 6.2 y Anexo B.');

  // Caso base hermético (siempre se calcula como referencia)
  const base = casoIec(geo, P);
  let principal = base;
  const fAlt = factorAltitud(d.altitud);
  // Conductancia pasiva conservadora: menor entre k_mat·Ae y la capacidad IEC hermética / ΔT
  const pmaxHermetico = potenciaMaximaCaso(base, alt, dtAdmisible);
  const gMaterial = kMaterial * ae;
  const gIec = dtAdmisible > 0 ? pmaxHermetico / dtAdmisible : gMaterial;
  const conductancia = Math.min(gMaterial, gIec);
  const origenConductancia = conductancia < gMaterial ? 'iec' : 'material';
  const calorSuperficie = conductancia * Math.max(dtAdmisible, 0);
  const climatizacion = Math.max(0, P - conductancia * dtAdmisible);
  const caudalMinimo = dtAdmisible > 0 ? Math.max(0, (fAlt * (P - calorSuperficie)) / dtAdmisible) : null;
  const forzada: DimensionamientoForzada = { caudalMinimoM3h: caudalMinimo, calorSuperficie, climatizacion };

  let ventilacion: ResultadoVentilacion;
  let cumpleForzada: boolean | null = null;

  if (vent.tipo === 'natural') {
    if (ae <= 1.25) {
      advertencias.push('Envolventes con Ae ≤ 1,25 m² y aberturas no están cubiertas por las curvas del método (Fig. 5–6 son para Ae > 1,25 m²). Se muestra el cálculo hermético, que es conservador.');
      ventilacion = { tipo: 'natural_fuera_de_alcance' };
    } else if (vent.condicion === 'existente') {
      const ent = vent.entradaCm2;
      const sal = vent.salidaCm2;
      if (ent < 50 || ent > 700) advertencias.push('Área de entrada fuera del rango de curvas (50–700 cm², Fig. 5 y 6); valores tomados en el extremo.');
      if (sal < 1.1 * ent) {
        advertencias.push(`Área de salida (${Math.round(sal)} cm²) menor a 1,1 × entrada (${Math.round(1.1 * ent)} cm²): no se cumple la condición del método (cl. 4).`);
      }
      principal = casoIec(geo, P, ent);
      ventilacion = {
        tipo: 'natural_existente',
        entradaCm2: ent,
        salidaCm2: sal,
        temperaturaTechoHermetico: Ta + base.dt10,
        temperaturaTechoVentilado: Ta + principal.dt10,
      };
    } else {
      const encontrada = buscarEntradaMinima(geo, P, d);
      if (encontrada) {
        principal = encontrada.caso;
        ventilacion = {
          tipo: 'natural_dimensionada',
          entradaMinimaCm2: encontrada.entrada,
          salidaMinimaCm2: Math.ceil(encontrada.entrada * 1.1),
          temperaturaResultante: Ta + dtEnAltura(encontrada.caso, alt),
        };
      } else {
        principal = casoIec(geo, P, 700);
        ventilacion = { tipo: 'natural_insuficiente', temperaturaCon700: Ta + dtEnAltura(principal, alt), forzada };
      }
    }
  } else if (vent.tipo === 'forzada') {
    advertencias.push('La ventilación forzada está fuera del método de cálculo (cl. 1): se entrega el resultado hermético como referencia y un balance térmico de caudal según Anexo K.');
    if (vent.condicion === 'existente') {
      const dtF = P / (conductancia + vent.caudalM3h / fAlt);
      const temperaturaAire = Ta + dtF;
      cumpleForzada = temperaturaAire <= Tmax;
      ventilacion = { tipo: 'forzada_existente', caudalM3h: vent.caudalM3h, temperaturaAire, caudalMinimoM3h: caudalMinimo, cumple: cumpleForzada };
    } else {
      cumpleForzada = dtAdmisible > 0;
      ventilacion = { tipo: 'forzada_dimensionada', forzada };
    }
  } else {
    ventilacion = { tipo: 'hermetico', cumple: Ta + dtEnAltura(base, alt) <= Tmax };
  }

  const dtVerificacion = dtEnAltura(principal, alt);
  const temperaturaVerificacion = Ta + dtVerificacion;
  const potenciaMaxima = potenciaMaximaCaso(principal, alt, dtAdmisible);
  const cumple = cumpleForzada ?? temperaturaVerificacion <= Tmax;

  let recomendaciones: Recomendaciones | null = null;
  if (vent.tipo === 'ninguna' && !cumple) {
    const natural = ae > 1.25 ? buscarEntradaMinima(geo, P, d) : null;
    recomendaciones = {
      naturalAplica: ae > 1.25,
      naturalEntradaCm2: natural?.entrada ?? null,
      caudalForzadoM3h: caudalMinimo,
      climatizacionW: climatizacion,
    };
  }

  return {
    perdidas,
    caras,
    ae,
    ab,
    f,
    g,
    base,
    principal,
    dtVerificacion,
    temperaturaVerificacion,
    potenciaMaxima,
    margen: potenciaMaxima - P,
    usoCapacidad: potenciaMaxima > 0 ? (P / potenciaMaxima) * 100 : null,
    cumple,
    dtAdmisible,
    factorAltitud: fAlt,
    conductancia,
    origenConductancia,
    ventilacion,
    recomendaciones,
    advertencias,
  };
}
