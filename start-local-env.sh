#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

engine=${CONTAINER_ENGINE:-}
if [[ -z "$engine" ]]; then
  for candidate in podman docker; do
    if command -v "$candidate" >/dev/null && "$candidate" info >/dev/null 2>&1; then
      engine=$candidate
      break
    fi
  done
fi
case "$engine" in
  podman|docker) ;;
  *) echo "Start Podman or Docker and set CONTAINER_ENGINE to podman or docker to select it." >&2; exit 1 ;;
esac

image=localhost/group-survivors:dev
build_args=()
if [[ -n "${NODE_EXTRA_CA_CERTS:-}" ]]; then
  build_args+=(--secret "id=ca_cert,src=$NODE_EXTRA_CA_CERTS")
fi
"$engine" build "${build_args[@]}" -t "$image" .

# Read-only source mounts need existing mount points for the generated files.
mkdir -p server/dist web-client/assets/theme
echo "Open http://localhost:4000 after Parcel finishes building. Press Ctrl+C to stop."
exec "$engine" run --rm --init \
  -p 127.0.0.1:4000:4000 -p 127.0.0.1:1234:1234 \
  -e PLAYERS_REQUIRED \
  -v "$PWD/common:/app/common:ro,z" \
  -v "$PWD/server:/app/server:ro,z" \
  -v "$PWD/web-client:/app/web-client:ro,z" \
  --tmpfs /app/server/dist --tmpfs /app/web-client/assets/theme \
  "$image"
