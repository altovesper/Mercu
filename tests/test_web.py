import json
import shutil
from datetime import datetime
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from mercu.web import data as d
from mercu.web.app import create_app
from mercu.web.trips import Trips, status

DATA = Path(__file__).resolve().parents[1] / "data"
DEMO = "pelabuhanratu-2025-08-04"


def snapshot(
    port: str, issued: str, hours: list[tuple[str, str]], windows: list[str]
) -> d.Snapshot:
    """A small live snapshot with given (local hour, level) pairs."""

    def hour(at: str, level: str) -> dict[str, object]:
        p = {"aman": 0.05, "waspada": 0.3, "bahaya": 0.8}[level]
        return {
            "at": at,
            "level": level,
            "p_danger": p,
            "p_wave": p,
            "p_wind": 0.0,
            "hs_p50": 1.0,
            "hs_p90": 1.2,
            "wind_p50": 6.0,
            "wind_dir_deg": 90,
            "wave_period_s": 9.0,
            "reasons": [],
        }

    def window(day: str) -> dict[str, str]:
        return {
            "depart_from": f"{day}T04:00:00",
            "depart_until": f"{day}T10:00:00",
            "return_before": f"{day}T17:00:00",
            "sentence": "Aman berangkat 04.00 sampai 10.00. Pulang sebelum 17.00.",
        }

    boat = {
        "wave_limit_m": 1.25,
        "wind_limit_kt": 15,
        "window": window(windows[0]) if windows else None,
        "windows": [window(w) for w in windows],
        "hours": [hour(at, lv) for at, lv in hours],
    }
    names = {
        "jukung": "Perahu jukung",
        "motor_5gt": "Perahu motor 5 GT",
        "motor_10gt": "Kapal motor 10 GT",
    }
    return {
        "port": port,
        "name": f"PPI {port.title()}",
        "region": "Laut Jawa",
        "timezone": "Asia/Jakarta",
        "exposure": "tertutup",
        "issued_at": issued,
        "trained_at": issued,
        "disclaimer": "Prakiraan bisa salah. Ikuti juga peringatan BMKG dan syahbandar.",
        "boats": {code: boat | {"name": name} for code, name in names.items()},
    }


@pytest.fixture
def data_dir(tmp_path: Path) -> Path:
    """Committed demo snapshots plus two synthetic live ports."""
    shutil.copytree(DATA / "demo", tmp_path / "demo")
    shutil.copytree(DATA / "summary", tmp_path / "summary")
    live = tmp_path / "live"
    live.mkdir()
    day1 = [(f"2026-12-23T{h:02d}:00:00", "aman") for h in range(3, 24)]
    day2 = [(f"2026-12-24T{h:02d}:00:00", "bahaya" if h >= 11 else "aman") for h in range(24)]
    calm = snapshot("karangsong", "2026-12-22T20:00:00+00:00", day1 + day2, ["2026-12-23"])
    rough = snapshot(
        "batang",
        "2026-12-22T20:00:00+00:00",
        [(at, "bahaya") for at, _ in day1 + day2],
        [],
    )
    (live / "karangsong.json").write_text(json.dumps(calm), "utf-8")
    (live / "batang.json").write_text(json.dumps(rough), "utf-8")
    return tmp_path


@pytest.fixture
def client(data_dir: Path) -> TestClient:
    return TestClient(create_app(data_dir))


def test_every_page_renders_in_indonesian(client: TestClient) -> None:
    pages = {
        "/": ["Jam aman melaut", "Yang bisa dilakukan", "Bukti", "Cara kerjanya", "SCRIPTA Team"],
        "/app?pelabuhan=karangsong": ["Prakiraan terkini", "Putar ulang kejadian", "Bapak/Ibu"],
        "/kelompok": ["Ringkasan kelompok", "Salin untuk grup", "Peta pelabuhan"],
        "/pulang": ["Saya berangkat", "Rencana pulang"],
        "/pulang/contoh": ["Kabar pulang", "Pak Darto", "Coba waktu lain"],
        "/panduan": ["Belum ada di demo", "Siapa memakai apa"],
    }
    for url, needles in pages.items():
        r = client.get(url)
        assert r.status_code == 200, url
        for n in needles:
            assert n in r.text, (url, n)
        # Every page credits the builder and the data source.
        assert "Salah satu proyek SCRIPTA Team" in r.text
        assert "Open-Meteo" in r.text
        assert "karangan" not in r.text


def test_landing_map_shows_backtest_accuracy_per_port(client: TestClient) -> None:
    r = client.get("/")
    if 'id="gis-map"' not in r.text:
        pytest.skip("no live wave grid in this checkout")
    assert "Galat 87% lebih kecil dari angka mentah" in r.text  # Pelabuhanratu
    assert "2 dari 2 hari di atas batas ditandai bahaya" in r.text


def test_unknown_page_is_a_designed_404(client: TestClient) -> None:
    r = client.get("/tidak-ada")
    assert r.status_code == 404
    assert "Halaman ini tidak ada." in r.text
    assert client.get("/pulang/bukan-id").status_code == 404


def test_live_snapshot_and_decision(client: TestClient) -> None:
    r = client.get("/api/snapshot?sumber=terkini&pelabuhan=karangsong")
    assert r.status_code == 200
    body = r.json()
    view = body["views"]["jukung"]
    assert view["decision"]["sentence"].startswith("Aman berangkat 04.00")
    assert view["decision"]["heading"] == "Bapak/Ibu, untuk perahu jukung hari ini:"
    assert [row["label"] for row in view["days"]] == ["Hari ini", "Besok"]
    assert view["days"][1]["level"] == "bahaya"
    assert body["issued_text"] == "Rab, 23 Des 2026 03.00 WIB"


def test_no_window_says_so(client: TestClient) -> None:
    view = client.get("/api/snapshot?pelabuhan=batang").json()["views"]["jukung"]
    assert view["decision"]["sentence"] == "Tidak ada jendela aman hari ini."
    assert view["decision"]["tone"] == "bahaya"
    assert view["decision"]["follow"] == "Tidak ada jendela aman dalam 72 jam ke depan."


def test_missing_live_port_is_an_empty_state(client: TestClient) -> None:
    r = client.get("/api/snapshot?pelabuhan=prigi")
    assert r.status_code == 404
    assert "belum tersedia" in r.json()["error"]
    page = client.get("/app?pelabuhan=prigi")
    assert "Prakiraan terkini belum tersedia." in page.text


def test_demo_snapshot_carries_truth_and_incident(client: TestClient) -> None:
    body = client.get(f"/api/snapshot?sumber=ulang&demo={DEMO}").json()
    hours = body["boats"]["jukung"]["hours"]
    assert len(hours) == 72
    assert all("observed_hs" in h for h in hours)
    assert body["incident"]["at"] == "2025-08-05T22:00:00"
    assert body["views"]["jukung"]["decision"]["sentence"] == (
        "Aman berangkat 02.00 sampai 10.00. Pulang sebelum 17.00."
    )
    # The 5 Aug incident day has no window for the smallest boat.
    days = body["views"]["jukung"]["days"]
    assert days[1]["note"] == "Tidak ada jendela aman."
    assert days[1]["level"] == "bahaya"
    # Reasons name the ocean-coast limit, not the plain BMKG line.
    reasons = [r for h in hours for r in h["reasons"]]
    assert reasons and all("1,25 m" not in r for r in reasons)
    assert any("batas perahu jukung 2,50 m" in r for r in reasons)


def test_demo_list_and_unknown_demo(client: TestClient) -> None:
    page = client.get("/app?sumber=ulang")
    assert "Pelabuhanratu, 4\u20136 Agu 2025" in page.text
    assert client.get("/api/snapshot?sumber=ulang&demo=../live/batang").status_code == 404


def test_group_summary_text(data_dir: Path) -> None:
    store = d.Store(data_dir)
    snaps = store.all_live()
    day = d.target_day(snaps, 0)
    assert day is not None and day.isoformat() == "2026-12-23"
    rows = d.group_rows(snaps, day)
    assert [r.short for r in rows] == ["Karangsong", "Batang"]
    text = d.group_text(rows, day)
    assert text.splitlines()[0] == "Jendela aman melaut, Rabu 23 Des 2026"
    assert "- jukung: aman, berangkat 04.00\u201310.00, pulang sebelum 17.00" in text
    assert "- jukung: bahaya, tidak ada jendela aman" in text
    assert "peringatan BMKG" in text


def test_group_page_paginates_five_rows(client: TestClient) -> None:
    r = client.get("/kelompok?hari=1")
    assert "Halaman 1 dari 1" in r.text
    frag = client.get("/kelompok/tabel?hari=1&hal=3")
    assert frag.status_code == 200
    assert "<html" not in frag.text


def test_departure_flow_and_overdue_warning(client: TestClient) -> None:
    r = client.post(
        "/pulang",
        data={
            "nama": "Pak Darto",
            "nomor": "PR-0412",
            "pelabuhan": "batang",
            "perahu": "jukung",
            "berangkat": "04:10",
            "pulang": "12:00",
        },
        follow_redirects=False,
    )
    assert r.status_code == 303
    url = r.headers["location"]
    trip_id = url.split("/")[2].split("?")[0]
    page = client.get(url)
    assert "Keberangkatan tercatat." in page.text
    assert f"/pulang/{trip_id}" in page.text

    # The test cannot know today's date in WIB, so read it from the page's
    # own simulation links and step past the planned return.
    day = page.text.split(f"/pulang/{trip_id}?now=")[1][:10]
    at_sea = client.get(f"/pulang/{trip_id}?now={day}T10:00")
    assert "sedang melaut" in at_sea.text
    late = client.get(f"/pulang/{trip_id}?now={day}T12:30")
    assert "belum menandai pulang" in late.text


def test_missing_name_is_explained(client: TestClient) -> None:
    r = client.post(
        "/pulang",
        data={"pelabuhan": "batang", "perahu": "jukung", "berangkat": "04:10", "pulang": "12:00"},
    )
    assert r.status_code == 422
    assert "Isi nama panggilan" in r.text


def test_sample_trip_turns_into_a_warning(client: TestClient) -> None:
    before = client.get("/pulang/contoh?now=2025-08-05T12:30")
    assert "belum menandai pulang" in before.text
    after = client.get("/pulang/contoh?now=2025-08-05T13:30")
    assert "belum pulang, dan laut sedang bahaya" in after.text
    assert "Hubungi ketua kelompok" in after.text


def test_status_rules(tmp_path: Path) -> None:
    trips = Trips(tmp_path / "app.db")
    t = trips.create(
        "Bu Sumi", "", "karangsong", "jukung", datetime(2026, 1, 1, 4), datetime(2026, 1, 1, 12)
    )
    assert status(t, datetime(2026, 1, 1, 3), "aman").state == "belum"
    assert status(t, datetime(2026, 1, 1, 9), "bahaya").state == "di_laut"
    assert status(t, datetime(2026, 1, 1, 12, 59), "bahaya").state == "lewat"
    assert status(t, datetime(2026, 1, 1, 13), "aman").state == "terlambat"
    assert status(t, datetime(2026, 1, 1, 13), "waspada").state == "perhatian"
    trips.mark_returned(t.id, datetime(2026, 1, 1, 12, 30))
    back = trips.get(t.id)
    assert back is not None
    assert status(back, datetime(2026, 1, 1, 14), "bahaya").state == "pulang"


def test_formatting() -> None:
    assert d.num(1234.5) == "1.234,5"
    assert d.num(1.25, 2) == "1,25"
    assert d.day_short(datetime(2025, 8, 4).date()) == "Sen, 4 Agu 2025"
    assert d.tz_abbr("Asia/Makassar") == "WITA"


def test_map_projection_places_ports_inside() -> None:
    w, h = d.map_size()
    for p in (-6.987, 106.543), (-1.17, 119.37):
        x, y = d.project(p[1], p[0])
        assert 0 < x < w and 0 < y < h


def test_cli_has_web_command() -> None:
    from mercu import cli

    with pytest.raises(SystemExit):
        cli.main(["web", "--help"])


def test_port_charts_are_deterministic_and_light() -> None:
    from mercu.ports import PORTS
    from mercu.web import chart as ch

    for p in PORTS:
        a = ch.port_chart(p.code, 440, 104, land=0.34, soundings=3, labels=False)
        ch.port_chart.cache_clear()
        ch._geometry.cache_clear()
        b = ch.port_chart(p.code, 440, 104, land=0.34, soundings=3, labels=False)
        assert a == b
        assert a.startswith("<svg") and len(a) < 14_000
        assert ch.LIGHTS[p.code] in a
    assert ch.coord(-6.987, "lat") == "06°59\u2032 S"
    assert ch.coord(106.543, "lon") == "106°33\u2032 E"


def test_chart_endpoint_and_light_notation_on_pages(client: TestClient) -> None:
    r = client.get("/peta/sadeng.svg")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("image/svg+xml")
    assert "LFl W 8s" in r.text
    assert client.get("/peta/tidak-ada.svg").status_code == 404
    guide = client.get("/panduan").text
    assert "Membaca peta di layar" in guide
    assert "ilustrasi" in guide
    body = client.get("/api/snapshot?sumber=ulang&demo=pelabuhanratu-2025-08-04").json()
    assert body["place"]["light"] == "Fl(2) W 10s 18m 12M"


def test_scene_light_table_matches_python() -> None:
    # The scene parses the notation itself; every port's string must be one
    # the parser understands.
    import re

    from mercu.web import chart as ch

    pattern = re.compile(r"^(LFl|Fl|Oc|Iso|Q)(\(([\d+]+)\))?\s+\w+\s+([\d.]+)s")
    for notation in ch.LIGHTS.values():
        assert pattern.match(notation), notation


def test_landing_hero_uses_the_newest_live_run(data_dir: Path) -> None:
    from mercu.web.app import live_hero

    hours = [(f"2026-12-23T{h:02d}:00:00", "aman") for h in range(3, 24)]
    snap = snapshot("pelabuhanratu", "2026-12-22T20:00:00+00:00", hours, ["2026-12-23"])
    (data_dir / "live" / "pelabuhanratu.json").write_text(json.dumps(snap), "utf-8")
    store = d.Store(data_dir)
    # Without the wave field the hero falls back to the replay.
    assert live_hero(store, data_dir) is None
    (data_dir / "live" / "waves.json").write_text("{}", "utf-8")
    now = datetime.fromisoformat("2026-12-22T22:30:00+00:00")
    hero = live_hero(store, data_dir, now)
    assert hero is not None
    assert hero["mode"] == "live" and hero["now_idx"] == 2
    assert {p["code"] for p in hero["ports"]} >= {"pelabuhanratu", "karangsong"}
    # A run older than its own 72 hours is not shown as live.
    stale = datetime.fromisoformat("2026-12-30T00:00:00+00:00")
    assert live_hero(store, data_dir, stale) is None
    client = TestClient(create_app(data_dir))
    assert client.get("/peta/gelombang.json").status_code == 200


def test_method_page_states_only_summary_numbers(client: TestClient) -> None:
    from mercu.web import method

    m = method.summary(DATA)
    assert len(m["incidents"]) == 21
    assert m["above"] == m["above_flagged"] == 4
    assert {p["code"] for p in m["ports"] if p["skill"] is None} == {"batang", "pasangkayu"}
    html = client.get("/metode").text
    assert "Diuji terhadap 21 kecelakaan" in html
    assert "4 dari 4" in html
    assert 'href="/metode"' in client.get("/").text
