#!/usr/bin/env python3
"""build_river.py - the Nooksack, projected into the road's own frame.

Douglas: "accurately model the curve of the Nooksack River all through there."

The geometry has been sitting in the cache the whole time. fetch_osm_features
has been pulling waterway=river alongside the cross-roads since the beginning,
and osm_feat_sr542.json carries 1026 nodes of the North Fork Nooksack plus
three more ways of it -- and nothing has ever read them. The river the highway
follows for twenty miles has been absent from the game while its coordinates
sat on disk.

So: project every river node onto the built centreline the same way the poles,
the junctions and the mileposts are projected, and emit the result as a
polyline in TRACK coordinates -- (station, lateral offset, bed elevation).
That is the form the renderer already understands, and it means the river
bends because the real river bends rather than because someone drew a curve.

Why this matters beyond scenery: Douglas named DEVIL'S EYEBROW, where the
ground south of the road drops away sharply and the Nooksack is visible below.
That view only exists if the river is really down there at the right offset and
the right depth. A decorative river would put it in the wrong place.

Emits live/data/river_<stage>.json:
    { name, pts: [[s, lat, z], ...], widthM }

    python tools/geo/build_river.py [stage ...]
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
from build_track import STAGES, enu_factory  # noqa: E402

# How far off the centreline the river still counts as "ours". The Nooksack
# wanders a long way from the highway in places -- past this it is not part of
# the view and drawing it costs geometry for nothing.
CORRIDOR_M = 520.0

# Rivers are drawn as a flat ribbon. The North Fork is a braided gravel-bed
# river: wide, shallow and pale, not a canal. These are bankfull widths.
WIDTH = {
    "North Fork Nooksack River": 46.0,
    "Nooksack River": 62.0,
    "Middle Fork Nooksack River": 34.0,
    "South Fork Nooksack River": 30.0,
}
DEFAULT_WIDTH = 26.0

FEATURE_FILES = {
    "baker_stjoe": "osm_feat_sr542.json",
    "nooksack_sr9": "osm_feat_sr9.json",
    "skagit_sr20": "osm_feat_sr20.json",
}


def load(p):
    if not os.path.isfile(p):
        return None
    with open(p, "r", encoding="utf-8") as f:
        return json.load(f)


def build(stage):
    tr = load(os.path.join(DATA, f"track_{stage}.json"))
    if tr is None:
        print(f"[{stage}] no track_{stage}.json -- skipping")
        return
    feat = load(os.path.join(CACHE, FEATURE_FILES.get(stage, "")))
    if feat is None:
        print(f"[{stage}] no cached features -- skipping")
        return

    n = tr["count"]
    step = tr["stepM"]
    lat = [v / 100000.0 for v in tr["lat"]]
    lon = [v / 100000.0 for v in tr["lon"]]
    road_z = [v / 4.0 for v in tr["roadZ"]]
    lat0, lon0 = tr["origin"]["lat"], tr["origin"]["lon"]
    to_xy, _ = enu_factory(lat0, lon0)
    pts = [to_xy(lon[i], lat[i]) for i in range(n)]

    # forward unit vector per station, for the signed lateral
    hx, hy = [0.0] * n, [0.0] * n
    for i in range(n):
        a, b = pts[max(0, i - 1)], pts[min(n - 1, i + 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        m = math.hypot(dx, dy) or 1.0
        hx[i], hy[i] = dx / m, dy / m

    CELL = 200.0
    buckets = {}
    for i, (x, y) in enumerate(pts):
        buckets.setdefault((int(x // CELL), int(y // CELL)), []).append(i)

    def project(x, y):
        """world metres -> (station index, SIGNED lateral) or None"""
        cx, cy = int(x // CELL), int(y // CELL)
        cand = []
        for gx in (cx - 2, cx - 1, cx, cx + 1, cx + 2):
            for gy in (cy - 2, cy - 1, cy, cy + 1, cy + 2):
                cand.extend(buckets.get((gx, gy), ()))
        if not cand:
            return None
        i = min(cand, key=lambda k: (pts[k][0] - x) ** 2 + (pts[k][1] - y) ** 2)
        dx, dy = x - pts[i][0], y - pts[i][1]
        d = math.hypot(dx, dy)
        if d > CORRIDOR_M:
            return None
        # left normal of (hx, hy) is (-hy, hx); positive lateral is LEFT of
        # increasing station, which is the same convention the track uses
        side = -hy[i] * dx + hx[i] * dy
        return i, math.copysign(d, side)

    rivers = []
    for e in feat.get("elements", []):
        tags = e.get("tags") or {}
        if tags.get("waterway") != "river":
            continue
        geom = e.get("geometry")
        if not geom:
            continue
        name = tags.get("name", "RIVER")
        out = []
        for g in geom:
            hit = project(*to_xy(g["lon"], g["lat"]))
            if hit is None:
                # the river has wandered out of the corridor; break the run so
                # the ribbon does not leap across the gap
                if len(out) > 1:
                    rivers.append((name, out))
                out = []
                continue
            i, off = hit
            # bed sits below the road; the drop is what makes Devil's Eyebrow
            # a precipice rather than a verge
            out.append([round(i * step, 1), round(off, 1),
                        round(road_z[i], 1)])
        if len(out) > 1:
            rivers.append((name, out))

    if not rivers:
        print(f"[{stage}] no river inside the corridor")
        return

    # order each run by station and drop near-duplicate nodes
    payload = []
    for name, run in rivers:
        run.sort(key=lambda r: r[0])
        thin = []
        for r in run:
            if thin and abs(r[0] - thin[-1][0]) < 12.0:
                continue
            thin.append(r)
        if len(thin) < 2:
            continue
        payload.append({
            "name": name,
            "widthM": WIDTH.get(name, DEFAULT_WIDTH),
            "pts": thin,
        })

    os.makedirs(DATA, exist_ok=True)
    p = os.path.join(DATA, f"river_{stage}.json")
    with open(p, "w", encoding="utf-8") as f:
        json.dump({
            "id": stage,
            "source": "OpenStreetMap contributors (ODbL)",
            "note": ("Projected onto the built centreline, so every bend is "
                     "the real bend. Lateral is signed: positive is LEFT of "
                     "increasing station."),
            "rivers": payload,
        }, f, separators=(",", ":"))

    total = sum(len(r["pts"]) for r in payload)
    print(f"[{stage}] {len(payload)} river runs, {total} points")
    for r in payload:
        a, b = r["pts"][0], r["pts"][-1]
        print(f"    {r['name']:34s} {a[0]/1609.344:6.2f}-{b[0]/1609.344:5.2f} mi "
              f"from centreline {min(p[1] for p in r['pts']):7.1f} "
              f"to {max(p[1] for p in r['pts']):7.1f} m")


if __name__ == "__main__":
    for st in (sys.argv[1:] or list(FEATURE_FILES)):
        if st not in STAGES:
            print(f"unknown stage {st}")
            continue
        build(st)
