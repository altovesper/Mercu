"""Builds the hourly per-port dataset from the Open-Meteo sources."""

from __future__ import annotations

from collections.abc import Callable, Iterator
from datetime import date
from pathlib import Path

import polars as pl

from mercu.ingest import openmeteo as om
from mercu.ports import Port

Fetch = Callable[[om.Client, Port, date, date], pl.DataFrame]

SOURCES: tuple[Fetch, ...] = (
    om.fetch_waves,
    om.fetch_waves_era5,
    om.fetch_wind_era5,
    om.fetch_wind_forecasts,
)

COLUMNS = (
    "valid_at",
    "hs_m",
    "wave_period_s",
    "wave_dir_deg",
    "hs_era5_m",
    "wind_kt",
    "wind_dir_deg",
    "wind_fc_d1_kt",
    "wind_fc_d2_kt",
)


def year_chunks(start: date, end: date) -> Iterator[tuple[date, date]]:
    """Split [start, end] into calendar-year pieces, both ends inclusive."""
    if end < start:
        raise ValueError(f"end {end} is before start {start}")
    cur = start
    while cur <= end:
        stop = min(date(cur.year, 12, 31), end)
        yield cur, stop
        cur = date(cur.year + 1, 1, 1)


def build_port(
    c: om.Client, p: Port, start: date, end: date, sources: tuple[Fetch, ...] = SOURCES
) -> pl.DataFrame:
    """One row per UTC hour; sources are joined on the hour, gaps stay null."""
    pieces = []
    for a, b in year_chunks(start, end):
        frames = [fetch(c, p, a, b) for fetch in sources]
        joined = frames[0]
        for f in frames[1:]:
            joined = joined.join(f, on="valid_at", how="full", coalesce=True)
        pieces.append(joined)
    out = pl.concat(pieces, how="diagonal_relaxed").unique("valid_at").sort("valid_at")
    for col in COLUMNS:
        if col not in out.columns:
            out = out.with_columns(pl.lit(None, dtype=pl.Float64).alias(col))
    return out.select(COLUMNS).with_columns(pl.lit(p.code).alias("port"))


def coverage(frame: pl.DataFrame) -> pl.DataFrame:
    """Rows, span and the share of non-null hours per column, for one port."""
    n = frame.height
    stats = {
        f"{col}_pct": (round(100 * (n - frame[col].null_count()) / n, 1) if n else 0.0)
        for col in COLUMNS[1:]
    }
    return pl.DataFrame(
        {
            "port": [frame["port"][0] if n else ""],
            "hours": [n],
            "first": [frame["valid_at"].min()],
            "last": [frame["valid_at"].max()],
            **{k: [v] for k, v in stats.items()},
        }
    )


def build_all(
    c: om.Client,
    ports: tuple[Port, ...],
    start: date,
    end: date,
    out_dir: Path,
    log: Callable[[str], None] = print,
) -> pl.DataFrame:
    """Writes `<out_dir>/raw/<port>.parquet` and returns the coverage table."""
    raw = out_dir / "raw"
    raw.mkdir(parents=True, exist_ok=True)
    rows = []
    for p in ports:
        frame = build_port(c, p, start, end)
        frame.write_parquet(raw / f"{p.code}.parquet")
        cov = coverage(frame)
        rows.append(cov)
        log(f"{p.code}: {frame.height} jam, gelombang {cov['hs_m_pct'][0]}% terisi")
    return pl.concat(rows)
