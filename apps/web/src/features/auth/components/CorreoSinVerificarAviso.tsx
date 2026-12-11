import { useState } from 'react';
import { Link } from 'react-router-dom';
import { authService } from '@/services/authService';
import { Alert, Button, useToast } from '@/components/ui';
import { useUsuario } from '../context/AuthContext';

/** Aviso para confirmar el correo con opción de reenviar el enlace. */
export function CorreoSinVerificarAviso({ className }: { className?: string }) {
  const usuario = useUsuario();
  const toast = useToast();
  const [enviando, setEnviando] = useState(false);
  const [enlaceDemo, setEnlaceDemo] = useState<string | null>(null);

  if (usuario.emailVerificado !== false) return null;

  const reenviar = async () => {
    setEnviando(true);
    try {
      const enlace = await authService.reenviarVerificacion(usuario.id);
      setEnlaceDemo(enlace);
      toast.exito('Enlace enviado', `Revisa ${usuario.email} (también la carpeta de spam).`);
    } catch (e) {
      toast.error('No se pudo enviar', (e as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Alert
      tipo="alerta"
      titulo="Confirma tu correo"
      className={className}
      accion={
        <Button size="sm" variant="outline" onClick={reenviar} loading={enviando}>
          Reenviar
        </Button>
      }
    >
      Te enviamos un enlace a <strong className="break-words">{usuario.email}</strong>. Confírmalo para recibir avisos y poder recuperar tu
      cuenta.
      {enlaceDemo && (
        <>
          {' '}
          <Link to={enlaceDemo} className="font-semibold underline">
            Abrir enlace (demo)
          </Link>
        </>
      )}
    </Alert>
  );
}
