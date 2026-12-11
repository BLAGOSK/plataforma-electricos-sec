#!/bin/sh
# Restaura un respaldo en la base indicada (por defecto PGDATABASE).
#   restaurar.sh /respaldos/electricos-20261211-030000.dump [base_destino]
# Restaurar sobre la base en uso reemplaza sus datos: detén la API antes y usa una base nueva
# para comprobar un respaldo sin tocar la de producción.
set -eu
archivo="${1:?Indica el archivo .dump}"
destino="${2:-$PGDATABASE}"
pg_restore --list "$archivo" > /dev/null
echo "[restaurar] $archivo → base $destino"
createdb "$destino" 2>/dev/null || true
pg_restore --clean --if-exists --no-owner --no-privileges --dbname="$destino" "$archivo"
echo "[restaurar] listo"
