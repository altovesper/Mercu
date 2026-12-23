"""The six sample ports and the boat classes Mercu assesses."""

from __future__ import annotations

import math
from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class Port:
    code: str
    name: str
    region: str
    lat: float
    lon: float
    # The point the forecast is read at: open water a few km off the harbour
    # mouth, so the wave model is not reading a land-masked cell.
    forecast_lat: float
    forecast_lon: float
    # Direction the coast faces, degrees clockwise from north. Wind and waves
    # from this side come straight in; it feeds the onshore features later.
    coast_bearing_deg: int
    timezone: str
    # "samudra": open to the Indian Ocean, where 1.25 to 2.5 m long-period
    # swell is sailed every day; "tertutup": the Java Sea and Makassar Strait.
    exposure: str = "tertutup"


@dataclass(frozen=True, slots=True)
class BoatClass:
    code: str
    name: str
    max_gt: float
    wave_hs_m: float
    wind_kt: float
    source: str
    # One BMKG band up for coasts open to the ocean swell.
    wave_hs_ocean_m: float = 0.0


PORTS: tuple[Port, ...] = (
    Port(
        "pelabuhanratu",
        "PPN Pelabuhanratu",
        "Perairan selatan Jawa Barat",
        -6.987,
        106.543,
        -7.02,
        106.52,
        225,
        "Asia/Jakarta",
        "samudra",
    ),
    Port(
        "karangsong",
        "PPI Karangsong",
        "Laut Jawa bagian barat",
        -6.307,
        108.367,
        -6.27,
        108.38,
        0,
        "Asia/Jakarta",
    ),
    Port(
        "batang",
        "PPP Klidang Lor, Batang",
        "Laut Jawa bagian tengah",
        -6.902,
        109.737,
        -6.86,
        109.74,
        0,
        "Asia/Jakarta",
    ),
    Port(
        "sadeng",
        "PPP Sadeng",
        "Perairan selatan Yogyakarta",
        -8.188,
        110.800,
        -8.22,
        110.80,
        180,
        "Asia/Jakarta",
        "samudra",
    ),
    Port(
        "prigi",
        "PPN Prigi",
        "Perairan selatan Jawa Timur",
        -8.288,
        111.730,
        -8.32,
        111.73,
        180,
        "Asia/Jakarta",
        "samudra",
    ),
    Port(
        "pasangkayu",
        "Pelabuhan Pasangkayu",
        "Selat Makassar bagian tengah",
        -1.170,
        119.370,
        -1.17,
        119.33,
        270,
        "Asia/Makassar",
    ),
)

# BMKG's advisory thresholds for small fishing boats; the motor classes use
# BMKG's barge figures as the next step up until a better source is found.
# On ocean-facing coasts the wave limit moves one BMKG category up (sedang
# 1.25-2.5 m is the everyday swell there), otherwise every hour would be
# "bahaya" and the warning would mean nothing.
BOAT_CLASSES: tuple[BoatClass, ...] = (
    BoatClass("jukung", "Perahu jukung", 3, 1.25, 15, "Imbauan BMKG untuk perahu nelayan", 2.5),
    BoatClass("motor_5gt", "Perahu motor 5 GT", 5, 1.5, 16, "Imbauan BMKG untuk tongkang", 3.0),
    BoatClass(
        "motor_10gt", "Kapal motor 10 GT", 10, 2.0, 20, "Interpolasi tongkang dan feri BMKG", 3.5
    ),
)


def wave_limit(boat: BoatClass, p: Port) -> float:
    return boat.wave_hs_ocean_m if p.exposure == "samudra" else boat.wave_hs_m


def port(code: str) -> Port:
    for p in PORTS:
        if p.code == code:
            return p
    known = ", ".join(p.code for p in PORTS)
    raise KeyError(f"unknown port {code!r}; known ports: {known}")


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance in kilometres."""
    r = 6371.0088
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(a)))
