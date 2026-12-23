# Data

Mercu learns from three years (2023-01-01 to 2025-12-31) of hourly data for six fishing ports. Everything comes from Open-Meteo. No key is needed. The data is CC BY 4.0, so credit "Weather data by Open-Meteo.com". The raw tables are rebuilt with `uv run mercu ingest`, about 6 minutes per port, and are not committed. Only the summary in `data/summary/coverage.csv` is committed.

## Sources

| Column | API | Model | Role |
|---|---|---|---|
| `hs_m`, `wave_period_s`, `wave_dir_deg` | Marine | best match (ECMWF WAM / GFS Wave) | what a fisher sees in a forecast app |
| `hs_era5_m` | Marine, `models=era5_ocean` | ERA5 reanalysis, 0.5° | wave truth |
| `wind_kt`, `wind_dir_deg` | Archive | ERA5 | wind truth |
| `wind_fc_d1_kt`, `wind_fc_d2_kt` | Previous Runs | the forecast issued 1 and 2 days before | wind forecast with a real lead time |

ERA5 is a reanalysis, not a buoy. Indonesia has no open buoy record for these waters, so ERA5 is the best truth available. It smooths sharp local peaks, and every score below has to be read that way.

## Points

Each port has an offshore point where boats actually fish. The marine grid moves each point to its nearest sea cell:

| Port | Coast | Requested | Snapped | Note |
|---|---|---|---|---|
| Pelabuhanratu | Indian Ocean | -7.02, 106.52 | -7.042, 106.542 | |
| Karangsong | Java Sea | -6.27, 108.38 | -6.208, 108.458 | about 8 km further out |
| Batang | Java Sea | -6.86, 109.74 | -6.708, 109.708 | about 17 km out |
| Sadeng | Indian Ocean | -8.22, 110.80 | -8.208, 110.792 | |
| Prigi | Indian Ocean | -8.32, 111.73 | -8.292, 111.708 | |
| Pasangkayu | Makassar Strait | -1.17, 119.33 | -1.208, 119.292 | WITA |

## Coverage

All six ports have 26,304 hours each. Wave, period, direction, ERA5 waves and ERA5 wind are 99.9 to 100% complete. The wind forecasts start on 2024-01-19 and cover 65% of the span, so the wind model trains on two years only.

## What the data says

Model waves against ERA5 waves, over all hours:

| Port | Bias (m) | MAE (m) | Mean ERA5 Hs (m) | 95th pct (m) | Hours over 1.25 m | Hours over 2.5 m | Hours over 15 kn |
|---|---:|---:|---:|---:|---:|---:|---:|
| Pelabuhanratu | -0.95 | 0.95 | 1.80 | 2.58 | 93.7% | 6.6% | 0.0% |
| Prigi | -0.43 | 0.43 | 1.78 | 2.56 | 92.9% | 5.9% | 0.2% |
| Sadeng | -0.02 | 0.11 | 1.81 | 2.60 | 93.7% | 7.1% | 0.4% |
| Karangsong | -0.01 | 0.08 | 0.40 | 0.78 | 0.3% | 0.0% | 0.1% |
| Batang | 0.07 | 0.10 | 0.27 | 0.66 | 0.1% | 0.0% | 0.0% |
| Pasangkayu | -0.08 | 0.09 | 0.33 | 0.64 | 0.2% | 0.0% | 0.0% |

Three things follow:

1. **The forecast app reads low near Pelabuhanratu and Prigi.** The best-match model is almost a metre under ERA5 at Pelabuhanratu. Its grid treats the bay as sheltered, while ERA5 sees the open ocean swell. Correcting that bias is the first job of the model.
2. **One threshold cannot fit both coasts.** On the south coast, waves are over the 1.25 m BMKG line 93% of the time, and boats go out anyway, because that is long, regular ocean swell. Mercu therefore moves the wave limit one BMKG category up for ocean-facing ports (see `wave_limit` in `ports.py`). The Java Sea and Makassar Strait keep the plain BMKG line.
3. **Wind over 15 kn is rare in ERA5 at these points**, under 0.5% of hours. ERA5 averages over 30 km cells and misses squalls, so the wind side of Mercu leans on BMKG's own warnings, which always override the model.

## Known limit: no wave forecast archive

Open-Meteo keeps past runs for wind, but the marine `previous_day` fields are empty. There is no record of what the wave forecast said one or two days ahead, so the wave model is trained on the analysis hour (lead 0) and its skill at longer leads cannot be measured from history. Every live run Mercu fetches is stored, append-only, under `data/archive/`. After a few months that archive gives a real lead-time score.
