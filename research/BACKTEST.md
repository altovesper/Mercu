# Backtest 2025

`uv run mercu backtest --year 2025` runs one test per port, target (waves, wind) and quarter of 2025. Each model only sees the hours before its quarter, and the last fifth of those is held out to fit the isotonic calibrator. Truth is ERA5 (see `docs/DATA.md`). Raw outputs are in `data/summary/backtest.csv` and `data/summary/reliability.csv`.

Two baselines:
- **Raw**: the forecast app's number taken at face value, so P = 1 above the limit and 0 below.
- **Climatology**: the share of past hours above the limit in the same month.

Scores:
- **Pinball loss** is the average quantile error (about half the CRPS). Lower is better.
- **Brier score** is the mean squared error of the probability. Lower is better.

## Headline (jukung, the smallest boat)

| | Model | Raw | Climatology |
|---|---:|---:|---:|
| Wave quantile error (pinball, m) | **0.031** | 0.140 | – |
| Brier, waves over the limit | **0.0149** | 0.0292 | 0.0320 |
| Brier, wind over 15 kn | **0.00059** | 0.01237 | 0.00063 |

Against raw, the wave quantile error falls by 78% and the Brier score for waves by half. Against climatology, the wave Brier score falls by 53%.

## Per port, waves, jukung

| Port | Hours over limit | Pinball model | Pinball raw | Brier model | Brier raw | Brier climatology |
|---|---:|---:|---:|---:|---:|---:|
| Pelabuhanratu | 6.4% | **0.060** | 0.448 | **0.0351** | 0.0644 | 0.0547 |
| Prigi | 6.5% | **0.037** | 0.197 | **0.0243** | 0.0643 | 0.0583 |
| Sadeng | 7.9% | **0.037** | 0.051 | **0.0192** | 0.0283 | 0.0685 |
| Karangsong | 0.6% | **0.018** | 0.041 | 0.0056 | **0.0047** | 0.0055 |
| Batang | 0.2% | **0.013** | 0.049 | **0.0017** | 0.0102 | 0.0017 |
| Pasangkayu | 0.3% | **0.022** | 0.053 | 0.0035 | 0.0034 | **0.0034** |

## Reading it honestly

- **The south coast is where Mercu earns its keep.** At Pelabuhanratu the raw app is off by nearly a metre, and the corrected quantiles cut that error by 87%.
- **On calm coasts the probabilities are not better than the base rate.** In Karangsong, Batang and Pasangkayu, waves over the limit happen in under 1% of hours, a few dozen hours a year. The model ties climatology there. The honest message is "almost always aman, watch BMKG warnings", and that is what the app shows.
- **Wind is the same story, even more so.** ERA5 almost never has wind over 15 kn at these points, so the wind Brier gain over raw (95%) mostly comes from raw being noisy around the line. The quantile error still falls 39%.
- **Reliability.** For waves (jukung, all ports pooled), the bins from 20% to 90% land within 12 points of what happened, except the 50–60% bin, which has only 48 hours. The top bin over-forecasts a little (98% forecast, 88% observed).
- **What this does not show.** Lead-time skill for waves: there is no archive of past wave forecasts (see `docs/DATA.md`). Real squalls: ERA5 is a 30 km average and smooths them away. Both are why BMKG warnings override the model in the app.
