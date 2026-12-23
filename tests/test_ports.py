from itertools import pairwise

from hypothesis import given
from hypothesis import strategies as st

from mercu.ports import BOAT_CLASSES, PORTS, haversine_km, port

lat = st.floats(-89, 89)
lon = st.floats(-180, 180)


def test_codes_are_unique_and_resolvable() -> None:
    codes = [p.code for p in PORTS]
    assert len(codes) == len(set(codes)) == 6
    assert all(port(c).code == c for c in codes)


def test_unknown_port_names_the_known_ones() -> None:
    try:
        port("atlantis")
    except KeyError as e:
        assert "pelabuhanratu" in str(e)
    else:
        raise AssertionError("expected KeyError")


def test_forecast_point_is_offshore_but_close() -> None:
    for p in PORTS:
        d = haversine_km(p.lat, p.lon, p.forecast_lat, p.forecast_lon)
        assert 2 <= d <= 6, f"{p.code} forecast point is {d:.1f} km from the port"


def test_thresholds_rise_with_boat_size() -> None:
    by_size = sorted(BOAT_CLASSES, key=lambda b: b.max_gt)
    for small, big in pairwise(by_size):
        assert small.wave_hs_m < big.wave_hs_m
        assert small.wind_kt < big.wind_kt
    assert by_size[0].wave_hs_m == 1.25 and by_size[0].wind_kt == 15


@given(lat, lon, lat, lon)
def test_haversine_is_symmetric_and_bounded(a: float, b: float, c: float, d: float) -> None:
    x, y = haversine_km(a, b, c, d), haversine_km(c, d, a, b)
    assert abs(x - y) < 1e-6
    assert 0 <= x <= 20016


@given(lat, lon)
def test_haversine_zero_for_same_point(a: float, b: float) -> None:
    assert haversine_km(a, b, a, b) == 0
