import type { EncabezadoInforme } from '@electricos/shared';
import type { ProyectoResumen } from '@/types/proyecto';
import type { Usuario } from '@/types/usuario';

const CLAVE = 'electricos:encabezado-informe:v1';

function hoy(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function leerGuardado(): Partial<EncabezadoInforme> {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? '{}') as Partial<EncabezadoInforme>;
  } catch {
    return {};
  }
}

export function guardarEncabezado(e: EncabezadoInforme) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(e));
  } catch {
    /* sin persistencia */
  }
}

/**
 * Datos del informe: el instalador sale de la sesión (y de lo último que se editó), el proyecto
 * del proyecto asociado a la herramienta; si no hay, de lo último que se usó.
 */
export function encabezadoInicial(usuario: Usuario, proyecto?: ProyectoResumen): EncabezadoInforme {
  const g = leerGuardado();
  const gi = g.instalador;
  const gp = g.proyecto;
  return {
    instalador: {
      nombre: gi?.nombre || usuario.nombre,
      rut: gi?.rut || usuario.rut,
      licenciaNumero: gi?.licenciaNumero || usuario.licencia?.numero || '',
      licenciaClase: gi?.licenciaClase || usuario.licencia?.clase || '',
      email: gi?.email || usuario.email,
      telefono: gi?.telefono || usuario.telefono || '',
      empresa: gi?.empresa ?? '',
    },
    proyecto: proyecto
      ? {
          nombre: proyecto.nombre,
          codigo: proyecto.codigo,
          direccion: proyecto.direccion,
          comuna: proyecto.comuna,
          region: proyecto.region,
          propietario: proyecto.cliente.nombre,
          rutPropietario: proyecto.cliente.rut ?? '',
        }
      : { nombre: '', codigo: '', direccion: '', comuna: '', region: '', propietario: '', rutPropietario: '', ...gp },
    documento: { numero: g.documento?.numero ?? '', revision: g.documento?.revision || 'A', fecha: hoy(), observaciones: '' },
  };
}
