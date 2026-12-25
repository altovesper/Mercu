"""Numbers for the method page, read from the backtest summaries.

Everything here comes from data/summary/*.csv, written by `mercu backtest`
and `mercu coverage`; the page never states a figure that is not in them.
"""

from __future__ import annotations

import csv
from collections import defaultdict
from pathlib import Path
from typing import Any

from mercu.ports import PORTS

ORDER = [p.code for p in PORTS]
NAMES = {p.code: p.name for p in PORTS}
OCEAN = {p.code for p in PORTS if p.exposure == "samudra"}


def _rows(path: Path) -> list[dict[str, str]]:
    if not path.exists():
        return []
    with path.open(encoding="utf-8") as f:
        return list(csv.DictReader(f))


def coverage(summary: Path) -> list[dict[str, Any]]:
    out = []
    for r in _rows(summary / "coverage.csv"):
        out.append(
            {
                "code": r["port"],
                "name": NAMES.get(r["port"], r["port"]),
                "hours": int(r["hours"]),
                "first": r["first"][:4],
                "last": r["last"][:4],
                "waves": float(r["hs_m_pct"]),
                "truth": float(r["hs_era5_m_pct"]),
                "wind": float(r["wind_kt_pct"]),
                "wind_fc": float(r["wind_fc_d1_kt_pct"]),
            }
        )
    return sorted(out, key=lambda x: ORDER.index(x["code"]) if x["code"] in ORDER else 99)


def quarters(summary: Path, boat: str = "jukung") -> list[dict[str, Any]]:
    """Per port: the wave-height error by quarter (model against the raw app
    number) and the year's skill against the monthly climatology."""
    by_port: dict[str, list[dict[str, str]]] = defaultdict(list)
    for r in _rows(summary / "backtest.csv"):
        if r["target"] == "waves" and r["boat"] == boat:
            by_port[r["port"]].append(r)
    out = []
    for code in ORDER:
        rows = sorted(by_port.get(code, []), key=lambda r: r["quarter"])
        if not rows:
            continue
        hours = sum(int(r["hours"]) for r in rows)

        def wsum(key: str, rows: list[dict[str, str]] = rows) -> float:
            return sum(float(r[key]) * int(r["hours"]) for r in rows)

        clim = wsum("brier_climatology")
        base = wsum("base_rate") / hours
        out.append(
            {
                "code": code,
                "name": NAMES[code],
                "ocean": code in OCEAN,
                "limit": float(rows[0]["threshold"]),
                "quarters": [
                    {
                        "q": r["quarter"][-2:],
                        "model": float(r["pinball_model"]),
                        "raw": float(r["pinball_raw"]),
                    }
                    for r in rows
                ],
                "model": wsum("pinball_model") / hours,
                "raw": wsum("pinball_raw") / hours,
                "base_rate": base,
                # Skill means little when the sea almost never crosses the limit.
                "skill": 1 - wsum("brier_model") / clim if base >= 0.005 and clim > 0 else None,
            }
        )
    return out


def incidents(summary: Path) -> list[dict[str, Any]]:
    out = []
    for r in _rows(summary / "incidents.csv"):
        out.append(
            {
                "date": r["date"],
                "port": r["port"],
                "name": NAMES.get(r["port"], r["port"]),
                "boat": r["boat"],
                "cause": r["cause"],
                "level": r["level"],
                "p": float(r["max_p_danger"]),
                "obs": float(r["era5_hs_max"]),
                "fc": float(r["forecast_hs_p90"]),
                "limit": float(r["wave_limit_m"]),
                "source": r["source"],
                "url": r["url"],
            }
        )
    return sorted(out, key=lambda x: x["date"])


def summary(data_dir: Path) -> dict[str, Any]:
    s = data_dir / "summary"
    inc = incidents(s)
    above = [i for i in inc if i["obs"] > i["limit"]]
    return {
        "coverage": coverage(s),
        "ports": quarters(s),
        "incidents": inc,
        "above": len(above),
        "above_flagged": sum(1 for i in above if i["level"] == "bahaya"),
        "below": len(inc) - len(above),
        "below_safe": sum(1 for i in inc if i["obs"] <= i["limit"] and i["level"] == "aman"),
    }


def by_port(data_dir: Path) -> dict[str, dict[str, Any]]:
    """Backtest accuracy and reported incidents per port, for the map."""
    s = data_dir / "summary"
    inc = incidents(s)
    out: dict[str, dict[str, Any]] = {}
    for p in quarters(s):
        mine = [i for i in inc if i["port"] == p["code"]]
        above = [i for i in mine if i["obs"] > i["limit"]]
        out[p["code"]] = {
            "name": p["name"],
            "limit": p["limit"],
            "cut": round((1 - p["model"] / p["raw"]) * 100) if p["raw"] else None,
            "skill": round(p["skill"] * 100) if p["skill"] is not None else None,
            "incidents": [
                {
                    "date": i["date"],
                    "level": i["level"],
                    "obs": i["obs"],
                    "limit": i["limit"],
                    "boat": i["boat"],
                    "source": i["source"],
                }
                for i in mine
            ],
            "above": len(above),
            "above_flagged": sum(1 for i in above if i["level"] == "bahaya"),
        }
    return out
