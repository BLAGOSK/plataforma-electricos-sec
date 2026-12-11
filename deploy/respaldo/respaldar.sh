#!/bin/sh
# Respaldo de la base de datos.
#   respaldar.sh programado  → un respaldo al día a la hora RESPALDO_HORA (HH:MM, zona TZ)
#   respaldar.sh ahora       → un respaldo inmediato y termina
# Variables: PGHOST PGUSER PGPASSWORD PGDATABASE, RESPALDO_HORA (03:00), RESPALDO_DIAS (14),
#            RESPALDO_S3_BUCKET (opcional, s3://bucket/carpeta), AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY,
#            AWS_DEFAULT_REGION, RESPALDO_S3_ENDPOINT (opcional, para R2/MinIO/otros compatibles)
set -eu

DIR=/respaldos
HORA="${RESPALDO_HORA:-03:00}"
DIAS="${RESPALDO_DIAS:-14}"

respaldar() {
  marca=$(date +%Y%m%d-%H%M%S)
  archivo="$DIR/${PGDATABASE}-${marca}.dump"
  echo "[respaldo] $(date -Iseconds) iniciando → $archivo"
  # Formato custom: comprimido y restaurable por tablas con pg_restore
  pg_dump --format=custom --no-owner --no-privileges --file="$archivo.parcial"
  mv "$archivo.parcial" "$archivo"
  # Comprueba que el archivo sea legible antes de darlo por bueno
  pg_restore --list "$archivo" > /dev/null
  echo "[respaldo] listo ($(du -h "$archivo" | cut -f1))"

  if [ -n "${RESPALDO_S3_BUCKET:-}" ]; then
    destino="${RESPALDO_S3_BUCKET%/}/$(basename "$archivo")"
    if [ -n "${RESPALDO_S3_ENDPOINT:-}" ]; then
      aws s3 cp --only-show-errors --endpoint-url "$RESPALDO_S3_ENDPOINT" "$archivo" "$destino"
    else
      aws s3 cp --only-show-errors "$archivo" "$destino"
    fi
    echo "[respaldo] copiado a $destino"
  fi

  # Retención local (la del bucket se configura con una regla de ciclo de vida)
  find "$DIR" -name "${PGDATABASE}-*.dump" -mtime +"$DIAS" -print -delete | sed 's/^/[respaldo] eliminado /'
}

segundos_hasta() {
  ahora=$(date +%s)
  objetivo=$(date -d "$(date +%Y-%m-%d) $1" +%s 2>/dev/null || date -D "%Y-%m-%d %H:%M" -d "$(date +%Y-%m-%d) $1" +%s)
  [ "$objetivo" -le "$ahora" ] && objetivo=$((objetivo + 86400))
  echo $((objetivo - ahora))
}

mkdir -p "$DIR"
case "${1:-programado}" in
  ahora)
    respaldar
    ;;
  programado)
    echo "[respaldo] programado a diario a las $HORA ($(date +%Z)); retención local $DIAS días"
    while true; do
      espera=$(segundos_hasta "$HORA")
      echo "[respaldo] próximo en $((espera / 60)) min"
      sleep "$espera"
      respaldar || echo "[respaldo] ERROR: el respaldo falló" >&2
    done
    ;;
  *)
    echo "Uso: respaldar.sh [programado|ahora]" >&2
    exit 2
    ;;
esac
