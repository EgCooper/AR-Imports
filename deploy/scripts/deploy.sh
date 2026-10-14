#!/usr/bin/env bash
# Actualiza un ambiente de AR-Imports desde git, compila el frontend y reinicia su
# proceso en PM2. Se ejecuta desde el clon del ambiente, p. ej.:
#   /srv/ar-imports/staging/deploy/scripts/deploy.sh [rama]
set -euo pipefail

main() {
  local root env_name branch port
  root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
  env_name="$(basename "$root")"
  branch="${1:-main}"

  if [[ ! -f "$root/server/.env" ]]; then
    echo "Falta $root/server/.env (ver deploy/README.md)" >&2
    exit 1
  fi

  echo "==> [$env_name] Actualizando código ($branch)"
  git -C "$root" fetch --prune origin
  git -C "$root" checkout "$branch"
  git -C "$root" pull --ff-only origin "$branch"

  echo "==> [$env_name] Dependencias del backend"
  (cd "$root/server" && npm ci --omit=dev --no-audit --no-fund)

  echo "==> [$env_name] Build del frontend"
  (cd "$root/client" && npm ci --no-audit --no-fund &&
    VITE_API_URL=/api npx vite build --outDir dist.new --emptyOutDir)
  # Reemplaza dist de una vez para que nginx no sirva un build a medio escribir.
  rm -rf "$root/client/dist.old"
  if [[ -d "$root/client/dist" ]]; then
    mv "$root/client/dist" "$root/client/dist.old"
  fi
  mv "$root/client/dist.new" "$root/client/dist"
  rm -rf "$root/client/dist.old"

  echo "==> [$env_name] Reiniciando proceso en PM2"
  pm2 startOrReload "$root/deploy/pm2/ecosystem.config.cjs" --update-env
  pm2 save

  port="$(sed -n 's/^PORT=//p' "$root/server/.env" | tail -1)"
  port="${port:-3001}"
  echo "==> [$env_name] Esperando /api/ready en el puerto $port"
  for _ in $(seq 1 30); do
    if curl -fsS "http://127.0.0.1:$port/api/ready" >/dev/null 2>&1; then
      echo "==> [$env_name] Listo"
      return 0
    fi
    sleep 1
  done

  echo "La aplicación no respondió en /api/ready. Revisa: pm2 logs ar-imports-$env_name" >&2
  exit 1
}

# En una sola línea: bash lee el archivo a medida que lo ejecuta, y `git pull`
# puede reemplazar este script mientras corre.
main "$@"; exit
