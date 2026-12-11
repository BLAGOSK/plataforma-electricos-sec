import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Building2, LogOut, Pencil, Trash2, UserMinus, UserPlus, X } from 'lucide-react';
import { useUsuario } from '@/features/auth/context/AuthContext';
import { formatearRut } from '@/features/auth/utils/rut';
import { useAsync } from '@/hooks/useAsync';
import { empresasService } from '@/services/empresasService';
import { useVersion } from '@/services/eventos';
import type { Empresa, MiembroEmpresa, RolEmpresa } from '@/types/empresa';
import { formatFecha } from '@/utils/format';
import { PageHeader } from '@/components/PageHeader';
import { Alert, Avatar, Badge, Button, ButtonLink, Card, CardBody, CardHeader, Cargando, EmptyState, Select, Table, TBody, Td, Th, THead, Tr, useToast } from '@/components/ui';
import { ConfirmarAccionModal } from '../components/ConfirmarAccionModal';
import { EmpresaFormModal } from '../components/EmpresaFormModal';
import { InvitarMiembroModal } from '../components/InvitarMiembroModal';
import { gestiona, puedeGestionar, ROL_EMPRESA, rolesAsignables } from '../constantes';

type Confirmacion = { tipo: 'salir' } | { tipo: 'eliminar' } | { tipo: 'quitar'; miembro: MiembroEmpresa };

/** Miembros, roles e invitaciones de una empresa. */
export function EmpresaDetallePage() {
  const { id = '' } = useParams();
  const usuario = useUsuario();
  const navigate = useNavigate();
  const toast = useToast();
  const version = useVersion('empresas');
  const { data: empresa, loading, error, setData } = useAsync(() => empresasService.obtener(id), [id, version]);
  const [editando, setEditando] = useState(false);
  const [invitando, setInvitando] = useState(false);
  const [confirmar, setConfirmar] = useState<Confirmacion | null>(null);
  const [cambiando, setCambiando] = useState<string | null>(null);

  if (loading && !empresa) return <Cargando />;
  if (error || !empresa) {
    return (
      <Card>
        <EmptyState icon={Building2} titulo="Empresa no encontrada" descripcion={error?.message} accion={<ButtonLink to="/empresas">Ver mis empresas</ButtonLink>} />
      </Card>
    );
  }

  const miRol = empresa.rol;
  const cambiarRol = async (m: MiembroEmpresa, rol: RolEmpresa) => {
    setCambiando(m.usuarioId);
    try {
      setData(await empresasService.cambiarRol(empresa.id, m.usuarioId, rol));
      toast.exito('Rol actualizado', `${m.nombre} ahora es ${ROL_EMPRESA[rol].etiqueta.toLowerCase()}.`);
    } catch (e) {
      toast.error('No se pudo cambiar el rol', (e as Error).message);
    } finally {
      setCambiando(null);
    }
  };

  const ejecutar = async (c: Confirmacion) => {
    if (c.tipo === 'eliminar') {
      await empresasService.eliminar(empresa.id);
      toast.exito('Empresa eliminada', 'Los cálculos compartidos volvieron a sus autores.');
      navigate('/empresas', { replace: true });
    } else if (c.tipo === 'salir') {
      await empresasService.quitarMiembro(empresa.id, usuario.id);
      toast.info(`Saliste de ${empresa.nombre}`);
      navigate('/empresas', { replace: true });
    } else {
      await empresasService.quitarMiembro(empresa.id, c.miembro.usuarioId);
      toast.exito('Miembro quitado', c.miembro.nombre);
      setConfirmar(null);
    }
  };

  return (
    <>
      <PageHeader
        titulo={empresa.nombre}
        descripcion={`${empresa.rut ? `RUT ${formatearRut(empresa.rut)} · ` : ''}${empresa.miembros.length} miembro${empresa.miembros.length === 1 ? '' : 's'} · ${empresa.calculos} cálculo${empresa.calculos === 1 ? '' : 's'} compartido${empresa.calculos === 1 ? '' : 's'}`}
        icon={Building2}
        meta={<Badge color={ROL_EMPRESA[miRol].color}>Tu rol: {ROL_EMPRESA[miRol].etiqueta}</Badge>}
        acciones={
          <>
            {gestiona(miRol) && (
              <Button variant="outline" icon={Pencil} onClick={() => setEditando(true)}>
                Editar
              </Button>
            )}
            {gestiona(miRol) && (
              <Button icon={UserPlus} onClick={() => setInvitando(true)}>
                Invitar
              </Button>
            )}
          </>
        }
      />

      <div className="space-y-6">
        <Card>
          <CardHeader title="Miembros" description="Todos los miembros ven los cálculos compartidos con la empresa. Solo su autor puede eliminarlos." />
          <Table>
            <THead>
              <tr>
                <Th>Nombre</Th>
                <Th>Rol</Th>
                <Th>Desde</Th>
                <Th className="relative">
                  <span className="sr-only">Acciones</span>
                </Th>
              </tr>
            </THead>
            <TBody>
              {empresa.miembros.map((m) => {
                const esYo = m.usuarioId === usuario.id;
                const editable = !esYo && puedeGestionar(miRol, m.rol);
                return (
                  <Tr key={m.usuarioId}>
                    <Td>
                      <div className="flex items-center gap-3">
                        <Avatar nombre={m.nombre} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-900">
                            {m.nombre}
                            {esYo && <span className="ml-1 font-normal text-slate-500">(tú)</span>}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {m.email}
                            {m.licenciaClase && ` · Licencia clase ${m.licenciaClase}`}
                          </p>
                        </div>
                      </div>
                    </Td>
                    <Td className="whitespace-nowrap">
                      {editable ? (
                        <Select
                          aria-label={`Rol de ${m.nombre}`}
                          containerClassName="min-w-[10rem]"
                          value={m.rol}
                          disabled={cambiando === m.usuarioId}
                          onChange={(e) => cambiarRol(m, e.target.value as RolEmpresa)}
                          opciones={[...new Set([m.rol, ...rolesAsignables(miRol)])].map((r) => ({ value: r, label: ROL_EMPRESA[r].etiqueta }))}
                        />
                      ) : (
                        <Badge color={ROL_EMPRESA[m.rol].color}>{ROL_EMPRESA[m.rol].etiqueta}</Badge>
                      )}
                    </Td>
                    <Td className="whitespace-nowrap text-slate-600">{formatFecha(m.desde)}</Td>
                    <Td>
                      <div className="flex justify-end">
                        {editable && (
                          <Button size="sm" variant="ghost" icon={UserMinus} aria-label={`Quitar a ${m.nombre}`} onClick={() => setConfirmar({ tipo: 'quitar', miembro: m })} />
                        )}
                      </div>
                    </Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        </Card>

        {gestiona(miRol) && <InvitacionesPendientes empresa={empresa} />}

        <Card>
          <CardHeader title="Zona de riesgo" />
          <CardBody className="flex flex-wrap gap-3">
            <Button variant="outline" icon={LogOut} onClick={() => setConfirmar({ tipo: 'salir' })}>
              Salir de la empresa
            </Button>
            {miRol === 'PROPIETARIO' && (
              <Button variant="danger" icon={Trash2} onClick={() => setConfirmar({ tipo: 'eliminar' })}>
                Eliminar empresa
              </Button>
            )}
          </CardBody>
        </Card>
      </div>

      {editando && (
        <EmpresaFormModal
          empresa={empresa}
          onClose={() => setEditando(false)}
          onGuardada={(e) => {
            setData(e);
            setEditando(false);
            toast.exito('Empresa actualizada');
          }}
        />
      )}
      {invitando && <InvitarMiembroModal empresaId={empresa.id} miRol={miRol} onClose={() => setInvitando(false)} />}
      {confirmar && (
        <ConfirmarAccionModal
          titulo={confirmar.tipo === 'eliminar' ? 'Eliminar empresa' : confirmar.tipo === 'salir' ? 'Salir de la empresa' : 'Quitar miembro'}
          textoConfirmar={confirmar.tipo === 'eliminar' ? 'Eliminar' : confirmar.tipo === 'salir' ? 'Salir' : 'Quitar'}
          onConfirmar={() => ejecutar(confirmar)}
          onClose={() => setConfirmar(null)}
        >
          {confirmar.tipo === 'eliminar' && (
            <p>
              Se eliminará <strong>{empresa.nombre}</strong> y sus miembros perderán el acceso. Los cálculos compartidos no se borran: vuelven a ser solo de sus
              autores.
            </p>
          )}
          {confirmar.tipo === 'salir' && <p>Dejarás de ver los cálculos compartidos con {empresa.nombre}. Los tuyos siguen en tu cuenta.</p>}
          {confirmar.tipo === 'quitar' && (
            <p>
              <strong>{confirmar.miembro.nombre}</strong> dejará de ver los cálculos de la empresa. Los que compartió siguen visibles para el equipo.
            </p>
          )}
        </ConfirmarAccionModal>
      )}
    </>
  );
}

function InvitacionesPendientes({ empresa }: { empresa: Empresa }) {
  const toast = useToast();
  const [cancelando, setCancelando] = useState<string | null>(null);

  const cancelar = async (invId: string) => {
    setCancelando(invId);
    try {
      await empresasService.cancelarInvitacion(empresa.id, invId);
    } catch (e) {
      toast.error('No se pudo cancelar la invitación', (e as Error).message);
      setCancelando(null);
    }
  };

  return (
    <Card>
      <CardHeader title="Invitaciones pendientes" description="La persona las ve en «Empresas» al iniciar sesión con ese correo." />
      {empresa.invitaciones.length === 0 ? (
        <CardBody>
          <Alert tipo="info">No hay invitaciones pendientes.</Alert>
        </CardBody>
      ) : (
        <Table>
          <THead>
            <tr>
              <Th>Correo</Th>
              <Th>Rol</Th>
              <Th>Vence</Th>
              <Th className="relative">
                <span className="sr-only">Acciones</span>
              </Th>
            </tr>
          </THead>
          <TBody>
            {empresa.invitaciones.map((i) => (
              <Tr key={i.id}>
                <Td>
                  <p className="font-medium text-slate-900">{i.email}</p>
                  {i.invitadoPor && <p className="text-xs text-slate-500">Invitada por {i.invitadoPor}</p>}
                </Td>
                <Td>
                  <Badge color={ROL_EMPRESA[i.rol].color}>{ROL_EMPRESA[i.rol].etiqueta}</Badge>
                </Td>
                <Td className="whitespace-nowrap text-slate-600">{formatFecha(i.expiraEn)}</Td>
                <Td>
                  <div className="flex justify-end">
                    <Button size="sm" variant="ghost" icon={X} loading={cancelando === i.id} aria-label={`Cancelar invitación a ${i.email}`} onClick={() => cancelar(i.id)} />
                  </div>
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      )}
    </Card>
  );
}
