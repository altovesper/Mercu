"""Hourly features per port, shared by training, backtest and live forecasts."""

from __future__ import annotations

import math

import polars as pl

from mercu.ports import Port

WAVE_FEATURES = (
    "hs_m",
    "wave_period_s",
    "onshore_wave",
    "hs_trend_6h",
    "hour_local",
    "month_sin",
    "month_cos",
    "west_monsoon",
)

# Only the forecast speed is archived per lead time, so wind direction (known
# only from ERA5, i.e. after the fact) stays out to avoid leaking the truth.
WIND_FEATURES = (
    "wind_fc_kt",
    "lead_days",
    "hour_local",
    "month_sin",
    "month_cos",
    "west_monsoon",
)


def onshore(direction_deg: pl.Expr, coast_bearing_deg: int) -> pl.Expr:
    """1 when waves or wind come straight at the coast, -1 when straight off it.

    Directions follow the meteorological convention: where it comes from.
    """
    return ((direction_deg - coast_bearing_deg) * math.pi / 180).cos()


def _calendar(frame: pl.DataFrame, p: Port) -> pl.DataFrame:
    local = pl.col("valid_at").dt.convert_time_zone(p.timezone)
    month = local.dt.month()
    return frame.with_columns(
        local.dt.hour().alias("hour_local"),
        (2 * math.pi * month / 12).sin().alias("month_sin"),
        (2 * math.pi * month / 12).cos().alias("month_cos"),
        # Indonesia's west monsoon (Dec to Mar) brings the rough season to the
        # Java Sea; the south coast peaks in the east monsoon instead.
        month.is_in([12, 1, 2, 3]).cast(pl.Int8).alias("west_monsoon"),
    )


def wave_frame(raw: pl.DataFrame, p: Port) -> pl.DataFrame:
    """Rows with a model wave reading and an ERA5 truth, plus features."""
    out = raw.sort("valid_at").with_columns(
        onshore(pl.col("wave_dir_deg"), p.coast_bearing_deg).alias("onshore_wave"),
        (pl.col("hs_m") - pl.col("hs_m").shift(6)).alias("hs_trend_6h"),
    )
    out = _calendar(out, p)
    return out.drop_nulls(["hs_m", "hs_era5_m", "wave_period_s", "onshore_wave", "hs_trend_6h"])


def wind_frame(raw: pl.DataFrame, p: Port) -> pl.DataFrame:
    """Day-1 and day-2 archived wind forecasts stacked long, with the truth."""
    base = _calendar(raw.sort("valid_at"), p)
    parts = [
        base.with_columns(
            pl.col(f"wind_fc_d{d}_kt").alias("wind_fc_kt"), pl.lit(d).alias("lead_days")
        )
        for d in (1, 2)
    ]
    return pl.concat(parts).drop_nulls(["wind_fc_kt", "wind_kt"])
