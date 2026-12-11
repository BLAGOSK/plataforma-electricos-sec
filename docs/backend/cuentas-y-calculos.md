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
| `GET /api/auth/me` | Usuario en sesión. |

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
| `GET /api/tipos-te` · `POST/PUT/DELETE /api/tipos-te/:id` (admin) | Catálogo de tipos TE. |

- El eléctrico ve y gestiona sus proyectos; el administrador ve todos. Un proyecto ajeno responde 404.
- Archivos: formatos de `EXTENSIONES_PERMITIDAS` (`packages/shared`), máximo `MAX_UPLOAD_MB`. Se ven y
  descargan con URLs prefirmadas de 1 hora incluidas en el listado.
- Revisiones inmutables (A, B… o 0, 1…); no se repite un código y solo una queda vigente.
- Subir documentación a un proyecto en borrador lo pasa a «en desarrollo».
- Los cálculos guardados con un proyecto de la base quedan enlazados por clave foránea.

## Pendiente

- Migrar a la API los demás módulos (asesorías, chat, aprendizaje, solicitudes de extensiones, notificaciones…). Mientras
  tanto, con `VITE_USE_MOCKS=false` las extensiones quedan habilitadas para toda cuenta aprobada.
- Verificación de correo, recuperación de contraseña y Google/Microsoft (OAuth).
- Enviar por correo la invitación a una empresa (hoy se ve dentro de la plataforma).

## Pruebas

`npm run test:e2e` (requiere PostgreSQL con `DATABASE_URL` de `apps/api/.env`, migraciones aplicadas)
recorre registro, aprobación, login en dos equipos, guardar/importar/eliminar, aislamiento entre
usuarios y rotación del token de refresco.
