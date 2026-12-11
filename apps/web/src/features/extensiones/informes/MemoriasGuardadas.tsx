import { useMemo, useState } from 'react';
import { Building2, FileSpreadsheet, FileText, FolderOpen, Share2, Trash2 } from 'lucide-react';
import { empresasService } from '@/services/empresasService';
import { USE_MOCKS } from '@/services/http';
import { formatFechaHora } from '@/utils/format';
import { Alert, Badge, Button, Cargando, Card, CardBody, CardHeader, EmptyState, Select, Table, TBody, Td, Th, THead, Tr, useToast } from '@/components/ui';
import { CompartirMemoriasModal } from './CompartirMemoriasModal';
import { useContextoInforme } from './contextoInforme';
import { DatosInformeModal, type AccionInforme } from './DatosInformeModal';
import { memoriasStore, useEstadoMemorias } from './memoriasStore';

type Alcance = 'extension' | 'proyecto' | 'todas';

/**
 * Cálculos guardados (memorias) con selección múltiple para armar un informe o un libro Excel.
 * Permite combinar cálculos de distintas extensiones en un mismo informe del proyecto.
 */
export function MemoriasGuardadas({ extension }: { extension: string }) {
  const { proyecto } = useContextoInforme();
  const { items: todas, cargando, error, migradas } = useEstadoMemorias();
  const toast = useToast();
  const [eliminando, setEliminando] = useState(false);
  const [alcance, setAlcance] = useState<Alcance>(proyecto ? 'proyecto' : 'extension');
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());
  const [accion, setAccion] = useState<AccionInforme | null>(null);
  const [soloUna, setSoloUna] = useState<string | null>(null);
  const [compartiendo, setCompartiendo] = useState(false);

  const visibles = useMemo(
    () =>
      todas.filter((m) =>
        alcance === 'todas' ? true : alcance === 'proyecto' ? !!proyecto && m.proyectoId === proyecto.id : m.memoria.extension === extension,
      ),
    [todas, alcance, extension, proyecto],
  );
  const elegidas = visibles.filter((m) => seleccion.has(m.id));
  // Los cálculos que comparte otro miembro de la empresa solo los gestiona su autor
  const propiasElegidas = elegidas.filter((m) => m.propia !== false);
  const paraInforme = soloUna ? visibles.filter((m) => m.id === soloUna) : elegidas.length ? elegidas : visibles;

  const alternar = (id: string) =>
    setSeleccion((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const todasMarcadas = visibles.length > 0 && visibles.every((m) => seleccion.has(m.id));

  const eliminar = async (ids: string[]) => {
    setEliminando(true);
    try {
      await memoriasStore.eliminar(ids);
      setSeleccion((s) => new Set([...s].filter((id) => !ids.includes(id))));
    } catch (e) {
      toast.error('No se pudo eliminar', (e as Error).message);
    } finally {
      setEliminando(false);
    }
  };

  const abrir = (a: AccionInforme, id: string | null = null) => {
    setSoloUna(id);
    setAccion(a);
  };

  return (
    <Card>
      <CardHeader
        title="Cálculos guardados"
        description={`Selecciona uno o varios cálculos (de cualquier herramienta) para generar un informe PDF o un libro Excel con los datos del instalador y del proyecto. ${
          USE_MOCKS ? 'En la demostración se guardan en este navegador.' : 'Se guardan en tu cuenta y los ves desde cualquier equipo.'
        }`}
        actions={
          visibles.length > 0 && (
            <>
              {empresasService.disponible && propiasElegidas.length > 0 && (
                <Button size="sm" variant="ghost" icon={Share2} onClick={() => setCompartiendo(true)}>
                  Compartir ({propiasElegidas.length})
                </Button>
              )}
              {propiasElegidas.length > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={Trash2}
                  loading={eliminando}
                  disabled={eliminando}
                  onClick={() => eliminar(propiasElegidas.map((m) => m.id))}
                >
                  Eliminar ({propiasElegidas.length})
                </Button>
              )}
              <Button size="sm" variant="outline" icon={FileSpreadsheet} onClick={() => abrir('excel')}>
                Excel {elegidas.length ? `(${elegidas.length})` : '(todos)'}
              </Button>
              <Button size="sm" icon={FileText} onClick={() => abrir('informe')}>
                Informe {elegidas.length ? `(${elegidas.length})` : '(todos)'}
              </Button>
            </>
          )
        }
      />
      <CardBody className="space-y-4">
        {migradas > 0 && (
          <Alert
            tipo="exito"
            titulo={`Subimos ${migradas} cálculo${migradas === 1 ? '' : 's'} de este navegador a tu cuenta`}
            accion={
              <Button size="sm" variant="ghost" onClick={() => memoriasStore.descartarAvisoMigracion()}>
                Entendido
              </Button>
            }
          >
            Ahora los verás al iniciar sesión desde cualquier equipo.
          </Alert>
        )}
        {error && <Alert tipo="error" titulo="No se pudieron cargar los cálculos guardados">{error}</Alert>}
        <Select
          containerClassName="max-w-sm"
          label="Mostrar"
          value={alcance}
          onChange={(e) => {
            setAlcance(e.target.value as Alcance);
            setSeleccion(new Set());
          }}
          opciones={[
            { value: 'extension', label: 'Cálculos de esta herramienta' },
            ...(proyecto ? [{ value: 'proyecto', label: `Todo el proyecto «${proyecto.nombre}»` }] : []),
            { value: 'todas', label: 'Todos los cálculos guardados' },
          ]}
        />
        {cargando && todas.length === 0 ? (
          <Cargando texto="Cargando cálculos guardados…" />
        ) : visibles.length === 0 ? (
          <EmptyState icon={FolderOpen} titulo="Sin cálculos guardados" descripcion="Calcula y presiona «Guardar cálculo» en los resultados." />
        ) : (
          <Table>
            <THead>
              <tr>
                <Th className="w-10">
                  <input
                    type="checkbox"
                    aria-label="Seleccionar todos"
                    className="h-4 w-4 accent-brand-700"
                    checked={todasMarcadas}
                    onChange={() => setSeleccion(todasMarcadas ? new Set() : new Set(visibles.map((m) => m.id)))}
                  />
                </Th>
                <Th>Cálculo</Th>
                <Th>Resultado</Th>
                <Th>Proyecto</Th>
                <Th>Fecha</Th>
                <Th className="relative">
                  <span className="sr-only">Acciones</span>
                </Th>
              </tr>
            </THead>
            <TBody>
              {visibles.map((m) => (
                <Tr key={m.id}>
                  <Td>
                    <input type="checkbox" aria-label={`Seleccionar ${m.memoria.titulo}`} className="h-4 w-4 accent-brand-700" checked={seleccion.has(m.id)} onChange={() => alternar(m.id)} />
                  </Td>
                  <Td>
                    <p className="font-medium text-slate-900">{m.memoria.titulo}</p>
                    <p className="text-xs text-slate-500">
                      {m.memoria.herramienta}
                      {m.versionNormativa && ` · ${m.versionNormativa}`}
                    </p>
                    {m.organizacion && (
                      <p className="mt-1 text-xs text-brand-700">
                        <Building2 className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden />
                        {m.organizacion.nombre}
                        {m.propia === false && m.autor && <span className="text-slate-500"> · por {m.autor.nombre}</span>}
                      </p>
                    )}
                  </Td>
                  <Td>
                    <div className="flex items-center gap-2">
                      {m.memoria.cumple !== null && <Badge color={m.memoria.cumple ? 'green' : 'red'}>{m.memoria.cumple ? 'Cumple' : 'No cumple'}</Badge>}
                      <span className="text-sm text-slate-700">{m.memoria.resumen}</span>
                    </div>
                  </Td>
                  <Td className="whitespace-nowrap text-slate-600">{m.proyectoNombre ?? '—'}</Td>
                  <Td className="whitespace-nowrap text-slate-600">{formatFechaHora(m.fecha)}</Td>
                  <Td>
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" icon={FileText} aria-label="Informe de este cálculo" onClick={() => abrir('informe', m.id)} />
                      {m.propia !== false && (
                        <Button size="sm" variant="ghost" icon={Trash2} aria-label="Eliminar cálculo" disabled={eliminando} onClick={() => eliminar([m.id])} />
                      )}
                    </div>
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
      </CardBody>
      {compartiendo && (
        <CompartirMemoriasModal
          ids={propiasElegidas.map((m) => m.id)}
          onClose={() => setCompartiendo(false)}
          onListo={() => {
            setCompartiendo(false);
            setSeleccion(new Set());
          }}
        />
      )}
      <DatosInformeModal abierto={accion !== null} onClose={() => setAccion(null)} memorias={paraInforme.map((m) => m.memoria)} accion={accion ?? 'informe'} />
    </Card>
  );
}
