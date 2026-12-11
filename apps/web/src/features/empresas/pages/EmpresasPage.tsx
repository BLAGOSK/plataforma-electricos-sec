import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, Check, ChevronRight, FileText, Mail, Plus, Users, X } from 'lucide-react';
import { formatearRut } from '@/features/auth/utils/rut';
import { useAsync } from '@/hooks/useAsync';
import { empresasService } from '@/services/empresasService';
import { useVersion } from '@/services/eventos';
import { formatFecha } from '@/utils/format';
import { PageHeader } from '@/components/PageHeader';
import { Alert, Badge, Button, Card, CardBody, CardHeader, Cargando, EmptyState, useToast } from '@/components/ui';
import { EmpresaFormModal } from '../components/EmpresaFormModal';
import { ROL_EMPRESA } from '../constantes';

/** Mis empresas e invitaciones pendientes. */
export function EmpresasPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const version = useVersion('empresas');
  const [creando, setCreando] = useState(false);
  const [respondiendo, setRespondiendo] = useState<string | null>(null);

  const { data, loading, error } = useAsync(async () => {
    const [empresas, invitaciones] = await Promise.all([empresasService.listar(), empresasService.invitacionesRecibidas()]);
    return { empresas, invitaciones };
  }, [version]);

  const responder = async (id: string, aceptar: boolean, nombre: string) => {
    setRespondiendo(id);
    try {
      await empresasService.responderInvitacion(id, aceptar);
      if (aceptar) toast.exito(`Te uniste a ${nombre}`, 'Ya ves los cálculos que el equipo comparte con la empresa.');
      else toast.info('Invitación rechazada');
    } catch (e) {
      toast.error('No se pudo responder la invitación', (e as Error).message);
    } finally {
      setRespondiendo(null);
    }
  };

  const header = (
    <PageHeader
      titulo="Empresas"
      descripcion="Trabaja en equipo: comparte cálculos con los instaladores de tu empresa y administra sus accesos."
      icon={Building2}
      acciones={
        empresasService.disponible && (
          <Button icon={Plus} onClick={() => setCreando(true)}>
            Crear empresa
          </Button>
        )
      }
    />
  );

  if (!empresasService.disponible) {
    return (
      <>
        {header}
        <Card>
          <EmptyState
            icon={Building2}
            titulo="Disponible con cuentas en el servidor"
            descripcion="Las empresas y los cálculos compartidos requieren iniciar sesión con una cuenta real (VITE_USE_MOCKS=false)."
          />
        </Card>
      </>
    );
  }

  return (
    <>
      {header}
      {loading && !data ? (
        <Cargando />
      ) : error ? (
        <Alert tipo="error" titulo="No se pudieron cargar tus empresas">
          {error.message}
        </Alert>
      ) : (
        <div className="space-y-6">
          {data!.invitaciones.length > 0 && (
            <Card>
              <CardHeader title="Invitaciones pendientes" description="Al aceptar verás los cálculos que el equipo comparte con la empresa." />
              <ul className="divide-y divide-slate-100">
                {data!.invitaciones.map((i) => (
                  <li key={i.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                      <Mail className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900">{i.organizacion.nombre}</p>
                        <p className="text-sm text-slate-500">
                          {i.invitadoPor ? `${i.invitadoPor} te invitó` : 'Te invitaron'} como <strong>{ROL_EMPRESA[i.rol].etiqueta.toLowerCase()}</strong> · vence el{' '}
                          {formatFecha(i.expiraEn)}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button size="sm" variant="ghost" icon={X} disabled={respondiendo === i.id} onClick={() => responder(i.id, false, i.organizacion.nombre)}>
                        Rechazar
                      </Button>
                      <Button size="sm" icon={Check} loading={respondiendo === i.id} onClick={() => responder(i.id, true, i.organizacion.nombre)}>
                        Aceptar
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {data!.empresas.length === 0 ? (
            <Card>
              <EmptyState
                icon={Building2}
                titulo="Aún no perteneces a una empresa"
                descripcion="Crea la de tu negocio e invita a tu equipo, o pide a tu empleador que te invite con tu correo."
                accion={
                  <Button icon={Plus} onClick={() => setCreando(true)}>
                    Crear empresa
                  </Button>
                }
              />
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {data!.empresas.map((e) => (
                <Link key={e.id} to={`/empresas/${e.id}`} className="group rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
                  <Card className="h-full transition-colors group-hover:border-brand-300">
                    <CardBody className="flex h-full flex-col gap-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">{e.nombre}</p>
                          <p className="text-sm text-slate-500">{e.rut ? `RUT ${formatearRut(e.rut)}` : 'Sin RUT registrado'}</p>
                        </div>
                        <Badge color={ROL_EMPRESA[e.rol].color}>{ROL_EMPRESA[e.rol].etiqueta}</Badge>
                      </div>
                      <div className="mt-auto flex items-center justify-between text-sm text-slate-600">
                        <span className="flex items-center gap-4">
                          <span className="flex items-center gap-1.5">
                            <Users className="h-4 w-4 text-slate-500" />
                            {e.miembros} miembro{e.miembros === 1 ? '' : 's'}
                          </span>
                          <span className="flex items-center gap-1.5">
                            <FileText className="h-4 w-4 text-slate-500" />
                            {e.calculos} cálculo{e.calculos === 1 ? '' : 's'}
                          </span>
                        </span>
                        <ChevronRight className="h-4 w-4 text-slate-500 group-hover:text-brand-600" />
                      </div>
                    </CardBody>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
      {creando && (
        <EmpresaFormModal
          onClose={() => setCreando(false)}
          onGuardada={(e) => {
            setCreando(false);
            toast.exito('Empresa creada', 'Ahora invita a tu equipo.');
            navigate(`/empresas/${e.id}`);
          }}
        />
      )}
    </>
  );
}
