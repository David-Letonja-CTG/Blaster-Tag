#!/usr/bin/env bash
# Installs or updates the game's server on a shared VM (docs/hosting.md). Run in the directory
# holding compose.yml, blaster-tag.caddy and .env; the deploy workflow runs it over SSH. Running it
# again is safe.
#
# .env (compose format) holds IMAGE_PREFIX, TAG, ALLOWED_ORIGINS and:
#   BLASTER_ADDRESS   the site's name in Caddy (e.g. blaster-tag.<ip>.sslip.io; ":80" in tests)
#   HOST_DIR          the host stack's directory, whose sites/ its Caddy imports
#   HOST_PROJECT      the host stack's compose project: its Caddy container is <project>-web-1
#   HOST_NETWORK      the host stack's network (<project>_default)
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"

setting() { grep -E "^$1=" .env | head -n 1 | cut -d= -f2- || true; }
for name in BLASTER_ADDRESS HOST_DIR HOST_PROJECT HOST_NETWORK; do
  [ -n "$(setting "$name")" ] || { echo "$name is not set in .env"; exit 1; }
done
address="$(setting BLASTER_ADDRESS)"
host_dir="$(setting HOST_DIR)"
web="$(setting HOST_PROJECT)-web-1"

echo "== the server"
docker compose pull --quiet 2>/dev/null || true
docker compose up -d --remove-orphans --wait

echo "== Caddy: the site at $address"
mkdir -p "$host_dir/sites"
site="$(sed "s/^BLASTER_ADDRESS {/$address {/" blaster-tag.caddy)"
if [ "$(cat "$host_dir/sites/blaster-tag.caddy" 2>/dev/null || true)" != "$site" ]; then
  printf '%s\n' "$site" > "$host_dir/sites/blaster-tag.caddy.next"
  mv "$host_dir/sites/blaster-tag.caddy.next" "$host_dir/sites/blaster-tag.caddy"
  # Through Caddy's admin endpoint inside its container: the host's own sites keep serving.
  docker exec "$web" caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
  echo "reloaded Caddy"
else
  echo "unchanged"
fi
