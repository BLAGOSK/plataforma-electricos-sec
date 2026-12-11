import { useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import type { DatosDocumento, DatosInstalador, DatosProyectoInforme, EncabezadoInforme, MemoriaCalculo } from '@electricos/shared';
import { useUsuario } from '@/features/auth/context/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { memoriasService } from '@/services/memoriasService';
import { Button, Cargando, Input, Modal, Textarea, useToast } from '@/components/ui';
import { useContextoInforme } from './contextoInforme';
import { abrirInforme, descargarExcel } from './descargas';
import { encabezadoInicial } from './encabezado';

export type AccionInforme = 'informe' | 'excel';

interface Props {
  abierto: boolean;
  onClose: () => void;
  memorias: MemoriaCalculo[];
  /** Acción destacada al abrir. */
  accion: AccionInforme;
}

/** Datos del instalador, proyecto y documento para el informe o el Excel. */
export function DatosInformeModal({ abierto, onClose, memorias, accion }: Props) {
  if (!abierto) return null;
  return <CargarDatos onClose={onClose} memorias={memorias} accion={accion} />;
}

/** Trae los últimos datos del instalador recordados en la cuenta antes de mostrar el formulario. */
function CargarDatos(props: Omit<Props, 'abierto'>) {
  // Si no se pueden leer (sin conexión), el formulario parte con los datos de la sesión
  const { data, loading } = useAsync(() => memoriasService.obtenerEncabezado().catch(() => null), []);
  if (loading) {
    return (
      <Modal abierto onClose={props.onClose} size="xl" titulo="Datos del informe">
        <Cargando />
      </Modal>
    );
  }
  return <Contenido {...props} guardado={data ?? null} />;
}

function Contenido({ onClose, memorias, accion, guardado }: Omit<Props, 'abierto'> & { guardado: Partial<EncabezadoInforme> | null }) {
  const usuario = useUsuario();
  const { proyecto } = useContextoInforme();
  const toast = useToast();
  const [e, setE] = useState<EncabezadoInforme>(() => encabezadoInicial(usuario, proyecto, guardado));

  const setI = (k: keyof DatosInstalador) => (ev: { target: { value: string } }) => setE((p) => ({ ...p, instalador: { ...p.instalador, [k]: ev.target.value } }));
  const setP = (k: keyof DatosProyectoInforme) => (ev: { target: { value: string } }) => setE((p) => ({ ...p, proyecto: { ...p.proyecto, [k]: ev.target.value } }));
  const setD = (k: keyof DatosDocumento) => (ev: { target: { value: string } }) => setE((p) => ({ ...p, documento: { ...p.documento, [k]: ev.target.value } }));

  const ejecutar = (a: AccionInforme) => {
    // Se recuerdan para el próximo informe; un fallo al guardar no impide generar el documento
    void memoriasService.guardarEncabezado(e).catch(() => undefined);
    if (a === 'excel') {
      descargarExcel(memorias, e);
      toast.exito('Excel generado', `${memorias.length} cálculo${memorias.length === 1 ? '' : 's'} en el libro.`);
    } else if (abrirInforme(memorias, e)) {
      toast.exito('Informe abierto en una pestaña nueva', 'Usa «Imprimir / guardar como PDF».');
    } else {
      toast.info('El navegador bloqueó la ventana', 'Se descargó el informe como archivo HTML; ábrelo e imprímelo como PDF.');
    }
    onClose();
  };

  return (
    <Modal
      abierto
      onClose={onClose}
      size="xl"
      titulo="Datos del informe"
      descripcion={`${memorias.length} cálculo${memorias.length === 1 ? '' : 's'} · los datos del instalador se recuerdan para los próximos informes.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant={accion === 'excel' ? 'primary' : 'outline'} icon={FileSpreadsheet} onClick={() => ejecutar('excel')}>
            Descargar Excel
          </Button>
          <Button variant={accion === 'informe' ? 'primary' : 'outline'} icon={FileText} onClick={() => ejecutar('informe')}>
            Generar informe PDF
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        <fieldset className="space-y-3">
          <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-800">Proyecto e instalación</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input label="Nombre del proyecto" value={e.proyecto.nombre} onChange={setP('nombre')} containerClassName="sm:col-span-2" />
            <Input label="Código" value={e.proyecto.codigo} onChange={setP('codigo')} />
            <Input label="Dirección" value={e.proyecto.direccion} onChange={setP('direccion')} containerClassName="sm:col-span-3" />
            <Input label="Comuna" value={e.proyecto.comuna} onChange={setP('comuna')} />
            <Input label="Región" value={e.proyecto.region} onChange={setP('region')} />
            <span className="hidden sm:block" />
            <Input label="Propietario / mandante" value={e.proyecto.propietario} onChange={setP('propietario')} containerClassName="sm:col-span-2" />
            <Input label="RUT propietario" value={e.proyecto.rutPropietario} onChange={setP('rutPropietario')} />
          </div>
        </fieldset>
        <fieldset className="space-y-3">
          <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-800">Instalador responsable</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input label="Nombre" value={e.instalador.nombre} onChange={setI('nombre')} containerClassName="sm:col-span-2" />
            <Input label="RUT" value={e.instalador.rut} onChange={setI('rut')} />
            <Input label="Clase de licencia SEC" value={e.instalador.licenciaClase} onChange={setI('licenciaClase')} placeholder="A, B, C o D" />
            <Input label="N° de licencia" value={e.instalador.licenciaNumero} onChange={setI('licenciaNumero')} />
            <Input label="Empresa" value={e.instalador.empresa} onChange={setI('empresa')} placeholder="Opcional" />
            <Input label="Correo" type="email" value={e.instalador.email} onChange={setI('email')} containerClassName="sm:col-span-2" />
            <Input label="Teléfono" value={e.instalador.telefono} onChange={setI('telefono')} />
          </div>
        </fieldset>
        <fieldset className="space-y-3">
          <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-800">Documento</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input label="N° de documento" value={e.documento.numero} onChange={setD('numero')} placeholder="MC-001" />
            <Input label="Revisión" value={e.documento.revision} onChange={setD('revision')} />
            <Input label="Fecha" type="date" value={e.documento.fecha} onChange={setD('fecha')} />
          </div>
          <Textarea label="Observaciones" rows={2} value={e.documento.observaciones} onChange={setD('observaciones')} placeholder="Alcance, supuestos o notas para el revisor (opcional)" />
        </fieldset>
      </div>
    </Modal>
  );
}
