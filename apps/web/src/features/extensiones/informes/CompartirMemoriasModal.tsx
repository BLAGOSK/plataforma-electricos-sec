import { useState } from 'react';
import { Share2 } from 'lucide-react';
import { useAsync } from '@/hooks/useAsync';
import { empresasService } from '@/services/empresasService';
import { memoriasService } from '@/services/memoriasService';
import { Alert, Button, ButtonLink, Cargando, Modal, Select, useToast } from '@/components/ui';

interface Props {
  ids: string[];
  onClose: () => void;
  onListo: () => void;
}

const SOLO_YO = '';

/** Comparte cálculos propios con una empresa (todos sus miembros los verán) o los deja privados. */
export function CompartirMemoriasModal({ ids, onClose, onListo }: Props) {
  const toast = useToast();
  const { data: empresas, loading, error } = useAsync(() => empresasService.listar(), []);
  const [destino, setDestino] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [errorGuardar, setErrorGuardar] = useState<string | null>(null);
  const elegido = destino ?? empresas?.[0]?.id ?? SOLO_YO;

  const guardar = async () => {
    setGuardando(true);
    setErrorGuardar(null);
    try {
      await memoriasService.compartir(ids, elegido || null);
      const nombre = empresas?.find((e) => e.id === elegido)?.nombre;
      toast.exito(nombre ? `Compartido con ${nombre}` : 'Ahora solo tú los ves', `${ids.length} cálculo${ids.length === 1 ? '' : 's'}.`);
      onListo();
    } catch (e) {
      setErrorGuardar((e as Error).message);
      setGuardando(false);
    }
  };

  return (
    <Modal
      abierto
      onClose={onClose}
      titulo="Compartir cálculos"
      descripcion={`${ids.length} cálculo${ids.length === 1 ? '' : 's'} tuyo${ids.length === 1 ? '' : 's'}. Los miembros de la empresa podrán verlos y usarlos en informes; solo tú puedes eliminarlos.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button icon={Share2} loading={guardando} disabled={loading || !!error} onClick={guardar}>
            Guardar
          </Button>
        </>
      }
    >
      {loading ? (
        <Cargando />
      ) : error ? (
        <Alert tipo="error">{error.message}</Alert>
      ) : (
        <div className="space-y-4">
          {errorGuardar && <Alert tipo="error">{errorGuardar}</Alert>}
          {empresas!.length === 0 && (
            <Alert tipo="info" accion={<ButtonLink to="/empresas" size="sm" variant="outline">Ir a Empresas</ButtonLink>}>
              Aún no perteneces a una empresa. Crea una o acepta una invitación para compartir cálculos con tu equipo.
            </Alert>
          )}
          <Select
            label="Visible para"
            value={elegido}
            onChange={(e) => setDestino(e.target.value)}
            opciones={[...empresas!.map((e) => ({ value: e.id, label: `Empresa: ${e.nombre}` })), { value: SOLO_YO, label: 'Solo yo (dejar de compartir)' }]}
          />
        </div>
      )}
    </Modal>
  );
}
