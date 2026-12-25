#!/usr/bin/env bash
# Upload the committed HEAD, sync the environment and restart the web service.
# Run from the repo root in Git Bash. Data under /data/apps/mercu/data is kept.
set -euo pipefail
host=arch-vps-public
tmp="$(mktemp -d)"
git archive --format=tar.gz -o "$tmp/mercu.tar.gz" HEAD
scp "$tmp/mercu.tar.gz" "$host:/tmp/mercu.tar.gz"
rm -rf "$tmp"
ssh "$host" 'set -e; mkdir -p /data/apps/mercu && tar -xzf /tmp/mercu.tar.gz -C /data/apps/mercu && rm /tmp/mercu.tar.gz
  cd /data/apps/mercu && ~/.local/bin/uv sync --frozen --no-dev'
ssh -t "$host" "sudo systemctl restart mercu-web"
curl -s -o /dev/null -w "https://mercu.scripta.web.id/ %{http_code}\n" "https://mercu.scripta.web.id/"
