"""Chart ground for the pages: depth contours drawn like a nautical chart.

Each port gets its own small, made-up bathymetry. The coast runs across the
frame on the side the port faces away from (Pelabuhanratu faces south-west,
so its land sits top-right), with a headland that carries the light. Depth
contours follow the coast and grow smoother the deeper they are, the way
real isobaths do. Everything is seeded by the port code, so a page always
draws the same chart. The output is plain SVG, a few kilobytes, with no
script.

None of this is survey data. The pages say so: it is a picture of the kind
of water a fisher leaves from, not something to navigate by.
"""

from __future__ import annotations

import hashlib
import math
import random
from dataclasses import dataclass
from functools import cache

from mercu.ports import PORTS, Port

# Light characteristics in chart notation, one per port. Illustrative: they
# are plausible for a harbour light of this size, not copied from a light list.
LIGHTS: dict[str, str] = {
    "pelabuhanratu": "Fl(2) W 10s 18m 12M",
    "karangsong": "Fl W 5s 14m 9M",
    "batang": "Fl(3) W 12s 12m 8M",
    "sadeng": "LFl W 8s 30m 14M",
    "prigi": "Fl(2+1) W 15s 24m 12M",
    "pasangkayu": "Oc W 6s 11m 8M",
}

# The same, said in words for the guide page.
LIGHT_WORDS: dict[str, str] = {
    "pelabuhanratu": "Dua kilat putih tiap 10 detik",
    "karangsong": "Satu kilat putih tiap 5 detik",
    "batang": "Tiga kilat putih tiap 12 detik",
    "sadeng": "Satu kilat panjang tiap 8 detik, dari tanjung tinggi",
    "prigi": "Dua kilat, lalu satu kilat, tiap 15 detik",
    "pasangkayu": "Terang, padam sebentar, tiap 6 detik",
}

LEVELS = (2, 5, 10, 20, 50, 100)
# Offsets of each contour from the coast, as a share of the frame's extent
# along the sea direction. Gaps widen offshore, as the shelf drops away.
OFFSETS = (0.07, 0.16, 0.28, 0.44, 0.66, 0.94)
SMOOTH = (2.0, 3.5, 6.0, 9.0, 13.0, 18.0)  # deeper contours are smoother
FILLS = {2: "#CCE0E9", 5: "#E0ECF1", 10: "#EEF5F8"}
LAND = "#EFE7D2"
INK = "#0B2545"
CONTOUR = "#6E97AA"
SOUNDING = "#4F7385"
MAGENTA = "#A3195B"
N = 140  # samples along the coast
PRIME = "\u2032"  # the minutes mark


@dataclass(frozen=True)
class Light:
    """Where the light ended up on a drawn chart, in frame pixels."""

    x: float
    y: float
    notation: str


def _seed(code: str) -> int:
    return int(hashlib.sha256(code.encode()).hexdigest()[:12], 16)


def coord(value: float, axis: str) -> str:
    """-6.987, 'lat' -> 06 degrees 59 minutes S, written the chart way."""
    hemi = ("S" if value < 0 else "N") if axis == "lat" else ("W" if value < 0 else "E")
    v = abs(value)
    deg = int(v)
    minutes = round((v - deg) * 60)
    if minutes == 60:
        deg, minutes = deg + 1, 0
    width = 2 if axis == "lat" else 3
    return f"{deg:0{width}d}°{minutes:02d}{PRIME} {hemi}"


def port_of(code: str) -> Port:
    return next(p for p in PORTS if p.code == code)


def _smooth(values: list[float], sigma: float) -> list[float]:
    r = max(1, int(sigma * 3))
    weights = [math.exp(-(k * k) / (2 * sigma * sigma)) for k in range(-r, r + 1)]
    n = len(values)
    out = []
    for i in range(n):
        acc = wsum = 0.0
        for k, w in zip(range(-r, r + 1), weights, strict=True):
            j = min(n - 1, max(0, i + k))
            acc += values[j] * w
            wsum += w
        out.append(acc / wsum)
    return out


class _Noise:
    """Smooth 1D noise: a few sines with seeded frequencies and phases."""

    def __init__(self, rng: random.Random, octaves: int = 4) -> None:
        self.terms = [
            (rng.uniform(0.6, 1.0) / (k + 1), rng.uniform(1.0, 2.2) * (k + 1), rng.uniform(0, 6.3))
            for k in range(octaves)
        ]

    def __call__(self, t: float) -> float:
        return sum(a * math.sin(f * t * math.tau + p) for a, f, p in self.terms)


@dataclass(frozen=True)
class _Geometry:
    w: float
    h: float
    rot: float  # degrees, clockwise on screen
    ext: float  # half extent of the frame along the sea direction
    us: tuple[float, ...]
    curves: tuple[tuple[float, ...], ...]  # coast, then one per level
    headland_u: float
    shoal: tuple[float, float, float] | None  # u, v, radius


def _rotation(port: Port) -> float:
    # Local "down" is the sea; rotate it to face the port's coast bearing.
    return float(port.coast_bearing_deg - 180)


@cache
def _geometry(code: str, w: int, h: int, land: float, slide: float = 0.0) -> _Geometry:
    port = port_of(code)
    rng = random.Random(_seed(code))
    rot = _rotation(port)
    r = math.radians(rot)
    ext = (abs(w * math.sin(r)) + abs(h * math.cos(r))) / 2
    half = math.hypot(w, h) / 2 + 40
    us = [-half + 2 * half * i / (N - 1) for i in range(N)]

    base = -ext + land * 2 * ext
    noise = _Noise(rng)
    head_u = (rng.uniform(-0.18, 0.12) + slide) * half
    head_w = rng.uniform(0.07, 0.11) * half
    head_h = rng.uniform(0.16, 0.24) * ext
    bay_u = head_u + rng.choice((-1, 1)) * rng.uniform(0.25, 0.4) * half
    bay_w = rng.uniform(0.14, 0.22) * half
    bay_h = rng.uniform(0.06, 0.1) * ext
    coast = []
    for u in us:
        t = u / (2 * half)
        v = base + 0.05 * ext * noise(t)
        v += head_h * math.exp(-(((u - head_u) / head_w) ** 2))
        v -= bay_h * math.exp(-(((u - bay_u) / bay_w) ** 2))
        coast.append(v)

    curves = [coast]
    prev = coast
    for i, off in enumerate(OFFSETS):
        wobble = _Noise(rng, 3)
        amp = 0.025 * ext * (1 + i * 0.35)
        sm = _smooth(coast, SMOOTH[i] * N / 140)
        line = [s + off * ext + amp * wobble(u / (2 * half)) for s, u in zip(sm, us, strict=True)]
        gap = 0.035 * ext
        line = [max(a, b + gap) for a, b in zip(line, prev, strict=True)]
        curves.append(line)
        prev = line

    shoal = None
    if rng.random() < 0.85:
        su = head_u + rng.choice((-1, 1)) * rng.uniform(0.12, 0.22) * half
        idx = min(range(N), key=lambda k: abs(us[k] - su))
        sv = (curves[2][idx] + curves[3][idx]) / 2
        shoal = (su, sv, rng.uniform(0.028, 0.04) * ext * 2)
    return _Geometry(
        float(w), float(h), rot, ext, tuple(us), tuple(tuple(c) for c in curves), head_u, shoal
    )


def _to_screen(g: _Geometry, u: float, v: float) -> tuple[float, float]:
    r = math.radians(g.rot)
    x = u * math.cos(r) - v * math.sin(r)
    y = u * math.sin(r) + v * math.cos(r)
    return g.w / 2 + x, g.h / 2 + y


def _to_local(g: _Geometry, x: float, y: float) -> tuple[float, float]:
    r = math.radians(g.rot)
    dx, dy = x - g.w / 2, y - g.h / 2
    return dx * math.cos(r) + dy * math.sin(r), -dx * math.sin(r) + dy * math.cos(r)


def _at(g: _Geometry, curve: tuple[float, ...], u: float) -> float:
    us = g.us
    if u <= us[0]:
        return curve[0]
    if u >= us[-1]:
        return curve[-1]
    step = us[1] - us[0]
    i = int((u - us[0]) / step)
    t = (u - us[i]) / step
    return curve[i] * (1 - t) + curve[i + 1] * t


def depth_at(g: _Geometry, x: float, y: float) -> float | None:
    """Depth in metres at a frame point, or None on land."""
    u, v = _to_local(g, x, y)
    edges = [_at(g, c, u) for c in g.curves]
    if v < edges[0]:
        return None
    depths = (0.0, *map(float, LEVELS))
    for i in range(len(edges) - 1):
        if v < edges[i + 1]:
            t = (v - edges[i]) / max(1e-6, edges[i + 1] - edges[i])
            return depths[i] + t * (depths[i + 1] - depths[i])
    return LEVELS[-1] + (v - edges[-1]) / g.ext * 120


def _path(points: list[tuple[float, float]], close: bool = False) -> str:
    cells: list[str] = []
    for x, y in points:
        cell = f"{x:.0f} {y:.0f}"
        if not cells or cells[-1] != cell:
            cells.append(cell)
    out = "M" + "L".join(cells)
    return out + (" Z" if close else "")


def _visible(g: _Geometry, curve: tuple[float, ...]) -> list[tuple[float, float]]:
    """Screen points of an open contour, trimmed to just past the frame."""
    pts = [_to_screen(g, u, v) for u, v in zip(g.us, curve, strict=True)]
    pad = 40

    def inside(p: tuple[float, float]) -> bool:
        return -pad <= p[0] <= g.w + pad and -pad <= p[1] <= g.h + pad

    keep = [
        p
        for i, p in enumerate(pts)
        if inside(p) or (i > 0 and inside(pts[i - 1])) or (i + 1 < len(pts) and inside(pts[i + 1]))
    ]
    return keep or pts[:2]


def _landward(g: _Geometry, curve: tuple[float, ...]) -> str:
    far = -max(g.w, g.h) * 2
    pts = [_to_screen(g, u, v) for u, v in zip(g.us, curve, strict=True)]
    pts += [_to_screen(g, g.us[-1], far), _to_screen(g, g.us[0], far)]
    return _path(pts, close=True)


def _blob(g: _Geometry, u: float, v: float, rad: float, grow: float, seed: int) -> str:
    rng = random.Random(seed)
    phases = [rng.uniform(0, 6.3) for _ in range(3)]
    pts = []
    for k in range(36):
        a = math.tau * k / 36
        rr = (
            rad
            * grow
            * (1 + 0.18 * math.sin(2 * a + phases[0]) + 0.1 * math.sin(3 * a + phases[1]))
        )
        pts.append(_to_screen(g, u + rr * math.cos(a) * 1.6, v + rr * math.sin(a)))
    return _path(pts, close=True)


def _inside(x: float, y: float, rects: tuple[tuple[float, float, float, float], ...]) -> bool:
    return any(rx <= x <= rx + rw and ry <= y <= ry + rh for rx, ry, rw, rh in rects)


def light_position(code: str, w: int, h: int, land: float = 0.3, slide: float = 0.0) -> Light:
    g = _geometry(code, w, h, land, slide)
    u = g.headland_u
    v = _at(g, g.curves[0], u) - 0.03 * g.ext
    x, y = _to_screen(g, u, v)
    return Light(x, y, LIGHTS.get(code, ""))


@cache
def port_chart(
    code: str,
    w: int,
    h: int,
    *,
    land: float = 0.3,
    exclude: tuple[tuple[float, float, float, float], ...] = (),
    soundings: int = 8,
    labels: bool = True,
    light: bool = True,
    sector: bool = False,
    night: bool = False,
    title: str = "",
    slide: float = 0.0,
    deepest: int = 100,
) -> str:
    """An inline SVG chart of the water off one port.

    `exclude` lists frame rectangles (x, y, w, h) where text will sit, so
    soundings and contour labels stay out of the way. `night` draws only
    faint lines for a dark ground.
    """
    g = _geometry(code, w, h, land, slide)
    clip = f"c-{code}-{w}x{h}{'-n' if night else ''}"
    parts = [
        f'<svg class="chart" viewBox="0 0 {w} {h}" preserveAspectRatio="xMidYMid slice" '
        f'aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">',
        f'<defs><clipPath id="{clip}"><rect width="{w}" height="{h}"/></clipPath></defs>',
        f'<g clip-path="url(#{clip})">',
    ]
    if night:
        for i, curve in enumerate(g.curves[1:]):
            pts = _visible(g, curve)
            op = 0.16 - i * 0.015
            parts.append(
                f'<path d="{_path(pts)}" fill="none" stroke="#9FB8CC" stroke-opacity="{op:.3f}" '
                f'stroke-width="1"/>'
            )
        coast = _visible(g, g.curves[0])
        parts.append(
            f'<path d="{_path(coast)}" fill="none" stroke="#9FB8CC" stroke-opacity="0.3" '
            f'stroke-width="1"/>'
        )
        parts.append("</g></svg>")
        return "".join(parts)

    # Shallow water tints, shallowest last, then the land on top.
    for i in (2, 1, 0):
        parts.append(f'<path d="{_landward(g, g.curves[i + 1])}" fill="{FILLS[LEVELS[i]]}"/>')
    if g.shoal:
        su, sv, sr = g.shoal
        seed = _seed(code) + 7
        parts.append(f'<path d="{_blob(g, su, sv, sr, 2.2, seed)}" fill="{FILLS[5]}"/>')
        parts.append(f'<path d="{_blob(g, su, sv, sr, 1.0, seed)}" fill="{FILLS[2]}"/>')
        parts.append(
            f'<path d="{_blob(g, su, sv, sr, 2.2, seed)}" fill="none" stroke="{CONTOUR}" '
            f'stroke-width="0.8" stroke-dasharray="1.5 2.5"/>'
        )
    for level, curve in zip(LEVELS, g.curves[1:], strict=True):
        if level > deepest:
            break
        pts = _visible(g, curve)
        parts.append(
            f'<path d="{_path(pts)}" fill="none" stroke="{CONTOUR}" stroke-width="0.8" '
            f'stroke-opacity="0.75"/>'
        )
    parts.append(
        f'<path d="{_landward(g, g.curves[0])}" fill="{LAND}" stroke="{INK}" stroke-width="1"/>'
    )

    texts: list[str] = []
    taken: list[tuple[float, float]] = []

    def free(x: float, y: float, gap: float = 46) -> bool:
        margin = 18
        if not (margin < x < w - margin and margin < y < h - margin):
            return False
        if _inside(x, y, exclude):
            return False
        return all(math.hypot(x - a, y - b) > gap for a, b in taken)

    if labels:
        # One depth label per contour, set into a gap in the line.
        for level, curve in zip(LEVELS, g.curves[1:], strict=True):
            if level > deepest:
                break
            order = sorted(range(N), key=lambda k: abs(k - N * 0.62))
            for k in order:
                x, y = _to_screen(g, g.us[k], curve[k])
                if free(x, y, 60):
                    taken.append((x, y))
                    texts.append(
                        f'<text class="chart-depth" x="{x:.1f}" y="{y + 3.5:.1f}" '
                        f'text-anchor="middle">{level}</text>'
                    )
                    break

    if soundings:
        rng = random.Random(_seed(code) + 1)
        placed = tries = 0
        while placed < soundings and tries < soundings * 40:
            tries += 1
            x, y = rng.uniform(0, w), rng.uniform(0, h)
            dep = depth_at(g, x, y)
            if dep is None or dep < 1.5 or not free(x, y, 58):
                continue
            taken.append((x, y))
            placed += 1
            texts.append(
                f'<text class="chart-sounding" x="{x:.1f}" y="{y:.1f}" '
                f'text-anchor="middle">{round(dep)}</text>'
            )
        if g.shoal:
            sx, sy = _to_screen(g, g.shoal[0], g.shoal[1])
            if free(sx, sy, 20):
                texts.append(
                    f'<text class="chart-sounding" x="{sx:.1f}" y="{sy + 3:.1f}" '
                    f'text-anchor="middle">1</text>'
                )

    if light and code in LIGHTS:
        lp = light_position(code, w, h, land, slide)
        sea = math.radians(g.rot + 90)  # direction of the sea on screen
        if sector:
            for rad, dash in ((min(w, h) * 0.16, "2 5"), (min(w, h) * 0.25, "")):
                a0, a1 = sea - 1.15, sea + 1.15
                x0, y0 = lp.x + rad * math.cos(a0), lp.y + rad * math.sin(a0)
                x1, y1 = lp.x + rad * math.cos(a1), lp.y + rad * math.sin(a1)
                style = f' stroke-dasharray="{dash}"' if dash else ' stroke-opacity="0.55"'
                parts.append(
                    f'<path d="M{x0:.1f} {y0:.1f} A{rad:.1f} {rad:.1f} 0 0 1 {x1:.1f} {y1:.1f}" '
                    f'fill="none" stroke="{MAGENTA}" stroke-width="0.9"{style}/>'
                )
        # The chart flare: a teardrop from the light, pointing out to sea.
        ang = math.degrees(sea) - 35
        parts.append(
            f'<g transform="translate({lp.x:.1f} {lp.y:.1f}) rotate({ang:.1f})">'
            f'<path d="M3 0 C8 -4 20 -4 24 0 C20 4 8 4 3 0 Z" fill="{MAGENTA}" '
            f'fill-opacity="0.85"/></g>'
        )
        parts.append(f'<circle cx="{lp.x:.1f}" cy="{lp.y:.1f}" r="2.6" fill="{INK}"/>')
        if not _inside(lp.x, lp.y + 22, exclude):
            anchor = "start" if lp.x < w * 0.6 else "end"
            dx = 10 if anchor == "start" else -10
            texts.append(
                f'<text class="chart-light" x="{lp.x + dx:.1f}" y="{lp.y + 22:.1f}" '
                f'text-anchor="{anchor}">{lp.notation}</text>'
            )
    if title:
        texts.append(f'<text class="chart-name" x="16" y="{h - 16}">{title}</text>')
    parts.extend(texts)
    parts.append("</g></svg>")
    return "".join(parts)
