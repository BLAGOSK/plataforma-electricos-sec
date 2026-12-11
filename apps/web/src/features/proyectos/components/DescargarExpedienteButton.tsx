import { useState } from 'react';
import { FolderDown } from 'lucide-react';
import { descargarBlob } from '@/services/archivos';
import { documentosService } from '@/services/documentosService';
import { Button, useToast } from '@/components/ui';

/** Descarga el expediente ZIP: revisión vigente de cada documento e índice del proyecto. */
export function DescargarExpedienteButton({ proyectoId }: { proyectoId: string }) {
  const toast = useToast();
  const [descargando, setDescargando] = useState(false);

  async function descargar() {
    setDescargando(true);
    try {
      const { blob, nombre } = await documentosService.expediente(proyectoId);
      descargarBlob(blob, nombre);
      toast.exito('Expediente descargado', 'Incluye la revisión vigente de cada documento y un índice (LEEME.txt).');
    } catch (e) {
      toast.error('No se pudo generar el expediente', (e as Error).message);
    } finally {
      setDescargando(false);
    }
  }

  return (
    <Button variant="outline" icon={FolderDown} loading={descargando} onClick={descargar} title="Descargar expediente ZIP con la revisión vigente de cada documento">
      Expediente ZIP
    </Button>
  );
}
