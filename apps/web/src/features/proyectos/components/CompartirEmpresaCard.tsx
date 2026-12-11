import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, Save } from 'lucide-react';
import { useAsync } from '@/hooks/useAsync';
import { empresasService } from '@/services/empresasService';
import { useVersion } from '@/services/eventos';
import { proyectosService } from '@/services/proyectosService';
import type { ProyectoResumen } from '@/types/proyecto';
import { Button, Card, CardBody, CardHeader, Select, useToast } from '@/components/ui';

/** Con quién se comparte el proyecto: solo el propietario o los miembros de una de sus empresas. */
export function CompartirEmpresaCard({ proyecto }: { proyecto: ProyectoResumen }) {
  const toast = useToast();
  const version = useVersion('empresas');
  const { data: empresas = [] } = useAsync(() => (empresasService.disponible ? empresasService.listar() : Promise.resolve([])), [version]);
  const [seleccion, setSeleccion] = useState(proyecto.organizacion?.id ?? '');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => setSeleccion(proyecto.organizacion?.id ?? ''), [proyecto.organizacion?.id]);

  if (!empresasService.disponible) return null;

  const opciones = [
    ...empresas.map((e) => ({ value: e.id, label: e.nombre })),
    // La empresa actual puede no estar en mi lista (p. ej. si soy administrador de la plataforma)
    ...(proyecto.organizacion && !empresas.some((e) => e.id === proyecto.organizacion!.id) ? [{ value: proyecto.organizacion.id, label: proyecto.organizacion.nombre }] : []),
  ];

  const guardar = async () => {
    setGuardando(true);
    try {
      const p = await proyectosService.compartir(proyecto.id, seleccion || null);
      toast.exito(p.organizacion ? `Compartido con ${p.organizacion.nombre}` : 'El proyecto ya no se comparte', p.organizacion ? 'Los miembros de la empresa recibieron un aviso.' : undefined);
    } catch (e) {
      toast.error('No se pudo guardar', (e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Card>
      <CardHeader title="Empresa" />
      <CardBody className="space-y-3 text-sm">
        <p className="flex items-start gap-2 text-slate-600">
          <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
          {proyecto.organizacion ? (
            <span>
              Compartido con <strong className="text-slate-900">{proyecto.organizacion.nombre}</strong>: sus miembros lo ven, suben documentos y cambian el estado.
            </span>
          ) : (
            <span>Solo lo ve su propietario. Compártelo con tu empresa para trabajar en equipo.</span>
          )}
        </p>
        {proyecto.puedoGestionar ? (
          empresas.length === 0 && !proyecto.organizacion ? (
            <p className="text-slate-500">
              No perteneces a ninguna empresa.{' '}
              <Link to="/empresas" className="font-medium text-brand-700 hover:text-brand-800">
                Crear o unirme a una
              </Link>
            </p>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end lg:flex-col lg:items-stretch xl:flex-row xl:items-end">
              <Select label="Compartir con" containerClassName="flex-1" value={seleccion} onChange={(e) => setSeleccion(e.target.value)} placeholder="No compartir" opciones={opciones} />
              <Button icon={Save} variant="outline" onClick={guardar} loading={guardando} disabled={seleccion === (proyecto.organizacion?.id ?? '')}>
                Guardar
              </Button>
            </div>
          )
        ) : (
          <p className="text-xs text-slate-500">Propietario: {proyecto.responsableNombre}. Solo el propietario o un administrador de la empresa cambia con quién se comparte.</p>
        )}
      </CardBody>
    </Card>
  );
}
