import { useState, type ReactNode } from 'react';
import { Alert, Button, Modal } from '@/components/ui';

interface Props {
  titulo: string;
  children: ReactNode;
  textoConfirmar: string;
  onConfirmar: () => Promise<void>;
  onClose: () => void;
}

/** Confirmación de una acción irreversible (salir, quitar a alguien, eliminar la empresa). */
export function ConfirmarAccionModal({ titulo, children, textoConfirmar, onConfirmar, onClose }: Props) {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirmar = async () => {
    setEnviando(true);
    setError(null);
    try {
      await onConfirmar();
    } catch (e) {
      setError((e as Error).message);
      setEnviando(false);
    }
  };

  return (
    <Modal
      abierto
      onClose={onClose}
      size="sm"
      titulo={titulo}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="danger" loading={enviando} onClick={confirmar}>
            {textoConfirmar}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-slate-600">
        {error && <Alert tipo="error">{error}</Alert>}
        {children}
      </div>
    </Modal>
  );
}
