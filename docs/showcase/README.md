# Showcase

Screenshots of the Mercu web app, taken with Playwright (headless Chromium, fresh profile) against `uv run mercu web --port 8781`. Web shots are 1440 × 900, mobile shots are 390 × 844 at 2x. Live screens use the forecast issued 23 Dec 2026; replay screens use the Pelabuhanratu 4–6 Aug 2025 case.

| Screen | Web | Mobile |
|---|---|---|
| Landing hero at 1920 × 1080, lighthouse and harbour with live forecast data | `landing-hero-live.png` | |
| Landing, hero replay with the lighthouse scene and tide strip | `web-landing.png` | `mobile-landing.png` |
| App, live forecast with decision card | `web-app.png` | `mobile-app.png` |
| App, incident replay | `web-app-replay.png` | `mobile-app-replay.png` |
| App, strip scrubbed to 5 Aug 18.00 | `web-app-scrub.png` | `mobile-app-scrub.png` |
| App, hour detail sheet with ERA5 truth | `web-app-sheet.png` | `mobile-app-sheet.png` |
| Group summary (table, map, text for the group) | `web-kelompok.png`, `web1024-kelompok.png` | `mobile-kelompok.png` |
| Departure form | `web-pulang-form.png` | `mobile-pulang-form.png` |
| Family link, sample trip at 13.30 (late while the sea is unsafe) | `web-pulang.png` | `mobile-pulang.png` |
| Guide | `web-panduan.png` | `mobile-panduan.png` |

The interface follows the night-sea band and sea-foam ground described in `docs/brand/MOTIF.md`. Coastlines, depths and light characteristics are drawn for the demo and are not for navigation.

People, boats and trips in the demo are sample data. Weather data: Open-Meteo.com (CC BY 4.0), ERA5 reanalysis via Open-Meteo.
