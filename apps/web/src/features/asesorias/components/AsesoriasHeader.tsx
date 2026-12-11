import type { ReactNode } from 'react';
import { CalendarDays, MessagesSquare, UserCog, Users } from 'lucide-react';
import { useAsync } from '@/hooks/useAsync';
import { asesoriasService } from '@/services/asesoriasService';
import { useVersion } from '@/services/eventos';
import { PageHeader } from '@/components/PageHeader';
import { TabsNav } from '@/components/ui';

export function AsesoriasHeader({ acciones }: { acciones?: ReactNode }) {
  const version = useVersion('asesorias');
  // La pestaña del perfil propio solo aparece para las cuentas vinculadas a un asesor
  const { data: perfil } = useAsync(() => asesoriasService.perfilAsesor().catch(() => null), [version]);
  return (
    <>
      <PageHeader
        titulo="Asesorías"
        descripcion="Conecta con profesionales expertos para resolver dudas técnicas de tus proyectos."
        icon={Users}
        acciones={acciones}
      />
      <div className="mb-6">
        <TabsNav
          items={[
            { to: '/asesorias', label: 'Asesores', icon: Users, end: true },
            { to: '/asesorias/reuniones', label: 'Mis reuniones', icon: CalendarDays },
            { to: '/asesorias/chat', label: 'Mensajes', icon: MessagesSquare },
            ...(perfil ? [{ to: '/asesorias/mi-perfil', label: 'Mi perfil de asesor', icon: UserCog }] : []),
          ]}
        />
      </div>
    </>
  );
}
