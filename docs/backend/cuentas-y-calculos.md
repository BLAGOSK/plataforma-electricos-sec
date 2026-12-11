# Cuentas de usuario y cálculos guardados en el servidor

Los cálculos de las extensiones (memorias de cálculo), los listados de circuitos y tableros y los
datos del instalador para los informes se guardan **en la cuenta del usuario** (PostgreSQL). Así se
ven desde cualquier equipo con el que inicie sesión.

Se activa en la web con `VITE_USE_MOCKS=false` (ver `apps/web/.env.example`). Con el valor por
defecto (`true`) la maqueta sigue funcionando con datos simulados en el navegador.

## Autenticación

| Endpoint | Descripción |
|---|---|
| `POST /api/auth/registro` | Multipart: datos + certificado SEC (PDF/imagen, ≤ 10 MB). La cuenta queda `PENDIENTE`. |
| `POST /api/auth/login` | RUT o correo + contraseña. |
| `POST /api/auth/refresh` | Renueva la sesión con la cookie de refresco (rota el token). |
| `POST /api/auth/logout` | Cierra la sesión de este equipo. |
| `GET /api/auth/me` | Usuario en sesión (incluye `emailVerificado`). |
| `POST /api/auth/recuperar` | `{ email }`. Envía el enlace para restablecer la contraseña; responde `204` exista o no la cuenta. |
| `POST /api/auth/restablecer` | `{ token, password }`. Cambia la contraseña y cierra todas las sesiones. |
| `POST /api/auth/verificar-correo` | `{ token }`. Confirma el correo del enlace recibido. |
| `POST /api/auth/reenviar-verificacion` | Reenvía el enlace de verificación (con sesión, aunque la cuenta esté pendiente). |

- Contraseñas con **argon2id**; política de `packages/shared/src/password.ts`.
- **Token de acceso** JWT HS256 de 15 min (`JWT_ACCESS_TTL_SEG`), solo en memoria del navegador.
- **Token de refresco** opaco en cookie `HttpOnly` + `SameSite=Lax` (`Secure` con `COOKIE_SECURE=true`),
  limitado a `/api/auth`. En la base se guarda solo su SHA-256. Rota en cada uso; si se reutiliza uno
  ya rotado se revoca toda la familia (indica robo). Vigencia: `REFRESH_TTL_DIAS`.
- `refresh` y `logout` exigen la cabecera `X-Sec-Csrf: 1` (fuerza la verificación CORS previa).
- Límite de intentos por IP: 10/min en login y registro (`@nestjs/throttler`). Detrás de un proxy,
  `TRUST_PROXY=true`.
- El estado de la cuenta se lee en cada solicitud: suspender o rechazar corta el acceso de inmediato
  y revoca sus sesiones. Solo las cuentas `APROBADO` usan las extensiones.
- El administrador valida cuentas en `GET/PATCH /api/admin/usuarios…` (queda en `AuditLog`).

### Correo, recuperación y verificación

- `MailService` (global, `src/mail`) envía por SMTP con `nodemailer` usando `SMTP_*` y `MAIL_FROM`.
  En desarrollo, **Mailpit** (`npm run infra:up`) recibe todo en <http://localhost:8025>. Un fallo de
  envío se registra y no interrumpe la operación. Plantillas en español (HTML + texto) en
  `src/mail/plantillas.ts`; el texto variable se escapa.
- **Recuperar contraseña** (`/recuperar` → correo → `/restablecer?token=…`): enlace de un solo uso
  que vence en 60 min; pedir otro invalida el anterior. Al usarlo se cambia la contraseña, se cierran
  todas las sesiones, el correo queda verificado y se avisa por correo del cambio. Límite: 5/min por IP.
- **Verificar correo** (`/verificar-correo?token=…`): se envía al registrarse y al cambiar el correo
  en el perfil (que vuelve a quedar sin verificar). Vence en 48 h; si el usuario cambió su correo
  después de recibirlo, el enlace ya no sirve. No bloquea el ingreso: la web muestra un aviso con
  **Reenviar** hasta confirmarlo. Las cuentas anteriores a esta función y las del seed quedan verificadas.
- Solo se guarda el SHA-256 de cada token (`PasswordResetToken`, `VerificacionEmail`).
- Cambiar la contraseña desde **Configuración** también envía el aviso por correo.
- Con datos simulados no se envían correos: las pantallas muestran el enlace de demostración.

### Correos automáticos

`AvisosService` (módulo de notificaciones) envía por correo, en segundo plano y después de guardar,
las notificaciones importantes con un botón al enlace de la plataforma:

| Aviso | Destinatario | Categoría (preferencia) |
|---|---|---|
| Cuenta aprobada, rechazada o suspendida | Usuario | cuenta (siempre) |
| Nuevo registro por validar | Administradores | cuenta (siempre) |
| Invitación a una empresa | Invitado; si no tiene cuenta, enlace a `/registro?email=…` | cuenta (siempre) |
| Solicitud de asesoría nueva · aceptada o no | Asesor · usuario | `emailAsesorias` |
| Primer mensaje sin leer de una conversación | La otra parte | `emailAsesorias` |
| Reunión agendada / cancelada, con `.ics` | Ambas partes (al cancelar, solo la otra) | `emailAsesorias` |
| Recordatorio 24 h antes, con `.ics` | Ambas partes | `emailAsesorias` |
| Nueva reseña | Asesor | `emailAsesorias` |
| Solicitud de extensión nueva · resuelta | Administradores · usuario | `emailExtensiones` |

- Un asesor sin cuenta vinculada recibe las reuniones en el correo de su perfil.
- Las cuentas suspendidas no reciben avisos.
- **Recordatorios:** `RecordatoriosService` revisa cada 5 min las reuniones agendadas de las próximas
  24 h (`Reunion.recordatorioAt` evita duplicados, también con varias instancias). No se recuerdan las
  reservadas con menos de 2 h de anticipación. Además crea la notificación «Recordatorio de reunión».
- El `.ics` (`src/mail/ics.ts`, RFC 5545) usa un UID estable por reunión; la cancelación lo envía con
  `METHOD:CANCEL`. Las fechas de los correos se muestran en `ZONA_HORARIA`.

## Cálculos guardados (`MemoriaCalculo`)

| Endpoint | Descripción |
|---|---|
| `GET /api/memorias?extension=&proyecto=` | Cálculos del usuario (y de sus organizaciones). |
| `POST /api/memorias` | Guarda `{ memoria, proyecto? }`. |
| `POST /api/memorias/importar` | Sube los cálculos guardados en el navegador (idempotente por `idLocal`). |
| `POST /api/memorias/eliminar` · `DELETE /api/memorias/:id` | Borrado lógico (`eliminadoAt`). |

Cada cálculo guarda:

- `datos`: la `MemoriaCalculo` completa (la misma que alimenta el informe PDF y el Excel).
- `versionNormativa` (`NORMATIVA_VIGENTE` de `@electricos/shared`, hoy `RIC-2020`) y
  `versionPlataforma`, para saber con qué reglas se calculó si cambian los pliegos.
- Proyecto: `proyectoId` (clave foránea) si el proyecto ya existe en la base y es del usuario; si
  no, `proyectoRef` con el id del cliente. Al migrar los proyectos a la API se enlazan solos.
- `organizacionId` (opcional), ver abajo.

### Migración desde el navegador

La primera vez que el usuario abre una extensión con su cuenta, la web sube los cálculos que tenía en
`localStorage` (`electricos:memorias-calculo:v1`), los borra del navegador y muestra un aviso. Lo mismo
con los datos del instalador y los listados de circuitos/tableros (si la cuenta aún no los tiene).
Reintentar no duplica: la base tiene un índice único `(usuarioId, idLocal)`.

> En un equipo compartido, los cálculos que había en el navegador se suben a la primera cuenta que
> inicie sesión en él.

## Otros datos por usuario

- `GET/PUT /api/usuarios/me/encabezado-informe`: datos del instalador, proyecto y documento que se
  recuerdan para el próximo informe.
- `GET/PUT /api/usuarios/me/listados/:clave`: listados de trabajo de las extensiones.
- `PATCH /api/usuarios/me`, `POST /api/usuarios/me/password` (cierra las demás sesiones),
  `GET/PUT /api/usuarios/me/preferencias`.

## Empresas (organizaciones)

Pantalla **Empresas** (`/empresas`): crear la empresa, invitar por correo, aceptar invitaciones,
cambiar roles, quitar miembros, salir y eliminar. Requiere `VITE_USE_MOCKS=false`.

| Rol | Puede |
|---|---|
| `PROPIETARIO` | Todo, incluido eliminar la empresa y nombrar otros propietarios. |
| `ADMINISTRADOR` | Editar nombre/RUT, invitar (miembros o administradores), cambiar el rol y quitar a miembros. |
| `MIEMBRO` | Ver la empresa y los cálculos compartidos con ella. |

- Siempre queda al menos un propietario. Quien no es miembro recibe 404 (no se revela que existe).
- Las invitaciones se guardan por correo y vencen en 14 días: la persona las ve en **Empresas** al
  iniciar sesión, aunque se registre después. Si ya tiene cuenta, recibe una notificación.
- **Cálculos compartidos:** en «Cálculos guardados» se seleccionan cálculos propios → **Compartir** →
  empresa (o «Solo yo»). Todos los miembros los ven con el nombre del autor; solo el autor puede
  eliminarlos o dejar de compartirlos. Al salir de la empresa se deja de verlos; al eliminarla vuelven
  a ser solo de sus autores.

| Endpoint | Descripción |
|---|---|
| `GET/POST /api/organizaciones` | Mis empresas · crear. |
| `GET/PATCH/DELETE /api/organizaciones/:id` | Detalle con miembros · editar · eliminar. |
| `POST /api/organizaciones/:id/invitaciones` · `DELETE …/invitaciones/:invId` | Invitar · cancelar. |
| `PATCH/DELETE /api/organizaciones/:id/miembros/:usuarioId` | Cambiar rol · quitar o salir. |
| `GET /api/organizaciones/invitaciones` · `POST …/invitaciones/:invId/aceptar` · `/rechazar` | Invitaciones recibidas. |
| `POST /api/memorias/compartir` | `{ ids, organizacionId \| null }`. |

## Proyectos y control documental

Con `VITE_USE_MOCKS=false`, **proyectos**, **documentos con revisiones** y el **catálogo de tipos TE**
usan la API y PostgreSQL; los archivos se guardan en el almacenamiento S3 (MinIO en desarrollo).

| Endpoint | Descripción |
|---|---|
| `GET/POST /api/proyectos` · `GET/PUT/DELETE /api/proyectos/:id` | Listar (filtros `q`, `estado`, `tipoTEId`), crear (código `PRY-AAAA-NNN`), editar, borrado lógico. |
| `GET /api/proyectos/conteo` · `PATCH /api/proyectos/:id/estado` | Conteo por estado · cambio de estado («declarado» exige folio SEC). |
| `POST /api/proyectos/:id/requisitos/:requisitoId` | Marca o desmarca un requisito del checklist de apoyo. |
| `GET/POST /api/proyectos/:id/documentos` | Documentos con revisiones · subir documento (multipart, campo `archivo`). |
| `GET/DELETE /api/documentos/:id` · `POST /api/documentos/:id/revisiones` | Detalle · eliminar · nueva revisión (queda como única vigente). |
| `GET /api/proyectos/:id/expediente` | Expediente ZIP: revisión vigente de cada documento en carpetas por categoría, `LEEME.txt` (datos del proyecto, documentos requeridos cargados y faltantes, SHA-256) e `indice.csv`. Hasta 300 MB; un archivo ilegible queda anotado en el índice. |
| `GET /api/tipos-te` · `POST/PUT/DELETE /api/tipos-te/:id` (admin) | Catálogo de tipos TE. |

- El eléctrico ve y gestiona sus proyectos; el administrador ve todos. Un proyecto ajeno responde 404.
- Archivos: formatos de `EXTENSIONES_PERMITIDAS` (`packages/shared`), máximo `MAX_UPLOAD_MB`. Se ven y
  descargan con URLs prefirmadas de 1 hora incluidas en el listado.
- Revisiones inmutables (A, B… o 0, 1…); no se repite un código y solo una queda vigente.
- Subir documentación a un proyecto en borrador lo pasa a «en desarrollo».
- Los cálculos guardados con un proyecto de la base quedan enlazados por clave foránea.

## Asesorías, agenda y chat

Con `VITE_USE_MOCKS=false`, el **directorio de asesores**, la **agenda**, las **solicitudes**, las
**reuniones**, las **reseñas**, el **chat** y las **notificaciones** usan la API.

- **Perfil propio del asesor:** `GET/PUT /api/asesorias/perfil`. La cuenta vinculada edita título,
  biografía, especialidades, tipos TE, experiencia, región/comuna, modalidades, tarifa, horario semanal
  y **días bloqueados** (`Asesor.bloqueos`: rangos `desde`/`hasta` en fecha local, con motivo opcional).
  Nombre, correo y estado siguen en manos del administrador. Los días bloqueados no aparecen en la
  agenda ni se pueden reservar; las reuniones ya agendadas no se cancelan solas y la respuesta informa
  cuántas caen en esos días (`reunionesEnBloqueos`). Los bloqueos ya terminados se descartan al guardar.
  En la web: pestaña **Mi perfil de asesor** en Asesorías (solo para cuentas vinculadas).
- **Asesor con cuenta:** el perfil del directorio se vincula a la cuenta que tenga el mismo correo
  (al crearlo o editarlo en Administración → Asesores). Esa cuenta ve en **Mensajes** las
  conversaciones donde participa como asesor (etiqueta «Asesor»), acepta o rechaza solicitudes, ve en
  **Mis reuniones** las reuniones agendadas con ella («Como asesor») y puede cancelarlas. Seed:
  `asesor@demo.cl` (Roberto Saavedra) con `SEED_DEMO_PASSWORD`.
- **Agenda:** bloques de 60 min de las próximas 3 semanas a partir del horario semanal del asesor, en
  la zona `ZONA_HORARIA` (por defecto `America/Santiago`, con horario de verano). Un bloque se puede
  reservar con 2 h de anticipación y si no está tomado; un índice único parcial impide la doble
  reserva aunque dos personas confirmen a la vez. Las reuniones se marcan «finalizadas» solas al
  terminar su horario y solo entonces se pueden calificar (una vez).
- **Videollamada:** cada reunión por videollamada tiene su sala en `VIDEO_URL_BASE` (Jitsi Meet por
  defecto: `https://meet.jit.si/ElectricosSEC-<id>`); «Unirse» se habilita desde 15 min antes.
  Vacío = sin enlace.
- **Chat:** mensajes con adjuntos (hasta 5 por mensaje, mismos formatos y tamaño que los documentos)
  guardados en S3. La web consulta cada 5 s con la conversación abierta (15 s en la lista) y las
  notificaciones cada 30 s, solo con la pestaña visible.
- **Calificación:** siempre es el promedio de las reseñas, calculado en el servidor.
- **Notificaciones** (solicitud nueva, aceptada/rechazada, reunión agendada/cancelada, primer
  mensaje sin leer, reseña recibida) se crean en el servidor.

| Endpoint | Descripción |
|---|---|
| `GET /api/asesores` · `/especialidades` · `/:id` · `/:id/resenas` · `/:id/disponibilidad` | Directorio (filtros `q`, `especialidad`, `tipoTEId`, `modalidad`, `soloDisponibles`, `orden`), perfil, reseñas y agenda. |
| `GET /api/asesorias/perfil` | Perfil de asesor vinculado a mi cuenta (o `null`). |
| `POST /api/asesorias/solicitudes` · `…/:id/aceptar` · `…/:id/rechazar` | Solicitud (multipart, campo `adjuntos`) · respuesta del asesor. |
| `GET/POST /api/reuniones` · `GET /api/reuniones/:id` | Mis reuniones (como usuario y como asesor) · agendar. |
| `POST /api/reuniones/:id/cancelar` · `/finalizar` · `/resena` | Cancelar (cualquiera de los dos) · finalizar · calificar. |
| `GET/POST /api/conversaciones` · `GET /api/conversaciones/:id` · `GET/POST …/:id/mensajes` · `POST …/:id/leida` | Chat. |
| `GET /api/notificaciones` · `POST /api/notificaciones/:id/leida` · `POST /api/notificaciones/leidas` | Notificaciones. |
| `GET/POST /api/admin/asesores` · `PUT/DELETE /api/admin/asesores/:id` | Administración (un asesor con historial no se elimina: se desactiva). |

## Aprendizaje, extensiones y métricas

Con `VITE_USE_MOCKS=false` ya no queda ningún módulo con datos simulados: la **biblioteca normativa**,
los **videos con material descargable**, las **solicitudes de extensiones**, la **búsqueda global** y el
**panel de administración** usan la API.

- **Extensiones:** el estado de cada herramienta para el usuario es el de su última solicitud
  (`PENDIENTE`, `APROBADA` → activa, `RECHAZADA` con motivo; tras un rechazo se puede volver a
  solicitar). Los administradores reciben una notificación por solicitud y el usuario otra al
  resolverse. El administrador tiene todas las extensiones activas.
- **Normativa y videos:** el administrador publica y edita (multipart: `archivo` para normativa,
  `materiales` para videos; los arreglos `tiposTE` y `quitar` van como JSON). Al reemplazar o quitar
  un archivo se borra del almacenamiento.
- **Videos por enlace (sin almacenarlos):** en Contenidos se pega el enlace o el código `<iframe>` de
  «Insertar» de YouTube, Vimeo (también no listados), Google Drive, OneDrive, SharePoint/Microsoft
  Stream, Loom, Dailymotion o un archivo `.mp4`/`.webm` público. `resolverVideo()`
  (`packages/shared/src/video.ts`) reconoce la plataforma, arma la URL de inserción y se usa en la web
  (vista previa en el formulario y reproductor) y en la API (valida y guarda la URL normalizada). Solo
  se insertan URLs construidas para esas plataformas. El video debe estar público o compartido con
  quienes lo verán (en Drive, «Cualquier persona con el enlace»).
- **Métricas:** usuarios por estado, solicitudes pendientes, proyectos por estado y tipo, reuniones
  próximas, documentos, registros reales de los últimos 6 meses y contenido reciente.

| Endpoint | Descripción |
|---|---|
| `GET /api/normativa` · `GET /api/normativa/:id` · `POST/PUT/DELETE` (admin) | Biblioteca (filtros `q`, `tipoTEId`, `categoria`). |
| `GET /api/videos` · `GET /api/videos/:id` · `POST/PUT/DELETE` (admin) | Videos con material. |
| `GET /api/extensiones` · `POST /api/extensiones/:id/solicitudes` | Extensiones con mi estado · solicitar. |
| `GET /api/admin/solicitudes-extensiones` · `POST …/:id/resolver` | Revisión (`decision: APROBADA \| RECHAZADA`, `motivo`). |
| `GET /api/admin/metricas` | Panel de administración. |

## Proyectos compartidos con la empresa

| Endpoint | Descripción |
|---|---|
| `PUT /api/proyectos/:id/empresa` | `{ organizacionId }` comparte con una empresa; `null` deja de compartir. |
| `GET /api/proyectos?ambito=mios\|empresa` | Filtra los creados por mí o los de otras personas compartidos con mis empresas. |

- Un proyecto compartido lo ven **todos los miembros** de la empresa, que colaboran: suben documentos
  y revisiones, marcan el checklist y cambian el estado.
- **Gestionar** (compartir, dejar de compartir, eliminar): el propietario del proyecto, un
  administrador o propietario de la empresa, o el administrador de la plataforma (`puedoGestionar`).
- Solo se comparte con una empresa de la que son miembros quien comparte **y** el propietario. Si el
  propietario sale de la empresa, sus proyectos dejan de estar compartidos (no se borran); si la
  empresa se elimina, vuelven a ser solo de su propietario.
- Avisos (en la plataforma y por correo según la preferencia «Proyectos»): proyecto compartido (a los
  miembros), cambio de estado (a todos los participantes salvo quien lo hizo) y documento o revisión
  subidos por otro miembro (al propietario).

## Tiempo real

`GET /api/eventos` (Server-Sent Events, con el mismo `Authorization: Bearer`) mantiene una conexión
abierta por pestaña y envía eventos `cambio` con los temas afectados (`chat`, `notificaciones`,
`asesorias`, `proyectos`…) y datos mínimos (`conversacionId`). La web los traduce a `emitirCambio(tema)`,
así que el chat, la campana y las solicitudes se actualizan al instante sin cambiar las vistas.

- Se eligió SSE en vez de WebSockets: no agrega dependencias, reutiliza el token y atraviesa proxies
  HTTP. Solo el servidor envía; los mensajes se siguen mandando por `POST`.
- Latido cada 25 s; la conexión se cierra cuando vence el token y el cliente reconecta (refresca la
  sesión si recibe 401) con espera creciente. Máximo 10 conexiones por usuario.
- Mientras la conexión está activa, `useSondeo` solo consulta cada 2 minutos como respaldo; sin
  conexión vuelve a la consulta periódica.
- **Limitación:** las conexiones viven en memoria de una instancia. Con varias instancias de la API
  hará falta un bus compartido (Postgres `LISTEN/NOTIFY` o Redis). El proxy debe desactivar el búfer
  (la API envía `X-Accel-Buffering: no`).

## Ingreso con Google y Microsoft

| Endpoint | Descripción |
|---|---|
| `GET /api/auth/oauth/proveedores` | Proveedores con claves configuradas (`google`, `microsoft`). |
| `GET /api/auth/oauth/:proveedor` · `GET …/:proveedor/callback` | Redirige al proveedor · retorno: inicia sesión (cookie de refresco y redirección a `/oauth/completar`) o lleva a `/registro?oauth=<token>`. Los errores vuelven a `/login?error_oauth=…`. |
| `GET /api/auth/oauth/registro?token=` | Nombre, correo y proveedor para completar el registro. `POST /api/auth/registro` acepta `oauth` y entonces la contraseña es opcional. |

Cuentas vinculadas en `CuentaExterna` (`proveedor` + `sub`). Detalle, reglas de vinculación y pasos
para crear las apps: [`docs/ingreso-google-microsoft.md`](../ingreso-google-microsoft.md).

## Pruebas

`npm run test:e2e` (requiere PostgreSQL con `DATABASE_URL` de `apps/api/.env`, migraciones aplicadas)
recorre registro, recuperación de contraseña, verificación de correo, aprobación, login en dos equipos, guardar/importar/eliminar, aislamiento entre
usuarios, rotación del token de refresco, empresas, proyectos con documentos y el flujo completo de
asesorías (solicitud → chat → reunión → reseña), biblioteca, videos, solicitudes de extensiones y métricas. `agenda.spec.ts` prueba el cálculo de bloques y la
conversión de horario chileno.
