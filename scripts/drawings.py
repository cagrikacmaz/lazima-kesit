"""Survey-drawing versions of the project photos.

Single, thin, continuous lines in spruce on charred black, rendered at twice the
photo's pixel size so the lines stay sharp on high-density screens. The drawing
is registered to the photo: same framing, same aspect, so the cut line can show
one beside the other.

Pipeline
  1. texture suppression   rolling guidance filter (removes wood grain, keeps edges)
  2. 2x upscale            all edge work happens at output resolution
  3. Canny                 colour gradient, non-maximum suppression, hysteresis
  4. thinning              close tiny gaps, Zhang-Suen skeleton, one pixel wide
  5. vectorise             split the skeleton at junctions into strokes; each stroke
                           ends exactly on its junction's centre, so joints stay clean
  6. clean-up              drop spurs, short strays, small loops and any stroke that
                           only doubles a stronger one running beside it
  7. render                smoothed, anti-aliased strokes at 4x, averaged down to 2x

Setup (once):  python -m venv .venv
               .venv/Scripts/python -m pip install -r scripts/requirements.txt
Run:           .venv/Scripts/python scripts/drawings.py [name ...] [--review]
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src" / "assets" / "photos"
OUT = ROOT / "src" / "assets" / "drawings"
REVIEW = ROOT / ".work" / "drawings"

CHAR = np.array([0x0D, 0x0C, 0x0B], np.float32)  # RGB
SPRUCE = np.array([0xD9, 0xC3, 0xA0], np.float32)

DEFAULTS = dict(
    rgf_space=4.0,  # rolling guidance: spatial sigma (photo px); grain finer than this goes
    rgf_color=24.0,  # rolling guidance: range sigma (0-255)
    rgf_iter=5,
    pre_blur=1.2,  # gaussian sigma at 2x before Canny
    chroma=2.2,  # weight of colour (a, b) gradients against lightness
    hi_pct=90.0,  # Canny high threshold = this percentile of gradient magnitude
    lo_ratio=0.45,  # Canny low threshold = hi * lo_ratio
    close=3,  # gap closing before thinning (2x px)
    min_piece=140,  # connected skeleton pieces with fewer pixels go
    spur=30,  # side branches shorter than this go (2x px)
    min_len=150,  # free-standing strokes shorter than this go (2x px)
    loop_min=220,  # closed loops with a shorter perimeter go (knots, bolt heads)
    curly_len=260,  # strokes shorter than this with a free end ...
    curly=0.72,  # ... go when chord / length falls below this (wiggly = texture)
    double=10,  # a stroke running within this distance of a stronger one is a double
    double_frac=0.6,  # ... for at least this share of its length
    smooth=3.0,  # gaussian sigma along each stroke before fitting (2x px)
    fit=4.0,  # Douglas-Peucker tolerance: how far a straight line may leave the edge (2x px)
    snap_deg=9.0,  # neighbouring segments turning less than this ...
    snap_dev=5.0,  # ... and bending less than this (2x px) become one straight line
    short=0.02,  # segments shorter than this share of the width go, unless they join two longer lines
    chain_deg=22.0,  # strokes meeting at a junction within this angle of straight on are joined
    curve_len=0.025,  # curves: at least this share of the width long ...
    curve_step=24.0,  # ... measured every this many px (2x) ...
    curve_turn=9.0,  # ... turning at least this much in total ...
    curve_kink=22.0,  # ... never more than this per step (that is a corner) ...
    curve_steady=0.75,  # ... and the same way for this share of the steps
    zig_len=0.04,  # stair-step runs of segments shorter than this share of the width ...
    zig_tol=0.012,  # ... that stay within this share of the width of their chord become the chord
    bridge=0.035,  # gaps up to this share of the width between two segments on one line are closed
    bridge_deg=4.0,  # ... when the two directions differ by less than this
    max_connector=0.06,  # a chain of short segments longer than this share of the width is not a connector
    tiny_frag=0.035,  # connected fragments shorter in total than this share of the width go
    edge_zone=0.2,  # outer band of the frame ...
    edge_frag=0.12,  # ... where loose fragments shorter than this share of the width go
    main_len=0.07,  # main lines: at least this share of the width long ...
    main_pct=45.0,  # ... and stronger than this percentile of all lines
    beside=12,  # secondary lines within this distance (2x px) of a main line, along their length, go
    main_width=6,  # main line width on the 4x canvas (3 px at 2x, 1.5 px at 1x)
    width=4,  # secondary line width on the 4x canvas (2 px at 2x, 1 px at 1x)
    second_alpha=0.6,  # secondary line opacity
    erase=None,  # (x, y, w, h) in photo px to blank out, e.g. a watermark
    max_side=0,  # scale large sources down to this before drawing (0: keep)
)

# name -> (source file relative to SRC, overrides)
OLD_SITE = dict(erase=(0, 0, 250, 62))  # photos from the old website carry a "lazima." mark top left

IG = "instagram/lazima-ig-"
PHOTOS: dict[str, tuple[str, dict]] = {
    # From Lazima's Instagram
    "ig-01": (f"{IG}01-edirne-cihannuma-kubbe.jpg", {}),
    "ig-02": (f"{IG}02-sermayecik-cati.jpg", dict(max_side=1800)),
    "ig-03": (f"{IG}03-edirne-clt-istif.jpg", dict(max_side=1800)),
    "ig-04": (f"{IG}04-edirne-arz-odasi-kubbe.jpg", dict(short=0.012, hi_pct=87.0, bridge=0.05, bridge_deg=8.0)),
    "ig-05": (f"{IG}05-edirne-kubbe-detay.jpg", {}),
    "ig-06": (f"{IG}06-edirne-kubbe-montaj.jpg", {}),
    # From the old website
    "tersane-istanbul-01": ("tersane-istanbul-01.png", OLD_SITE),
    "tersane-istanbul-03": ("tersane-istanbul-03.png", OLD_SITE),
    "tersane-istanbul-04": ("tersane-istanbul-04.png", OLD_SITE),
    "tersane-istanbul-05": ("tersane-istanbul-05.png", OLD_SITE),
    "tersane-istanbul-08": ("tersane-istanbul-08.png", OLD_SITE),
    "antalya-caglarca-01": ("antalya-caglarca-01.png", OLD_SITE),
    "antalya-caglarca-02": ("antalya-caglarca-02.png", OLD_SITE),
    "antalya-caglarca-03": ("antalya-caglarca-03.png", OLD_SITE),
    "antalya-caglarca-04": ("antalya-caglarca-04.png", OLD_SITE),
    "gurkoy-01": ("gurkoy-01.png", OLD_SITE),
    "gurkoy-02": ("gurkoy-02.png", OLD_SITE),
    "gurkoy-10": ("gurkoy-10.png", OLD_SITE),
    "gurkoy-13": ("gurkoy-13.png", OLD_SITE),
}

NB = [(-1, -1), (-1, 0), (-1, 1), (0, 1), (1, 1), (1, 0), (1, -1), (0, -1)]  # clockwise ring
NB4_FIRST = [(-1, 0), (0, 1), (1, 0), (0, -1), (-1, -1), (-1, 1), (1, 1), (1, -1)]


# ---------------------------------------------------------------- raster stages


def suppress_texture(bgr: np.ndarray, o: dict) -> np.ndarray:
    return cv2.ximgproc.rollingGuidanceFilter(
        bgr, d=-1, sigmaColor=o["rgf_color"], sigmaSpace=o["rgf_space"], numOfIter=o["rgf_iter"]
    )


def edges(lab2x: np.ndarray, o: dict) -> tuple[np.ndarray, np.ndarray]:
    """Canny on a colour gradient: each pixel takes the Lab channel whose gradient
    is strongest, so grey steel against tan timber counts as an edge even where
    their brightness is the same."""
    g = cv2.GaussianBlur(lab2x, (0, 0), o["pre_blur"]).astype(np.float32)
    best_dx = best_dy = best = None
    for i, gain in enumerate((1.0, o["chroma"], o["chroma"])):
        dx = cv2.Sobel(g[..., i], cv2.CV_32F, 1, 0, ksize=3) * gain
        dy = cv2.Sobel(g[..., i], cv2.CV_32F, 0, 1, ksize=3) * gain
        m = cv2.magnitude(dx, dy)
        if best is None:
            best_dx, best_dy, best = dx, dy, m
        else:
            pick = m > best
            best_dx = np.where(pick, dx, best_dx)
            best_dy = np.where(pick, dy, best_dy)
            best = np.maximum(m, best)
    hi = float(np.percentile(best, o["hi_pct"]))
    dx16 = np.clip(best_dx, -32767, 32767).astype(np.int16)
    dy16 = np.clip(best_dy, -32767, 32767).astype(np.int16)
    e = cv2.Canny(dx16, dy16, hi * o["lo_ratio"], hi, L2gradient=True)
    return e, best


def skeleton(e: np.ndarray, o: dict) -> np.ndarray:
    if o["close"] > 1:
        k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (o["close"], o["close"]))
        e = cv2.morphologyEx(e, cv2.MORPH_CLOSE, k)
    sk = cv2.ximgproc.thinning(e, thinningType=cv2.ximgproc.THINNING_ZHANGSUEN)
    # Whole skeleton pieces smaller than this are specks: bolt heads, knots, dust.
    n, lab, stats, _ = cv2.connectedComponentsWithStats(sk, connectivity=8)
    keep = np.zeros(n, bool)
    keep[1:] = stats[1:, cv2.CC_STAT_AREA] >= o["min_piece"]
    return keep[lab]


def shift(a: np.ndarray, dy: int, dx: int) -> np.ndarray:
    """out[y, x] = a[y + dy, x + dx], zero outside."""
    h, w = a.shape
    out = np.zeros_like(a)
    out[max(-dy, 0) : h - max(dy, 0), max(-dx, 0) : w - max(dx, 0)] = a[
        max(dy, 0) : h - max(-dy, 0), max(dx, 0) : w - max(-dx, 0)
    ]
    return out


# ------------------------------------------------------------------- vectorise


class Stroke:
    __slots__ = ("pts", "closed", "ends", "strength")

    def __init__(self, pts, closed, ends, strength):
        self.pts = pts  # (n, 2) float32, x/y at 2x
        self.closed = closed
        self.ends = ends  # number of ends attached to a junction (0-2)
        self.strength = strength


def trace(sk: np.ndarray, mag: np.ndarray) -> list[Stroke]:
    """Split a one-pixel skeleton into strokes between junctions and free ends."""
    h, w = sk.shape
    s8 = sk.astype(np.int8)
    ring = [shift(s8, dy, dx) for dy, dx in NB]
    crossings = sum(np.abs(ring[i] - ring[(i + 1) % 8]) for i in range(8)) // 2
    junc = sk & (crossings >= 3)
    seg = sk & ~junc

    nj, jlab = cv2.connectedComponents(junc.astype(np.uint8), connectivity=8)
    jy, jx = np.nonzero(junc)
    jl = jlab[jy, jx]
    cnt = np.bincount(jl, minlength=nj).astype(np.float32)
    cnt[cnt == 0] = 1
    cx = np.bincount(jl, weights=jx, minlength=nj) / cnt
    cy = np.bincount(jl, weights=jy, minlength=nj) / cnt

    segn = sum(shift(seg.astype(np.int8), dy, dx) for dy, dx in NB) * seg
    seen = np.zeros_like(seg)
    segl = seg.tolist()
    seenl = seen.tolist()
    jlabl = jlab.tolist()

    def junction_at(y: int, x: int) -> int:
        for dy, dx in NB:
            yy, xx = y + dy, x + dx
            if 0 <= yy < h and 0 <= xx < w and jlabl[yy][xx] > 0:
                return jlabl[yy][xx]
        return 0

    def walk(y: int, x: int) -> list[tuple[int, int]]:
        path = [(x, y)]
        seenl[y][x] = True
        while True:
            for dy, dx in NB4_FIRST:
                yy, xx = y + dy, x + dx
                if 0 <= yy < h and 0 <= xx < w and segl[yy][xx] and not seenl[yy][xx]:
                    y, x = yy, xx
                    seenl[y][x] = True
                    path.append((x, y))
                    break
            else:
                return path

    strokes: list[Stroke] = []

    def add(path, closed):
        if len(path) < 2:
            return
        p = np.array(path, np.float32)
        ends = 0
        if not closed:
            a = junction_at(int(p[0, 1]), int(p[0, 0]))
            b = junction_at(int(p[-1, 1]), int(p[-1, 0]))
            if a:
                p = np.vstack([[cx[a], cy[a]], p]).astype(np.float32)
                ends += 1
            if b:
                p = np.vstack([p, [cx[b], cy[b]]]).astype(np.float32)
                ends += 1
        xs = np.clip(p[:, 0].astype(int), 0, w - 1)
        ys = np.clip(p[:, 1].astype(int), 0, h - 1)
        strokes.append(Stroke(p, closed, ends, float(np.median(mag[ys, xs]))))

    sy, sx = np.nonzero(seg & (segn <= 1))
    for y, x in zip(sy.tolist(), sx.tolist()):
        if not seenl[y][x]:
            add(walk(y, x), False)
    # What is left starts mid-stroke: true loops, or strokes whose ends were taken
    # by a crossing. Walk both ways from the start and only close real loops.
    ly, lx = np.nonzero(seg)
    for y, x in zip(ly.tolist(), lx.tolist()):
        if seenl[y][x]:
            continue
        fwd = walk(y, x)
        seenl[y][x] = False
        back = walk(y, x)
        path = back[::-1] + fwd[1:]
        (x0, y0), (x1, y1) = path[0], path[-1]
        add(path, len(path) > 8 and abs(x0 - x1) <= 1 and abs(y0 - y1) <= 1)
    return strokes


def length(p: np.ndarray) -> float:
    return float(np.sum(np.hypot(*np.diff(p, axis=0).T))) if len(p) > 1 else 0.0


def clean(strokes: list[Stroke], shape: tuple[int, int], o: dict) -> list[Stroke]:
    kept = []
    for s in strokes:
        L = length(s.pts)
        if s.closed and L < o["loop_min"]:
            continue
        if not s.closed and s.ends == 0 and L < o["min_len"]:
            continue
        if not s.closed and s.ends == 1 and L < o["spur"]:
            continue
        # A small loop hanging off a junction (both ends on the same centre).
        if not s.closed and s.ends == 2 and L < o["loop_min"] and np.allclose(s.pts[0], s.pts[-1]):
            continue
        # Short curly strokes are grain, knots and stains, not structure.
        if not s.closed and s.ends < 2 and L < o["curly_len"]:
            chord = float(np.hypot(*(s.pts[-1] - s.pts[0])))
            if chord / max(L, 1) < o["curly"]:
                continue
        kept.append((L, s))

    # Doubles: walk from the most important stroke down; a stroke that mostly runs
    # inside the band of strokes already kept is a second outline of the same edge.
    kept.sort(key=lambda t: -t[0] * t[1].strength)
    band = np.zeros(shape, np.uint8)
    out = []
    d = o["double"]
    for L, s in kept:
        q = s.pts.astype(np.int32)
        inner = q[min(d, len(q) // 3) : max(len(q) - d, len(q) // 3 + 1)]  # ignore ends near junctions
        if len(inner):
            ys = np.clip(inner[:, 1], 0, shape[0] - 1)
            xs = np.clip(inner[:, 0], 0, shape[1] - 1)
            if band[ys, xs].mean() / 255 > o["double_frac"]:
                continue
        cv2.polylines(band, [q], s.closed, 255, 2 * d + 1)
        out.append(s)
    return out


def smooth(p: np.ndarray, sigma: float, closed: bool) -> np.ndarray:
    if sigma <= 0 or len(p) < 5:
        return p
    r = int(3 * sigma)
    x = np.arange(-r, r + 1, dtype=np.float32)
    k = np.exp(-(x * x) / (2 * sigma * sigma))
    k /= k.sum()
    pad = np.pad(p, ((r, r), (0, 0)), mode="wrap" if closed else "edge")
    q = np.stack([np.convolve(pad[:, i], k, mode="valid") for i in range(2)], axis=1)
    if not closed:
        q[0], q[-1] = p[0], p[-1]  # keep joints on their junction centres
    return q.astype(np.float32)


def turn_deg(a: np.ndarray, b: np.ndarray, c: np.ndarray) -> float:
    """Change of direction at b on the way a -> b -> c, in degrees."""
    u, v = b - a, c - b
    nu, nv = np.hypot(*u), np.hypot(*v)
    if nu < 1e-6 or nv < 1e-6:
        return 0.0
    cos = float(np.clip(np.dot(u, v) / (nu * nv), -1, 1))
    return float(np.degrees(np.arccos(cos)))


def off_line(p: np.ndarray, a: np.ndarray, b: np.ndarray) -> float:
    d = b - a
    n = np.hypot(*d)
    if n < 1e-6:
        return float(np.hypot(*(p - a)))
    return float(abs(d[0] * (a[1] - p[1]) - d[1] * (a[0] - p[0])) / n)


def snap_polyline(q: np.ndarray, o: dict) -> np.ndarray:
    """Remove vertices where the line barely turns, so a slightly bent run
    becomes one straight segment."""
    pts = [q[0]]
    for i in range(1, len(q) - 1):
        if turn_deg(pts[-1], q[i], q[i + 1]) < o["snap_deg"] and off_line(q[i], pts[-1], q[i + 1]) < o["snap_dev"]:
            continue
        pts.append(q[i])
    pts.append(q[-1])
    return np.array(pts, np.float32)


def unzig(q: np.ndarray, o: dict, w: int) -> np.ndarray:
    """Replace stair-step runs (short segments turning left, right, left ...) by
    the straight line through them. Occluded background members trace as stairs;
    the line they stand for is the chord."""
    n = len(q)
    if n < 4:
        return q
    zig_len, tol = o["zig_len"] * w, o["zig_tol"] * w
    seg = np.hypot(*np.diff(q, axis=0).T)
    d = np.diff(q, axis=0)
    cross = np.sign(d[:-1, 0] * d[1:, 1] - d[:-1, 1] * d[1:, 0])  # turn at vertex k+1
    out = [q[0]]
    s = 0
    while s < n - 1:
        e = s + 1
        best = s + 1
        while e < n - 1 and seg[e - 1] < zig_len and seg[e] < zig_len:
            if e - s >= 2 and cross[e - 1] == cross[e - 2]:
                break
            e += 1
            if max(off_line(q[k], q[s], q[e]) for k in range(s + 1, e)) > tol:
                break
            best = e
        if best - s >= 3:
            out.append(q[best])
            s = best
        else:
            out.append(q[s + 1])
            s += 1
    return np.array(out, np.float32)


def resample(p: np.ndarray, step: float) -> np.ndarray:
    """Points every `step` px along a polyline."""
    d = np.hypot(*np.diff(p, axis=0).T)
    s = np.concatenate([[0], np.cumsum(d)])
    if s[-1] < step * 2:
        return p
    t = np.arange(0, s[-1], step)
    return np.stack([np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])], axis=1).astype(np.float32)


def is_curve(q: np.ndarray, o: dict, w: int) -> bool:
    """A stroke that bends steadily one way (an arch, a ring), not a straight run
    and not a corner."""
    if length(q) < o["curve_len"] * w:
        return False
    r = resample(q, o["curve_step"])
    if len(r) < 6:
        return False
    ang = np.degrees(np.unwrap(np.arctan2(*np.diff(r, axis=0).T[::-1])))
    turns = np.diff(ang)
    total = float(turns.sum())
    if abs(total) < o["curve_turn"] or np.abs(turns).max() > o["curve_kink"]:
        return False
    moving = turns[np.abs(turns) > 0.4]
    if len(moving) == 0:
        return False
    return float((np.sign(moving) == np.sign(total)).mean()) >= o["curve_steady"]


def chain(strokes: list[Stroke], o: dict) -> list[Stroke]:
    """Join strokes that run on through a junction (an arch crossed by a purlin is
    traced as many short pieces). Two ends meeting at one junction centre and
    pointing on in nearly the same direction become one stroke."""

    def key(p):
        return (round(float(p[0]), 1), round(float(p[1]), 1))

    def tangent(p: np.ndarray, at_end: bool) -> np.ndarray:
        q = p[::-1] if at_end else p
        k = min(len(q) - 1, 14)
        v = q[0] - q[k]  # pointing out of the stroke at this end
        n = np.hypot(*v)
        return v / n if n > 1e-6 else v

    items = [s for s in strokes]
    for _ in range(8):
        nodes: dict = {}
        for i, s in enumerate(items):
            if s is None or s.closed or s.ends == 0 or len(s.pts) < 6:
                continue
            nodes.setdefault(key(s.pts[0]), []).append((i, False))
            nodes.setdefault(key(s.pts[-1]), []).append((i, True))
        used: set = set()
        changed = False
        for ends in nodes.values():
            pairs = []
            for a in range(len(ends)):
                for b in range(a + 1, len(ends)):
                    (i, ei), (j, ej) = ends[a], ends[b]
                    if i == j or i in used or j in used:
                        continue
                    cos = float(np.dot(tangent(items[i].pts, ei), tangent(items[j].pts, ej)))
                    if cos < -np.cos(np.radians(o["chain_deg"])):  # nearly opposite: one runs on into the other
                        pairs.append((cos, i, ei, j, ej))
            for cos, i, ei, j, ej in sorted(pairs):
                if i in used or j in used:
                    continue
                pi = items[i].pts if ei else items[i].pts[::-1]  # ends at the node
                pj = items[j].pts[::-1] if ej else items[j].pts  # starts at the node
                joined = np.vstack([pi, pj[1:]])
                si, sj = items[i], items[j]
                items[i] = Stroke(joined, False, si.ends + sj.ends - 2, max(si.strength, sj.strength))
                items[j] = None
                used.update((i, j))
                changed = True
        items = [s for s in items if s is not None]
        if not changed:
            break
    return items


def chaikin(p: np.ndarray, rounds: int) -> np.ndarray:
    """Corner cutting: a few rounds turn a polyline into a smooth curve, ends kept."""
    for _ in range(rounds):
        a, b = p[:-1], p[1:]
        mid = np.empty((len(a) * 2, 2), np.float32)
        mid[0::2] = 0.75 * a + 0.25 * b
        mid[1::2] = 0.25 * a + 0.75 * b
        p = np.vstack([p[:1], mid, p[-1:]])
    return p


def fit_lines(strokes: list[Stroke], o: dict, w: int) -> tuple[list[list[np.ndarray]], list[np.ndarray]]:
    """Straight strokes become straight segments (smoothing, Douglas-Peucker,
    snapping); strokes with steady curvature stay curves (Chaikin smoothed)."""
    segs = []
    curves = []
    for s in strokes:
        q = smooth(s.pts, o["smooth"], s.closed)
        if len(q) < 2:
            continue
        if not s.closed and is_curve(q, o, w):
            c = cv2.approxPolyDP(q.reshape(-1, 1, 2).astype(np.float32), 1.2, False).reshape(-1, 2)
            curves.append(chaikin(c, 3))
            continue
        q = cv2.approxPolyDP(q.reshape(-1, 1, 2).astype(np.float32), o["fit"], s.closed).reshape(-1, 2)
        if s.closed:
            q = np.vstack([q, q[:1]])
        q = snap_polyline(unzig(snap_polyline(q, o), o, w), o)
        for i in range(len(q) - 1):
            if np.hypot(*(q[i + 1] - q[i])) > 1:
                segs.append([q[i].copy(), q[i + 1].copy()])
    return segs, curves


def prune_curves(curves: list[np.ndarray], shape: tuple[int, int], o: dict) -> list[np.ndarray]:
    h, w = shape
    z = o["edge_zone"]
    out = []
    for c in curves:
        L = length(c)
        cx, cy = c.mean(axis=0)
        outer = cx < z * w or cx > (1 - z) * w or cy < z * h or cy > (1 - z) * h
        if L < o["curve_len"] * w or (outer and L < 2 * o["curve_len"] * w):
            continue
        out.append(c)
    return out


def merge_through(segs: list, o: dict) -> list:
    """Where two segments meet end to end in (almost) the same direction, also across
    a junction, replace them with one straight line from end to end."""

    def key(p):
        return (round(float(p[0]), 1), round(float(p[1]), 1))

    for _ in range(12):
        nodes: dict = {}
        for i, sg in enumerate(segs):
            nodes.setdefault(key(sg[0]), []).append((i, 0))
            nodes.setdefault(key(sg[1]), []).append((i, 1))
        changed = False
        used: set = set()
        for ends in nodes.values():
            if len(ends) < 2:
                continue
            pairs = []
            for x in range(len(ends)):
                for y in range(x + 1, len(ends)):
                    (i, ei), (j, ej) = ends[x], ends[y]
                    if i == j or i in used or j in used:
                        continue
                    far_i, node, far_j = segs[i][1 - ei], segs[i][ei], segs[j][1 - ej]
                    t = turn_deg(far_i, node, far_j)
                    if t < o["snap_deg"] and off_line(node, far_i, far_j) < o["snap_dev"]:
                        pairs.append((t, i, ei, j, ej))
            for t, i, ei, j, ej in sorted(pairs):
                if i in used or j in used:
                    continue
                segs[i] = [segs[i][1 - ei], segs[j][1 - ej]]
                segs[j] = None
                used.update((i, j))
                changed = True
        segs = [sg for sg in segs if sg is not None]
        if not changed:
            break
    return segs


def bridge(segs: list, o: dict, w: int) -> list:
    """Close small gaps in a straight edge: two long segments on one line, end to
    end with a short gap (a crossing member broke the trace), become one."""
    gap, short = o["bridge"] * w, o["short"] * w
    segs = [sg for sg in segs]
    for _ in range(6):
        idx = [i for i, sg in enumerate(segs) if sg is not None and seg_len(sg) >= short]
        changed = False
        for a in range(len(idx)):
            i = idx[a]
            if segs[i] is None:
                continue
            for b in range(a + 1, len(idx)):
                j = idx[b]
                if segs[j] is None or segs[i] is None:
                    continue
                si, sj = segs[i], segs[j]
                done = False
                for ei in (0, 1):
                    for ej in (0, 1):
                        if float(np.hypot(*(si[ei] - sj[ej]))) > gap:
                            continue
                        far_i, far_j = si[1 - ei], sj[1 - ej]
                        if turn_deg(far_i, si[ei], sj[ej]) > o["bridge_deg"] or turn_deg(si[ei], sj[ej], far_j) > o["bridge_deg"]:
                            continue
                        if off_line(si[ei], far_i, far_j) > o["snap_dev"] or off_line(sj[ej], far_i, far_j) > o["snap_dev"]:
                            continue
                        segs[i] = [far_i, far_j]
                        segs[j] = None
                        changed = done = True
                        break
                    if done:
                        break
        segs = [sg for sg in segs if sg is not None]
        if not changed:
            break
    return segs


def seg_len(sg) -> float:
    return float(np.hypot(*(sg[1] - sg[0])))


def seg_strength(sg, mag: np.ndarray) -> float:
    h, w = mag.shape
    t = np.linspace(0.1, 0.9, 12)[:, None]
    p = sg[0] * (1 - t) + sg[1] * t
    xs = np.clip(p[:, 0].astype(int), 0, w - 1)
    ys = np.clip(p[:, 1].astype(int), 0, h - 1)
    return float(np.median(mag[ys, xs]))


def ipt(p) -> tuple[int, int]:
    return int(round(float(p[0]))), int(round(float(p[1])))


def prune_segments(segs: list, shape: tuple[int, int], o: dict) -> list:
    """Fewer, longer lines. A short segment stays only when it joins two longer
    lines; small loose fragments, and somewhat larger ones near the edges, go."""
    h, w = shape
    short = o["short"] * w
    long_mask = np.zeros(shape, np.uint8)
    for sg in segs:
        if seg_len(sg) >= short:
            cv2.line(long_mask, ipt(sg[0]), ipt(sg[1]), 255, 7)

    def touches(p) -> bool:
        x, y = ipt(p)
        return long_mask[min(max(y, 0), h - 1), min(max(x, 0), w - 1)] > 0

    # Short segments are judged as chains: a run of short pieces between two long
    # lines is a connector (a bevel, a joint) and stays; a run hanging free goes.
    longs = [sg for sg in segs if seg_len(sg) >= short]
    shorts = [sg for sg in segs if seg_len(sg) < short]
    parent = list(range(len(shorts)))

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    by_end: dict = {}
    for i, sg in enumerate(shorts):
        for p in sg:
            k = (round(float(p[0])), round(float(p[1])))
            if k in by_end:
                parent[find(i)] = find(by_end[k])
            else:
                by_end[k] = i
    contacts: dict = {}
    length_of: dict = {}
    for k, i in by_end.items():
        r = find(i)
        if touches(np.array(k, np.float32)):
            contacts.setdefault(r, set()).add(k)
    for i, sg in enumerate(shorts):
        r = find(i)
        length_of[r] = length_of.get(r, 0.0) + seg_len(sg)

    def connector(r: int) -> bool:
        pts = list(contacts.get(r, ()))
        if len(pts) < 2 or length_of[r] > o["max_connector"] * w:
            return False
        a = np.array(pts, np.float32)
        return float(np.max(np.hypot(*(a[:, None, :] - a[None, :, :]).transpose(2, 0, 1)))) > 6

    kept = longs + [sg for i, sg in enumerate(shorts) if connector(find(i))]

    mask = np.zeros(shape, np.uint8)
    for sg in kept:
        cv2.line(mask, ipt(sg[0]), ipt(sg[1]), 255, 5)
    n, lab, _, cents = cv2.connectedComponentsWithStats(mask, connectivity=8)
    total = np.zeros(n)
    owner = []
    for sg in kept:
        x, y = ipt((sg[0] + sg[1]) / 2)
        c = lab[min(max(y, 0), h - 1), min(max(x, 0), w - 1)]
        owner.append(c)
        total[c] += seg_len(sg)
    z = o["edge_zone"]
    out = []
    for sg, c in zip(kept, owner):
        cx, cy = cents[c]
        outer = cx < z * w or cx > (1 - z) * w or cy < z * h or cy > (1 - z) * h
        if total[c] < o["tiny_frag"] * w or (outer and total[c] < o["edge_frag"] * w):
            continue
        out.append(sg)
    return out


def render_segments(
    segs: list, mag: np.ndarray, shape: tuple[int, int], o: dict, curves: list | None = None
) -> tuple[np.ndarray, int]:
    """Two weights, like a survey sheet: main members wide and full strength,
    everything else thinner and dimmer. Drawn at 4x and averaged down to 2x."""
    h, w = shape
    curves = curves or []
    if not segs:
        return np.zeros(shape, np.float32), 0
    st = np.array([seg_strength(sg, mag) for sg in segs])
    st_cut = np.percentile(st, o["main_pct"])

    def curve_strength(c: np.ndarray) -> float:
        r = resample(c, 8)
        xs = np.clip(r[:, 0].astype(int), 0, w - 1)
        ys = np.clip(r[:, 1].astype(int), 0, h - 1)
        return float(np.median(mag[ys, xs]))

    curve_main = [length(c) >= o["main_len"] * w and curve_strength(c) >= st_cut for c in curves]
    ln = np.array([seg_len(sg) for sg in segs])
    main = (ln >= o["main_len"] * w) & (st >= np.percentile(st, o["main_pct"]))

    # A thin line running right beside a main line only doubles it.
    band = np.zeros(shape, np.uint8)
    for sg, m in zip(segs, main):
        if m:
            cv2.line(band, ipt(sg[0]), ipt(sg[1]), 255, 2 * o["beside"] + 1)
    keep = []
    for sg, m in zip(segs, main):
        if not m:
            hits = 0
            for t in (0.2, 0.5, 0.8):
                x, y = ipt(sg[0] * (1 - t) + sg[1] * t)
                hits += band[min(max(y, 0), h - 1), min(max(x, 0), w - 1)] > 0
            if hits == 3:
                continue
        keep.append((sg, m))
    segs = [k[0] for k in keep]
    main = np.array([k[1] for k in keep])
    canvas = np.zeros((h * 2, w * 2), np.uint8)
    bits = 4

    def c(p):
        return tuple(int(v) for v in np.round(((p + 0.5) * 2 - 0.5) * (1 << bits)))

    for is_main in (False, True):  # secondary first, main lines on top
        width = o["main_width"] if is_main else o["width"]
        val = 255 if is_main else int(round(255 * o["second_alpha"]))
        for sg, m in zip(segs, main):
            if m == is_main:
                cv2.line(canvas, c(sg[0]), c(sg[1]), val, width, cv2.LINE_AA, bits)
        for cv_, m in zip(curves, curve_main):
            if m == is_main:
                pts = np.round(((cv_ + 0.5) * 2 - 0.5) * (1 << bits)).astype(np.int32)
                cv2.polylines(canvas, [pts], False, val, width, cv2.LINE_AA, bits)
    cov = cv2.resize(canvas, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    return cov, int(main.sum()) + int(sum(curve_main))


# ------------------------------------------------------------------------- main


def drawing(src: Path, opts: dict, debug: dict | None = None) -> tuple[np.ndarray, dict]:
    o = {**DEFAULTS, **opts}
    bgr = cv2.imread(str(src), cv2.IMREAD_COLOR)
    if bgr is None:
        raise SystemExit(f"cannot read {src}")
    if o["max_side"] and max(bgr.shape[:2]) > o["max_side"]:
        f = o["max_side"] / max(bgr.shape[:2])
        bgr = cv2.resize(bgr, None, fx=f, fy=f, interpolation=cv2.INTER_AREA)
    flat = suppress_texture(bgr, o)
    lab = cv2.cvtColor(flat, cv2.COLOR_BGR2LAB)
    h, w = lab.shape[:2]
    lab2x = cv2.resize(lab, (w * 2, h * 2), interpolation=cv2.INTER_CUBIC)
    e, mag = edges(lab2x, o)
    if o["erase"]:
        x, y, ew, eh = (v * 2 for v in o["erase"])
        e[y : y + eh, x : x + ew] = 0
    sk = skeleton(e, o)
    strokes = trace(sk, mag)
    kept = clean(strokes, sk.shape, o)
    straight, curves = fit_lines(chain(kept, o), o, sk.shape[1])
    fitted = merge_through(straight, o)
    segs = bridge(prune_segments(fitted, sk.shape, o), o, sk.shape[1])
    curves = prune_curves(curves, sk.shape, o)
    if debug is not None:
        debug.update(fitted=fitted, segs=segs)
    cov, n_main = render_segments(segs, mag, sk.shape, o, curves)
    if debug is not None:
        debug.update(edges=e, skeleton=sk, flat=flat)
    rgb = CHAR + cov[..., None] * (SPRUCE - CHAR)
    out = np.clip(rgb + 0.5, 0, 255).astype(np.uint8)
    stats = dict(size=f"{w * 2}x{h * 2}", strokes=f"{len(kept)}/{len(strokes)}", lines=f"{len(segs)}+{len(curves)} curves ({n_main} main)", ink=f"{(cov > 0.25).mean() * 100:.1f}%")
    return cv2.cvtColor(out, cv2.COLOR_RGB2BGR), stats


def review(name: str, src: Path, img: np.ndarray, crop, debug: dict) -> None:
    """1:1 crop of the 2x drawing, the same region of the photo, and an overview."""
    REVIEW.mkdir(parents=True, exist_ok=True)
    h, w = img.shape[:2]
    cx, cy, cw, ch = crop or (w // 2 - 700, h // 2 - 450, 1400, 900)
    cv2.imwrite(str(REVIEW / f"{name}-crop.png"), img[cy : cy + ch, cx : cx + cw])
    photo = cv2.imread(str(src), cv2.IMREAD_COLOR)
    p2 = cv2.resize(photo, (w, h), interpolation=cv2.INTER_CUBIC)[cy : cy + ch, cx : cx + cw]
    cv2.imwrite(str(REVIEW / f"{name}-crop-photo.png"), p2)
    cut = img[cy : cy + ch, cx : cx + cw].copy()
    at = int(cw * 0.58)
    cut[:, at:] = p2[:, at:]
    cut[:, at - 1 : at + 1] = (0x20, 0x3A, 0xFF)  # laser, BGR
    cv2.imwrite(str(REVIEW / f"{name}-crop-cut.png"), cut)
    cv2.imwrite(str(REVIEW / f"{name}-overview.png"), cv2.resize(img, (w // 2, h // 2), interpolation=cv2.INTER_AREA))
    if debug:
        e = debug["edges"][cy : cy + ch, cx : cx + cw]
        cv2.imwrite(str(REVIEW / f"{name}-debug-canny.png"), e)
        # Pruning at half size: dropped lines red, kept lines white.
        dbg = np.zeros((h // 2, w // 2, 3), np.uint8)
        half = lambda p: (int(p[0] / 2), int(p[1] / 2))
        for sg in debug.get("fitted", []):
            cv2.line(dbg, half(sg[0]), half(sg[1]), (40, 40, 200), 1, cv2.LINE_AA)
        for sg in debug.get("segs", []):
            cv2.line(dbg, half(sg[0]), half(sg[1]), (230, 230, 230), 1, cv2.LINE_AA)
        cv2.imwrite(str(REVIEW / f"{name}-debug-prune.png"), dbg)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("names", nargs="*")
    ap.add_argument("--review", action="store_true", help="write crops to .work/drawings")
    ap.add_argument("--crop", type=int, nargs=4, metavar=("X", "Y", "W", "H"))
    ap.add_argument("--set", nargs="*", default=[], help="override, e.g. hi_pct=90 close=3")
    args = ap.parse_args()

    over = {}
    for kv in args.set:
        k, v = kv.split("=", 1)
        base = DEFAULTS[k]
        over[k] = type(base)(float(v)) if isinstance(base, (int, float)) else eval(v)
    names = args.names or list(PHOTOS)
    OUT.mkdir(parents=True, exist_ok=True)
    for name in names:
        if name not in PHOTOS:
            sys.exit(f"unknown photo {name}")
        rel, opts = PHOTOS[name]
        src = SRC / rel
        debug: dict = {}
        img, stats = drawing(src, {**opts, **over}, debug)
        # Lossless WebP: line art compresses far better than PNG, nothing is lost.
        dst = OUT / f"{name}-cizim.webp"
        cv2.imwrite(str(dst), img, [cv2.IMWRITE_WEBP_QUALITY, 101])
        print(name, stats, "->", dst.relative_to(ROOT))
        if args.review:
            review(name, src, img, tuple(args.crop) if args.crop else None, debug)


if __name__ == "__main__":
    main()
