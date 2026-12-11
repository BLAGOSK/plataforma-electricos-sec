# Despliegue, respaldos y monitoreo

Guía para publicar la plataforma en un servidor propio con Docker: producción y un entorno de
**staging** para probar cada cambio antes de publicarlo.

## Integración continua (GitHub Actions)

`.github/workflows/ci.yml` corre en cada pull request y en cada push a `main`:

| Trabajo | Qué comprueba |
|---|---|
| Build, lint y pruebas unitarias | `npm ci`, `npm run build`, `npm run lint`, `npm test` |
| Pruebas e2e de la API | PostgreSQL 16 de servicio, `prisma migrate deploy` sobre una base vacía y `npm run test:e2e` |
| Imágenes Docker | Construye las imágenes de la API y de la web (sin publicarlas) |

Recomendado: en GitHub → *Settings → Branches* proteger `main` exigiendo que los tres trabajos pasen
antes de fusionar.

## Requisitos del servidor

- Linux con Docker y Docker Compose v2 (2 vCPU y 2 GB de RAM alcanzan para empezar).
- Un dominio con registro DNS `A` apuntando al servidor y los puertos 80 y 443 abiertos.
- Un bucket S3 o compatible para los archivos (AWS S3, Cloudflare R2, DigitalOcean Spaces…), con
  **versionado activado** para recuperar archivos borrados o reemplazados.
- Un proveedor de correo SMTP (Brevo, Amazon SES, Resend, Google Workspace…) con el dominio verificado
  (SPF y DKIM) para que los correos no lleguen a spam.

## Primera instalación

```bash
git clone https://github.com/BLAGOSK/plataforma-electricos-sec.git && cd plataforma-electricos-sec
cp deploy/ejemplo.env deploy/produccion.env   # completar: dominio, contraseñas, bucket, SMTP…
docker compose -f docker-compose.prod.yml --env-file deploy/produccion.env -p electricos up -d --build
```

- `docker-compose.prod.yml` levanta PostgreSQL (sin puertos expuestos), la API (aplica las migraciones
  al iniciar), la web (Nginx con la SPA), **Caddy** como proxy inverso con HTTPS automático de
  Let's Encrypt y el servicio de **respaldos**.
- Crear el administrador inicial una sola vez (sin datos de demostración):

  ```bash
  docker compose -f docker-compose.prod.yml --env-file deploy/produccion.env -p electricos exec \
    -e SEED_DEMO=false -e SEED_ADMIN_NOMBRE="Nombre Apellido" -e SEED_ADMIN_RUT=11.111.111-1 \
    -e SEED_ADMIN_EMAIL=admin@ejemplo.cl -e SEED_ADMIN_PASSWORD='…' api npx prisma db seed
  ```

- Comprobar: `https://<dominio>/api/health` debe responder `{"estado":"ok", …}`.

## Staging

Mismo archivo de Compose con otro archivo de variables y otro nombre de proyecto. Cada entorno tiene
su propia base de datos, volúmenes y certificados:

```bash
cp deploy/ejemplo.env deploy/staging.env   # DOMINIO=staging.ejemplo.cl, otro bucket, SENTRY_ENTORNO=staging
docker compose -f docker-compose.prod.yml --env-file deploy/staging.env -p electricos-staging up -d --build
```

- Usar un bucket y secretos distintos de producción. En staging se pueden cargar los datos de
  demostración (`SEED_DEMO=true`).
- Si staging comparte servidor con producción, solo un proxy puede usar los puertos 80/443: cambiar
  `PUERTO_HTTP`/`PUERTO_HTTPS` de staging y publicar ambos dominios desde el Caddy de producción, o
  usar un servidor pequeño aparte (lo más simple).
- Flujo sugerido: fusionar en `main` → actualizar staging y probar → actualizar producción.

## Actualizar

```bash
git pull
docker compose -f docker-compose.prod.yml --env-file deploy/produccion.env -p electricos up -d --build
```

La API aplica las migraciones pendientes al reiniciar. Antes de una actualización con migraciones,
conviene un respaldo inmediato (ver abajo).

## Respaldos

El servicio `respaldo` ejecuta `pg_dump` cada día a las `RESPALDO_HORA` (hora de `ZONA_HORARIA`),
comprueba que el archivo sea legible y conserva `RESPALDO_DIAS` días en `RESPALDO_DIR` del servidor.
Con `RESPALDO_S3_BUCKET` además copia cada respaldo fuera del servidor (recomendado; configurar en el
bucket una regla de ciclo de vida, por ejemplo 90 días).

```bash
# Respaldo inmediato
docker compose -f docker-compose.prod.yml --env-file deploy/produccion.env -p electricos run --rm respaldo ahora

# Probar un respaldo restaurándolo en una base aparte (no toca la de producción)
docker compose -f docker-compose.prod.yml --env-file deploy/produccion.env -p electricos run --rm \
  --entrypoint restaurar.sh respaldo /respaldos/electricos-AAAAMMDD-HHMMSS.dump electricos_prueba

# Restaurar sobre la base en uso (reemplaza sus datos): detener la API antes
docker compose -f docker-compose.prod.yml --env-file deploy/produccion.env -p electricos stop api
docker compose -f docker-compose.prod.yml --env-file deploy/produccion.env -p electricos run --rm \
  --entrypoint restaurar.sh respaldo /respaldos/electricos-AAAAMMDD-HHMMSS.dump
docker compose -f docker-compose.prod.yml --env-file deploy/produccion.env -p electricos start api
```

Los **archivos** (certificados, documentos, planos) viven en el bucket: su respaldo es el versionado
del bucket y, si se quiere una copia independiente, la replicación a otro bucket o región que ofrece
el proveedor.

Conviene probar una restauración una vez al mes.

## Monitoreo

- **Errores:** con `SENTRY_DSN` (API) y `VITE_SENTRY_DSN` (web, se incrusta al construir) los errores
  inesperados se envían a [Sentry](https://sentry.io) o a un servicio compatible como GlitchTip. La
  API reporta solo errores 5xx y excepciones no controladas; la web, los fallos que muestran la
  pantalla «Ocurrió un error inesperado». **No se envían datos personales**: ni cuerpos de
  solicitudes, cookies, cabeceras ni parámetros; solo el id interno del usuario. Sin DSN no se envía
  nada y el SDK de la web ni siquiera se descarga.
- **Disponibilidad:** configurar un monitor externo (UptimeRobot, Better Stack…) sobre
  `https://<dominio>/api/health`. Responde 503 si la base de datos o el almacenamiento fallan.
- **Registros:** `docker compose … logs -f api` (Caddy escribe sus accesos en JSON).

## Tiempo real

`/api/eventos` usa Server-Sent Events. Caddy los entrega sin búfer. La API guarda las conexiones en
memoria, así que debe correr **una sola instancia** (ver `docs/backend/cuentas-y-calculos.md`).
