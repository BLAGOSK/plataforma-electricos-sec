import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MailCheck, MailX } from 'lucide-react';
import { authService } from '@/services/authService';
import { Alert, ButtonLink, Cargando } from '@/components/ui';
import { useAuth } from '../context/AuthContext';

type Estado = { tipo: 'cargando' } | { tipo: 'ok'; email: string } | { tipo: 'error'; mensaje: string };

export function VerificarCorreoPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const { usuario } = useAuth();
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' });
  // El enlace es de un solo uso: evita la doble llamada del modo estricto de React
  const iniciado = useRef(false);

  useEffect(() => {
    if (iniciado.current) return;
    iniciado.current = true;
    if (!token) {
      setEstado({ tipo: 'error', mensaje: 'El enlace no trae el código de verificación. Ábrelo directamente desde el correo.' });
      return;
    }
    authService
      .verificarCorreo(token)
      .then((email) => setEstado({ tipo: 'ok', email }))
      .catch((e: Error) => setEstado({ tipo: 'error', mensaje: e.message }));
  }, [token]);

  if (estado.tipo === 'cargando') return <Cargando texto="Verificando tu correo…" />;

  const destino = usuario ? (usuario.estado === 'aprobado' ? '/' : '/pendiente-validacion') : '/login';
  const textoDestino = usuario ? 'Continuar' : 'Iniciar sesión';

  return (
    <div>
      {estado.tipo === 'ok' ? (
        <>
          <div className="mb-5 inline-flex rounded-full bg-emerald-100 p-3 text-emerald-600">
            <MailCheck className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Correo confirmado</h1>
          <p className="mt-2 text-sm text-slate-600">
            Recibirás los avisos de la plataforma en <strong>{estado.email}</strong>.
          </p>
        </>
      ) : (
        <>
          <div className="mb-5 inline-flex rounded-full bg-red-100 p-3 text-red-600">
            <MailX className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">No pudimos confirmar tu correo</h1>
          <Alert tipo="error" className="mt-4">
            {estado.mensaje}
          </Alert>
          {usuario && <p className="mt-4 text-sm text-slate-600">Puedes pedir un enlace nuevo desde el aviso en la parte superior de tu cuenta.</p>}
        </>
      )}
      <ButtonLink to={destino} replace className="mt-6 w-full">
        {textoDestino}
      </ButtonLink>
    </div>
  );
}
