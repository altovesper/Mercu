#!/usr/bin/env bash
# Run once as root on the server after the app is copied to /data/apps/mercu
# and `uv sync --frozen --no-dev` plus `mercu train` have run as admin.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"

install -m 644 "$here/mercu-web.service" /etc/systemd/system/
install -m 644 "$here/mercu-forecast.service" /etc/systemd/system/
install -m 644 "$here/mercu-forecast.timer" /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now mercu-web.service mercu-forecast.timer
systemctl start mercu-forecast.service

if ! grep -q "mercu.scripta.web.id" /etc/caddy/Caddyfile; then
  printf '\n' >> /etc/caddy/Caddyfile
  cat "$here/Caddyfile.mercu" >> /etc/caddy/Caddyfile
fi
caddy validate --config /etc/caddy/Caddyfile
systemctl reload caddy
systemctl --no-pager status mercu-web.service | head -5
