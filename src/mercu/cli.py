"""Command line: `mercu ingest` builds the dataset, `mercu backtest` scores it."""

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
    args = parser.parse_args(argv)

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
