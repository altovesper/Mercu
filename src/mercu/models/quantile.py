"""Quantile correction models and calibrated exceedance probabilities.

Three LightGBM models give the 10th, 50th and 90th percentile of the truth
(ERA5 waves or wind) from the raw forecast and features. Those quantiles are
turned into P(value > threshold) with a piecewise-linear CDF, and isotonic
regression, fit on data the models did not train on, calibrates that
probability so 70% means about 70%.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, field

import lightgbm as lgb
import numpy as np
import numpy.typing as npt
import polars as pl
from sklearn.isotonic import IsotonicRegression

QUANTILES = (0.1, 0.5, 0.9)
Array = npt.NDArray[np.float64]

PARAMS = {
    "objective": "quantile",
    "learning_rate": 0.05,
    "num_leaves": 31,
    "min_data_in_leaf": 50,
    "feature_fraction": 0.9,
    "verbose": -1,
    "seed": 7,
    "deterministic": True,
}


def _matrix(frame: pl.DataFrame, features: Sequence[str]) -> Array:
    return frame.select(features).cast(pl.Float64).to_numpy()


@dataclass
class QuantileModel:
    features: tuple[str, ...]
    target: str
    rounds: int = 300
    boosters: dict[float, lgb.Booster] = field(default_factory=dict)

    def fit(self, frame: pl.DataFrame) -> QuantileModel:
        x, y = _matrix(frame, self.features), frame[self.target].to_numpy()
        for q in QUANTILES:
            data = lgb.Dataset(x, label=y, feature_name=list(self.features))
            self.boosters[q] = lgb.train(PARAMS | {"alpha": q}, data, self.rounds)
        return self

    def predict(self, frame: pl.DataFrame) -> Array:
        """Shape (n, 3): q10, q50, q90, sorted so they never cross."""
        x = _matrix(frame, self.features)
        cols = [np.asarray(self.boosters[q].predict(x), dtype=np.float64) for q in QUANTILES]
        out = np.sort(np.column_stack(cols), axis=1)
        return np.clip(out, 0.0, None)


def exceedance(quantiles: Array, threshold: float) -> Array:
    """P(value > threshold) from (q10, q50, q90) with linear tails.

    The CDF passes through (q10, 0.1), (q50, 0.5), (q90, 0.9) and reaches 0
    and 1 one and a half inter-quantile spans beyond the outer quantiles.
    """
    q10, q50, q90 = quantiles[:, 0], quantiles[:, 1], quantiles[:, 2]
    eps = 1e-6
    lo = q10 - 1.5 * np.maximum(q50 - q10, eps)
    hi = q90 + 1.5 * np.maximum(q90 - q50, eps)
    xs = np.column_stack([lo, q10, q50, q90, hi])
    ps = np.array([0.0, 0.1, 0.5, 0.9, 1.0])
    cdf = np.array([np.interp(threshold, xs[i] + np.arange(5) * eps, ps) for i in range(len(xs))])
    return np.asarray(1.0 - cdf, dtype=np.float64)


@dataclass
class Calibrator:
    """Isotonic map from raw to calibrated probability."""

    iso: IsotonicRegression = field(
        default_factory=lambda: IsotonicRegression(y_min=0, y_max=1, out_of_bounds="clip")
    )

    def fit(self, raw: Array, happened: Array) -> Calibrator:
        self.iso.fit(raw, happened)
        return self

    def __call__(self, raw: Array) -> Array:
        return np.asarray(self.iso.predict(raw), dtype=np.float64)


def pinball(quantiles: Array, truth: Array) -> float:
    """Mean pinball loss over the three quantiles; twice it approximates CRPS."""
    losses = []
    for i, q in enumerate(QUANTILES):
        d = truth - quantiles[:, i]
        losses.append(np.mean(np.maximum(q * d, (q - 1) * d)))
    return float(np.mean(losses))


def brier(p: Array, happened: Array) -> float:
    return float(np.mean((p - happened) ** 2))


def reliability(p: Array, happened: Array, bins: int = 10) -> pl.DataFrame:
    """Per probability bin: mean forecast, observed frequency and count."""
    idx = np.minimum((p * bins).astype(int), bins - 1)
    frame = pl.DataFrame({"bin": idx, "p": p, "y": happened})
    return (
        frame.group_by("bin")
        .agg(
            pl.col("p").mean().alias("forecast"),
            pl.col("y").mean().alias("observed"),
            pl.len().alias("n"),
        )
        .sort("bin")
    )
