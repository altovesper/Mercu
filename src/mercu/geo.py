"""Map data for the sea chart on the landing page.

Two small static files, both rebuilt by `mercu geo`:

- `geo/base.json`: land and depth bands for the waters around Java, clipped
  from Natural Earth 1:10m (public domain). The depth bands are Natural
  Earth's bathymetry polygons (200 m to 7,000 m), which come from SRTM30_PLUS.
- `geo/waves-<date>.json`: hourly wave height and direction on a 0.25 degree
  grid for the 72 hours of a replay, from the Open-Meteo Marine API
  (CC BY 4.0). The default model there resolves the coast at about 8 km;
  ERA5, which Mercu scores against, is 0.5 degree and too coarse to draw.

Neither file is for navigation. They draw the picture; the decisions still
come from the per-port models.
"""

from __future__ import annotations

import base64
import json
import math
from collections.abc import Callable, Iterable, Sequence
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any

import httpx

from mercu.ingest.openmeteo import MARINE_URL, Client

# lon_min, lat_min, lon_max, lat_max: Selat Sunda to Bali, the Java Sea to the
# Java Trench. Five of the six ports sit inside; Pasangkayu does not.
BBOX = (104.5, -11.5, 114.75, -4.5)
STEP = 0.25
NE_URL = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/"
DEPTHS = {
    200: "K_200",
    1000: "J_1000",
    2000: "I_2000",
    3000: "H_3000",
    4000: "G_4000",
    5000: "F_5000",
    6000: "E_6000",
    7000: "D_7000",
}
NO_DATA = 255
HS_UNIT = 0.05  # metres per byte step: 0 to 12.7 m
DIR_UNIT = 360 / 255

Point = tuple[float, float]
Ring = list[Point]
Edge = tuple[Callable[[Point], bool], Callable[[Point, Point], Point]]


# ------------------------------------------------------------------ sources


def download(names: Iterable[str], src: Path) -> None:
    src.mkdir(parents=True, exist_ok=True)
    with httpx.Client(timeout=120, follow_redirects=True) as http:
        for name in names:
            path = src / f"{name}.geojson"
            if path.exists():
                continue
            resp = http.get(f"{NE_URL}{name}.geojson")
            resp.raise_for_status()
            path.write_bytes(resp.content)


def rings_of(geojson: dict[str, Any]) -> list[list[Ring]]:
    """Every polygon as a list of rings (outer first, then holes)."""
    out: list[list[Ring]] = []
    for feat in geojson["features"]:
        g = feat["geometry"]
        if g is None:
            continue
        polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
        for poly in polys:
            out.append([[(float(x), float(y)) for x, y, *_ in ring] for ring in poly])
    return out


# ------------------------------------------------------------------ geometry


def clip(ring: Ring, box: Sequence[float]) -> Ring:
    """Sutherland-Hodgman clip of a ring against an axis-aligned box."""
    x0, y0, x1, y1 = box
    edges: tuple[Edge, ...] = (
        (lambda p: p[0] >= x0, lambda a, b: _at_x(a, b, x0)),
        (lambda p: p[0] <= x1, lambda a, b: _at_x(a, b, x1)),
        (lambda p: p[1] >= y0, lambda a, b: _at_y(a, b, y0)),
        (lambda p: p[1] <= y1, lambda a, b: _at_y(a, b, y1)),
    )
    pts = ring
    for inside, cross in edges:
        if not pts:
            break
        res: Ring = []
        prev = pts[-1]
        for cur in pts:
            if inside(cur):
                if not inside(prev):
                    res.append(cross(prev, cur))
                res.append(cur)
            elif inside(prev):
                res.append(cross(prev, cur))
            prev = cur
        pts = res
    return pts


def _at_x(a: tuple[float, float], b: tuple[float, float], x: float) -> tuple[float, float]:
    t = (x - a[0]) / (b[0] - a[0])
    return (x, a[1] + t * (b[1] - a[1]))


def _at_y(a: tuple[float, float], b: tuple[float, float], y: float) -> tuple[float, float]:
    t = (y - a[1]) / (b[1] - a[1])
    return (a[0] + t * (b[0] - a[0]), y)


def simplify(ring: Ring, tol: float) -> Ring:
    """Douglas-Peucker for a closed ring: split at the point farthest from the start."""
    if len(ring) < 4:
        return ring
    ax, ay = ring[0]
    far = max(range(len(ring)), key=lambda k: (ring[k][0] - ax) ** 2 + (ring[k][1] - ay) ** 2)
    if far == 0:
        return ring
    return _dp(ring[: far + 1], tol)[:-1] + _dp(ring[far:] + ring[:1], tol)[:-1]


def _dp(ring: Ring, tol: float) -> Ring:
    """Douglas-Peucker on an open line, iterative so long coasts do not recurse deeply."""
    if len(ring) < 3:
        return ring
    keep = [False] * len(ring)
    keep[0] = keep[-1] = True
    stack = [(0, len(ring) - 1)]
    while stack:
        i, j = stack.pop()
        ax, ay = ring[i]
        bx, by = ring[j]
        dx, dy = bx - ax, by - ay
        norm = math.hypot(dx, dy) or 1e-12
        best, idx = 0.0, -1
        for k in range(i + 1, j):
            px, py = ring[k]
            d = abs(dy * px - dx * py + bx * ay - by * ax) / norm
            if d > best:
                best, idx = d, k
        if best > tol and idx > 0:
            keep[idx] = True
            stack += [(i, idx), (idx, j)]
    return [p for p, k in zip(ring, keep, strict=True) if k]


def ring_area(ring: Ring) -> float:
    return (
        abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1], strict=True)))
        / 2
    )


def encode(ring: Ring) -> list[int]:
    """Flat [lon, lat, lon, lat, ...] in thousandths of a degree."""
    flat: list[int] = []
    last = None
    for x, y in ring:
        q = (round(x * 1000), round(y * 1000))
        if q != last:
            flat += q
            last = q
    return flat


def prepare(polys: list[list[Ring]], tol: float, min_area: float) -> list[list[list[int]]]:
    out: list[list[list[int]]] = []
    for poly in polys:
        rings: list[list[int]] = []
        for n, ring in enumerate(poly):
            r = simplify(clip(ring, BBOX), tol)
            if len(r) < 4 or ring_area(r) < min_area:
                if n == 0:
                    break  # outer ring gone: drop the polygon and its holes
                continue
            rings.append(encode(r))
        if rings:
            out.append(rings)
    return out


def inside(x: float, y: float, polys: list[list[Ring]]) -> bool:
    hit = False
    for poly in polys:
        for ring in poly:
            j = len(ring) - 1
            for i in range(len(ring)):
                xi, yi = ring[i]
                xj, yj = ring[j]
                if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
                    hit = not hit
                j = i
    return hit


# ------------------------------------------------------------------ builders


def build_base(src: Path, out: Path) -> dict[str, Any]:
    download(["ne_10m_land", *(f"ne_10m_bathymetry_{v}" for v in DEPTHS.values())], src)
    land = rings_of(json.loads((src / "ne_10m_land.geojson").read_text(encoding="utf-8")))
    land = [p for p in land if any(_touches(r) for r in p[:1])]
    depth = {}
    for metres, name in DEPTHS.items():
        geo = json.loads((src / f"ne_10m_bathymetry_{name}.geojson").read_text(encoding="utf-8"))
        polys = [p for p in rings_of(geo) if _touches(p[0])]
        depth[str(metres)] = prepare(polys, tol=0.012, min_area=0.002)
    base = {
        "bbox": BBOX,
        "unit": 0.001,
        "land": prepare(land, tol=0.006, min_area=0.0004),
        "depth": depth,
        "sources": [
            "Garis pantai dan pita kedalaman: Natural Earth 1:10m (domain publik)",
        ],
    }
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(base, separators=(",", ":")), encoding="utf-8")
    return base


def _touches(ring: Ring) -> bool:
    xs = [p[0] for p in ring]
    ys = [p[1] for p in ring]
    x0, y0, x1, y1 = BBOX
    return max(xs) >= x0 and min(xs) <= x1 and max(ys) >= y0 and min(ys) <= y1


def _decode(flat: list[int]) -> Ring:
    return [(flat[k] / 1000, flat[k + 1] / 1000) for k in range(0, len(flat), 2)]


def grid() -> tuple[list[float], list[float]]:
    x0, y0, x1, y1 = BBOX
    nx = round((x1 - x0) / STEP) + 1
    ny = round((y1 - y0) / STEP) + 1
    lons = [round(x0 + i * STEP, 3) for i in range(nx)]
    lats = [round(y1 - j * STEP, 3) for j in range(ny)]  # north to south, like the screen
    return lons, lats


def build_waves(
    c: Client,
    base_path: Path,
    out: Path,
    start_local: datetime,
    hours: int = 72,
    utc_offset: int = 7,
) -> dict[str, Any]:
    """Hourly wave field for `hours` hours from `start_local` (naive local time)."""
    base = json.loads(base_path.read_text(encoding="utf-8"))
    land = [[_decode(r) for r in poly] for poly in base["land"]]
    lons, lats = grid()
    cells = [(j, i) for j in range(len(lats)) for i in range(len(lons))]
    sea = [(j, i) for j, i in cells if not inside(lons[i], lats[j], land)]
    t0 = start_local - timedelta(hours=utc_offset)
    first, last = t0.date(), (t0 + timedelta(hours=hours)).date()
    nx, ny = len(lons), len(lats)
    hs = bytearray([NO_DATA]) * (nx * ny * hours)
    dr = bytearray([NO_DATA]) * (nx * ny * hours)
    for k in range(0, len(sea), 100):
        batch = sea[k : k + 100]
        body: Any = c.get(
            MARINE_URL,
            {
                "latitude": ",".join(str(lats[j]) for j, _ in batch),
                "longitude": ",".join(str(lons[i]) for _, i in batch),
                "hourly": "wave_height,wave_direction",
                "start_date": first.isoformat(),
                "end_date": last.isoformat(),
                "timezone": "GMT",
            },
        )
        answers = body if isinstance(body, list) else [body]
        for (j, i), ans in zip(batch, answers, strict=True):
            times = ans["hourly"]["time"]
            h_vals = ans["hourly"]["wave_height"]
            d_vals = ans["hourly"]["wave_direction"]
            begin = times.index(t0.strftime("%Y-%m-%dT%H:%M"))
            for t in range(hours):
                h, d = h_vals[begin + t], d_vals[begin + t]
                if h is None or d is None:
                    continue
                at = t * nx * ny + j * nx + i
                hs[at] = min(NO_DATA - 1, round(h / HS_UNIT))
                dr[at] = round((d % 360) / DIR_UNIT) % 255
    field = {
        "start": start_local.isoformat(timespec="minutes"),
        "utc_offset": utc_offset,
        "hours": hours,
        "lon0": lons[0],
        "lat0": lats[0],
        "step": STEP,
        "nx": nx,
        "ny": ny,
        "no_data": NO_DATA,
        "hs_unit": HS_UNIT,
        "dir_unit": DIR_UNIT,
        "hs": base64.b64encode(bytes(hs)).decode(),
        "dir": base64.b64encode(bytes(dr)).decode(),
        "source": "Tinggi dan arah gelombang per jam: Open-Meteo Marine API (CC BY 4.0)",
    }
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = out.with_suffix(".tmp")
    tmp.write_text(json.dumps(field, separators=(",", ":")), encoding="utf-8")
    tmp.replace(out)
    return field


def build_live(c: Client, static: Path, data: Path, start_local: datetime) -> dict[str, Any]:
    """The next 72 hours of the wave field, written next to the live snapshots.

    Run by `mercu forecast` every 6 hours, so the chart on the landing page
    always shows the same hours as the per-port forecasts."""
    field = build_waves(c, static / "geo" / "base.json", data / "live" / "waves.json", start_local)
    return field


def run(data: Path, static: Path, day: date) -> None:
    src = data / "geo-src"
    build_base(src, static / "geo" / "base.json")
    start = datetime(day.year, day.month, day.day)
    geo_dir = static / "geo"
    build_waves(
        Client.default(), geo_dir / "base.json", geo_dir / f"waves-{day.isoformat()}.json", start
    )
