"""Live 72-hour forecast: fetch, correct with the trained models, assess.

Models are trained on the full history by `mercu train` and saved as
LightGBM text files under `data/models/`. Every fetched run is appended to
`data/archive/` so Mercu builds the per-lead wave archive Open-Meteo lacks.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import lightgbm as lgb
import numpy as np
import polars as pl

from mercu.features import WAVE_FEATURES, WIND_FEATURES, _calendar, onshore, wave_frame, wind_frame
from mercu.ingest import openmeteo as om
from mercu.models.quantile import QUANTILES, Calibrator, QuantileModel, exceedance
from mercu.ports import BOAT_CLASSES, PORTS, BoatClass, Port, wave_limit
from mercu.risk import DISCLAIMER, Hour, daily_windows, reasons, safe_window

FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
HOURS = 72


@dataclass
class PortModels:
    waves: QuantileModel
    wind: QuantileModel
    # Calibrators per boat class code, fit on the last fifth of history.
    wave_cal: dict[str, Calibrator]
    wind_cal: dict[str, Calibrator]


def train_port(raw: pl.DataFrame, p: Port, refit: bool = True) -> PortModels:
    """Fit on the first 80% of history, calibrate on the rest, then refit the
    quantile models on everything so live forecasts use all the data."""

    def wave_thr(b: BoatClass) -> float:
        return wave_limit(b, p)

    def wind_thr(b: BoatClass) -> float:
        return b.wind_kt

    out: dict[str, tuple[QuantileModel, dict[str, Calibrator]]] = {}
    for name, frame, feats, truth, thr_of in (
        ("waves", wave_frame(raw, p), WAVE_FEATURES, "hs_era5_m", wave_thr),
        ("wind", wind_frame(raw, p), WIND_FEATURES, "wind_kt", wind_thr),
    ):
        cut = frame["valid_at"].sort()[int(frame.height * 0.8)]
        fit, hold = frame.filter(pl.col("valid_at") < cut), frame.filter(pl.col("valid_at") >= cut)
        first = QuantileModel(feats, truth).fit(fit)
        q_hold = first.predict(hold)
        y = hold[truth].to_numpy()
        cals = {
            b.code: Calibrator().fit(exceedance(q_hold, thr_of(b)), (y > thr_of(b)).astype(float))
            for b in BOAT_CLASSES
        }
        out[name] = (QuantileModel(feats, truth).fit(frame) if refit else first, cals)
    return PortModels(out["waves"][0], out["wind"][0], out["waves"][1], out["wind"][1])


def save(models: dict[str, PortModels], folder: Path) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    meta: dict[str, object] = {"trained_at": datetime.now(UTC).isoformat(), "ports": {}}
    for code, m in models.items():
        cal: dict[str, object] = {}
        for kind, qm, cals in (("waves", m.waves, m.wave_cal), ("wind", m.wind, m.wind_cal)):
            for q, booster in qm.boosters.items():
                booster.save_model(str(folder / f"{code}-{kind}-q{int(q * 100)}.txt"))
            cal[kind] = {
                b: {"x": c.iso.X_thresholds_.tolist(), "y": c.iso.y_thresholds_.tolist()}
                for b, c in cals.items()
            }
        meta["ports"][code] = cal  # type: ignore[index]
    (folder / "meta.json").write_text(json.dumps(meta), encoding="utf-8")


class _Fixed(Calibrator):
    """A calibrator rebuilt from saved isotonic knots."""

    def __init__(self, x: list[float], y: list[float]) -> None:
        super().__init__()
        self.x, self.y = np.asarray(x), np.asarray(y)

    def __call__(self, raw: np.ndarray) -> np.ndarray:
        return np.asarray(np.interp(raw, self.x, self.y), dtype=np.float64)


def load(folder: Path) -> tuple[dict[str, PortModels], str]:
    meta = json.loads((folder / "meta.json").read_text(encoding="utf-8"))
    models: dict[str, PortModels] = {}
    for code, cal in meta["ports"].items():
        qms = {}
        for kind, feats, truth in (
            ("waves", WAVE_FEATURES, "hs_era5_m"),
            ("wind", WIND_FEATURES, "wind_kt"),
        ):
            qm = QuantileModel(feats, truth)
            for q in QUANTILES:
                path = folder / f"{code}-{kind}-q{int(q * 100)}.txt"
                qm.boosters[q] = lgb.Booster(model_file=str(path))
            qms[kind] = qm
        models[code] = PortModels(
            qms["waves"],
            qms["wind"],
            {b: _Fixed(**v) for b, v in cal["waves"].items()},
            {b: _Fixed(**v) for b, v in cal["wind"].items()},
        )
    return models, str(meta["trained_at"])


def fetch(c: om.Client, p: Port) -> pl.DataFrame:
    """The next 72 hours of model waves and forecast wind, hourly, UTC."""
    common = {
        "latitude": p.forecast_lat,
        "longitude": p.forecast_lon,
        "forecast_days": 4,
        "timezone": "GMT",
    }
    waves = om.hourly_frame(
        c.get(om.MARINE_URL, common | {"hourly": "wave_height,wave_period,wave_direction"}),
        {"wave_height": "hs_m", "wave_period": "wave_period_s", "wave_direction": "wave_dir_deg"},
    )
    wind = om.hourly_frame(
        c.get(
            FORECAST_URL,
            common | {"hourly": "wind_speed_10m,wind_direction_10m", "wind_speed_unit": "kn"},
        ),
        {"wind_speed_10m": "wind_fc_kt", "wind_direction_10m": "wind_dir_deg"},
    )
    return waves.join(wind, on="valid_at", how="inner").sort("valid_at")


def assess(raw: pl.DataFrame, p: Port, m: PortModels, boat: BoatClass, now: datetime) -> list[Hour]:
    """Corrected, calibrated hours from `now` for the next 72 hours."""
    frame = raw.with_columns(
        onshore(pl.col("wave_dir_deg"), p.coast_bearing_deg).alias("onshore_wave"),
        (pl.col("hs_m") - pl.col("hs_m").shift(6)).fill_null(0).alias("hs_trend_6h"),
        (((pl.col("valid_at") - pl.lit(now)).dt.total_hours() // 24).clip(1, 2)).alias("lead_days"),
    )
    frame = _calendar(frame, p).filter(pl.col("valid_at") >= now).head(HOURS)
    frame = frame.drop_nulls(["hs_m", "wave_period_s", "wave_dir_deg", "wind_fc_kt"])
    if frame.height == 0:
        return []
    qw, qv = m.waves.predict(frame), m.wind.predict(frame)
    pw = m.wave_cal[boat.code](exceedance(qw, wave_limit(boat, p)))
    pv = m.wind_cal[boat.code](exceedance(qv, boat.wind_kt))
    tz = ZoneInfo(p.timezone)
    return [
        Hour(
            at=t.astimezone(tz).replace(tzinfo=None),
            p_wave=float(pw[i]),
            p_wind=float(pv[i]),
            hs_p50=float(qw[i, 1]),
            hs_p90=float(qw[i, 2]),
            wind_p50=float(qv[i, 1]),
            wind_dir_deg=float(frame["wind_dir_deg"][i]),
            wave_period_s=float(frame["wave_period_s"][i]),
        )
        for i, t in enumerate(frame["valid_at"])
    ]


def archive(raw: pl.DataFrame, p: Port, issued: datetime, folder: Path) -> Path:
    """Append-only: one parquet per port per run, never overwritten."""
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"{p.code}-{issued:%Y%m%dT%H%M}.parquet"
    if not path.exists():
        raw.with_columns(pl.lit(issued).alias("issued_at")).write_parquet(path)
    return path


def ports_by_code() -> dict[str, Port]:
    return {p.code: p for p in PORTS}


def snapshot(
    raw: pl.DataFrame, p: Port, m: PortModels, now: datetime, trained_at: str
) -> dict[str, object]:
    """Everything the web needs for one port, as plain JSON-ready data.

    When `raw` carries `hs_era5_m` and `wind_kt` (a replay of a past day),
    each hour also gets what actually happened.
    """
    observed = "hs_era5_m" in raw.columns and "wind_kt" in raw.columns
    truth = (
        {
            t.astimezone(ZoneInfo(p.timezone)).replace(tzinfo=None): (hs, wk)
            for t, hs, wk in raw.select("valid_at", "hs_era5_m", "wind_kt").iter_rows()
        }
        if observed
        else {}
    )
    boats: dict[str, object] = {}
    for boat in BOAT_CLASSES:
        hours = assess(raw, p, m, boat, now)
        window = safe_window(hours)
        boats[boat.code] = {
            "name": boat.name,
            "wave_limit_m": wave_limit(boat, p),
            "wind_limit_kt": boat.wind_kt,
            "window": None
            if window is None
            else {
                "depart_from": window.depart_from.isoformat(),
                "depart_until": window.depart_until.isoformat(),
                "return_before": window.return_before.isoformat(),
                "sentence": window.sentence(),
            },
            "windows": [
                {
                    "depart_from": w.depart_from.isoformat(),
                    "depart_until": w.depart_until.isoformat(),
                    "return_before": w.return_before.isoformat(),
                    "sentence": w.sentence(),
                }
                for w in daily_windows(hours)
            ],
            "hours": [
                {
                    "at": h.at.isoformat(),
                    "level": h.level.value,
                    "p_danger": round(h.p_danger, 3),
                    "p_wave": round(h.p_wave, 3),
                    "p_wind": round(h.p_wind, 3),
                    "hs_p50": round(h.hs_p50, 2),
                    "hs_p90": round(h.hs_p90, 2),
                    "wind_p50": round(h.wind_p50, 1),
                    "wind_dir_deg": round(h.wind_dir_deg),
                    "wave_period_s": round(h.wave_period_s, 1),
                    "reasons": reasons(h, boat, hours[i - 1] if i else None, wave_limit(boat, p)),
                }
                | (
                    {
                        "observed_hs": round(truth[h.at][0], 2),
                        "observed_wind": round(truth[h.at][1], 1),
                    }
                    if h.at in truth
                    else {}
                )
                for i, h in enumerate(hours)
            ],
        }
    return {
        "port": p.code,
        "name": p.name,
        "region": p.region,
        "timezone": p.timezone,
        "exposure": p.exposure,
        "issued_at": now.isoformat(),
        "trained_at": trained_at,
        "disclaimer": DISCLAIMER,
        "boats": boats,
    }
