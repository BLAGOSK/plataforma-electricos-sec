# Ingreso con Google y Microsoft

El código ya está listo. Los botones **«Continuar con Google»** y **«Continuar con Microsoft»** aparecen
en el login y el registro apenas el servidor tiene las claves del proveedor. Si un proveedor no tiene
claves, su botón no se muestra.

## Cómo funciona

- **Cuenta ya vinculada:** inicia sesión directamente.
- **Cuenta existente con el mismo correo:** se vincula e inicia sesión solo si el proveedor
  **garantiza** que el correo es de esa persona:
  - Google: `email_verified`.
  - Microsoft, cuentas personales (outlook.com, hotmail.com…): siempre.
  - Microsoft, cuentas de una organización: solo con el claim `xms_edov`, configurado en el paso M5.

  Si el proveedor no lo garantiza, se pide ingresar con la contraseña. Así nadie puede tomar una
  cuenta ajena creando un correo igual en otro servicio.
- **Persona nueva:** llega al registro con su nombre y correo ya cargados (el correo no se puede
  editar). Igual debe completar RUT, licencia y certificado SEC, y la cuenta queda **pendiente de
  validación** como cualquier otra. No necesita contraseña. Si más adelante quiere una, la crea con
  «¿Olvidaste tu contraseña?».
- **Seguridad del flujo:**
  - OpenID Connect con código de autorización + PKCE, `state` y `nonce`.
  - El canje del código se hace en el servidor con el secreto del cliente.
  - Se validan emisor, audiencia y vencimiento del `id_token`.
  - Los tokens intermedios usan un secreto propio y no sirven como sesión.

## URL de retorno

| Entorno | Google | Microsoft |
|---|---|---|
| Producción | `https://<dominio>/api/auth/oauth/google/callback` | `https://<dominio>/api/auth/oauth/microsoft/callback` |
| Staging | `https://<dominio-staging>/api/auth/oauth/google/callback` | `https://<dominio-staging>/api/auth/oauth/microsoft/callback` |
| Desarrollo | `http://localhost:3000/api/auth/oauth/google/callback` | `http://localhost:3000/api/auth/oauth/microsoft/callback` |

En producción la API arma la URL con `API_URL_PUBLICA`, que `docker-compose.prod.yml` define como
`https://${DOMINIO}/api`. En desarrollo se usa `http://localhost:3000/api`.

## Google (Google Cloud Console)

1. **Proyecto:** entra a <https://console.cloud.google.com/> con la cuenta de la empresa y crea un
   proyecto (por ejemplo «Plataforma Eléctricos SEC»).
2. **Configuración inicial:** ve a **Google Auth Platform** (menú → *APIs y servicios* → *Pantalla de
   consentimiento de OAuth*) y pulsa **Comenzar**.
   - **Información de la app:** nombre «Plataforma Eléctricos SEC» y correo de asistencia.
   - **Público:** **Externo**.
   - **Información de contacto:** tu correo.
   - Acepta la política y pulsa **Crear**.
3. **Imagen de marca (*Branding*):** sube el logo y agrega el dominio autorizado (`<dominio>`), la
   página principal y los enlaces a la política de privacidad y a los términos.
4. **Público (*Audience*):** mientras esté en modo **Prueba**, solo entran los usuarios de prueba que
   agregues. Para abrirlo a todos, pulsa **Publicar app**. Los permisos `openid`, `email` y `profile`
   son básicos y no requieren verificación de Google.
5. **Clientes:** pulsa **Crear cliente**.
   - **Tipo:** *Aplicación web*.
   - **Nombre:** «Plataforma web».
   - **Orígenes de JavaScript autorizados:** no hacen falta.
   - **URI de redireccionamiento autorizados:** las URL de Google de la tabla, una por entorno.
6. **Claves:** copia el **ID de cliente** y el **secreto** y guárdalos como `GOOGLE_CLIENT_ID` y
   `GOOGLE_CLIENT_SECRET` en `deploy/produccion.env` (y en `staging.env`). El secreto se ve una sola
   vez: guárdalo en un gestor de contraseñas.

## Microsoft (Microsoft Entra)

1. **Registro de la app:** entra a <https://entra.microsoft.com/> → **Identidad → Aplicaciones →
   Registros de aplicaciones → Nuevo registro**.
   - **Nombre:** «Plataforma Eléctricos SEC».
   - **Tipos de cuenta admitidos:** *Cuentas de cualquier directorio organizativo y cuentas
     personales de Microsoft*. Corresponde a `MICROSOFT_TENANT=common`. Si solo quieres cuentas de tu
     empresa, elige *Solo este directorio* y usa el id del tenant.
   - **URI de redirección:** plataforma **Web** y la URL de Microsoft de la tabla.
   - Pulsa **Registrar**.
2. **ID de cliente:** en **Información general**, copia el **Id. de aplicación (cliente)** y guárdalo
   como `MICROSOFT_CLIENT_ID`.
3. **Secreto:** ve a **Certificados y secretos → Secretos de cliente → Nuevo secreto de cliente**,
   con una vigencia de 24 meses. Copia el **Valor** (no el id) y guárdalo como
   `MICROSOFT_CLIENT_SECRET`. Anota la fecha de vencimiento para renovarlo.
4. **Más entornos:** en **Autenticación**, agrega las URL de retorno de staging y desarrollo.
5. **Correo verificado de organizaciones:** ve a **Configuración de token → Agregar notificación
   opcional**.
   - Tipo **ID**.
   - Marca `email` y `xms_edov`.
   - Si lo pide, acepta agregar el permiso de Microsoft Graph `email`.

   Sin `xms_edov`, las cuentas de organizaciones igual pueden registrarse, pero no se vinculan
   solas con una cuenta existente.
6. **Permisos de API:** confirma que estén `openid`, `email` y `profile` (Microsoft Graph,
   delegados). No requieren consentimiento de administrador.

## Activar

```bash
# en deploy/produccion.env
GOOGLE_CLIENT_ID=…apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=…
MICROSOFT_CLIENT_ID=…
MICROSOFT_CLIENT_SECRET=…
MICROSOFT_TENANT=common

docker compose -f docker-compose.prod.yml --env-file deploy/produccion.env -p electricos up -d api
```

Para comprobarlo:

- `https://<dominio>/api/auth/oauth/proveedores` debe responder `["google","microsoft"]`.
- Los botones deben aparecer en el login.

Referencias:

- [Google: administrar clientes OAuth](https://support.google.com/cloud/answer/15549257)
- [Microsoft: claims opcionales](https://learn.microsoft.com/entra/identity-platform/optional-claims-reference)
- [Microsoft: no usar el claim email para autorizar](https://learn.microsoft.com/entra/identity-platform/migrate-off-email-claim-authorization)
