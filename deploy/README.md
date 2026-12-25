# Deploy

Mercu runs as one uvicorn process behind Caddy at https://mercu.scripta.web.id, with a systemd
timer that refreshes the forecast every 6 hours.

The server is the SCRIPTA home box (Arch Linux) behind a Cloudflare Tunnel. Caddy listens on
`127.0.0.1:80` with one `http://:80` site; every demo host is a `handle` block in
`/etc/caddy/scripta-demos.caddy`, imported once into that site. The tunnel route for
`mercu.scripta.web.id` points at `http://localhost:80`.

## One-time setup

1. As `admin`, install uv from PyPI without root:
   `python3 -m venv ~/.local/share/uv-venv && ~/.local/share/uv-venv/bin/pip install uv && ln -s ~/.local/share/uv-venv/bin/uv ~/.local/bin/uv`.
2. `bash deploy/deploy.sh` copies the repo to `/data/apps/mercu` and runs `uv sync --frozen --no-dev`
   (the restart step fails until the unit exists).
3. As `admin` in `/data/apps/mercu`: `uv run mercu ingest` (about 40 minutes), `uv run mercu train`,
   `uv run mercu forecast`. Until then the web app shows the bundled replays in `data/demo`.
4. As root: `bash deploy/install.sh`. It installs the units, starts the web service and the timer,
   and adds the Caddy handle.

## Update

```bash
bash deploy/deploy.sh
```

Data, models and archives stay under `/data/apps/mercu/data`, the only writable path for the services.
