"""Command line: ingest, backtest, train, forecast and the web app."""

from __future__ import annotations

import argparse
from datetime import date
from pathlib import Path

from mercu.ingest import dataset
from mercu.ingest.openmeteo import Client
from mercu.ports import PORTS, port


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="mercu")
    sub = parser.add_subparsers(dest="command", required=True)
    ingest = sub.add_parser("ingest", help="build the hourly dataset per port")
    ingest.add_argument("--start", type=date.fromisoformat, default=date(2023, 1, 1))
    ingest.add_argument("--end", type=date.fromisoformat, default=date(2025, 12, 31))
    ingest.add_argument("--port", action="append", help="port code; repeat for more")
    ingest.add_argument("--out", type=Path, default=Path("data"))
    bt = sub.add_parser("backtest", help="rolling backtest of the correction models")
    bt.add_argument("--year", type=int, default=2025)
    bt.add_argument("--data", type=Path, default=Path("data"))
    tr = sub.add_parser("train", help="fit the live models on all history")
    tr.add_argument("--data", type=Path, default=Path("data"))
    fc = sub.add_parser("forecast", help="fetch the next 72 hours and write data/live/*.json")
    fc.add_argument("--data", type=Path, default=Path("data"))
    rp = sub.add_parser("replay", help="replay a past day as a demo snapshot")
    rp.add_argument("--port", required=True)
    rp.add_argument("--date", type=date.fromisoformat, required=True)
    rp.add_argument("--label", default="")
    rp.add_argument("--data", type=Path, default=Path("data"))
    ic = sub.add_parser("incidents", help="what Mercu would have said on incident days")
    ic.add_argument("--csv", type=Path, default=Path("research/incidents_source.csv"))
    ic.add_argument("--data", type=Path, default=Path("data"))
    geo = sub.add_parser("geo", help="rebuild the sea chart data for the landing page")
    geo.add_argument("--date", type=date.fromisoformat, default=date(2025, 8, 4))
    geo.add_argument("--data", type=Path, default=Path("data"))
    web = sub.add_parser("web", help="serve the web app")
    web.add_argument("--host", default="127.0.0.1")
    web.add_argument("--port", type=int, default=8780)
    web.add_argument("--data", type=Path, default=Path("data"))
    args = parser.parse_args(argv)

    if args.command == "web":
        import uvicorn

        from mercu.web.app import create_app

        uvicorn.run(create_app(args.data), host=args.host, port=args.port, log_level="info")
        return 0

    if args.command == "geo":
        from mercu import geo as geo_data

        static = Path(__file__).parent / "web" / "static"
        geo_data.run(args.data, static, args.date)
        return 0

    if args.command in ("replay", "incidents"):
        import json

        import polars as pl

        from mercu import replay

        def raw_of(code: str) -> pl.DataFrame:
            return pl.read_parquet(args.data / "raw" / f"{code}.parquet")

        if args.command == "replay":
            snap = replay.replay(raw_of(args.port), port(args.port), args.date, args.label)
            demo = args.data / "demo"
            demo.mkdir(parents=True, exist_ok=True)
            path = demo / f"{args.port}-{args.date}.json"
            path.write_text(json.dumps(snap, ensure_ascii=False), "utf-8")
            print(f"putar ulang ditulis ke {path}")
        else:
            incidents = replay.read_incidents(args.csv)
            raws = {code: raw_of(code) for code in {i.port for i in incidents}}
            result = replay.check(raws, incidents)
            result.write_csv(args.data / "summary" / "incidents.csv")
            print(result.drop("url", "source"))

    if args.command == "train":
        import polars as pl

        from mercu import live

        models = {
            p.code: live.train_port(pl.read_parquet(args.data / "raw" / f"{p.code}.parquet"), p)
            for p in PORTS
        }
        live.save(models, args.data / "models")
        print(f"model disimpan di {args.data / 'models'}")

    if args.command == "forecast":
        import json
        from datetime import UTC, datetime

        from mercu import live

        models, trained_at = live.load(args.data / "models")
        now = datetime.now(UTC).replace(minute=0, second=0, microsecond=0)
        out = args.data / "live"
        out.mkdir(parents=True, exist_ok=True)
        client = Client.default()
        for p in PORTS:
            raw = live.fetch(client, p)
            live.archive(raw, p, now, args.data / "archive")
            snap = live.snapshot(raw, p, models[p.code], now, trained_at)
            (out / f"{p.code}.json").write_text(json.dumps(snap, ensure_ascii=False), "utf-8")
        print(f"prakiraan ditulis ke {out}")
        # The sea chart on the landing page: same 72 hours, every grid cell.
        # A failure here must not undo the port forecasts above.
        from datetime import timedelta

        from mercu import geo as geo_data

        static = Path(__file__).parent / "web" / "static"
        start_local = (now + timedelta(hours=7)).replace(tzinfo=None)
        try:
            geo_data.build_live(client, static, args.data, start_local)
            print(f"medan gelombang ditulis ke {out / 'waves.json'}")
        except Exception as exc:  # keep the forecast even if the map fails
            print(f"medan gelombang gagal diperbarui: {exc}")

    if args.command == "backtest":
        import polars as pl

        from mercu.models import backtest

        raw_by_port = {p: pl.read_parquet(args.data / "raw" / f"{p.code}.parquet") for p in PORTS}
        scores, rel = backtest.run(raw_by_port, args.year)
        summary = args.data / "summary"
        summary.mkdir(parents=True, exist_ok=True)
        scores.write_csv(summary / "backtest.csv")
        rel.write_csv(summary / "reliability.csv")
        print(backtest.headline(scores))

    if args.command == "ingest":
        ports = tuple(port(code) for code in args.port) if args.port else PORTS
        cov = dataset.build_all(Client.default(), ports, args.start, args.end, args.out)
        summary = args.out / "summary"
        summary.mkdir(parents=True, exist_ok=True)
        cov.write_csv(summary / "coverage.csv")
        print(f"ringkasan ditulis ke {summary / 'coverage.csv'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
