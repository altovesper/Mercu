import itertools
from datetime import UTC, datetime, timedelta

import numpy as np
import polars as pl
from hypothesis import given
from hypothesis import strategies as st

from mercu.features import WAVE_FEATURES, wave_frame, wind_frame
from mercu.models import backtest
from mercu.models.quantile import Calibrator, QuantileModel, brier, exceedance, pinball
from mercu.ports import port

PRIGI = port("prigi")


def synthetic(hours: int, seed: int = 1) -> pl.DataFrame:
    """A raw frame where ERA5 waves are the model waves scaled by 1.3 plus noise."""
    rng = np.random.default_rng(seed)
    t0 = datetime(2023, 1, 1, tzinfo=UTC)
    hs = 1.2 + 0.7 * np.sin(np.arange(hours) / 200) ** 2 + rng.gamma(2, 0.1, hours)
    wind = 8 + 6 * rng.random(hours)
    return pl.DataFrame(
        {
            "valid_at": [t0 + timedelta(hours=i) for i in range(hours)],
            "hs_m": hs,
            "wave_period_s": 9 + rng.random(hours),
            "wave_dir_deg": rng.uniform(150, 210, hours),
            "hs_era5_m": 1.3 * hs + rng.normal(0, 0.08, hours),
            "wind_kt": wind,
            "wind_dir_deg": rng.uniform(0, 360, hours),
            "wind_fc_d1_kt": wind + rng.normal(0, 1, hours),
            "wind_fc_d2_kt": wind + rng.normal(0, 2, hours),
            "port": ["prigi"] * hours,
        }
    ).with_columns(pl.col("valid_at").dt.cast_time_unit("us"))


def test_wave_frame_builds_features_without_nulls() -> None:
    f = wave_frame(synthetic(100), PRIGI)
    assert f.height == 94  # the first six hours have no 6-hour trend yet
    assert f.select(WAVE_FEATURES).null_count().sum_horizontal().item() == 0
    assert f["onshore_wave"].to_numpy().min() > 0.8  # waves from the south hit a south coast


def test_wind_frame_stacks_both_leads() -> None:
    f = wind_frame(synthetic(50), PRIGI)
    assert f.height == 100
    assert sorted(f["lead_days"].unique().to_list()) == [1, 2]


def test_quantile_model_learns_the_scaling() -> None:
    frame = wave_frame(synthetic(4000), PRIGI)
    train, test = frame[:3000], frame[3000:]
    model = QuantileModel(WAVE_FEATURES, "hs_era5_m", rounds=150).fit(train)
    q = model.predict(test)
    truth = test["hs_era5_m"].to_numpy()
    raw = test["hs_m"].to_numpy()
    assert (q[:, 0] <= q[:, 1]).all() and (q[:, 1] <= q[:, 2]).all()
    assert pinball(q, truth) < pinball(np.column_stack([raw, raw, raw]), truth) / 2
    inside = ((truth >= q[:, 0]) & (truth <= q[:, 2])).mean()
    assert 0.65 < inside < 0.95


quantile_triples = st.lists(st.floats(0, 5, allow_nan=False), min_size=3, max_size=3).map(sorted)


@given(quantile_triples, st.floats(0, 6, allow_nan=False), st.floats(0, 6, allow_nan=False))
def test_exceedance_is_a_probability_and_falls_with_threshold(
    q: list[float], a: float, b: float
) -> None:
    arr = np.array([q])
    lo, hi = sorted((a, b))
    p_lo, p_hi = exceedance(arr, lo)[0], exceedance(arr, hi)[0]
    assert 0 <= p_hi <= p_lo <= 1


def test_exceedance_hits_the_quantile_levels() -> None:
    arr = np.array([[1.0, 1.5, 2.0]])
    assert abs(exceedance(arr, 1.5)[0] - 0.5) < 1e-3
    assert abs(exceedance(arr, 2.0)[0] - 0.1) < 1e-3


def test_calibrator_fixes_an_overconfident_forecast() -> None:
    rng = np.random.default_rng(3)
    true_p = rng.random(5000)
    happened = (rng.random(5000) < true_p).astype(float)
    raw = np.clip(true_p * 1.6 - 0.3, 0, 1)  # overconfident at both ends
    cal = Calibrator().fit(raw[:2500], happened[:2500])
    assert brier(cal(raw[2500:]), happened[2500:]) < brier(raw[2500:], happened[2500:])


def test_backtest_beats_raw_and_climatology_on_synthetic_data() -> None:
    raw = synthetic(24 * 365 * 2 + 24 * 120)
    scores, rel = backtest.run({PRIGI: raw}, 2025)
    waves = scores.filter(pl.col("target") == "waves")
    assert waves.height > 0
    assert (waves["pinball_model"] < waves["pinball_raw"]).all()
    assert waves["brier_model"].to_numpy().mean() <= waves["brier_climatology"].to_numpy().mean()
    assert set(rel.columns) >= {"forecast", "observed", "n", "target", "boat"}


def test_quarters_cover_the_year() -> None:
    qs = list(backtest.quarters(2025))
    assert qs[0][0] == datetime(2025, 1, 1, tzinfo=UTC)
    assert qs[-1][1] == datetime(2026, 1, 1, tzinfo=UTC)
    assert all(a[1] == b[0] for a, b in itertools.pairwise(qs))
