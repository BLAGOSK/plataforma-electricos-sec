import { useEffect, useState } from 'react';
import { CalendarOff, Clock, Eye, Save, UserCog } from 'lucide-react';
import { SelectorTiposTE } from '@/features/admin/components/SelectorTiposTE';
import { useAsync } from '@/hooks/useAsync';
import { asesoriasService } from '@/services/asesoriasService';
import { useVersion } from '@/services/eventos';
import type { Asesor, MiPerfilAsesorPayload, Modalidad } from '@/types/asesoria';
import { regiones } from '@/mocks/geografia';
import { Alert, ButtonLink, Button, Card, CardBody, CardHeader, Cargando, Checkbox, EmptyState, Field, Input, Select, Textarea, useToast } from '@/components/ui';
import { AsesoriasHeader } from '../components/AsesoriasHeader';
import { EditorBloqueos } from '../components/EditorBloqueos';
import { EditorHorario } from '../components/EditorHorario';

function desdeAsesor(a: Asesor): MiPerfilAsesorPayload {
  return {
    titulo: a.titulo,
    bio: a.bio,
    especialidades: [...a.especialidades],
    tiposTE: [...a.tiposTE],
    aniosExperiencia: a.aniosExperiencia,
    region: a.region,
    comuna: a.comuna,
    modalidades: [...a.modalidades],
    tarifaHora: a.tarifaHora,
    horario: structuredClone(a.horario),
    bloqueos: structuredClone(a.bloqueos ?? []),
  };
}

export function MiPerfilAsesorPage() {
  const version = useVersion('asesorias');
  const { data: asesor, loading, error: errorCarga } = useAsync(() => asesoriasService.perfilAsesor(), [version]);

  if (loading && asesor === undefined) return <Cargando />;
  return (
    <div>
      <AsesoriasHeader />
      {errorCarga ? (
        <Alert tipo="error">{errorCarga.message}</Alert>
      ) : asesor ? (
        <FormularioPerfil key={asesor.id} asesor={asesor} />
      ) : (
        <EmptyState
          icon={UserCog}
          titulo="Tu cuenta no tiene un perfil de asesor"
          descripcion="El administrador crea los perfiles de asesor con el mismo correo de tu cuenta. Cuando exista, aquí podrás editar tu información, tu horario y tus días bloqueados."
        />
      )}
    </div>
  );
}

function FormularioPerfil({ asesor }: { asesor: Asesor }) {
  const toast = useToast();
  const [f, setF] = useState<MiPerfilAsesorPayload>(() => desdeAsesor(asesor));
  const [especialidades, setEspecialidades] = useState(asesor.especialidades.join(', '));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<number>(0);

  useEffect(() => {
    setF(desdeAsesor(asesor));
    setEspecialidades(asesor.especialidades.join(', '));
  }, [asesor]);

  const errores = {
    titulo: f.titulo.trim().length < 3 ? 'Ingresa tu título profesional' : undefined,
    modalidades: f.modalidades.length === 0 ? 'Selecciona al menos una modalidad' : undefined,
    horario: f.horario.some((b) => b.inicio >= b.fin) ? 'La hora de término debe ser posterior al inicio' : undefined,
    bloqueos: f.bloqueos.some((b) => !b.desde || !b.hasta || b.hasta < b.desde) ? 'Revisa las fechas: el término debe ser igual o posterior al inicio' : undefined,
  };
  const hayErrores = Object.values(errores).some(Boolean);

  const alternarModalidad = (m: Modalidad) =>
    setF({ ...f, modalidades: f.modalidades.includes(m) ? f.modalidades.filter((x) => x !== m) : [...f.modalidades, m] });

  const guardar = async () => {
    if (hayErrores) return;
    setGuardando(true);
    setError(null);
    try {
      const r = await asesoriasService.guardarPerfilAsesor({
        ...f,
        especialidades: especialidades
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setAviso(r.reunionesEnBloqueos);
      toast.exito('Perfil actualizado', 'Los cambios ya se ven en el directorio y en tu agenda.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  const comunas = regiones.find((r) => r.nombre === f.region)?.comunas ?? [];

  return (
    <div className="space-y-6">
      {error && <Alert tipo="error">{error}</Alert>}
      {aviso > 0 && (
        <Alert
          tipo="alerta"
          titulo={`Tienes ${aviso} reunión${aviso === 1 ? '' : 'es'} agendada${aviso === 1 ? '' : 's'} en días bloqueados`}
          accion={
            <ButtonLink to="/asesorias/reuniones" size="sm" variant="outline">
              Ver reuniones
            </ButtonLink>
          }
        >
          El bloqueo evita reservas nuevas, pero no cancela las existentes. Cancélalas o coordina con cada persona.
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Perfil público"
            description={`${asesor.nombre} · ${asesor.email}. El nombre y el correo los gestiona el administrador.`}
            actions={
              <ButtonLink to={`/asesorias/asesores/${asesor.id}`} size="sm" variant="ghost" icon={Eye}>
                Ver
              </ButtonLink>
            }
          />
          <CardBody className="space-y-4">
            <Input label="Título profesional" value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} error={errores.titulo} />
            <Textarea label="Biografía" rows={5} maxLength={3000} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} />
            <Input label="Especialidades" value={especialidades} onChange={(e) => setEspecialidades(e.target.value)} hint="Separadas por coma" />
            <SelectorTiposTE label="Experiencia en tipos TE" value={f.tiposTE} onChange={(ids) => setF({ ...f, tiposTE: ids })} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input label="Años de experiencia" type="number" min={0} value={f.aniosExperiencia} onChange={(e) => setF({ ...f, aniosExperiencia: Number(e.target.value) })} />
              <Input label="Tarifa referencial" sufijo="CLP/h" type="number" min={0} step={1000} value={f.tarifaHora} onChange={(e) => setF({ ...f, tarifaHora: Number(e.target.value) })} />
              <Select
                label="Región"
                value={f.region}
                onChange={(e) => setF({ ...f, region: e.target.value, comuna: regiones.find((r) => r.nombre === e.target.value)?.comunas[0] ?? '' })}
                opciones={regiones.map((r) => ({ value: r.nombre, label: r.nombre }))}
              />
              <Select label="Comuna" value={f.comuna} onChange={(e) => setF({ ...f, comuna: e.target.value })} opciones={comunas.map((c) => ({ value: c, label: c }))} />
            </div>
            <Field id="modalidades" label="Modalidades" error={errores.modalidades}>
              <div className="flex gap-4">
                <Checkbox label="Videollamada" checked={f.modalidades.includes('videollamada')} onChange={() => alternarModalidad('videollamada')} />
                <Checkbox label="Presencial" checked={f.modalidades.includes('presencial')} onChange={() => alternarModalidad('presencial')} />
              </div>
            </Field>
          </CardBody>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title={<span className="inline-flex items-center gap-2"><Clock className="h-4 w-4 text-brand-700" /> Horario de atención</span>} description="Bloques semanales de 60 minutos que verán al agendar contigo." />
            <CardBody>
              <Field id="horario" label="Bloques" error={errores.horario}>
                <EditorHorario value={f.horario} onChange={(horario) => setF({ ...f, horario })} />
              </Field>
            </CardBody>
          </Card>
          <Card>
            <CardHeader
              title={<span className="inline-flex items-center gap-2"><CalendarOff className="h-4 w-4 text-brand-700" /> Días bloqueados</span>}
              description="Vacaciones o trabajo en terreno: esos días no aparecen en tu agenda."
            />
            <CardBody>
              <Field id="bloqueos" label="Rangos de fechas" error={errores.bloqueos}>
                <EditorBloqueos value={f.bloqueos} onChange={(bloqueos) => setF({ ...f, bloqueos })} />
              </Field>
            </CardBody>
          </Card>
        </div>
      </div>

      <div className="flex justify-end">
        <Button icon={Save} onClick={guardar} loading={guardando} disabled={hayErrores}>
          Guardar cambios
        </Button>
      </div>
    </div>
  );
}
