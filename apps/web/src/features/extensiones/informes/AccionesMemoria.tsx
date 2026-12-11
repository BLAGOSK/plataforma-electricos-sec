import { useState } from 'react';
import { FileSpreadsheet, FileText, Save } from 'lucide-react';
import type { MemoriaCalculo } from '@electricos/shared';
import { Button, useToast } from '@/components/ui';
import { useContextoInforme } from './contextoInforme';
import { DatosInformeModal, type AccionInforme } from './DatosInformeModal';
import { memoriasStore } from './memoriasStore';

/** Botones «Guardar cálculo», «Excel» e «Informe» para el resultado actual de una herramienta. */
export function AccionesMemoria({ memoria }: { memoria: MemoriaCalculo }) {
  const toast = useToast();
  const { proyecto } = useContextoInforme();
  const [accion, setAccion] = useState<AccionInforme | null>(null);
  const [guardando, setGuardando] = useState(false);

  const guardar = async () => {
    setGuardando(true);
    try {
      await memoriasStore.guardar(memoria, proyecto && { id: proyecto.id, nombre: proyecto.nombre });
      toast.exito('Cálculo guardado', `${memoria.titulo}${proyecto ? ` · ${proyecto.nombre}` : ''}. Lo encuentras en «Cálculos guardados».`);
    } catch (e) {
      toast.error('No se pudo guardar el cálculo', (e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        icon={Save}
        loading={guardando}
        disabled={guardando}
        onClick={guardar}
      >
        Guardar cálculo
      </Button>
      <Button size="sm" variant="outline" icon={FileSpreadsheet} onClick={() => setAccion('excel')}>
        Excel
      </Button>
      <Button size="sm" variant="outline" icon={FileText} onClick={() => setAccion('informe')}>
        Informe
      </Button>
      <DatosInformeModal abierto={accion !== null} onClose={() => setAccion(null)} memorias={[memoria]} accion={accion ?? 'informe'} />
    </>
  );
}
