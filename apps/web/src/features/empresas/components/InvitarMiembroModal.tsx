import { useState, type FormEvent } from 'react';
import { Mail, Send } from 'lucide-react';
import { empresasService } from '@/services/empresasService';
import type { InvitacionPayload, RolEmpresa } from '@/types/empresa';
import { Alert, Button, Input, Modal, Select, useToast } from '@/components/ui';
import { ROL_EMPRESA } from '../constantes';

interface Props {
  empresaId: string;
  miRol: RolEmpresa;
  onClose: () => void;
}

/** Invita por correo. La persona ve la invitación al iniciar sesión (aunque se registre después). */
export function InvitarMiembroModal({ empresaId, miRol, onClose }: Props) {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [rol, setRol] = useState<InvitacionPayload['rol']>('MIEMBRO');
  const [enviado, setEnviado] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const errorEmail = !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) ? 'Ingresa un correo válido' : undefined;
  const roles: InvitacionPayload['rol'][] = miRol === 'PROPIETARIO' || miRol === 'ADMINISTRADOR' ? ['MIEMBRO', 'ADMINISTRADOR'] : ['MIEMBRO'];

  const invitar = async (e: FormEvent) => {
    e.preventDefault();
    setEnviado(true);
    if (errorEmail) return;
    setGuardando(true);
    setError(null);
    try {
      const r = await empresasService.invitar(empresaId, { email: email.trim().toLowerCase(), rol });
      toast.exito(
        'Invitación creada',
        r.usuarioRegistrado ? `${r.email} la verá en «Empresas» al iniciar sesión.` : `${r.email} aún no tiene cuenta: verá la invitación cuando se registre con ese correo.`,
      );
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setGuardando(false);
    }
  };

  return (
    <Modal
      abierto
      onClose={onClose}
      titulo="Invitar a la empresa"
      descripcion="La invitación vence en 14 días."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="form-invitar" loading={guardando} icon={Send}>
            Invitar
          </Button>
        </>
      }
    >
      <form id="form-invitar" onSubmit={invitar} className="space-y-4" noValidate>
        {error && <Alert tipo="error">{error}</Alert>}
        <Input label="Correo electrónico" type="email" icon={Mail} value={email} onChange={(e) => setEmail(e.target.value)} error={enviado ? errorEmail : undefined} required autoFocus />
        <Select
          label="Rol"
          value={rol}
          onChange={(e) => setRol(e.target.value as InvitacionPayload['rol'])}
          opciones={roles.map((r) => ({ value: r, label: ROL_EMPRESA[r].etiqueta }))}
          hint={ROL_EMPRESA[rol].descripcion}
        />
      </form>
    </Modal>
  );
}
