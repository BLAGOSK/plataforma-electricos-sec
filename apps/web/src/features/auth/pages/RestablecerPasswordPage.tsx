import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import { authService } from '@/services/authService';
import { Alert, Button, ButtonLink, Input } from '@/components/ui';
import { PasswordStrength } from '../components/PasswordStrength';
import { useAuth } from '../context/AuthContext';
import { passwordAceptable } from '../utils/password';

export function RestablecerPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const { usuario, logout } = useAuth();
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  if (!token) {
    return (
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Enlace incompleto</h1>
        <Alert tipo="error" className="mt-6">
          El enlace no trae el código de recuperación. Ábrelo directamente desde el correo o solicita uno nuevo.
        </Alert>
        <ButtonLink to="/recuperar" className="mt-6 w-full">
          Solicitar un enlace nuevo
        </ButtonLink>
      </div>
    );
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!passwordAceptable(password)) return setError('La contraseña debe ser al menos "Buena".');
    if (password !== confirmacion) return setError('Las contraseñas no coinciden.');
    setEnviando(true);
    setError(null);
    try {
      await authService.restablecerPassword(token, password);
      // El servidor cierra todas las sesiones, incluida la de este equipo si la había
      if (usuario) logout();
      navigate('/login', { replace: true, state: { aviso: 'Tu contraseña se cambió. Ingresa con la nueva contraseña.' } });
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Crear una contraseña nueva</h1>
      <p className="mt-1 text-sm text-slate-500">Al guardarla se cerrarán las sesiones abiertas en todos tus equipos.</p>

      <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
        {error && (
          <Alert tipo="error">
            {error}{' '}
            {error.includes('enlace') && (
              <Link to="/recuperar" className="font-semibold underline">
                Solicitar otro
              </Link>
            )}
          </Alert>
        )}
        <div>
          <Input
            label="Contraseña nueva"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            autoFocus
          />
          <PasswordStrength password={password} />
        </div>
        <Input
          label="Repite la contraseña"
          type="password"
          value={confirmacion}
          onChange={(e) => setConfirmacion(e.target.value)}
          autoComplete="new-password"
        />
        <Button type="submit" className="w-full" size="lg" icon={KeyRound} loading={enviando}>
          Guardar contraseña
        </Button>
      </form>
    </div>
  );
}
