"""Replay a past day as if Mercu had been running, and check incidents.

The models for a replay only see history before the replayed day, so the
result is what Mercu would have said at the time, not hindsight. Waves use
the analysis hour (no wave forecast archive exists); wind uses the forecast
issued a day earlier, or ERA5 before 2024-01-19 when no forecast exists.
"""

from __future__ import annotations

import csv
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import polars as pl

from mercu import live
from mercu.ports import BOAT_CLASSES, Port, port, wave_limit
from mercu.risk import Level

LOOKBACK = timedelta(hours=6)


def day_start(p: Port, day: date) -> datetime:
    """Local midnight of `day`, in UTC."""
    return datetime.combine(day, time(0), ZoneInfo(p.timezone)).astimezone(UTC)


def history_frame(raw: pl.DataFrame, start: datetime, hours: int = live.HOURS) -> pl.DataFrame:
    """Past data shaped like a live fetch, plus the truth columns."""
    end = start + timedelta(hours=hours)
    window = raw.filter((pl.col("valid_at") >= start - LOOKBACK) & (pl.col("valid_at") < end)).sort(
        "valid_at"
    )
    return window.select(
        "valid_at",
        "hs_m",
        "wave_period_s",
        "wave_dir_deg",
        pl.coalesce("wind_fc_d1_kt", "wind_kt").alias("wind_fc_kt"),
        "wind_dir_deg",
        "hs_era5_m",
        "wind_kt",
    )


def models_before(raw: pl.DataFrame, p: Port, start: datetime) -> live.PortModels:
    past = raw.filter(pl.col("valid_at") < start - LOOKBACK)
    if past["wind_fc_d1_kt"].drop_nulls().len() < 2000:
        # Too little forecast history: let the wind model learn from ERA5.
        past = past.with_columns(
            pl.coalesce("wind_fc_d1_kt", "wind_kt").alias("wind_fc_d1_kt"),
            pl.coalesce("wind_fc_d2_kt", "wind_kt").alias("wind_fc_d2_kt"),
        )
    return live.train_port(past, p, refit=False)


def replay(raw: pl.DataFrame, p: Port, day: date, label: str) -> dict[str, object]:
    start = day_start(p, day)
    frame = history_frame(raw, start)
    snap = live.snapshot(frame, p, models_before(raw, p, start), start, f"sebelum {day}")
    return snap | {"replay": {"date": day.isoformat(), "label": label}}


def first_hour(raw: pl.DataFrame) -> datetime:
    t: datetime = raw["valid_at"].sort()[0]
    return t


@dataclass(frozen=True)
class Incident:
    day: date
    time_local: str
    port: str
    boat: str
    what: str
    cause: str
    source: str
    url: str


def read_incidents(path: Path) -> list[Incident]:
    with path.open(encoding="utf-8") as f:
        return [
            Incident(
                date.fromisoformat(r["date"]),
                r["time_local"],
                r["port"],
                r["boat"],
                r["what"],
                r["cause"],
                r["source"],
                r["url"],
            )
            for r in csv.DictReader(f)
        ]


def check(raw_by_code: dict[str, pl.DataFrame], incidents: list[Incident]) -> pl.DataFrame:
    """For each incident: what Mercu would have said for a jukung that day,
    against what ERA5 says happened. Needs half a year of history first."""
    rows: list[dict[str, object]] = []
    cache: dict[tuple[str, date], live.PortModels] = {}
    jukung = BOAT_CLASSES[0]
    for inc in incidents:
        p, raw = port(inc.port), raw_by_code[inc.port]
        start = day_start(p, inc.day)
        if start - first_hour(raw) < timedelta(days=180):
            continue
        # One model per port and month keeps the run short; still no peeking.
        key = (p.code, inc.day.replace(day=1))
        if key not in cache:
            cache[key] = models_before(raw, p, day_start(p, key[1]))
        day = history_frame(raw, start, 24)
        hours = live.assess(day, p, cache[key], jukung, start)
        if not hours:
            continue
        worst = max(hours, key=lambda h: h.p_danger)
        rows.append(
            {
                "date": inc.day.isoformat(),
                "port": p.code,
                "boat": inc.boat,
                "cause": inc.cause,
                "max_p_danger": round(worst.p_danger, 3),
                "level": max((h.level for h in hours), key=list(Level).index).value,
                "hours_not_safe": sum(h.level is not Level.SAFE for h in hours),
                "forecast_hs_p90": round(max(h.hs_p90 for h in hours), 2),
                "era5_hs_max": round(float(day["hs_era5_m"].to_numpy().max()), 2),
                "wave_limit_m": wave_limit(jukung, p),
                "era5_wind_max": round(float(day["wind_kt"].to_numpy().max()), 1),
                "wind_from": "forecast" if inc.day >= date(2024, 1, 19) else "era5",
                "source": inc.source,
                "url": inc.url,
            }
        )
    return pl.DataFrame(rows)
