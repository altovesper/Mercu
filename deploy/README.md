# Deploy

Mercu runs as one uvicorn process behind Caddy, with a systemd timer that refreshes the forecast every 6 hours.

1. As the app user, copy the repo to `/data/apps/mercu`, then run `uv sync --frozen --no-dev`, `uv run mercu ingest` (about 40 minutes) and `uv run mercu train`.
2. As root, run `bash deploy/install.sh`. It installs the units, starts the web service and the timer, and adds the Caddy block.
3. Route `mercu.scripta.web.id` to the server (DNS and tunnel).

Data, models and the SQLite file stay under `/data/apps/mercu/data`, the only writable path for the services.
