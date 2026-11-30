#!/usr/bin/env python3
"""build_poles.py — the pole line beside the highway, pole by pole.

Douglas's brief: the 55 kV "north line" out of the Nooksack Hydroelectric plant
runs down SR-542, and every individual pole should carry the head design that
was actually standing in the selected decade -- the old raptor-hazard
"backward 4" crossarm early, the modern "]"-with-a-hyphen davit construction
late. Same treatment on SR-9, SR-20 and the I-5 corridor.

What this script decides is WHERE a pole stands and WHEN it was last rebuilt.
What each head LOOKS like is a runtime table (live/js/poles.js, mirrored in
ue5 ACPoleLibrary) so the era switch is instant and the geometry is shared.

Placement, best evidence first:
  1. mapped power=pole / power=tower nodes inside the road corridor -> exact
  2. mapped power=line / minor_line geometry -> poles interpolated at span
  3. everything else -> infilled at span on the dominant side, on real ground

Rebuild vintage: a real line is never uniform. Utilities reconductor in
programme segments over decades, so each pole gets a deterministic rebuild year
drawn from a seeded hash biased by how near it is to town. In 1955 the whole
line is backward-4; in 2015 most of it is davit with genuine stragglers left.

Writes live/data/poles_<stage>.json.

Usage:  python tools/geo/build_poles.py [stage ...]
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CACHE = os.path.join(HERE, "cache")
DATA = os.path.join(ROOT, "live", "data")

sys.path.insert(0, HERE)
from build_track import R_EARTH, enu_factory, hav  # noqa: E402

CORRIDOR_M = 140.0     # how far off the centreline a pole still counts as "ours"
SPAN_M = 62.0          # 55 kV wood-pole span on mountain two-lane
SPAN_JITTER = 0.18     # spans are surveyed to terrain, never metronomic
MIN_GAP_M = 26.0       # dedupe distance along the route

# Head designs, oldest first. `since` is the year the design starts being built.
# The two anchors are Douglas's own descriptions; the rungs between them are a
# documented best guess at how a Puget-country 55 kV line actually aged.
POLE_ERAS = [
    (1900, "crossarm_pin_4"),      # single wood arm + knee brace = "backward 4",
                                   # pin insulators upright, tight phase spacing
    (1935, "crossarm_pin_4_tall"),  # same head, taller class, neutral added
    (1958, "crossarm_pin_4_double"),  # buck arm where the line picks up a tap
    (1972, "crossarm_post_low"),   # porcelain post insulators, arm still braced
    (1986, "crossarm_susp_v"),     # suspension strings hung BELOW the arm
    (1996, "armless_retrofit"),    # first raptor work: covers, wider spacing
    (2004, "davit_vertical"),      # the "]" -- three offset davit arms, one side
    (2014, "davit_wide_avian"),    # wide vertical, perch discouragers
    (2021, "composite_vertical"),  # composite shaft, flight diverters on spans
]


def hash01(*parts):
    """Deterministic 0..1 from ints -- same poles every build, every machine."""
    h = 2166136261
    for p in parts:
        h ^= int(p) & 0xFFFFFFFF
        h = (h * 16777619) & 0xFFFFFFFF
    return h / 4294967295.0


def load_track(stage):
    p = os.path.join(DATA, f"track_{stage}.json")
    if not os.path.isfile(p):
        return None
    with open(p, "r", encoding="utf-8") as f:
        return json.load(f)


def load_power():
    out = {"poles": [], "lines": []}
    for fn in sorted(os.listdir(CACHE)):
        if not fn.startswith("osm_power_"):
            continue
        with open(os.path.join(CACHE, fn), "r", encoding="utf-8") as f:
            d = json.load(f)
        out["poles"].extend(d.get("poles", []))
        out["lines"].extend(d.get("lines", []))
    return out


def build(stage):
    tr = load_track(stage)
    if tr is None:
        print(f"[{stage}] no track_{stage}.json yet -- skipping")
        return
    n = tr["count"]
    lat = [v / 100000.0 for v in tr["lat"]]
    lon = [v / 100000.0 for v in tr["lon"]]
    road_z = [v / 4.0 for v in tr["roadZ"]]
    offsets = tr["offsets"]
    corridor = tr["corridor"]
    step = tr["stepM"]
    lat0, lon0 = tr["origin"]["lat"], tr["origin"]["lon"]
    to_xy, _ = enu_factory(lat0, lon0)
    pts = [to_xy(lon[i], lat[i]) for i in range(n)]

    hx, hy = [0.0] * n, [0.0] * n
    for i in range(n):
        a, b = pts[max(0, i - 1)], pts[min(n - 1, i + 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        m = math.hypot(dx, dy) or 1.0
        hx[i], hy[i] = dx / m, dy / m

    def to_track(x, y):
        """world metres -> (sample index, signed lateral offset) or None."""
        best, bd = None, 1e18
        for i in range(n):
            d = (pts[i][0] - x) ** 2 + (pts[i][1] - y) ** 2
            if d < bd:
                bd, best = d, i
        if bd > (CORRIDOR_M * 3) ** 2:
            return None
        i = best
        dx, dy = x - pts[i][0], y - pts[i][1]
        lateral = -hy[i] * dx + hx[i] * dy      # + = left of travel
        along = hx[i] * dx + hy[i] * dy
        if abs(lateral) > CORRIDOR_M:
            return None
        return (i + along / step, lateral)

    # spatial hash so to_track is not O(n) per candidate
    CELL = 200.0
    buckets = {}
    for i, (x, y) in enumerate(pts):
        buckets.setdefault((int(x // CELL), int(y // CELL)), []).append(i)

    def to_track_fast(x, y):
        cx, cy = int(x // CELL), int(y // CELL)
        cand = []
        for gx in (cx - 1, cx, cx + 1):
            for gy in (cy - 1, cy, cy + 1):
                cand.extend(buckets.get((gx, gy), ()))
        if not cand:
            return None
        i = min(cand, key=lambda k: (pts[k][0] - x) ** 2 + (pts[k][1] - y) ** 2)
        dx, dy = x - pts[i][0], y - pts[i][1]
        lateral = -hy[i] * dx + hx[i] * dy
        along = hx[i] * dx + hy[i] * dy
        if abs(lateral) > CORRIDOR_M:
            return None
        return (i + along / step, lateral)

    power = load_power()
    found = []          # (s_index_float, lateral, source)

    for nd in power["poles"]:
        if "lon" not in nd:
            continue
        r = to_track_fast(*to_xy(nd["lon"], nd["lat"]))
        if r:
            found.append((r[0], r[1], 1))       # 1 = mapped pole node
    n_mapped = len(found)

    for ln in power["lines"]:
        g = ln.get("geometry") or []
        if len(g) < 2:
            continue
        xy = [to_xy(p["lon"], p["lat"]) for p in g]
        # walk the mapped conductor, dropping a pole every span
        acc = 0.0
        for a, b in zip(xy, xy[1:]):
            seglen = math.dist(a, b)
            if seglen < 1e-6:
                continue
            t = (SPAN_M - acc) if acc < SPAN_M else 0.0
            while t < seglen:
                px = a[0] + (b[0] - a[0]) * (t / seglen)
                py = a[1] + (b[1] - a[1]) * (t / seglen)
                r = to_track_fast(px, py)
                if r:
                    found.append((r[0], r[1], 2))   # 2 = interpolated on a line
                t += SPAN_M
            acc = (acc + seglen) % SPAN_M
    n_line = len(found) - n_mapped

    found.sort(key=lambda p: p[0])
    kept = []
    for s, lateral, src in found:
        if kept and (s - kept[-1][0]) * step < MIN_GAP_M:
            continue
        kept.append((s, lateral, src))

    # which side does the mapped evidence prefer? infill agrees with it.
    left = sum(1 for _, lateral, _ in kept if lateral > 0)
    side = 1.0 if left * 2 >= len(kept) else -1.0
    typical = ([abs(lateral) for _, lateral, _ in kept] or [14.0])
    typical.sort()
    stand_off = min(28.0, max(9.0, typical[len(typical) // 2]))

    # infill every gap wider than two spans
    filled = []
    prev_s = 0.0
    stream = kept + [(float(n - 1), side * stand_off, 0)]
    for s, lateral, src in stream:
        gap_m = (s - prev_s) * step
        if gap_m > SPAN_M * 2:
            k = int(gap_m // SPAN_M)
            for j in range(1, k):
                jitter = (hash01(int(prev_s), j, 7) - 0.5) * 2 * SPAN_JITTER
                ss = prev_s + (j + jitter) * SPAN_M / step
                if ss >= s:
                    break
                wob = (hash01(int(ss), j, 11) - 0.5) * 5.0
                filled.append((ss, side * stand_off + wob, 3))  # 3 = infilled
        filled.append((s, lateral, src))
        prev_s = s
    filled.sort(key=lambda p: p[0])

    # ground height under each pole, read off the DEM corridor ribbon
    def ground_at(s, lateral):
        i = min(n - 1, max(0, int(round(s))))
        oi = 0
        while oi < len(offsets) - 2 and offsets[oi + 1] < lateral:
            oi += 1
        a, b = offsets[oi], offsets[min(oi + 1, len(offsets) - 1)]
        ta = corridor[oi][i] / 4.0
        tb = corridor[min(oi + 1, len(offsets) - 1)][i] / 4.0
        t = 0.0 if b == a else (lateral - a) / (b - a)
        t = min(max(t, 0.0), 1.0)
        return road_z[i] + ta + (tb - ta) * t

    S, LAT, DZ, YEAR, HGT, KIND = [], [], [], [], [], []
    town_s = towns_along(tr)
    for idx, (s, lateral, src) in enumerate(filled):
        i = min(n - 1, max(0, int(round(s))))
        gz = ground_at(s, lateral)
        # near town the line is rebuilt sooner and more often
        d_town = min((abs(s - t) * step for t in town_s), default=1e9)
        urban = max(0.0, 1.0 - d_town / 6000.0)
        r = hash01(idx, i, 3)
        # programme segments: neighbours share a vintage
        seg = int(s * step // 2400)
        rs = hash01(seg, 17)
        year = 1918 + int((rs * 0.72 + r * 0.28) * 96 + urban * 22)
        year = min(2026, year)
        kind = 0
        for k, (since, _) in enumerate(POLE_ERAS):
            if year >= since:
                kind = k
        h = 10.5 + hash01(idx, 5) * 3.5 + urban * 1.5
        S.append(round(s * step, 1))
        LAT.append(round(lateral, 2))
        DZ.append(round(gz, 2))
        YEAR.append(year)
        HGT.append(round(h, 2))
        KIND.append(src)

    out = {
        "id": stage,
        "source": {
            "poles": "OpenStreetMap contributors (ODbL) where mapped",
            "ground": "USGS 3DEP via The National Map (public domain)",
        },
        "spanM": SPAN_M,
        "side": "left" if side > 0 else "right",
        "count": len(S),
        "designs": [d for _, d in POLE_ERAS],
        "designSince": [y for y, _ in POLE_ERAS],
        "s": S,            # metres along the route
        "lat": LAT,        # signed lateral offset, metres (+ = left of travel)
        "z": DZ,           # ground elevation at the pole butt, metres
        "rebuilt": YEAR,   # last rebuild vintage -> which head it wears
        "h": HGT,          # pole height above ground, metres
        "prov": KIND,      # 1 mapped pole · 2 on a mapped line · 3 infilled
    }
    os.makedirs(DATA, exist_ok=True)
    p = os.path.join(DATA, f"poles_{stage}.json")
    with open(p, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))
    kb = os.path.getsize(p) / 1024
    n_fill = sum(1 for k in KIND if k == 3)
    print(f"[{stage}] {len(S)} poles on the {out['side']} "
          f"({n_mapped} mapped nodes, {n_line} on mapped conductor, "
          f"{n_fill} infilled) · stand-off {stand_off:.0f} m")
    print(f"  vintages {min(YEAR)}-{max(YEAR)} -> "
          f"{len(set(KIND))} provenance classes · {kb:.0f} KB")


def towns_along(tr):
    """Sample indices where the route passes a named-place cluster.

    Cheap proxy: the OSM way name changes and the posted limit drops. Both
    happen at settlements, which is where a utility rebuilds first."""
    lim = tr.get("limitNow") or []
    out = []
    for i in range(1, len(lim)):
        if lim[i] and lim[i - 1] and lim[i] < lim[i - 1] and lim[i] <= 35:
            out.append(i)
    return out


if __name__ == "__main__":
    stages = sys.argv[1:] or ["baker_stjoe", "nooksack_sr9", "skagit_sr20",
                              "harborview_i5"]
    for st in stages:
        build(st)
