#!/usr/bin/env python3
"""probe_mileposts.py - what milepost is each place ACTUALLY at?

I have guessed mileposts by memory repeatedly this session and been wrong every
time: St Joseph landed in downtown Bellingham, Nugent's Corner was three
kilometres from where I put it, the campus parking ended up east of the
fieldhouse when it should have been west, and Deming Elementary was placed at
MP 21.6 -- which Douglas points out is Hilltop, not Deming at all.

The route knows. Every named place, settlement and school in the OSM extract
gets projected onto the built centreline and its milepost read off. Nothing is
asserted; everything is measured.

    python tools/geo/probe_mileposts.py
    python tools/geo/probe_mileposts.py school   # filter by substring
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
from build_track import enu_factory  # noqa: E402

MI = 1609.344
MP_START = 56.79
CORRIDOR_M = 1400.0     # generous: a school can sit well back from the road


def load(p):
    if not os.path.isfile(p):
        return None
    with open(p, "r", encoding="utf-8") as f:
        return json.load(f)


def main():
    filt = (sys.argv[1] if len(sys.argv) > 1 else "").lower()

    tr = load(os.path.join(DATA, "track_baker_stjoe.json"))
    if not tr:
        raise SystemExit("no track built")
    n = tr["count"]
    step = tr["stepM"]
    lat0, lon0 = tr["origin"]["lat"], tr["origin"]["lon"]
    to_xy, _ = enu_factory(lat0, lon0)
    lat = [v / 100000.0 for v in tr["lat"]]
    lon = [v / 100000.0 for v in tr["lon"]]
    pts = [to_xy(lon[i], lat[i]) for i in range(n)]

    CELL = 400.0
    buckets = {}
    for i, (x, y) in enumerate(pts):
        buckets.setdefault((int(x // CELL), int(y // CELL)), []).append(i)

    def project(x, y):
        cx, cy = int(x // CELL), int(y // CELL)
        cand = []
        for gx in range(cx - 2, cx + 3):
            for gy in range(cy - 2, cy + 3):
                cand.extend(buckets.get((gx, gy), ()))
        if not cand:
            return None
        i = min(cand, key=lambda k: (pts[k][0] - x) ** 2 + (pts[k][1] - y) ** 2)
        d = math.hypot(x - pts[i][0], y - pts[i][1])
        if d > CORRIDOR_M:
            return None
        return MP_START - (i * step) / MI, d

    found = []
    for fn in ("osm_feat_sr542.json", "osm_bham.json"):
        blob = load(os.path.join(CACHE, fn))
        if not blob:
            continue
        els = blob.get("elements") or blob.get("ways") or []
        for el in els:
            t = el.get("tags", {})
            nm = t.get("name")
            if not nm:
                continue
            kind = (t.get("place") or t.get("amenity") or t.get("shop")
                    or t.get("leisure") or t.get("landuse") or t.get("tourism"))
            if not kind:
                continue
            if el.get("type") == "node":
                ll = (el.get("lon"), el.get("lat"))
            else:
                g = el.get("geometry") or []
                if not g:
                    continue
                ll = (sum(p["lon"] for p in g) / len(g),
                      sum(p["lat"] for p in g) / len(g))
            if ll[0] is None:
                continue
            hit = project(*to_xy(ll[0], ll[1]))
            if hit is None:
                continue
            found.append((hit[0], nm, kind, hit[1]))

    # de-duplicate by name, keeping the closest to the road
    best = {}
    for mp, nm, kind, d in found:
        key = nm.lower()
        if key not in best or d < best[key][3]:
            best[key] = (mp, nm, kind, d)

    rows = sorted(best.values(), key=lambda r: -r[0])
    print(f"{len(rows)} named features projected onto the route\n")
    print(f"{'MP':>7}  {'NAME':34s} {'KIND':16s} OFFSET")
    for mp, nm, kind, d in rows:
        if filt and filt not in nm.lower() and filt not in kind.lower():
            continue
        print(f"{mp:7.2f}  {nm[:34]:34s} {kind[:16]:16s} {d:5.0f} m")


if __name__ == "__main__":
    main()
