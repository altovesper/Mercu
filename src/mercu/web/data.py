"""Read forecast snapshots for the web and shape them for the pages.

Snapshots are the JSON files written by `mercu forecast` (data/live) and
`mercu replay` (data/demo). Nothing here trains or fetches; the web only
reads what the pipeline produced.
"""

from __future__ import annotations

import csv
import json
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any

from mercu.ports import BOAT_CLASSES, PORTS, Port
from mercu.risk import DEPART_EARLIEST, DEPART_LATEST, RETURN_LATEST
from mercu.web.chart import LIGHTS, coord, port_of

Snapshot = dict[str, Any]

DAYS = ("Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min")
DAYS_LONG = ("Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu")
MONTHS = ("Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des")
TZ_ABBR = {"Asia/Jakarta": "WIB", "Asia/Makassar": "WITA", "Asia/Jayapura": "WIT"}
DASH = "\u2013"  # en dash for ranges: 02.00-10.00 in print
LEVEL_RANK = {"aman": 0, "waspada": 1, "bahaya": 2}
LEVEL_WORD = {"aman": "Aman", "waspada": "Waspada", "bahaya": "Bahaya"}
BOAT_CODES = tuple(b.code for b in BOAT_CLASSES)
PORT_CODES = tuple(p.code for p in PORTS)
SHORT_NAMES = {
    "pelabuhanratu": "Pelabuhanratu",
    "karangsong": "Karangsong",
    "batang": "Batang",
    "sadeng": "Sadeng",
    "prigi": "Prigi",
    "pasangkayu": "Pasangkayu",
}


@dataclass(frozen=True)
class Incident:
    """A reported accident a replay was built around (research/INCIDENTS.md)."""

    day: date
    at: datetime | None  # local time, when the report gives one
    summary: str
    source: str


# The four replays in data/demo and the news report behind each. Victim
# names are never stored; the full list with links is research/incidents_source.csv.
INCIDENTS: dict[str, Incident] = {
    "pelabuhanratu-2025-08-04": Incident(
        date(2025, 8, 5),
        datetime(2025, 8, 5, 22),
        "Dua perahu motor dari Palabuhanratu terbalik dihantam gelombang di perairan Tegalbuleud.",
        "Kompas.com",
    ),
    "sadeng-2025-07-28": Incident(
        date(2025, 7, 29),
        None,
        "Perahu motor terbalik dihantam ombak saat mengisi bahan bakar di barat Pelabuhan Sadeng.",
        "Harian Merapi",
    ),
    "prigi-2023-09-05": Incident(
        date(2023, 9, 6),
        datetime(2023, 9, 6, 20),
        "Kapal purse seine dari PPN Prigi pecah dihantam ombak dalam kabut di perairan Gayasan, "
        "Blitar; perahu pendamping terbalik.",
        "ANTARA Jatim",
    ),
    "karangsong-2025-12-14": Incident(
        date(2025, 12, 15),
        datetime(2025, 12, 15, 2),
        "Kapal 14 GT dari Eretan tersapu gelombang di Laut Jawa, perairan Indramayu.",
        "Republika",
    ),
}
DEFAULT_DEMO = "pelabuhanratu-2025-08-04"


# ---------------------------------------------------------------- formatting


def num(x: float, digits: int = 1) -> str:
    """Indonesian decimals and thousands: 1234.5 -> '1.234,5'."""
    s = f"{x:,.{digits}f}"
    return s.replace(",", "_").replace(".", ",").replace("_", ".")


def hs_range(a: float, b: float) -> str:
    """2.6 to 2.8 in Indonesian notation, or one number when both round the same."""
    x, y = num(a), num(b)
    return x if x == y else f"{x}{DASH}{y}"


def clock(t: datetime) -> str:
    return t.strftime("%H.%M")


def day_short(d: date) -> str:
    """'Sen, 4 Agu 2025'."""
    return f"{DAYS[d.weekday()]}, {d.day} {MONTHS[d.month - 1]} {d.year}"


def day_compact(d: date) -> str:
    """'Sen 4 Agu', for tight spaces such as timeline labels."""
    return f"{DAYS[d.weekday()]} {d.day} {MONTHS[d.month - 1]}"


def depart_span(w: dict[str, str]) -> str:
    """'02.00 to 10.00' from a window's departure bounds."""
    return f"{clock(parse_local(w['depart_from']))}{DASH}{clock(parse_local(w['depart_until']))}"


def tz_abbr(tz: str) -> str:
    return TZ_ABBR.get(tz, tz)


def parse_local(s: str) -> datetime:
    """Snapshot hours are naive local ISO strings."""
    return datetime.fromisoformat(s).replace(tzinfo=None)


def issued_local(snap: Snapshot) -> datetime:
    """The issue time in the port's own clock, naive."""
    from zoneinfo import ZoneInfo

    t = datetime.fromisoformat(str(snap["issued_at"]))
    if t.tzinfo is None:
        return t
    return t.astimezone(ZoneInfo(str(snap["timezone"]))).replace(tzinfo=None)


def relative_day(d: date, today: date) -> str:
    delta = (d - today).days
    return {0: "Hari ini", 1: "Besok", 2: "Lusa"}.get(delta, day_compact(d))


# ------------------------------------------------------------------ loading


def normalize(snap: Snapshot) -> Snapshot:
    """Fill fields older snapshots lack: those written before `windows`
    existed only carry `window`."""
    for boat in snap.get("boats", {}).values():
        if "windows" not in boat:
            boat["windows"] = [boat["window"]] if boat.get("window") else []
    return snap


class Store:
    """Snapshots on disk. Files are small, so they are read on every call;
    a new `mercu forecast` run shows up without a restart."""

    def __init__(self, data: Path) -> None:
        self.data = data

    def _read(self, path: Path) -> Snapshot | None:
        try:
            snap: Snapshot = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return None
        return normalize(snap)

    def live(self, port: str) -> Snapshot | None:
        if port not in PORT_CODES:
            return None
        return self._read(self.data / "live" / f"{port}.json")

    def all_live(self) -> dict[str, Snapshot]:
        out = {}
        for code in PORT_CODES:
            snap = self.live(code)
            if snap is not None:
                out[code] = snap
        return out

    def demo_ids(self) -> list[str]:
        folder = self.data / "demo"
        if not folder.is_dir():
            return []
        ids = sorted(p.stem for p in folder.glob("*.json"))
        # The strongest case first, then by date.
        return sorted(ids, key=lambda i: (i != DEFAULT_DEMO, i.split("-", 1)[1]))

    def demo(self, demo_id: str) -> Snapshot | None:
        if demo_id not in self.demo_ids():
            return None
        snap = self._read(self.data / "demo" / f"{demo_id}.json")
        if snap is not None:
            snap["demo_id"] = demo_id
            inc = INCIDENTS.get(demo_id)
            if inc is not None:
                snap["incident"] = {
                    "day": inc.day.isoformat(),
                    "at": inc.at.isoformat() if inc.at else None,
                    "summary": inc.summary,
                    "source": inc.source,
                }
        return snap

    def demos(self) -> list[dict[str, str]]:
        out = []
        for demo_id in self.demo_ids():
            code, day = demo_id.split("-", 1)
            start = date.fromisoformat(day)
            end = start + timedelta(days=2)
            span = (
                f"{start.day}{DASH}{end.day} {MONTHS[end.month - 1]} {end.year}"
                if start.month == end.month
                else f"{start.day} {MONTHS[start.month - 1]} {DASH} "
                f"{end.day} {MONTHS[end.month - 1]} {end.year}"
            )
            inc = INCIDENTS.get(demo_id)
            when = ""
            if inc is not None:
                when = f"kejadian {inc.day.day} {MONTHS[inc.day.month - 1]}"
                if inc.at is not None:
                    when += f" {clock(inc.at)}"
            label = f"{SHORT_NAMES.get(code, code)}, {span}"
            out.append({"id": demo_id, "port": code, "label": label, "when": when})
        return out

    def reliability(self, target: str = "waves", boat: str = "jukung") -> list[dict[str, float]]:
        path = self.data / "summary" / "reliability.csv"
        if not path.exists():
            return []
        with path.open(encoding="utf-8") as f:
            return [
                {
                    "forecast": float(r["forecast"]),
                    "observed": float(r["observed"]),
                    "n": int(r["n"]),
                }
                for r in csv.DictReader(f)
                if r["target"] == target and r["boat"] == boat
            ]


# --------------------------------------------------------------- decisions


def worst(levels: list[str]) -> str | None:
    return max(levels, key=lambda lv: LEVEL_RANK[lv]) if levels else None


@dataclass(frozen=True)
class Day:
    day: date
    label: str  # "Hari ini", "Besok", ...
    date_text: str  # "Sen, 4 Agu 2025"
    window: dict[str, str] | None
    level: str | None  # worst level during working hours, None when no hours
    note: str  # plain sentence for the row


def days(snap: Snapshot, boat: str) -> list[Day]:
    """One row per local day in the snapshot: its window and worst level
    during the hours a small boat could be out (02.00 to 17.00)."""
    b = snap["boats"][boat]
    start = issued_local(snap).date()
    by_day: dict[date, list[str]] = {}
    for h in b["hours"]:
        at = parse_local(h["at"])
        by_day.setdefault(at.date(), [])
        if DEPART_EARLIEST <= at.hour < RETURN_LATEST:
            by_day[at.date()].append(h["level"])
    windows = {parse_local(w["depart_from"]).date(): w for w in b["windows"]}
    issued = issued_local(snap)
    out = []
    for d, levels in by_day.items():
        w = windows.get(d)
        if w is not None:
            note = w["sentence"]
        elif not levels:
            note = "Jam kerja perahu di luar rentang prakiraan."
        elif d == issued.date() and issued.hour > DEPART_LATEST:
            note = "Jam berangkat hari ini sudah lewat."
        else:
            note = "Tidak ada jendela aman."
        out.append(Day(d, relative_day(d, start), day_short(d), w, worst(levels), note))
    return out


@dataclass(frozen=True)
class Decision:
    heading: str  # "Bapak/Ibu, untuk perahu jukung hari ini:"
    sentence: str
    level: str | None
    tone: str  # aman | waspada | bahaya | none
    follow: str  # second line, e.g. the next window


def decision(snap: Snapshot, boat: str) -> Decision:
    rows = days(snap, boat)
    name = snap["boats"][boat]["name"].lower()
    if not rows:
        return Decision(
            f"Bapak/Ibu, untuk {name}:",
            "Belum ada jam prakiraan.",
            None,
            "none",
            "",
        )
    first = rows[0]
    when = first.label.lower()
    if first.window is not None:
        return Decision(
            f"Bapak/Ibu, untuk {name} {when}:",
            first.window["sentence"],
            first.level,
            "aman",
            "",
        )
    upcoming = next((r for r in rows[1:] if r.window is not None), None)
    follow = (
        f"Jendela berikutnya {upcoming.label.lower()}: {upcoming.window['sentence']}"
        if upcoming is not None and upcoming.window is not None
        else "Tidak ada jendela aman dalam 72 jam ke depan."
    )
    issued = issued_local(snap)
    if issued.hour > DEPART_LATEST and first.day == issued.date():
        # Today's departure hours are gone: lead with the next window.
        if upcoming is not None and upcoming.window is not None:
            return Decision(
                f"Bapak/Ibu, untuk {name} {upcoming.label.lower()}:",
                upcoming.window["sentence"],
                upcoming.level,
                "aman",
                "Jam berangkat hari ini sudah lewat.",
            )
        sentence = "Jam berangkat hari ini sudah lewat."
        tone = "none"
    else:
        sentence = f"Tidak ada jendela aman {when}."
        tone = first.level if first.level in ("waspada", "bahaya") else "waspada"
    return Decision(f"Bapak/Ibu, untuk {name} {when}:", sentence, first.level, tone, follow)


def with_views(snap: Snapshot) -> Snapshot:
    """Add the decision card and day rows per boat, so the browser renders
    exactly what the Python rules decided instead of re-deriving them."""
    views: dict[str, Any] = {}
    for code in BOAT_CODES:
        if code not in snap.get("boats", {}):
            continue
        dec = decision(snap, code)
        views[code] = {
            "decision": {
                "heading": dec.heading,
                "sentence": dec.sentence,
                "level": dec.level,
                "tone": dec.tone,
                "follow": dec.follow,
            },
            "days": [
                {
                    "label": r.label,
                    "date": r.date_text,
                    "note": r.note,
                    "level": r.level,
                    "has_window": r.window is not None,
                }
                for r in days(snap, code)
            ],
        }
    issued = issued_local(snap)
    zone = tz_abbr(str(snap["timezone"]))
    code = str(snap.get("port", ""))
    place: dict[str, str] = {}
    if code in PORT_CODES:
        p = port_of(code)
        place = {"lat": coord(p.lat, "lat"), "lon": coord(p.lon, "lon"), "light": LIGHTS[code]}
    return snap | {
        "views": views,
        "place": place,
        "issued_local": issued.isoformat(),
        "issued_text": f"{day_short(issued.date())} {clock(issued)} {zone}",
    }


def level_at(snap: Snapshot, boat: str, at: datetime) -> dict[str, Any] | None:
    """The forecast hour that contains `at` (local), if the snapshot covers it."""
    key = at.replace(minute=0, second=0, microsecond=0)
    for h in snap["boats"][boat]["hours"]:
        if parse_local(h["at"]) == key:
            hour: dict[str, Any] = h
            return hour
    return None


# ------------------------------------------------------------ group summary


@dataclass(frozen=True)
class Cell:
    boat: str
    level: str | None
    window: dict[str, str] | None
    text: str  # "02.00-10.00, pulang 17.00" or "Tidak ada jendela"


@dataclass(frozen=True)
class Row:
    port: Port
    short: str
    tz: str
    cells: list[Cell]


def target_day(snaps: dict[str, Snapshot], offset: int) -> date | None:
    """The day `offset` days after the earliest issue date across ports."""
    if not snaps:
        return None
    first = min(issued_local(s).date() for s in snaps.values())
    return first + timedelta(days=offset)


def group_rows(snaps: dict[str, Snapshot], day: date) -> list[Row]:
    rows = []
    for p in PORTS:
        snap = snaps.get(p.code)
        if snap is None:
            continue
        cells = []
        for code in BOAT_CODES:
            match = next((r for r in days(snap, code) if r.day == day), None)
            if match is None:
                cells.append(Cell(code, None, None, "Di luar rentang prakiraan"))
                continue
            w = match.window
            text = (
                f"{depart_span(w)}, pulang {clock(parse_local(w['return_before']))}"
                if w is not None
                else "Tidak ada jendela"
            )
            cells.append(Cell(code, match.level, w, text))
        rows.append(Row(p, SHORT_NAMES[p.code], tz_abbr(p.timezone), cells))
    return rows


def group_text(rows: list[Row], day: date) -> str:
    """Plain text for a WhatsApp group: short lines, no markup, no emoji."""
    boat_names = {b.code: b.name.replace("Perahu ", "").replace("Kapal ", "") for b in BOAT_CLASSES}
    lines = [f"Jendela aman melaut, {DAYS_LONG[day.weekday()]} {day_short(day).split(', ')[1]}"]
    for r in rows:
        lines.append("")
        lines.append(f"{r.short} ({r.tz})")
        for c in r.cells:
            word = LEVEL_WORD.get(c.level or "", "Tidak ada data")
            if c.window is not None:
                w = c.window
                detail = (
                    f"berangkat {clock(parse_local(w['depart_from']))}{DASH}"
                    f"{clock(parse_local(w['depart_until']))}, "
                    f"pulang sebelum {clock(parse_local(w['return_before']))}"
                )
            else:
                detail = "tidak ada jendela aman" if c.level else c.text.lower()
            lines.append(f"- {boat_names[c.boat]}: {word.lower()}, {detail}")
    lines.append("")
    lines.append("Prakiraan bisa salah. Ikuti juga peringatan BMKG dan syahbandar.")
    lines.append("Sumber: Mercu (proyek contoh), data Open-Meteo.")
    return "\n".join(lines)


# --------------------------------------------------------------------- map

# A simplified outline of the coasts around the six ports, in (lon, lat).
# Traced by hand at roughly 10 km detail: enough to place the ports, not
# for navigation.
MAP_BOUNDS = (104.6, 121.4, -9.8, -0.2)  # lon_min, lon_max, lat_min, lat_max
MAP_SCALE = 50.0  # px per degree

COASTS: dict[str, list[tuple[float, float]]] = {
    "Jawa": [
        (105.22, -6.78), (105.55, -6.52), (105.85, -6.06), (106.02, -5.92), (106.18, -6.0),
        (106.6, -6.0), (106.85, -6.1), (107.03, -5.93), (107.4, -6.05), (107.8, -6.2),
        (108.2, -6.22), (108.35, -6.24), (108.47, -6.4), (108.57, -6.72), (108.9, -6.84),
        (109.12, -6.85), (109.68, -6.88), (109.74, -6.9), (110.2, -6.92), (110.42, -6.95),
        (110.56, -6.85), (110.66, -6.56), (110.92, -6.4), (111.15, -6.65), (111.35, -6.7),
        (111.55, -6.64), (112.05, -6.88), (112.4, -6.87), (112.62, -7.08), (112.76, -7.2),
        (112.84, -7.5), (112.92, -7.62), (113.22, -7.72), (113.7, -7.73), (114.02, -7.68),
        (114.44, -7.8), (114.38, -8.15), (114.42, -8.5), (114.6, -8.74), (114.25, -8.64),
        (113.9, -8.54), (113.47, -8.38), (113.2, -8.3), (112.95, -8.36), (112.5, -8.43),
        (112.15, -8.33), (111.73, -8.3), (111.1, -8.22), (110.8, -8.19), (110.33, -8.02),
        (109.6, -7.8), (109.0, -7.73), (108.65, -7.7), (108.2, -7.78), (107.4, -7.5),
        (106.84, -7.42), (106.4, -7.37), (106.48, -7.1), (106.55, -6.99), (106.45, -6.95),
        (106.22, -6.93), (105.85, -6.85), (105.5, -6.86),
    ],
    "Madura": [
        (112.7, -6.9), (113.2, -6.88), (113.9, -6.87), (114.12, -6.96), (113.9, -7.15),
        (113.5, -7.22), (113.0, -7.22), (112.73, -7.15),
    ],
    "Bali": [
        (114.45, -8.1), (115.0, -8.08), (115.22, -8.05), (115.55, -8.25), (115.7, -8.4),
        (115.5, -8.65), (115.22, -8.75), (115.15, -8.85), (115.05, -8.75), (114.6, -8.4),
    ],
    "Lombok": [
        (115.85, -8.35), (116.2, -8.25), (116.65, -8.4), (116.52, -8.86), (116.05, -8.9),
        (115.85, -8.75),
    ],
    "Sumatra": [
        (103.6, -5.0), (104.4, -5.6), (104.8, -5.92), (105.25, -5.76), (105.55, -5.9),
        (105.85, -5.86), (105.85, -5.0), (105.95, -4.2), (106.1, -3.4), (105.9, -2.9),
        (105.1, -2.3), (103.6, -2.3),
    ],
    "Kalimantan": [
        (109.0, -0.5), (109.2, -1.0), (110.1, -1.7), (110.2, -2.9), (110.6, -3.0),
        (111.5, -3.0), (111.7, -3.2), (112.5, -3.4), (113.0, -3.15), (114.0, -3.4),
        (114.5, -3.5), (114.6, -4.15), (115.0, -3.9), (115.95, -3.6), (116.2, -3.2),
        (116.3, -2.5), (116.5, -1.8), (116.85, -1.25), (117.3, -0.8), (117.6, 0.2),
        (109.0, 0.2),
    ],
    "Sulawesi": [
        (119.6, 0.2), (119.75, -0.5), (119.85, -0.7), (119.9, -0.95), (119.6, -0.85),
        (119.4, -1.0), (119.35, -1.4), (119.25, -1.9), (118.9, -2.67), (118.95, -3.55),
        (119.3, -3.42), (119.6, -3.8), (119.62, -4.0), (119.6, -4.4), (119.5, -4.95),
        (119.4, -5.15), (119.4, -5.45), (119.7, -5.68), (120.0, -5.57), (120.2, -5.6),
        (120.45, -5.6), (120.35, -5.2), (120.25, -5.1), (120.4, -4.5), (120.4, -3.8),
        (120.2, -3.0), (120.6, -2.6), (121.0, -2.6), (121.6, -2.8), (121.6, 0.2),
    ],
}  # fmt: skip

MAP_LABELS = (
    ("Jawa", 112.6, -7.5, "land"),
    ("Sulawesi", 120.05, -3.2, "land"),
    ("Kalimantan", 113.2, -2.4, "land"),
    ("Laut Jawa", 111.6, -5.2, "sea"),
    ("Samudra Hindia", 107.4, -9.5, "sea"),
    ("Selat Makassar", 117.6, -2.2, "sea"),
)


def project(lon: float, lat: float) -> tuple[float, float]:
    lon_min, _, _, lat_max = MAP_BOUNDS
    return (round((lon - lon_min) * MAP_SCALE, 1), round((lat_max - lat) * MAP_SCALE, 1))


def map_size() -> tuple[float, float]:
    lon_min, lon_max, lat_min, lat_max = MAP_BOUNDS
    return ((lon_max - lon_min) * MAP_SCALE, (lat_max - lat_min) * MAP_SCALE)


def coast_paths() -> list[tuple[str, str]]:
    out = []
    for name, pts in COASTS.items():
        xy = [project(lon, lat) for lon, lat in pts]
        d = "M" + " L".join(f"{x} {y}" for x, y in xy) + " Z"
        out.append((name, d))
    return out


def graticule() -> list[dict[str, Any]]:
    """Meridians and parallels every 2 degrees, with labels on the frame edge."""
    lon_min, lon_max, lat_min, lat_max = MAP_BOUNDS
    w, h = map_size()
    out: list[dict[str, Any]] = []
    lon = int(lon_min) + (int(lon_min) % 2)
    while lon < lon_max:
        x, _ = project(lon, lat_max)
        out.append(
            {
                "x1": x,
                "y1": 0,
                "x2": x,
                "y2": h,
                "label": f"{lon}° E",
                "lx": x + 5,
                "ly": 18,
                "anchor": "start",
            }
        )
        lon += 2
    lat = -2
    while lat > lat_min:
        _, y = project(lon_min, lat)
        out.append(
            {
                "x1": 0,
                "y1": y,
                "x2": w,
                "y2": y,
                "label": f"{-lat}° S",
                "lx": 6,
                "ly": y - 5,
                "anchor": "start",
            }
        )
        lat -= 2
    return out
