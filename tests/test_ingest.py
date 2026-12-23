from datetime import date
from itertools import pairwise
from typing import Any

import httpx
import polars as pl
import pytest
import respx
from hypothesis import given
from hypothesis import strategies as st

from mercu.ingest import dataset
from mercu.ingest import openmeteo as om
from mercu.ports import port

PRIGI = port("prigi")


def hourly(times: list[str], **cols: list[Any]) -> dict[str, Any]:
    return {"hourly": {"time": times, **cols}}


def client() -> om.Client:
    return om.Client(httpx.Client(), pause_s=0)


def test_hourly_frame_parses_utc_and_floats() -> None:
    body = hourly(["2025-01-01T00:00", "2025-01-01T01:00"], wave_height=[1, None])
    f = om.hourly_frame(body, {"wave_height": "hs_m"})
    assert f["valid_at"].dtype == pl.Datetime("us", "UTC")
    assert f["hs_m"].to_list() == [1.0, None]


def test_hourly_frame_names_missing_columns() -> None:
    with pytest.raises(om.SourceError, match="wave_period"):
        om.hourly_frame(hourly(["2025-01-01T00:00"]), {"wave_period": "p"})


@respx.mock
def test_client_honours_retry_after_then_succeeds(monkeypatch: pytest.MonkeyPatch) -> None:
    slept: list[float] = []
    monkeypatch.setattr("mercu.ingest.openmeteo.time.sleep", slept.append)
    route = respx.get(om.MARINE_URL).mock(
        side_effect=[
            httpx.Response(429, headers={"Retry-After": "7"}),
            httpx.Response(200, json=hourly(["2025-01-01T00:00"], wave_height=[0.5])),
        ]
    )
    body = client().get(om.MARINE_URL, {})
    assert route.call_count == 2
    assert slept[0] == 7
    assert body["hourly"]["wave_height"] == [0.5]


@respx.mock
def test_client_reports_the_api_reason() -> None:
    respx.get(om.ARCHIVE_URL).mock(
        return_value=httpx.Response(
            400, json={"error": True, "reason": "Latitude must be in range"}
        )
    )
    with pytest.raises(om.SourceError, match="Latitude must be in range"):
        client().get(om.ARCHIVE_URL, {})


@given(st.dates(date(2000, 1, 1), date(2030, 1, 1)), st.integers(0, 2000))
def test_year_chunks_cover_the_span_without_gaps(start: date, days: int) -> None:
    end = date.fromordinal(start.toordinal() + days)
    chunks = list(dataset.year_chunks(start, end))
    assert chunks[0][0] == start and chunks[-1][1] == end
    for (_, b), (c, _) in pairwise(chunks):
        assert c.toordinal() == b.toordinal() + 1
    assert all(a.year == b.year for a, b in chunks)


def test_year_chunks_rejects_reversed_span() -> None:
    with pytest.raises(ValueError):
        list(dataset.year_chunks(date(2025, 1, 2), date(2025, 1, 1)))


def test_build_port_joins_sources_and_keeps_gaps() -> None:
    t = ["2024-12-31T23:00", "2025-01-01T00:00"]

    def waves(*_: object) -> pl.DataFrame:
        return om.hourly_frame(hourly(t, a=[1.0, 2.0]), {"a": "hs_m"})

    def wind(*_: object) -> pl.DataFrame:
        return om.hourly_frame(hourly(t[1:], b=[12.0]), {"b": "wind_kt"})

    out = dataset.build_port(
        client(), PRIGI, date(2025, 1, 1), date(2025, 1, 1), sources=(waves, wind)
    )
    assert out.columns[: len(dataset.COLUMNS)] == list(dataset.COLUMNS)
    assert out["hs_m"].to_list() == [1.0, 2.0]
    assert out["wind_kt"].to_list() == [None, 12.0]
    assert out["hs_era5_m"].null_count() == 2
    cov = dataset.coverage(out)
    assert cov["hs_m_pct"][0] == 100.0 and cov["wind_kt_pct"][0] == 50.0


@respx.mock
def test_client_retries_a_timeout(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("mercu.ingest.openmeteo.time.sleep", lambda _: None)
    route = respx.get(om.PREVIOUS_RUNS_URL).mock(
        side_effect=[httpx.ReadTimeout("slow"), httpx.Response(200, json={"ok": 1})]
    )
    assert client().get(om.PREVIOUS_RUNS_URL, {}) == {"ok": 1}
    assert route.call_count == 2
