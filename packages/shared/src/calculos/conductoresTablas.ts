/**
 * Tablas normativas del dimensionamiento de conductores.
 *
 * Origen: calculadora «ABSolute Conductor» v1.0.3 (NCh Elec 4/2003 · RIC 2019 ·
 * IEC 60364-5-52), incorporada tal cual a la plataforma. Valores referenciales:
 * deben ser validados por un profesional contra la normativa SEC vigente antes
 * de su uso en un proyecto (ver docs/extensiones/calculadora-conductores.md).
 */
import type { Aislacion, MaterialConductor, MetodoInstalacion } from './conductores';

/** Secciones normalizadas evaluadas (mm²). */
export const SECCIONES_MM2 = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300] as const;

/** Capacidad de corriente base Iz (A) por método, material y aislación, en el orden de SECCIONES_MM2. Base 30 °C aire / 20 °C suelo, un circuito. */
export const AMPACIDAD: Record<MetodoInstalacion, Record<MaterialConductor, Record<Aislacion, readonly number[]>>> = {
  A1: {Cu:{PVC70:[13,17.5,23,29,39,52,68,84,101,128,154,178,200,226,261,298],PVC75:[13.5,18,24,30,40,54,71,87,104,133,160,185,208,235,272,310],XLPE90:[15.5,21,28,36,50,68,89,110,134,171,207,239,275,314,363,415]},Al:{PVC70:[10,13.5,17.5,22.5,30,40,52,65,78,98,118,135,155,176,203,230],PVC75:[10.5,14,18.5,23,31,42,55,68,81,103,124,143,163,185,214,245],XLPE90:[12,16.5,22,28,39,53,70,86,104,133,161,186,213,244,281,323]}},
  A2: {Cu:{PVC70:[13,17.5,23,29,39,52,68,84,101,128,154,178,200,226,261,298],PVC75:[13.5,18,24,30,40,54,71,87,104,133,160,185,208,235,272,310],XLPE90:[15.5,21,28,36,50,68,89,110,134,171,207,239,275,314,363,415]},Al:{PVC70:[10,13.5,17.5,22.5,30,40,52,65,78,98,118,135,155,176,203,230],PVC75:[10.5,14,18.5,23,31,42,55,68,81,103,124,143,163,185,214,245],XLPE90:[12,16.5,22,28,39,53,70,86,104,133,161,186,213,244,281,323]}},
  B1: {Cu:{PVC70:[15.5,21,28,36,50,68,89,110,134,171,207,239,275,314,363,415],PVC75:[16,22,29,37,52,71,93,115,140,179,216,250,288,329,381,435],XLPE90:[18.5,25,34,43,60,80,107,135,163,207,250,292,336,386,457,527]},Al:{PVC70:[12,16.5,22,28,39,53,70,86,104,133,161,186,213,244,281,323],PVC75:[12.5,17,23,29,40,55,73,90,108,138,168,195,223,255,296,338],XLPE90:[14.5,19.5,26,33,46,62,84,105,128,162,197,230,263,303,358,413]}},
  B2: {Cu:{PVC70:[13.5,18,24,31,42,56,73,89,108,136,164,188,216,245,286,328],PVC75:[14,18.5,25,32,44,58,77,94,114,143,172,198,227,257,301,345],XLPE90:[17,23,31,40,54,73,95,117,141,179,216,249,285,324,380,435]},Al:{PVC70:[10.5,14,18.5,24,32,43,57,70,84,107,129,149,170,194,227,261],PVC75:[11,14.5,19.5,25,34,45,60,73,88,112,136,157,180,204,239,275],XLPE90:[13.5,18,24,31,42,57,75,92,110,140,169,195,223,254,298,342]}},
  C: {Cu:{PVC70:[17.5,24,32,41,57,76,101,125,151,192,232,269,306,348,409,469],PVC75:[18,25,33,42,59,79,105,130,157,200,241,280,319,363,427,490],XLPE90:[22,30,40,51,71,95,126,156,190,241,292,338,386,441,516,591]},Al:{PVC70:[13.5,18.5,25,32,44,59,78,97,118,150,181,210,240,272,319,367],PVC75:[14,19.5,26,33,46,62,83,101,123,156,189,219,250,284,334,384],XLPE90:[17,23,31,40,55,74,98,122,149,189,229,264,303,347,407,467]}},
  D: {Cu:{PVC70:[22,29,38,47,63,81,104,125,148,183,216,246,278,312,361,408],PVC75:[23,30,40,49,66,85,109,131,155,192,227,259,293,329,380,430],XLPE90:[26,34,44,56,75,95,121,146,173,213,252,287,323,363,419,474]},Al:{PVC70:[17,22,29,36,48,62,80,96,113,140,166,189,213,240,277,313],PVC75:[17.5,23,31,38,51,65,84,101,119,147,174,199,224,252,292,330],XLPE90:[20,26,34,43,58,73,93,112,133,164,194,221,250,281,324,366]}},
  E: {Cu:{PVC70:[19.5,27,36,46,63,85,112,138,168,213,258,299,344,392,461,530],PVC75:[20,28,37,48,65,88,116,143,174,221,268,311,357,407,480,551],XLPE90:[24,33,45,58,80,107,142,175,213,271,328,382,441,506,599,693]},Al:{PVC70:[15,21,28,36,49,66,87,108,131,166,200,233,269,306,361,415],PVC75:[15.5,22,29,37,51,69,91,113,137,174,210,245,282,322,380,437],XLPE90:[18.5,25,35,45,62,84,111,137,167,212,258,300,346,397,470,543]}},
  F: {Cu:{PVC70:[22,30,40,51,70,94,119,147,179,229,278,322,371,424,500,576],PVC75:[23,31,42,53,73,98,124,153,186,238,290,336,387,443,522,602],XLPE90:[26,36,49,63,86,115,149,185,225,289,352,410,473,542,641,741]},Al:{PVC70:[17,23,31,39,54,73,93,115,139,179,217,252,290,332,392,451],PVC75:[17.5,24,33,41,56,76,97,120,145,186,226,263,303,347,410,473],XLPE90:[20,28,38,49,67,89,116,144,175,225,275,321,369,424,500,580]}}
};

/** Factor de corrección por temperatura ambiente en aire (base 30 °C). */
export const FACTOR_TEMPERATURA_AIRE: Record<Aislacion, Record<number, number>> = {PVC70:{10:1.22,15:1.17,20:1.12,25:1.06,30:1.00,35:0.94,40:0.87,45:0.79,50:0.71,55:0.61,60:0.50},PVC75:{10:1.20,15:1.14,20:1.09,25:1.04,30:1.00,35:0.95,40:0.90,45:0.84,50:0.77,55:0.68,60:0.58},XLPE90:{10:1.15,15:1.12,20:1.08,25:1.04,30:1.00,35:0.96,40:0.91,45:0.87,50:0.82,55:0.76,60:0.71,65:0.65,70:0.58}};
/** Factor de corrección por temperatura del suelo (base 20 °C), método D. */
export const FACTOR_TEMPERATURA_SUELO: Record<Aislacion, Record<number, number>> = {PVC70:{10:1.10,15:1.05,20:1.00,25:0.95,30:0.89,35:0.84,40:0.77,45:0.71,50:0.63},PVC75:{10:1.10,15:1.05,20:1.00,25:0.95,30:0.90,35:0.84,40:0.78,45:0.71,50:0.63},XLPE90:{10:1.10,15:1.05,20:1.00,25:0.95,30:0.90,35:0.85,40:0.80,45:0.74,50:0.68}};
/** Factor de agrupamiento por número de circuitos en aire. */
export const FACTOR_AGRUPAMIENTO_AIRE: Record<number, number> = {1:1.00,2:0.80,3:0.70,4:0.65,5:0.60,6:0.57,7:0.54,8:0.52,9:0.50,10:0.50,12:0.45,16:0.41,20:0.38};
/** Factor de agrupamiento por número de circuitos enterrados. */
export const FACTOR_AGRUPAMIENTO_SUELO: Record<number, number> = {1:1.00,2:0.75,3:0.65,4:0.60,5:0.55,6:0.50,7:0.45,8:0.43,9:0.41,10:0.40,12:0.36};
/** Constante k (A·√s/mm²) para la verificación térmica por cortocircuito, IEC 60364-4-43 §434.5.2. */
export const K_CORTOCIRCUITO: Record<MaterialConductor, Record<Aislacion, number>> = {Cu:{PVC70:115,PVC75:115,XLPE90:143},Al:{PVC70:74,PVC75:74,XLPE90:87}};
/** Resistividad (Ω·mm²/m) a la temperatura de servicio de la aislación. */
export const RESISTIVIDAD: Record<MaterialConductor, Record<Aislacion, number>> = {Cu:{PVC70:0.02138,PVC75:0.02175,XLPE90:0.02270},Al:{PVC70:0.03418,PVC75:0.03478,XLPE90:0.03640}};
/** Descripción de los métodos de instalación de referencia. */
export const DESCRIPCION_METODO: Record<MetodoInstalacion, string> = {A1:'Conductores unipolares en ducto dentro de muro con aislación térmica.',A2:'Cable multipolar en ducto dentro de muro con aislación térmica.',B1:'Conductores unipolares en ducto embutido o adosado en muro/techo.',B2:'Cable multipolar en ducto embutido o adosado en muro/techo.',C:'Cable directamente sobre muro, bandeja perforada o soportes ≤0.3 m.',D:'Cables en ducto enterrado o directamente enterrados en suelo.',E:'Cable multipolar sobre bandeja al aire libre o en estructura.',F:'Conductores unipolares al aire libre, en contacto entre sí.'};

/** Reactancia inductiva aproximada (Ω/km) según sección. */
export function reactanciaOhmKm(seccion: number): number {
  return seccion <= 10 ? 0.1 : seccion <= 50 ? 0.09 : seccion <= 150 ? 0.08 : 0.07;
}

/** Corrientes asignadas normalizadas de interruptores automáticos (A), IEC 60898-1 / IEC 60947-2. */
export const CORRIENTES_PROTECCION = [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 320, 400, 500, 630, 800] as const;
