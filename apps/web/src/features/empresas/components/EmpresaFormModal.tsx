import { useState, type FormEvent } from 'react';
import { Building2 } from 'lucide-react';
import { errorRut } from '@/features/auth/utils/rut';
import { empresasService } from '@/services/empresasService';
import type { Empresa } from '@/types/empresa';
import { Alert, Button, Input, Modal } from '@/components/ui';

interface Props {
  onClose: () => void;
  onGuardada: (e: Empresa) => void;
  /** Empresa a editar; sin ella, se crea una nueva. */
  empresa?: Empresa;
}

/** Crear o editar el nombre y RUT de una empresa. */
export function EmpresaFormModal({ onClose, onGuardada, empresa }: Props) {
  const [nombre, setNombre] = useState(empresa?.nombre ?? '');
  const [rut, setRut] = useState(empresa?.rut ?? '');
  const [enviado, setEnviado] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const errores = {
    nombre: nombre.trim().length < 2 ? 'Ingresa el nombre de la empresa' : undefined,
    rut: rut.trim() ? (errorRut(rut) ?? undefined) : undefined,
  };

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setEnviado(true);
    if (errores.nombre || errores.rut) return;
    setGuardando(true);
    setError(null);
    try {
      const datos = { nombre: nombre.trim(), rut: rut.trim() || undefined };
      onGuardada(empresa ? await empresasService.actualizar(empresa.id, datos) : await empresasService.crear(datos));
    } catch (err) {
      setError((err as Error).message);
      setGuardando(false);
    }
  };

  return (
    <Modal
      abierto
      onClose={onClose}
      titulo={empresa ? 'Editar empresa' : 'Crear empresa'}
      descripcion={empresa ? undefined : 'Quedarás como propietario y podrás invitar a tu equipo.'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="form-empresa" loading={guardando} icon={Building2}>
            {empresa ? 'Guardar cambios' : 'Crear empresa'}
          </Button>
        </>
      }
    >
      <form id="form-empresa" onSubmit={guardar} className="space-y-4" noValidate>
        {error && <Alert tipo="error">{error}</Alert>}
        <Input label="Nombre o razón social" value={nombre} onChange={(e) => setNombre(e.target.value)} error={enviado ? errores.nombre : undefined} required autoFocus />
        <Input label="RUT de la empresa" value={rut} onChange={(e) => setRut(e.target.value)} error={enviado ? errores.rut : undefined} placeholder="76.123.456-7" hint="Opcional" />
      </form>
    </Modal>
  );
}
