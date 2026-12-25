#!/usr/bin/env bash
# Run once as root on the server after the app is copied to /data/apps/mercu
# and `uv sync --frozen --no-dev` has run as admin. The forecast unit waits
# until `mercu train` has written data/models.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"

install -m 644 "$here/mercu-web.service" /etc/systemd/system/
install -m 644 "$here/mercu-forecast.service" /etc/systemd/system/
install -m 644 "$here/mercu-forecast.timer" /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now mercu-web.service mercu-forecast.timer

# Demo hosts live in one file imported into the http://:80 site of the Caddyfile.
demos=/etc/caddy/scripta-demos.caddy
if ! grep -qs "mercu.scripta.web.id" "$demos"; then
  printf '\n' >> "$demos"
  cat "$here/Caddyfile.mercu" >> "$demos"
fi
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
systemctl reload caddy
systemctl --no-pager status mercu-web.service | head -5
