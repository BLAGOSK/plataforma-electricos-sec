import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail, Send } from 'lucide-react';
import { authService } from '@/services/authService';
import { Alert, Button, Input } from '@/components/ui';

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function RecuperarPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState<{ email: string; enlaceDemo: string | null } | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!EMAIL_VALIDO.test(email.trim())) {
      setError('Ingresa el correo con el que te registraste.');
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      const enlaceDemo = await authService.solicitarRecuperacion(email);
      setEnviado({ email: email.trim(), enlaceDemo });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Recuperar contraseña</h1>
      <p className="mt-1 text-sm text-slate-500">Te enviaremos un enlace para crear una contraseña nueva.</p>

      {enviado ? (
        <div className="mt-6 space-y-4">
          <Alert tipo="exito" titulo="Revisa tu correo">
            Si <strong>{enviado.email}</strong> corresponde a una cuenta, recibirás un enlace válido por 60 minutos. Revisa también la
            carpeta de spam.
          </Alert>
          {enviado.enlaceDemo && (
            <Alert tipo="info" titulo="Demo">
              En la demostración no se envían correos.{' '}
              <Link to={enviado.enlaceDemo} className="font-semibold underline">
                Abrir el enlace de recuperación
              </Link>
            </Alert>
          )}
          <Button variant="outline" className="w-full" onClick={() => setEnviado(null)}>
            Enviar de nuevo
          </Button>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
          {error && <Alert tipo="error">{error}</Alert>}
          <Input
            label="Correo electrónico"
            type="email"
            icon={Mail}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nombre@correo.cl"
            autoComplete="email"
            autoFocus
          />
          <Button type="submit" className="w-full" size="lg" icon={Send} loading={enviando}>
            Enviar enlace
          </Button>
        </form>
      )}

      <p className="mt-8 text-center text-sm">
        <Link to="/login" className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:text-brand-800">
          <ArrowLeft className="h-4 w-4" />
          Volver a iniciar sesión
        </Link>
      </p>
    </div>
  );
}
