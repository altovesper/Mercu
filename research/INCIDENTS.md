# Incident check

What would Mercu have said, for a jukung, on days fishing boats were lost or capsized near the six ports? The 23 incidents come from news reports from 2023 to 2025 (`research/incidents_source.csv`, collected on 23 Dec 2026, with the outlet and link for each and no victim names). Two incidents fall in the first six months of data and are skipped, which leaves 21.

Run with `uv run mercu incidents`. For each incident month, the models are trained only on hours before that month, so the check uses no hindsight. Before 2024-01-19 there is no wind forecast archive, so those rows use ERA5 wind as the forecast. The output is in `data/summary/incidents.csv`.

## Result

| | Count |
|---|---:|
| Mercu said bahaya | 4 |
| Mercu said waspada | 1 |
| Mercu said aman all day | 16 |

| Date | Port | Mercu | Hours not aman | Forecast Hs p90 (m) | ERA5 max Hs (m) | Limit (m) | Day's Hs vs same month |
|---|---|---|---:|---:|---:|---:|---:|
| 2023-09-06 | Prigi | bahaya | 12 | 2.74 | 2.76 | 2.5 | 93rd pct |
| 2024-07-27 | Sadeng | waspada | 1 | 2.43 | 2.24 | 2.5 | 51st |
| 2024-08-01 | Pelabuhanratu | bahaya | 24 | 3.34 | 2.70 | 2.5 | 85th |
| 2025-07-29 | Sadeng | bahaya | 24 | 3.08 | 3.10 | 2.5 | 96th |
| 2025-08-05 | Pelabuhanratu | bahaya | 24 | 3.02 | 3.28 | 2.5 | 96th |
| 2023-08-07 | Prigi | aman | 0 | 2.22 | 2.20 | 2.5 | 48th |
| 2023-11-12 | Pelabuhanratu | aman | 0 | 2.08 | 2.00 | 2.5 | 91st |
| 2024-12-06 | Batang | aman | 0 | 1.02 | 0.76 | 1.25 | 88th |
| 2024-12-15 | Karangsong | aman | 0 | 0.68 | 0.68 | 1.25 | 81st |
| 2025-12-15 | Karangsong | aman | 0 | 0.81 | 0.62 | 1.25 | 74th |

The other 11 aman rows are in the CSV.

## What it means

1. **Mercu catches the big swell days.** All four days where ERA5 shows waves over 2.5 m on the south coast were marked bahaya for most of the day, with no hindsight.
2. **Most incidents happened below the line Mercu uses.** In 16 of 21 cases the 30 km ERA5 cell never crossed the boat's limit. The likely causes are breaking waves near reefs and river mouths, short squalls, boat faults (several reports mention a leak or a lost rudder first), and night work. A regional model cannot see these.
3. **Incident days are still rougher than usual.** Compared with all days in the same month at the same port, the median incident day sits at the 74th percentile for wave height. 10 of 21 incidents are above the 75th percentile for waves, and 12 of 21 for waves or wind. The absolute line is too blunt. A "rougher than usual for this month" signal would have flagged half of them.
4. **The calm-coast incidents are the hard ones.** In the Java Sea and Makassar Strait, ERA5 stayed under 1.0 m on every incident day, so a threshold on modelled waves alone will not warn there.

## What changes in Mercu

- BMKG's own warnings stay on top of the model, always.
- The app says plainly that "aman" means the regional sea state is under the boat's limit, not that the trip is safe.
- Next step, not built yet: a relative signal per port and month ("rougher than 80% of December days"), shown as an extra reason even when the level stays aman.
