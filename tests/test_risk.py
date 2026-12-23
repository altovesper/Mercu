from datetime import datetime, timedelta

import pytest
from hypothesis import given
from hypothesis import strategies as st

from mercu.ports import BOAT_CLASSES
from mercu.risk import (
    Hour,
    Level,
    clock,
    combine,
    compass,
    daily_windows,
    level,
    num,
    reasons,
    safe_window,
)

JUKUNG = BOAT_CLASSES[0]
T0 = datetime(2025, 7, 1, 0, 0)

prob = st.floats(0, 1, allow_nan=False)


@pytest.mark.parametrize(
    ("p", "expected"),
    [
        (0.0, Level.SAFE),
        (0.1999, Level.SAFE),
        (0.20, Level.CAUTION),
        (0.35, Level.CAUTION),
        (0.50, Level.CAUTION),
        (0.5001, Level.DANGER),
        (1.0, Level.DANGER),
    ],
)
def test_level_boundaries(p: float, expected: Level) -> None:
    assert level(p) is expected


@pytest.mark.parametrize("p", [-0.01, 1.01])
def test_level_rejects_out_of_range(p: float) -> None:
    with pytest.raises(ValueError):
        level(p)


@given(prob, prob)
def test_combine_is_at_least_each_part(a: float, b: float) -> None:
    c = combine(a, b)
    assert max(a, b) - 1e-12 <= c <= 1 + 1e-12


def test_compass_and_formatting() -> None:
    assert compass(0) == "utara"
    assert compass(225) == "barat daya"
    assert compass(359) == "utara"
    assert num(1.25, 2) == "1,25"
    assert clock(datetime(2025, 1, 1, 4, 5)) == "04.05"


def hour(i: int, p_wave: float = 0.05, p_wind: float = 0.05, **kw: object) -> Hour:
    base: dict[str, object] = {
        "at": T0 + timedelta(hours=i),
        "p_wave": p_wave,
        "p_wind": p_wind,
        "hs_p50": 0.8,
        "hs_p90": 1.1,
        "wind_p50": 8,
        "wind_dir_deg": 180,
        "wave_period_s": 10,
    }
    base.update(kw)
    return Hour(**base)  # type: ignore[arg-type]


def test_official_warning_overrides_the_model() -> None:
    h = hour(5, official_warning=True)
    assert h.level is Level.DANGER
    assert "BMKG" in reasons(h, JUKUNG)[0]


def test_safe_window_from_pre_dawn_until_the_wind_rises() -> None:
    hours = [hour(i) for i in range(13)] + [hour(i, p_wind=0.7) for i in range(13, 20)]
    w = safe_window(hours)
    assert w is not None
    assert (w.depart_from.hour, w.depart_until.hour, w.return_before.hour) == (2, 9, 13)
    assert w.sentence() == "Aman berangkat 02.00 sampai 09.00. Pulang sebelum 13.00."


def test_no_window_when_the_safe_run_is_too_short() -> None:
    hours = [hour(i, p_wave=0.6) for i in range(4)]
    hours += [hour(i) for i in range(4, 7)]
    hours += [hour(i, p_wave=0.6) for i in range(7, 24)]
    assert safe_window(hours) is None


def test_no_window_when_safe_only_in_the_afternoon() -> None:
    hours = [hour(i, p_wave=0.6) for i in range(12)] + [hour(i) for i in range(12, 24)]
    assert safe_window(hours) is None


def test_reasons_put_the_strongest_driver_first() -> None:
    earlier = hour(12, wind_p50=10, wave_period_s=10)
    h = hour(13, p_wave=0.3, p_wind=0.8, wind_p50=18, wind_dir_deg=225, wave_period_s=7)
    text = reasons(h, JUKUNG, earlier)
    assert text[0] == "Angin naik ke 18 knot dari barat daya, batas perahu jukung 15 knot."
    assert text[1].startswith("Gelombang bisa mencapai 1,1 m")
    assert "memendek" in text[2]


def test_safe_hour_has_no_reasons() -> None:
    assert reasons(hour(3), JUKUNG) == []


def test_one_window_per_day_and_never_past_17() -> None:
    hours = [hour(i) for i in range(72)]  # three calm days
    ws = daily_windows(hours)
    assert len(ws) == 3
    assert all(w.depart_from.hour == 2 and w.return_before.hour == 17 for w in ws)
    assert all(w.depart_until.hour == 10 for w in ws)
    assert len({w.depart_from.date() for w in ws}) == 3


def test_window_starting_mid_morning_when_the_forecast_begins_late() -> None:
    hours = [hour(i) for i in range(9, 30)]
    w = safe_window(hours)
    assert w is not None
    assert (w.depart_from.hour, w.depart_until.hour, w.return_before.hour) == (9, 10, 17)


def test_single_departure_hour_reads_naturally() -> None:
    w = safe_window([hour(i) for i in range(10, 17)])
    assert w is not None
    assert w.sentence() == "Aman berangkat pukul 10.00. Pulang sebelum 17.00."


def test_reasons_name_the_ports_wave_limit() -> None:
    h = hour(13, p_wave=0.6, hs_p90=2.8)
    assert reasons(h, JUKUNG, None, 2.5)[0].endswith("batas perahu jukung 2,50 m.")
