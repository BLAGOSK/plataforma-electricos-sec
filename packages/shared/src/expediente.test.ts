import { describe, expect, it } from 'vitest';
import { armarExpediente, indiceCsvExpediente, leemeExpediente, nombreZipExpediente, rutasExpediente, type DatosExpediente } from './expediente';

const datos: DatosExpediente = {
  codigo: 'PRY-2026-001',
  nombre: 'Casa Pérez',
  tipoTE: 'TE1 · Instalación interior',
  estado: 'En desarrollo',
  propietario: 'Juan Pérez',
  cliente: 'María Soto',
  direccion: 'Av. Siempre Viva 123, Ñuñoa',
  potenciaKw: 9.5,
  requisitos: [
    { nombre: 'Plano de planta', obligatorio: true, documento: 'Plano de planta' },
    { nombre: 'Memoria de cálculo', obligatorio: true },
    { nombre: 'Fotografías', obligatorio: false },
  ],
  documentos: [
    { nombre: 'Plano de planta', categoria: 'Planos', revision: 'B', archivoNombre: 'planta.PDF', fecha: '2026-12-01T15:00:00Z', autor: 'Juan Pérez', tamano: 3, sha256: 'abc', requisito: 'Plano de planta' },
    { nombre: 'Plano: tablero/TDA', categoria: 'Planos', revision: '0', archivoNombre: 'tda.dwg', fecha: '2026-12-02T15:00:00Z', autor: 'Carolina', tamano: 2 },
    { nombre: 'Plano de planta', categoria: 'Planos', revision: 'B', archivoNombre: 'otra.pdf', fecha: '2026-12-02T15:00:00Z', autor: 'Carolina', tamano: 2 },
    { nombre: 'Cuadro de cargas', categoria: 'Cuadros de carga', revision: 'A', archivoNombre: 'cargas.xlsx', fecha: '2026-12-03T15:00:00Z', autor: 'Juan Pérez', tamano: 1 },
  ],
  generado: new Date('2026-12-11T20:00:00Z'),
  zonaHoraria: 'America/Santiago',
};

describe('expediente', () => {
  it('ordena por categoría, conserva tildes, quita caracteres inválidos y evita duplicados', () => {
    expect(rutasExpediente(datos.documentos)).toEqual([
      '01 Planos/Plano de planta - Rev B.pdf',
      '01 Planos/Plano_ tablero_TDA - Rev 0.dwg',
      '01 Planos/Plano de planta - Rev B (2).pdf',
      '02 Cuadros de carga/Cuadro de cargas - Rev A.xlsx',
    ]);
  });

  it('el índice resume requisitos cumplidos y faltantes y marca archivos no disponibles', () => {
    const rutas = rutasExpediente(datos.documentos);
    const leeme = leemeExpediente(datos, rutas, [false, false, false, true]);
    expect(leeme).toContain('EXPEDIENTE DEL PROYECTO PRY-2026-001');
    expect(leeme).toContain('1 de 2 obligatorios cargados');
    expect(leeme).toContain('[ ] Memoria de cálculo — FALTA');
    expect(leeme).toContain('[ ] Fotografías (opcional) — FALTA');
    expect(leeme).toContain('3 de 4');
    expect(leeme).toMatch(/Cuadro de cargas - Rev A\.xlsx {3}\*\* NO INCLUIDO/);
    expect(leeme).toContain('SHA-256 abc');
    const csv = indiceCsvExpediente(datos, rutas, [false, false, false, true]);
    expect(csv.startsWith('﻿Archivo;Documento')).toBe(true);
    expect(csv.trim().split('\r\n')).toHaveLength(5);
    expect(csv).toContain(';No\r\n');
  });

  it('arma un ZIP con el índice y solo los archivos disponibles', () => {
    const zip = armarExpediente(datos, [new Uint8Array([1, 2, 3]), new Uint8Array([4, 5]), new Uint8Array([6, 7]), null]);
    const vista = new DataView(zip.buffer);
    const fin = zip.length - 22;
    expect(vista.getUint32(fin, true)).toBe(0x06054b50);
    expect(vista.getUint16(fin + 10, true)).toBe(5); // LEEME, indice y 3 archivos
    const texto = new TextDecoder().decode(zip);
    expect(texto).toContain('01 Planos/Plano de planta - Rev B.pdf');
  });

  it('sugiere un nombre de archivo seguro', () => {
    expect(nombreZipExpediente(datos)).toBe('PRY-2026-001_Casa_Perez_-_expediente.zip');
  });
});
