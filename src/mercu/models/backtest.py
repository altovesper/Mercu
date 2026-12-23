"""Rolling backtest: train on the past, test each later quarter.

For every port, target (waves, wind) and test quarter the model only sees
hours before that quarter. The last fifth of those hours is held out to fit
the isotonic calibrator. Each result is compared with two baselines:
- raw: the global model taken at face value (P = 1 when it says above the
  threshold, else 0) and its value used as every quantile;
- climatology: the share of training hours above the threshold, per month.
"""

from __future__ import annotations

from collections.abc import Callable, Iterator
from dataclasses import dataclass
from datetime import UTC, datetime

import numpy as np
import polars as pl

from mercu.features import WAVE_FEATURES, WIND_FEATURES, wave_frame, wind_frame
from mercu.models.quantile import (
    Array,
    Calibrator,
    QuantileModel,
    brier,
    exceedance,
    pinball,
    reliability,
)
from mercu.ports import BOAT_CLASSES, Port, wave_limit


@dataclass(frozen=True)
class Target:
    name: str
    raw: str
    truth: str
    features: tuple[str, ...]
    limits: Callable[[Port], tuple[float, ...]]


WAVES = Target(
    "waves",
    "hs_m",
    "hs_era5_m",
    WAVE_FEATURES,
    lambda p: tuple(wave_limit(b, p) for b in BOAT_CLASSES),
)
WIND = Target(
    "wind", "wind_fc_kt", "wind_kt", WIND_FEATURES, lambda p: tuple(b.wind_kt for b in BOAT_CLASSES)
)

MIN_TRAIN_HOURS = 2000


def quarters(year: int) -> Iterator[tuple[datetime, datetime]]:
    for q in range(4):
        start = datetime(year, 3 * q + 1, 1, tzinfo=UTC)
        end = datetime(year + (q == 3), (3 * q + 3) % 12 + 1, 1, tzinfo=UTC)
        yield start, end


def climatology(train: pl.DataFrame, test: pl.DataFrame, truth: str, thr: float) -> Array:
    rate = train.group_by(pl.col("valid_at").dt.month().alias("m")).agg(
        (pl.col(truth) > thr).mean().alias("p")
    )
    joined = test.select(pl.col("valid_at").dt.month().alias("m")).join(rate, on="m", how="left")
    return joined["p"].fill_null(float(np.mean(train[truth].to_numpy() > thr))).to_numpy()


def evaluate(
    frame: pl.DataFrame,
    target: Target,
    thresholds: tuple[float, ...],
    start: datetime,
    end: datetime,
) -> tuple[list[dict[str, object]], list[tuple[Array, Array]]] | None:
    past = frame.filter(pl.col("valid_at") < start)
    test = frame.filter((pl.col("valid_at") >= start) & (pl.col("valid_at") < end))
    if past.height < MIN_TRAIN_HOURS or test.height == 0:
        return None
    cut = past["valid_at"].sort()[int(past.height * 0.8)]
    fit, hold = past.filter(pl.col("valid_at") < cut), past.filter(pl.col("valid_at") >= cut)

    model = QuantileModel(target.features, target.truth).fit(fit)
    q_hold, q_test = model.predict(hold), model.predict(test)
    truth = test[target.truth].to_numpy()
    raw = test[target.raw].to_numpy()
    raw_q = np.column_stack([raw, raw, raw])

    rows: list[dict[str, object]] = []
    pairs: list[tuple[Array, Array]] = []
    for thr in thresholds:
        happened = (truth > thr).astype(float)
        cal = Calibrator().fit(
            exceedance(q_hold, thr), (hold[target.truth].to_numpy() > thr).astype(float)
        )
        p = cal(exceedance(q_test, thr))
        pairs.append((p, happened))
        rows.append(
            {
                "target": target.name,
                "boat": BOAT_CLASSES[thresholds.index(thr)].code,
                "threshold": thr,
                "quarter": start.strftime("%Y-Q") + str((start.month - 1) // 3 + 1),
                "hours": test.height,
                "base_rate": float(happened.mean()),
                "brier_model": brier(p, happened),
                "brier_raw": brier((raw > thr).astype(float), happened),
                "brier_climatology": brier(climatology(past, test, target.truth, thr), happened),
                "pinball_model": pinball(q_test, truth),
                "pinball_raw": pinball(raw_q, truth),
            }
        )
    return rows, pairs


def run(raw_by_port: dict[Port, pl.DataFrame], year: int) -> tuple[pl.DataFrame, pl.DataFrame]:
    """Returns (scores per port/target/threshold/quarter, pooled reliability)."""
    rows: list[dict[str, object]] = []
    # Pooled per boat class, since the wave limit differs between coasts.
    pooled: dict[tuple[str, str], list[tuple[Array, Array]]] = {}
    for p, raw in raw_by_port.items():
        for target, frame in ((WAVES, wave_frame(raw, p)), (WIND, wind_frame(raw, p))):
            for start, end in quarters(year):
                limits = target.limits(p)
                result = evaluate(frame, target, limits, start, end)
                if result is None:
                    continue
                scored, pairs = result
                rows += [{"port": p.code, **r} for r in scored]
                for thr, pair in zip(limits, pairs, strict=True):
                    pooled.setdefault(
                        (target.name, BOAT_CLASSES[limits.index(thr)].code), []
                    ).append(pair)
    rel = [
        reliability(
            np.concatenate([a for a, _ in pairs]), np.concatenate([b for _, b in pairs])
        ).with_columns(pl.lit(name).alias("target"), pl.lit(boat).alias("boat"))
        for (name, boat), pairs in pooled.items()
    ]
    return pl.DataFrame(rows), pl.concat(rel) if rel else pl.DataFrame()


def headline(scores: pl.DataFrame) -> pl.DataFrame:
    """Mean scores per target and threshold, with the gain over each baseline."""
    return (
        scores.group_by("target", "boat")
        .agg(
            pl.col("hours").sum(),
            pl.col("base_rate").mean(),
            pl.col("brier_model").mean(),
            pl.col("brier_raw").mean(),
            pl.col("brier_climatology").mean(),
            pl.col("pinball_model").mean(),
            pl.col("pinball_raw").mean(),
        )
        .with_columns(
            (1 - pl.col("brier_model") / pl.col("brier_climatology")).alias("skill_vs_climatology"),
            (1 - pl.col("pinball_model") / pl.col("pinball_raw")).alias("pinball_gain_vs_raw"),
        )
        .sort("target", "boat")
    )
