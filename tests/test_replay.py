from datetime import UTC, date, datetime
from pathlib import Path

import polars as pl

from mercu import replay
from mercu.ports import port
from tests.test_models import synthetic

PRIGI = port("prigi")


def test_day_start_is_local_midnight() -> None:
    assert replay.day_start(PRIGI, date(2025, 8, 5)) == datetime(2025, 8, 4, 17, tzinfo=UTC)
    assert replay.day_start(port("pasangkayu"), date(2025, 8, 5)) == datetime(
        2025, 8, 4, 16, tzinfo=UTC
    )


def test_replay_uses_only_the_past_and_carries_the_truth() -> None:
    raw = synthetic(24 * 400)
    snap = replay.replay(raw, PRIGI, date(2024, 1, 20), "uji")
    assert snap["replay"] == {"date": "2024-01-20", "label": "uji"}
    hours = snap["boats"]["jukung"]["hours"]  # type: ignore[index]
    assert len(hours) == 72
    assert {"observed_hs", "observed_wind"} <= set(hours[0])
    assert hours[0]["at"] == "2024-01-20T00:00:00"


def test_check_skips_the_first_half_year(tmp_path: Path) -> None:
    raw = synthetic(24 * 400).with_columns(pl.lit("prigi").alias("port"))
    rows = "date,time_local,port,boat,what,cause,source,url\n"
    rows += "2023-02-01,,prigi,perahu,a,gelombang tinggi,x,http://x\n"
    rows += "2023-12-20,,prigi,perahu,b,gelombang tinggi,x,http://x\n"
    path = tmp_path / "inc.csv"
    path.write_text(rows, encoding="utf-8")
    result = replay.check({"prigi": raw}, replay.read_incidents(path))
    assert result["date"].to_list() == ["2023-12-20"]
    assert result["level"][0] in {"aman", "waspada", "bahaya"}
