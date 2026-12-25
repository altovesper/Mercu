"""FastAPI app: landing, the fisher's screen, group summary, kabar pulang, guide."""

from __future__ import annotations

import hashlib
import re
from datetime import date, datetime, timedelta
from functools import cache
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

from fastapi import FastAPI, Form, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from markupsafe import Markup
from starlette.exceptions import HTTPException as StarletteHTTPException

from mercu.ports import BOAT_CLASSES, PORTS, port, wave_limit
from mercu.risk import DISCLAIMER, compass
from mercu.web import chart as ch
from mercu.web import data as d
from mercu.web import method
from mercu.web.trips import SAMPLE_ID, Trip, Trips, status

HERE = Path(__file__).parent
STATIC = HERE / "static"
PAGE_SIZE = 5


@cache
def _icon_svg(name: str) -> str:
    raw = (STATIC / "icons" / f"{name}.svg").read_text(encoding="utf-8")
    raw = re.sub(r"<!--.*?-->", "", raw, flags=re.S).strip()
    raw = re.sub(r"\s+", " ", raw)
    return raw.replace(
        'class="lucide', 'aria-hidden="true" focusable="false" class="icon lucide', 1
    )


def icon(name: str) -> Markup:
    """Inline a Lucide icon so it inherits colour and needs no request."""
    return Markup(_icon_svg(name))


def asset(path: str) -> str:
    f = STATIC / path
    return f"/static/{path}?v={_digest(str(f), f.stat().st_mtime_ns if f.exists() else 0)}"


@cache
def _digest(path: str, mtime: int) -> str:
    """Short content hash, so a changed file gets a new URL and old caches miss."""
    try:
        return hashlib.sha256(Path(path).read_bytes()).hexdigest()[:8]
    except OSError:
        return "0"


def chart(code: str, w: int, h: int, **opts: Any) -> Markup:
    """Inline the chart ground for one port (see chart.py)."""
    if "exclude" in opts:
        opts["exclude"] = tuple(tuple(r) for r in opts["exclude"])
    return Markup(ch.port_chart(code, w, h, **opts))


BEAM = (
    '<svg class="beam" viewBox="0 0 18 11" aria-hidden="true" focusable="false">'
    '<path d="M0 0h4.6L9 6.4 13.4 0H18L9 11z" fill="#F4B400"/></svg>'
)


def beam() -> Markup:
    """The two beams of the M suar mark, used as a section marker."""
    return Markup(BEAM)


def place(code: str) -> dict[str, str]:
    """Coordinates and light characteristic for a port, as printed on the pages."""
    p = ch.port_of(code)
    return {
        "lat": ch.coord(p.lat, "lat"),
        "lon": ch.coord(p.lon, "lon"),
        "light": ch.LIGHTS.get(code, ""),
    }


# Label placement on the sea chart, in screen pixels from the port.
MAP_LABELS = {
    "pelabuhanratu": ("Pelabuhanratu", 12, -10),
    "karangsong": ("Karangsong", -10, -10),
    "batang": ("Batang", 10, -10),
    "sadeng": ("Sadeng", 10, 18),
    "prigi": ("Prigi", 10, 18),
}


def live_hero(store: d.Store, data_dir: Path, now: datetime | None = None) -> dict[str, Any] | None:
    """The live forecast for the landing hero, or None to fall back to the replay.

    `mercu forecast` rewrites data/live every 6 hours; the page shows whatever
    run is newest, so the hero is never older than one run unless the job fails.
    """
    waves = data_dir / "live" / "waves.json"
    snaps = {c: s for c, s in store.all_live().items() if c in MAP_LABELS}
    first = snaps.get("pelabuhanratu")
    if first is None or not waves.exists():
        return None
    issued = datetime.fromisoformat(first["issued_at"])
    now = now or datetime.now(issued.tzinfo)
    idx = int((now - issued).total_seconds() // 3600)
    hours = first["boats"]["jukung"]["hours"]
    if not 0 <= idx < len(hours):
        return None
    full = d.with_views(first)
    return {
        **compact(full, "jukung"),
        "mode": "live",
        "views": full.get("views"),
        "now_idx": idx,
        "issued_text": full.get("issued_text", ""),
        "waves": f"/peta/gelombang.json?v={int(waves.stat().st_mtime)}",
        "ports": [{"code": c, "name": s["name"]} for c, s in snaps.items()],
        "boats": [{"code": b.code, "name": b.name} for b in BOAT_CLASSES],
    }


def map_ports() -> list[dict[str, Any]]:
    return [
        {
            "code": p.code,
            "short": MAP_LABELS[p.code][0],
            "dx": MAP_LABELS[p.code][1],
            "dy": MAP_LABELS[p.code][2],
            "lat": p.lat,
            "lon": p.lon,
            "light": ch.LIGHTS.get(p.code, ""),
        }
        for p in PORTS
        if p.code in MAP_LABELS
    ]


def gis_ports(data_dir: Path) -> list[dict[str, Any]]:
    """Map ports joined with their backtest accuracy and incidents."""
    acc = method.by_port(data_dir)
    return [{**p, **acc[p["code"]]} for p in map_ports() if p["code"] in acc]


def boat_name(code: str) -> str:
    return next(b.name for b in BOAT_CLASSES if b.code == code)


def now_in(tz: str) -> datetime:
    return datetime.now(ZoneInfo(tz)).replace(tzinfo=None, second=0, microsecond=0)


def greeting(tz: str, at: datetime | None = None) -> str:
    """A time-of-day greeting by the port's own clock."""
    h = (at or now_in(tz)).hour
    if 3 <= h < 5:
        part = "subuh"
    elif 5 <= h < 11:
        part = "pagi"
    elif 11 <= h < 15:
        part = "siang"
    elif 15 <= h < 18:
        part = "sore"
    else:
        part = "malam"
    return f"Selamat {part}, Bapak/Ibu."


def port_tz(code: str) -> str:
    return ch.port_of(code).timezone


def parse_now(raw: str | None) -> datetime | None:
    if not raw:
        return None
    try:
        return datetime.fromisoformat(raw).replace(tzinfo=None)
    except ValueError:
        return None


def create_app(data_dir: Path = Path("data")) -> FastAPI:
    store = d.Store(data_dir)
    trips = Trips(data_dir / "app.db")
    app = FastAPI(title="Mercu", docs_url=None, redoc_url=None, openapi_url=None)
    app.mount("/static", StaticFiles(directory=STATIC), name="static")
    templates = Jinja2Templates(directory=HERE / "templates")
    env = templates.env
    env.globals.update(
        icon=icon,
        asset=asset,
        num=d.num,
        hs_range=d.hs_range,
        clock=d.clock,
        day_short=d.day_short,
        day_compact=d.day_compact,
        tz_abbr=d.tz_abbr,
        level_word=d.LEVEL_WORD,
        compass=compass,
        disclaimer=DISCLAIMER,
        boats=BOAT_CLASSES,
        ports=PORTS,
        short_names=d.SHORT_NAMES,
        parse_local=d.parse_local,
        chart=chart,
        beam=beam,
        place=place,
        greeting=greeting,
        port_tz=port_tz,
        lights=ch.LIGHTS,
        light_words=ch.LIGHT_WORDS,
    )

    def page(request: Request, name: str, ctx: dict[str, Any], status_code: int = 200) -> Response:
        return templates.TemplateResponse(request, name, ctx, status_code=status_code)

    # ------------------------------------------------------------ snapshots

    def resolve(source: str, port_code: str, demo_id: str) -> d.Snapshot | None:
        if source == "ulang":
            return store.demo(demo_id or d.DEFAULT_DEMO)
        return store.live(port_code)

    def pref(request: Request) -> tuple[str, str]:
        raw = request.cookies.get("mercu_pref", "")
        p, _, b = raw.partition("|")
        return (
            p if p in d.PORT_CODES else "pelabuhanratu",
            b if b in d.BOAT_CODES else "jukung",
        )

    # ---------------------------------------------------------------- pages

    @app.get("/", response_class=HTMLResponse)
    def landing(request: Request) -> Response:
        hero = store.demo(d.DEFAULT_DEMO)
        crops: dict[str, Any] = {}
        if hero is not None:
            day = date(2025, 8, 5)
            crops["boats"] = [
                {
                    "code": b.code,
                    "name": b.name,
                    "limit": hero["boats"][b.code]["wave_limit_m"],
                    "row": next(r for r in d.days(hero, b.code) if r.day == day),
                }
                for b in BOAT_CLASSES
            ]
            crops["hour"] = d.level_at(hero, "jukung", datetime(2025, 8, 5, 18))
            crops["hour_limit"] = hero["boats"]["jukung"]["wave_limit_m"]
            sample = trips.get(SAMPLE_ID)
            if sample is not None:
                at = sample.return_by + timedelta(minutes=95)
                crops["trip"] = sample
                crops["trip_at"] = at
                lv = d.level_at(hero, sample.boat, at)
                crops["trip_level"] = lv["level"] if lv else None
                crops["trip_status"] = status(sample, at, crops["trip_level"])
        proof = []
        for item in store.demos():
            snap = store.demo(item["id"])
            if snap is None:
                continue
            proof.append({**item, "snapshot": compact(snap, "jukung")})
        return page(
            request,
            "landing.html",
            {
                "nav": "home",
                "hero": live_hero(store, data_dir)
                or (
                    {
                        **compact(hero, "jukung"),
                        "mode": "replay",
                        "now_idx": 0,
                        "waves": asset("geo/waves-2025-08-04.json"),
                    }
                    if hero
                    else None
                ),
                "crops": crops,
                "proof": proof,
                "reliability": store.reliability(),
                "map_ports": map_ports(),
                "gis": gis_ports(data_dir),
            },
        )

    @app.get("/peta/gelombang.json")
    def live_waves() -> Response:
        path = data_dir / "live" / "waves.json"
        if not path.exists():
            return JSONResponse(
                {"error": "Medan gelombang terkini belum tersedia."}, status_code=404
            )
        return FileResponse(
            path, media_type="application/json", headers={"Cache-Control": "no-cache"}
        )

    @app.get("/app", response_class=HTMLResponse)
    def fisher(
        request: Request,
        sumber: str = "",
        pelabuhan: str = "",
        perahu: str = "",
        demo: str = "",
    ) -> Response:
        saved_port, saved_boat = pref(request)
        port_code = pelabuhan if pelabuhan in d.PORT_CODES else saved_port
        boat = perahu if perahu in d.BOAT_CODES else saved_boat
        source = "ulang" if sumber == "ulang" or (demo and not sumber) else "terkini"
        snap = resolve(source, port_code, demo)
        if snap is not None:
            snap = d.with_views(snap)
        return page(
            request,
            "app.html",
            {
                "nav": "app",
                "source": source,
                "port_code": port_code,
                "boat": boat,
                "demo_id": snap.get("demo_id", demo) if snap else demo,
                "demos": store.demos(),
                "snapshot": snap,
            },
        )

    @app.get("/api/snapshot")
    def api_snapshot(sumber: str = "terkini", pelabuhan: str = "", demo: str = "") -> Response:
        snap = resolve(sumber, pelabuhan, demo)
        if snap is None:
            msg = (
                "Putar ulang ini tidak ditemukan."
                if sumber == "ulang"
                else "Prakiraan terkini untuk pelabuhan ini belum tersedia."
            )
            return JSONResponse({"error": msg}, status_code=404)
        return JSONResponse(d.with_views(snap), headers={"Cache-Control": "no-cache"})

    @app.get("/kelompok", response_class=HTMLResponse)
    def group(request: Request, hari: int = 1, hal: int = 1) -> Response:
        return page(request, "kelompok.html", {"nav": "kelompok", **group_ctx(hari, hal)})

    @app.get("/kelompok/tabel", response_class=HTMLResponse)
    def group_table(request: Request, hari: int = 1, hal: int = 1) -> Response:
        return page(request, "_group_table.html", group_ctx(hari, hal))

    def group_ctx(hari: int, hal: int) -> dict[str, Any]:
        snaps = store.all_live()
        hari = max(0, min(hari, 2))
        day = d.target_day(snaps, hari)
        rows = d.group_rows(snaps, day) if day else []
        pages = max(1, -(-len(rows) // PAGE_SIZE))
        hal = max(1, min(hal, pages))
        issued = max((d.issued_local(s) for s in snaps.values()), default=None)
        markers = []
        for r in rows:
            x, y = d.project(r.port.lon, r.port.lat)
            markers.append({"row": r, "x": x, "y": y})
        return {
            "hari": hari,
            "hal": hal,
            "pages": pages,
            "day": day,
            "rows": rows,
            "page_rows": rows[(hal - 1) * PAGE_SIZE : hal * PAGE_SIZE],
            "text": d.group_text(rows, day) if day and rows else "",
            "issued": issued,
            "coasts": d.coast_paths(),
            "map_size": d.map_size(),
            "map_labels": [(n, *d.project(lon, lat), kind) for n, lon, lat, kind in d.MAP_LABELS],
            "markers": markers,
            "graticule": d.graticule(),
        }

    # ---------------------------------------------------------- kabar pulang

    @app.get("/pulang", response_class=HTMLResponse)
    def trip_form(request: Request, pelabuhan: str = "", perahu: str = "") -> Response:
        saved_port, saved_boat = pref(request)
        port_code = pelabuhan if pelabuhan in d.PORT_CODES else saved_port
        boat = perahu if perahu in d.BOAT_CODES else saved_boat
        p = port(port_code)
        now = now_in(p.timezone)
        snap = store.live(port_code)
        ret = now + timedelta(hours=8)
        if snap is not None:
            today = next((r for r in d.days(snap, boat) if r.day == now.date() and r.window), None)
            if today is not None and today.window is not None:
                ret = d.parse_local(today.window["return_before"])
        if ret <= now:
            ret = now + timedelta(hours=8)
        return page(
            request,
            "pulang_form.html",
            {
                "nav": "pulang",
                "port_code": port_code,
                "boat": boat,
                "depart": now.strftime("%H:%M"),
                "ret": ret.strftime("%H:%M"),
                "tz": d.tz_abbr(p.timezone),
                "error": None,
            },
        )

    @app.post("/pulang")
    def trip_create(
        request: Request,
        nama: str = Form(""),
        nomor: str = Form(""),
        pelabuhan: str = Form(...),
        perahu: str = Form(...),
        berangkat: str = Form(...),
        pulang: str = Form(...),
    ) -> Response:
        nama = nama.strip()[:40]
        nomor = nomor.strip()[:20]
        error = None
        if pelabuhan not in d.PORT_CODES or perahu not in d.BOAT_CODES:
            error = "Pilih pelabuhan dan perahu dari daftar."
        elif not nama:
            error = "Isi nama panggilan supaya keluarga tahu tautan ini milik siapa."
        p = port(pelabuhan) if pelabuhan in d.PORT_CODES else PORTS[0]
        now = now_in(p.timezone)
        try:
            dep = datetime.combine(now.date(), datetime.strptime(berangkat, "%H:%M").time())
            ret = datetime.combine(now.date(), datetime.strptime(pulang, "%H:%M").time())
        except ValueError:
            dep = ret = now
            error = error or "Jam berangkat dan jam pulang harus berformat 04.30."
        if error is None and ret <= dep:
            ret += timedelta(days=1)  # a night trip returns the next morning
        if error is not None:
            return page(
                request,
                "pulang_form.html",
                {
                    "nav": "pulang",
                    "port_code": pelabuhan if pelabuhan in d.PORT_CODES else "pelabuhanratu",
                    "boat": perahu if perahu in d.BOAT_CODES else "jukung",
                    "depart": berangkat,
                    "ret": pulang,
                    "tz": d.tz_abbr(p.timezone),
                    "error": error,
                    "nama": nama,
                    "nomor": nomor,
                },
                status_code=422,
            )
        trip = trips.create(nama, nomor, pelabuhan, perahu, dep, ret)
        return RedirectResponse(f"/pulang/{trip.id}?baru=1", status_code=303)

    def trip_ctx(trip: Trip, raw_now: str | None) -> dict[str, Any]:
        p = port(trip.port)
        simulated = parse_now(raw_now)
        if simulated is not None:
            now = simulated
        elif trip.source != "live":
            now = trip.return_by - timedelta(hours=2)
        else:
            now = now_in(p.timezone)
        snap = store.live(trip.port) if trip.source == "live" else store.demo(trip.source)
        hour = d.level_at(snap, trip.boat, now) if snap else None
        sea = hour["level"] if hour else None
        st = status(trip, now, sea)
        steps = [
            ("2 jam setelah berangkat", trip.departed_at + timedelta(hours=2)),
            ("Tepat rencana pulang", trip.return_by),
            ("30 menit lewat", trip.return_by + timedelta(minutes=30)),
            ("60 menit lewat", trip.return_by + timedelta(minutes=60)),
            ("90 menit lewat", trip.return_by + timedelta(minutes=90)),
        ]
        return {
            "trip": trip,
            "port": p,
            "tz": d.tz_abbr(p.timezone),
            "boat_name": boat_name(trip.boat),
            "now": now,
            "simulated": simulated is not None or trip.source != "live",
            "sea": sea,
            "hour": hour,
            "limit": wave_limit(next(b for b in BOAT_CLASSES if b.code == trip.boat), p),
            "status": st,
            "steps": steps,
            "has_data": snap is not None,
        }

    @app.get("/pulang/{trip_id}", response_class=HTMLResponse)
    def trip_view(request: Request, trip_id: str, now: str = "", baru: int = 0) -> Response:
        trip = trips.get(trip_id)
        if trip is None:
            return not_found(request)
        return page(
            request,
            "pulang.html",
            {"nav": "pulang", "baru": bool(baru), **trip_ctx(trip, now or None)},
        )

    @app.get("/pulang/{trip_id}/status", response_class=HTMLResponse)
    def trip_status(request: Request, trip_id: str, now: str = "") -> Response:
        trip = trips.get(trip_id)
        if trip is None:
            return HTMLResponse("", status_code=404)
        return page(request, "_trip_status.html", trip_ctx(trip, now or None))

    @app.post("/pulang/{trip_id}/pulang")
    def trip_returned(trip_id: str) -> Response:
        trip = trips.get(trip_id)
        if trip is None:
            return RedirectResponse("/pulang", status_code=303)
        trips.mark_returned(trip_id, now_in(port(trip.port).timezone))
        return RedirectResponse(f"/pulang/{trip_id}", status_code=303)

    @app.get("/peta/{code}.svg")
    def port_chart_svg(code: str, w: int = 440, h: int = 112, malam: int = 0) -> Response:
        if code not in d.PORT_CODES:
            return Response(status_code=404)
        w, h = max(120, min(w, 1600)), max(60, min(h, 1200))
        if malam:
            svg = ch.port_chart(code, w, h, land=0.1, night=True)
        else:
            svg = ch.port_chart(code, w, h, land=0.34, soundings=3, labels=False)
        return Response(
            svg,
            media_type="image/svg+xml",
            headers={"Cache-Control": "public, max-age=86400"},
        )

    @app.get("/metode", response_class=HTMLResponse)
    def method_page(request: Request) -> Response:
        snap = store.live("pelabuhanratu")
        run = None
        if snap is not None:
            issued = d.issued_local(snap)
            run = {
                "issued": snap.get("issued_text", ""),
                "next": d.clock(issued + timedelta(hours=6)),
            }
        return page(
            request,
            "metode.html",
            {
                "nav": "metode",
                "m": method.summary(data_dir),
                "run": run,
                "reliability": store.reliability(),
            },
        )

    @app.get("/panduan", response_class=HTMLResponse)
    def guide(request: Request) -> Response:
        return page(request, "panduan.html", {"nav": "panduan"})

    # ----------------------------------------------------------------- PWA

    @app.get("/manifest.webmanifest")
    def manifest() -> Response:
        return FileResponse(STATIC / "manifest.webmanifest", media_type="application/manifest+json")

    @app.get("/sw.js")
    def service_worker() -> Response:
        return FileResponse(
            STATIC / "js" / "sw.js",
            media_type="text/javascript",
            headers={"Cache-Control": "no-cache", "Service-Worker-Allowed": "/"},
        )

    # ----------------------------------------------------------------- SEO

    public_url = "https://mercu.scripta.web.id"

    @app.get("/robots.txt")
    def robots() -> Response:
        # Family links under /pulang/<id> are private; keep them out of search.
        body = (
            "User-agent: *\nAllow: /\nDisallow: /pulang/\nDisallow: /api/\n\n"
            f"Sitemap: {public_url}/sitemap.xml\n"
        )
        return Response(body, media_type="text/plain")

    @app.get("/sitemap.xml")
    def sitemap() -> Response:
        pages = [
            ("/", "1.0"),
            ("/app", "0.8"),
            ("/kelompok", "0.7"),
            ("/metode", "0.7"),
            ("/panduan", "0.7"),
            ("/pulang", "0.5"),
        ]
        urls = "".join(
            f"  <url><loc>{public_url}{path}</loc><changefreq>daily</changefreq>"
            f"<priority>{prio}</priority></url>\n"
            for path, prio in pages
        )
        body = f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}</urlset>\n'
        return Response(body, media_type="application/xml")

    @app.get("/favicon.ico")
    def favicon() -> Response:
        return FileResponse(STATIC / "brand" / "favicon.svg", media_type="image/svg+xml")

    def not_found(request: Request) -> Response:
        return page(request, "404.html", {"nav": ""}, status_code=404)

    @app.exception_handler(StarletteHTTPException)
    async def http_error(request: Request, exc: StarletteHTTPException) -> Response:
        if exc.status_code == 404 and not request.url.path.startswith(("/static", "/api")):
            return not_found(request)
        return JSONResponse({"error": str(exc.detail)}, status_code=exc.status_code)

    return app


def compact(snap: d.Snapshot, boat: str) -> dict[str, Any]:
    """One boat's hours for the scene and timeline, without the other boats."""
    b = snap["boats"][boat]
    return {
        "port": snap["port"],
        "name": snap["name"],
        "timezone": snap["timezone"],
        "issued_at": snap["issued_at"],
        "replay": snap.get("replay"),
        "incident": snap.get("incident"),
        "demo_id": snap.get("demo_id"),
        "boat": {
            "code": boat,
            "name": b["name"],
            "wave_limit_m": b["wave_limit_m"],
            "wind_limit_kt": b["wind_limit_kt"],
            "hours": b["hours"],
        },
    }
