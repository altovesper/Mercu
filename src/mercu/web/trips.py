"""Kabar pulang: a fisher marks a departure, the family follows one link.

This is a simulation. Nothing is sent anywhere; the family link only reads
the trip and the sea level for the boat at the current (or simulated) time.
"""

from __future__ import annotations

import secrets
import sqlite3
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path

OVERDUE_AFTER = timedelta(minutes=60)
SAMPLE_ID = "contoh"

SCHEMA = """
create table if not exists trips (
    id text primary key,
    name text not null,
    boat_no text not null default '',
    port text not null,
    boat text not null,
    source text not null,           -- 'live' or a demo id
    departed_at text not null,      -- local time of the port, ISO
    return_by text not null,
    returned_at text,
    created_at text not null
)
"""


@dataclass(frozen=True)
class Trip:
    id: str
    name: str
    boat_no: str
    port: str
    boat: str
    source: str
    departed_at: datetime
    return_by: datetime
    returned_at: datetime | None

    @property
    def is_sample(self) -> bool:
        return self.id == SAMPLE_ID


class Trips:
    def __init__(self, path: Path) -> None:
        self.path = path
        path.parent.mkdir(parents=True, exist_ok=True)
        with self._db() as db:
            db.execute(SCHEMA)
        self._seed()

    def _db(self) -> sqlite3.Connection:
        db = sqlite3.connect(self.path)
        db.row_factory = sqlite3.Row
        return db

    def _seed(self) -> None:
        """A fixed sample trip on the replayed Pelabuhanratu day, so the
        family view can be shown without anyone creating a trip first."""
        if self.get(SAMPLE_ID) is not None:
            return
        self._insert(
            SAMPLE_ID,
            "Pak Darto",
            "PR-0412",
            "pelabuhanratu",
            "jukung",
            "pelabuhanratu-2025-08-04",
            datetime(2025, 8, 5, 4, 12),
            datetime(2025, 8, 5, 12, 0),
        )

    def _insert(
        self,
        trip_id: str,
        name: str,
        boat_no: str,
        port: str,
        boat: str,
        source: str,
        departed_at: datetime,
        return_by: datetime,
    ) -> None:
        with self._db() as db:
            db.execute(
                "insert into trips (id, name, boat_no, port, boat, source, departed_at,"
                " return_by, created_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    trip_id,
                    name,
                    boat_no,
                    port,
                    boat,
                    source,
                    departed_at.isoformat(timespec="minutes"),
                    return_by.isoformat(timespec="minutes"),
                    datetime.now().isoformat(timespec="seconds"),
                ),
            )

    def create(
        self,
        name: str,
        boat_no: str,
        port: str,
        boat: str,
        departed_at: datetime,
        return_by: datetime,
        source: str = "live",
    ) -> Trip:
        trip_id = secrets.token_hex(4)
        self._insert(trip_id, name, boat_no, port, boat, source, departed_at, return_by)
        trip = self.get(trip_id)
        assert trip is not None
        return trip

    def get(self, trip_id: str) -> Trip | None:
        with self._db() as db:
            row = db.execute("select * from trips where id = ?", (trip_id,)).fetchone()
        if row is None:
            return None
        return Trip(
            row["id"],
            row["name"],
            row["boat_no"],
            row["port"],
            row["boat"],
            row["source"],
            datetime.fromisoformat(row["departed_at"]),
            datetime.fromisoformat(row["return_by"]),
            datetime.fromisoformat(row["returned_at"]) if row["returned_at"] else None,
        )

    def mark_returned(self, trip_id: str, at: datetime) -> None:
        if trip_id == SAMPLE_ID:
            return  # the sample stays at sea so every visitor sees the same story
        with self._db() as db:
            db.execute(
                "update trips set returned_at = ? where id = ? and returned_at is null",
                (at.isoformat(timespec="minutes"), trip_id),
            )


@dataclass(frozen=True)
class Status:
    state: str  # belum | di_laut | lewat | terlambat | perhatian | pulang
    tone: str  # aman | waspada | bahaya | none
    headline: str
    detail: str
    steps: tuple[str, ...] = ()


def _duration(d: timedelta) -> str:
    minutes = int(d.total_seconds() // 60)
    h, m = divmod(minutes, 60)
    if h and m:
        return f"{h} jam {m} menit"
    if h:
        return f"{h} jam"
    return f"{m} menit"


def status(trip: Trip, now: datetime, sea_level: str | None) -> Status:
    """What the family should read at `now`. The warning needs both: an
    hour past the planned return and a sea that is no longer aman."""
    name = trip.name
    if trip.returned_at is not None and trip.returned_at <= now:
        return Status(
            "pulang",
            "aman",
            f"{name} sudah pulang.",
            f"Ditandai pulang pukul {trip.returned_at:%H.%M}.",
        )
    if now < trip.departed_at:
        return Status(
            "belum",
            "none",
            f"{name} belum berangkat.",
            f"Rencana berangkat pukul {trip.departed_at:%H.%M}.",
        )
    if now <= trip.return_by:
        left = trip.return_by - now
        return Status(
            "di_laut",
            "none",
            f"{name} sedang melaut.",
            f"Rencana pulang pukul {trip.return_by:%H.%M}, sekitar {_duration(left)} lagi.",
        )
    late = now - trip.return_by
    if late < OVERDUE_AFTER:
        return Status(
            "lewat",
            "none",
            f"{name} belum menandai pulang.",
            f"Sudah {_duration(late)} lewat dari rencana pulang. Biasanya ini hal biasa: "
            "masih menurunkan atau menjual ikan.",
        )
    if sea_level in ("waspada", "bahaya"):
        return Status(
            "perhatian",
            "bahaya",
            f"{name} belum pulang, dan laut sedang {sea_level}.",
            f"Sudah {_duration(late)} lewat dari rencana pulang pukul {trip.return_by:%H.%M}.",
            (
                "Hubungi ketua kelompok nelayan dan tanyakan kabar terakhir.",
                "Tanyakan nelayan lain yang sudah pulang, mungkin mereka melihat perahunya.",
                "Bila tetap belum ada kabar, laporkan ke syahbandar atau pos SAR terdekat.",
            ),
        )
    return Status(
        "terlambat",
        "waspada",
        f"{name} terlambat pulang.",
        f"Sudah {_duration(late)} lewat dari rencana pulang. Laut tidak sedang berbahaya; "
        "coba hubungi atau tanyakan ketua kelompok.",
    )
