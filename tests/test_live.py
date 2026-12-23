from datetime import UTC, datetime, timedelta
from pathlib import Path

import numpy as np
import polars as pl

from mercu import live
from mercu.ports import BOAT_CLASSES, port
from tests.test_models import synthetic

PRIGI = port("prigi")


def forecast_frame(now: datetime, hours: int = 80) -> pl.DataFrame:
    rng = np.random.default_rng(5)
    return pl.DataFrame(
        {
            "valid_at": [now - timedelta(hours=6) + timedelta(hours=i) for i in range(hours)],
            "hs_m": 1.4 + 0.6 * np.sin(np.arange(hours) / 10) ** 2,
            "wave_period_s": 10 + rng.random(hours),
            "wave_dir_deg": rng.uniform(170, 200, hours),
            "wind_fc_kt": 6 + 8 * rng.random(hours),
            "wind_dir_deg": rng.uniform(90, 140, hours),
        }
    ).with_columns(pl.col("valid_at").dt.cast_time_unit("us"))


def test_train_save_load_and_snapshot(tmp_path: Path) -> None:
    models = live.train_port(synthetic(24 * 500), PRIGI)
    live.save({"prigi": models}, tmp_path)
    loaded, trained_at = live.load(tmp_path)
    now = datetime(2026, 12, 23, 0, tzinfo=UTC)
    raw = forecast_frame(now)

    # The reloaded models give the same probabilities as the fitted ones.
    boat = BOAT_CLASSES[0]
    a = live.assess(raw, PRIGI, models, boat, now)
    b = live.assess(raw, PRIGI, loaded["prigi"], boat, now)
    assert len(a) == 72
    assert np.allclose([h.p_wave for h in a], [h.p_wave for h in b], atol=1e-6)

    snap = live.snapshot(raw, PRIGI, loaded["prigi"], now, trained_at)
    assert snap["port"] == "prigi"
    boats = snap["boats"]
    assert isinstance(boats, dict) and set(boats) == {b.code for b in BOAT_CLASSES}
    first = boats["jukung"]["hours"][0]
    assert first["level"] in {"aman", "waspada", "bahaya"}
    assert first["at"].startswith("2026-12-23T07:00")  # WIB


def test_archive_never_overwrites(tmp_path: Path) -> None:
    now = datetime(2026, 12, 23, 0, tzinfo=UTC)
    raw = forecast_frame(now, 10)
    path = live.archive(raw, PRIGI, now, tmp_path)
    stamp = path.stat().st_mtime_ns
    assert live.archive(raw.head(2), PRIGI, now, tmp_path) == path
    assert path.stat().st_mtime_ns == stamp
    assert pl.read_parquet(path).height == 10
