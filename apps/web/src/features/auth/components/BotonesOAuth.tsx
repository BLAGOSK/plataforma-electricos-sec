import { useAsync } from '@/hooks/useAsync';
import { authService } from '@/services/authService';
import type { ProveedorOAuth } from '@/types/usuario';
import { buttonClasses } from '@/components/ui';

const NOMBRE: Record<ProveedorOAuth, string> = { google: 'Google', microsoft: 'Microsoft' };

function LogoGoogle() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

function LogoMicrosoft() {
  return (
    <svg viewBox="0 0 21 21" className="h-5 w-5" aria-hidden>
      <rect x="1" y="1" width="9" height="9" fill="#F25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
      <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
      <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
    </svg>
  );
}

/**
 * Botones «Continuar con Google / Microsoft». Solo aparecen los proveedores configurados en el
 * servidor; sin ninguno no se muestra nada. Son enlaces: el ingreso ocurre en la página del proveedor.
 */
export function BotonesOAuth({ accion = 'Continuar' }: { accion?: string }) {
  const { data: proveedores = [] } = useAsync(() => authService.proveedoresOAuth(), []);
  if (!proveedores.length) return null;

  return (
    <div className="mt-6">
      <div className="grid gap-2 sm:grid-cols-2">
        {proveedores.map((p) => (
          <a key={p} href={authService.urlIngresoOAuth(p)} className={buttonClasses('outline', 'lg', 'w-full justify-center')}>
            {p === 'google' ? <LogoGoogle /> : <LogoMicrosoft />}
            {accion} con {NOMBRE[p]}
          </a>
        ))}
      </div>
      <div className="mt-6 flex items-center gap-3 text-xs text-slate-500">
        <span className="h-px flex-1 bg-slate-200" />o con tu RUT o correo<span className="h-px flex-1 bg-slate-200" />
      </div>
    </div>
  );
}
