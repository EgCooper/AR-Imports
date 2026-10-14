#!/usr/bin/env bash
# Respaldo de la base de MongoDB y de los archivos subidos de producción.
# Pensado para cron como root, p. ej. todos los días a las 03:30:
#   30 3 * * * /srv/ar-imports/production/deploy/scripts/backup.sh >> /var/log/ar-imports-backup.log 2>&1
#
# Variables opcionales: BACKUP_DIR, RETENTION_DAYS, BACKUP_DB, BACKUP_UPLOAD_DIR.
set -euo pipefail

main() {
  local compose_file backup_dir retention_days database upload_dir stamp dump_file
  compose_file="$(cd "$(dirname "${BASH_SOURCE[0]}")/../mongo" && pwd)/compose.yaml"
  backup_dir="${BACKUP_DIR:-/var/backups/ar-imports}"
  retention_days="${RETENTION_DAYS:-14}"
  database="${BACKUP_DB:-ar_prod}"
  upload_dir="${BACKUP_UPLOAD_DIR:-/var/lib/ar-imports/production/uploads}"
  stamp="$(date +%F_%H%M)"
  dump_file="$backup_dir/${database}_${stamp}.archive.gz"

  mkdir -p "$backup_dir"
  chmod 700 "$backup_dir"

  echo "[$(date -Is)] Respaldando la base $database"
  # Se escribe en .partial y se renombra al terminar: un respaldo cortado no queda
  # con el nombre de uno válido.
  docker compose -f "$compose_file" exec -T mongo sh -c \
    'mongodump --quiet --archive --gzip --db "$1" --username root --password "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin' \
    _ "$database" >"$dump_file.partial"
  mv "$dump_file.partial" "$dump_file"

  echo "[$(date -Is)] Respaldando archivos de $upload_dir"
  tar -czf "$backup_dir/uploads_${stamp}.tar.gz.partial" -C "$upload_dir" .
  mv "$backup_dir/uploads_${stamp}.tar.gz.partial" "$backup_dir/uploads_${stamp}.tar.gz"

  find "$backup_dir" -maxdepth 1 -type f -name '*.gz' -mtime "+$retention_days" -delete
  echo "[$(date -Is)] Respaldo completo en $backup_dir"
}

main "$@"; exit
