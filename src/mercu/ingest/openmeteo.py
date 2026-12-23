"""Open-Meteo clients for the hourly series Mercu trains on.

Three sources, all free and keyless (CC BY 4.0):
- Marine API: wave height, period and direction (best available model) and
  ERA5 ocean waves, used as the reference "truth".
- Archive API: ERA5 wind at 10 m, the wind truth.
- Previous Runs API: what the wind forecast said one and two days ahead.
  It only has data from about late 2024; earlier hours come back empty.

The Marine API keeps no per-lead-time archive for waves, so lead-time skill
for waves has to come from forecasts Mercu stores itself from now on.
"""

from __future__ import annotations

import time
from dataclasses import dataclass
from datetime import date
from typing import Any

import httpx
import polars as pl

from mercu.ports import Port

MARINE_URL = "https://marine-api.open-meteo.com/v1/marine"
ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"
PREVIOUS_RUNS_URL = "https://previous-runs-api.open-meteo.com/v1/forecast"

USER_AGENT = "mercu-research/0.1"


class SourceError(RuntimeError):
    """Open-Meteo answered, but not with usable data."""


@dataclass
class Client:
    """A polite, serial HTTP client: one request at a time, honours 429.

    The Previous Runs API can take minutes for a year of data, so reads get a
    long timeout and a timed-out request is retried with a growing pause.
    """

    http: httpx.Client
    pause_s: float = 1.0
    max_retries: int = 4

    @classmethod
    def default(cls) -> Client:
        return cls(
            httpx.Client(timeout=httpx.Timeout(300, connect=20), headers={"User-Agent": USER_AGENT})
        )

    def get(self, url: str, params: dict[str, Any]) -> dict[str, Any]:
        for attempt in range(self.max_retries + 1):
            try:
                resp = self.http.get(url, params=params)
            except httpx.TimeoutException:
                if attempt == self.max_retries:
                    raise SourceError(f"{url} timed out {attempt + 1} times") from None
                time.sleep(15 * (attempt + 1))
                continue
            if resp.status_code == 429 and attempt < self.max_retries:
                time.sleep(float(resp.headers.get("Retry-After", 30 * (attempt + 1))))
                continue
            if resp.status_code >= 400:
                reason = _reason(resp)
                raise SourceError(f"{url} answered {resp.status_code}: {reason}")
            time.sleep(self.pause_s)
            body: dict[str, Any] = resp.json()
            return body
        raise SourceError(
            f"{url} kept answering 429 or timing out after {self.max_retries} retries"
        )


def _reason(resp: httpx.Response) -> str:
    try:
        return str(resp.json().get("reason", resp.text))
    except ValueError:
        return resp.text[:200]


def hourly_frame(body: dict[str, Any], rename: dict[str, str]) -> pl.DataFrame:
    """Turn an Open-Meteo `hourly` block (times in UTC) into a typed frame."""
    hourly = body.get("hourly")
    if not hourly or "time" not in hourly:
        raise SourceError("response has no hourly block")
    missing = [k for k in rename if k not in hourly]
    if missing:
        raise SourceError(f"response is missing {', '.join(missing)}")
    frame = pl.DataFrame(
        {"valid_at": hourly["time"], **{new: hourly[old] for old, new in rename.items()}},
        schema_overrides={new: pl.Float64 for new in rename.values()},
    )
    return frame.with_columns(pl.col("valid_at").str.to_datetime("%Y-%m-%dT%H:%M", time_zone="UTC"))


def _span(p: Port, start: date, end: date) -> dict[str, Any]:
    return {
        "latitude": p.forecast_lat,
        "longitude": p.forecast_lon,
        "start_date": start.isoformat(),
        "end_date": end.isoformat(),
        "timezone": "GMT",
    }


def fetch_waves(c: Client, p: Port, start: date, end: date) -> pl.DataFrame:
    body = c.get(
        MARINE_URL,
        _span(p, start, end)
        | {
            "hourly": "wave_height,wave_period,wave_direction",
        },
    )
    return hourly_frame(
        body,
        {
            "wave_height": "hs_m",
            "wave_period": "wave_period_s",
            "wave_direction": "wave_dir_deg",
        },
    )


def fetch_waves_era5(c: Client, p: Port, start: date, end: date) -> pl.DataFrame:
    body = c.get(
        MARINE_URL,
        _span(p, start, end)
        | {
            "hourly": "wave_height",
            "models": "era5_ocean",
        },
    )
    return hourly_frame(body, {"wave_height": "hs_era5_m"})


def fetch_wind_era5(c: Client, p: Port, start: date, end: date) -> pl.DataFrame:
    body = c.get(
        ARCHIVE_URL,
        _span(p, start, end)
        | {
            "hourly": "wind_speed_10m,wind_direction_10m",
            "wind_speed_unit": "kn",
        },
    )
    return hourly_frame(
        body,
        {
            "wind_speed_10m": "wind_kt",
            "wind_direction_10m": "wind_dir_deg",
        },
    )


def fetch_wind_forecasts(c: Client, p: Port, start: date, end: date) -> pl.DataFrame:
    body = c.get(
        PREVIOUS_RUNS_URL,
        _span(p, start, end)
        | {
            "hourly": "wind_speed_10m_previous_day1,wind_speed_10m_previous_day2",
            "wind_speed_unit": "kn",
        },
    )
    return hourly_frame(
        body,
        {
            "wind_speed_10m_previous_day1": "wind_fc_d1_kt",
            "wind_speed_10m_previous_day2": "wind_fc_d2_kt",
        },
    )
