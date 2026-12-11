import { Link } from 'react-router-dom';
import { Alert } from '@/components/ui';

/**
 * Retorno del ingreso con Google/Microsoft. La API ya dejó la cookie de sesión: al cargar, la
 * sesión se recupera y la ruta pública redirige al inicio. Si esta pantalla se ve, la sesión no
 * llegó (cookies bloqueadas o enlace vencido).
 */
export function OAuthCompletarPage() {
  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">No se pudo iniciar sesión</h1>
      <Alert tipo="error" className="mt-6">
        El ingreso no se completó. Revisa que tu navegador permita cookies de este sitio e inténtalo de nuevo.
      </Alert>
      <p className="mt-6 text-sm">
        <Link to="/login" className="font-semibold text-brand-700 hover:text-brand-800">
          Volver a iniciar sesión
        </Link>
      </p>
    </div>
  );
}
