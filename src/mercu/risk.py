"""From probabilities to levels, safe windows and readable reasons."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import StrEnum

from mercu.ports import BoatClass

SAFE_BELOW = 0.20
DANGER_ABOVE = 0.50
MIN_TRIP_HOURS = 4
DEPART_EARLIEST = 2  # local hour
DEPART_LATEST = 10
RETURN_LATEST = 17  # small boats are back by late afternoon

COMPASS = (
    "utara", "timur laut", "timur", "tenggara", "selatan", "barat daya", "barat", "barat laut"
)  # fmt: skip

DISCLAIMER = "Prakiraan bisa salah. Ikuti juga peringatan BMKG dan syahbandar."


class Level(StrEnum):
    SAFE = "aman"
    CAUTION = "waspada"
    DANGER = "bahaya"


def level(p_danger: float) -> Level:
    """aman below 20%, bahaya above 50%, waspada in between (both ends inclusive)."""
    if not 0 <= p_danger <= 1:
        raise ValueError(f"probability out of range: {p_danger}")
    if p_danger < SAFE_BELOW:
        return Level.SAFE
    if p_danger > DANGER_ABOVE:
        return Level.DANGER
    return Level.CAUTION


def combine(p_wave: float, p_wind: float) -> float:
    """P(waves or wind over the line), treating the two as independent."""
    return 1 - (1 - p_wave) * (1 - p_wind)


def compass(deg: float) -> str:
    return COMPASS[round((deg % 360) / 45) % 8]


def num(x: float, digits: int = 1) -> str:
    """Indonesian decimal comma: 1.25 -> '1,25'."""
    return f"{x:.{digits}f}".replace(".", ",")


def clock(t: datetime) -> str:
    return t.strftime("%H.%M")


@dataclass(frozen=True)
class Hour:
    at: datetime  # local time
    p_wave: float
    p_wind: float
    hs_p50: float
    hs_p90: float
    wind_p50: float
    wind_dir_deg: float
    wave_period_s: float
    official_warning: bool = False

    @property
    def p_danger(self) -> float:
        return combine(self.p_wave, self.p_wind)

    @property
    def level(self) -> Level:
        # An official BMKG warning always wins over the model.
        return Level.DANGER if self.official_warning else level(self.p_danger)


@dataclass(frozen=True)
class Window:
    depart_from: datetime
    depart_until: datetime
    return_before: datetime

    def sentence(self) -> str:
        if self.depart_until == self.depart_from:
            return (
                f"Aman berangkat pukul {clock(self.depart_from)}. "
                f"Pulang sebelum {clock(self.return_before)}."
            )
        return (
            f"Aman berangkat {clock(self.depart_from)} sampai {clock(self.depart_until)}. "
            f"Pulang sebelum {clock(self.return_before)}."
        )


def daily_windows(hours: list[Hour], min_trip: int = MIN_TRIP_HOURS) -> list[Window]:
    """At most one window per local day: the first run of safe hours that
    starts between 02.00 and 10.00, ends by 17.00 and is long enough for
    a trip. Departure must leave `min_trip` safe hours before the return.
    """
    by_day: dict[object, list[Hour]] = {}
    for h in hours:
        if DEPART_EARLIEST <= h.at.hour < RETURN_LATEST:
            by_day.setdefault(h.at.date(), []).append(h)
    out: list[Window] = []
    for day in by_day.values():
        i = 0
        while i < len(day):
            if day[i].level is not Level.SAFE:
                i += 1
                continue
            j = i + 1
            while (
                j < len(day)
                and day[j].level is Level.SAFE
                and day[j].at - day[j - 1].at == timedelta(hours=1)
            ):
                j += 1
            run = day[i:j]
            end = run[-1].at + timedelta(hours=1)
            first = run[0].at
            last = min(
                max(h.at for h in run if h.at.hour <= DEPART_LATEST)
                if first.hour <= DEPART_LATEST
                else first,
                end - timedelta(hours=min_trip),
            )
            if first.hour <= DEPART_LATEST and last >= first:
                out.append(Window(first, last, end))
                break
            i = j
    return out


def safe_window(hours: list[Hour], min_trip: int = MIN_TRIP_HOURS) -> Window | None:
    """The first trip window in the forecast, if any."""
    windows = daily_windows(hours, min_trip)
    return windows[0] if windows else None


def reasons(
    h: Hour, boat: BoatClass, earlier: Hour | None = None, wave_limit_m: float | None = None
) -> list[str]:
    """Plain sentences for why an hour is not safe, strongest driver first.

    `wave_limit_m` is the limit at this port, which on ocean-facing coasts is
    above the boat's plain BMKG line.
    """
    limit = boat.wave_hs_m if wave_limit_m is None else wave_limit_m
    if h.official_warning:
        return ["BMKG mengeluarkan peringatan dini gelombang tinggi untuk perairan ini."]
    out: list[tuple[float, str]] = []
    if h.p_wind >= SAFE_BELOW:
        rising = earlier is not None and h.wind_p50 > earlier.wind_p50 + 2
        verb = "naik ke" if rising else "sekitar"
        out.append(
            (
                h.p_wind,
                f"Angin {verb} {h.wind_p50:.0f} knot dari {compass(h.wind_dir_deg)}, "
                f"batas {boat.name.lower()} {boat.wind_kt:.0f} knot.",
            )
        )
    if h.p_wave >= SAFE_BELOW:
        out.append(
            (
                h.p_wave,
                f"Gelombang bisa mencapai {num(h.hs_p90)} m, "
                f"batas {boat.name.lower()} {num(limit, 2)} m.",
            )
        )
    if earlier is not None and h.wave_period_s < earlier.wave_period_s - 1.5 and out:
        out.append((0.0, "Periode gelombang memendek, laut makin rapat dan berombak."))
    return [s for _, s in sorted(out, key=lambda x: -x[0])]
