#!/usr/bin/env python3
"""build_junctions.py - junction form along the route, by era.

Rather than guess where Nugent's Corner or Smith Road are -- guessing a
coordinate is exactly what put St Joseph in downtown Bellingham -- project
every mapped roundabout onto the built centreline and report its MILEPOST.
The road tells us where its own junctions are.

Then the era question. Douglas: these were not always roundabouts. Smith Road,
Nugent's Corner and the SR-547 junction at Kendall were all priority
intersections first, and the circles are recent. There is nothing sensitive
about that -- junction geometry on a state highway is public infrastructure --
so the modern form comes from OSM and the earlier form is a documented
inference: before the circle, a T or Y with stop control on the minor leg.

Emits live/data/junctions_<stage>.json:
    { s, mp, radius, legs, form: { "1950": "priority", ..., "2020": "roundabout" } }

    python tools/geo/build_junctions.py [stage ...]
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

MI = 1609.344
CORRIDOR_M = 90.0        # a roundabout this close is ON our road

# Douglas's testimony about when the circles went in. WSDOT built these in the
# modern era; the exact years are his to correct, and the entries say so.
# Before the stated year the junction is a priority intersection.
ROUNDABOUT_SINCE_DEFAULT = 2005

# Named by MILEPOST, because the mileposts came out of the geometry rather
# than out of anyone's memory. Guessing a coordinate is what put St Joseph in
# downtown Bellingham; projecting the mapped circles onto the built centreline
# put Nugent's Corner at MP 14.97, which is exactly where Douglas said it was.
#
# `since` is when the circle went in -- Douglas's testimony, and his to
# correct. Before that year the junction is drawn as a priority intersection.
# There is nothing sensitive here: junction form on a state highway is public
# infrastructure.
# Re-named against MEASURED settlement mileposts, not memory. probe_mileposts.py
# projects the OSM place nodes onto our own centreline and gives:
#   Kendall 23.29, Deming 14.04, Nugents Corner 10.41, Cedarville 9.98
#
# Which corrects an earlier mislabelling here: MP 14.97 was called "Nugent's
# Corner" when Nugent's is measured at 10.41 -- so 14.97 is the Deming/SR-9
# junction and 10.39 is Nugent's. The Kendall entry happened to be right
# because the roundabout and the settlement are the same place.
#
# SUPERSEDED AGAIN, and this time by the record rather than by a better guess.
# The GROK01 research file supplies the WSDOT State Highway Log mileposts, now
# kept in tools/geo/wsdot_mileposts.json, and the log outranks both my memory
# and my projection of OSM place nodes. It moves things:
#
#   SR-547 / Kendall   projected 23.29  ->  LOGGED 22.89
#   Deming / SR-9      projected 14.97  ->  LOGGED 14.57
#   Nugent's / SR-9 N  projected 10.39  ->  LOGGED  9.98
#   the 9.29 circle    guessed "Cedarville"  ->  it is SMITH RD / ALLISON RD,
#                                               LOGGED 8.86
#
# That last one matters most: "Cedarville" was flagged confidence "guess" and
# it was wrong. Douglas asked for the Smith Road roundabout specifically, and
# it was in the data all along under a name I invented.
NAMED = [
    (22.89, {"name": "SR-547 / KENDALL", "since": 2011,
             "was": "T junction, SR-547 stop-controlled on the north leg",
             "confidence": "wsdot"}),
    (14.57, {"name": "DEMING / SR-9", "since": 2012,
             "was": "T junction where SR-9 leaves south; stop control",
             "confidence": "wsdot"}),
    (9.98, {"name": "NUGENT'S CORNER", "since": 2009,
            "was": "skewed Y with Dodson's IGA on the corner; stop control",
            "confidence": "wsdot"}),
    (8.86, {"name": "SMITH RD / ALLISON RD", "since": 2015,
            "was": "cross intersection, stop control on Smith and Allison",
            "confidence": "wsdot"}),
]


def load(p):
    if not os.path.isfile(p):
        return None
    with open(p, "r", encoding="utf-8") as f:
        return json.load(f)


def build(stage):
    tr = load(os.path.join(DATA, f"track_{stage}.json"))
    j = load(os.path.join(CACHE, "osm_junctions.json"))
    if tr is None or j is None:
        print(f"[{stage}] missing track or junction cache -- skipping")
        return

    n = tr["count"]
    step = tr["stepM"]
    mp0 = 56.79 if stage == "baker_stjoe" else 0.0
    lat0, lon0 = tr["origin"]["lat"], tr["origin"]["lon"]
    to_xy, _ = enu_factory(lat0, lon0)
    lat = [v / 100000.0 for v in tr["lat"]]
    lon = [v / 100000.0 for v in tr["lon"]]
    pts = [to_xy(lon[i], lat[i]) for i in range(n)]

    CELL = 150.0
    buckets = {}
    for i, (x, y) in enumerate(pts):
        buckets.setdefault((int(x // CELL), int(y // CELL)), []).append(i)

    def project(x, y):
        cx, cy = int(x // CELL), int(y // CELL)
        cand = []
        for gx in (cx - 1, cx, cx + 1):
            for gy in (cy - 1, cy, cy + 1):
                cand.extend(buckets.get((gx, gy), ()))
        if not cand:
            return None
        i = min(cand, key=lambda k: (pts[k][0] - x) ** 2 + (pts[k][1] - y) ** 2)
        d = math.hypot(x - pts[i][0], y - pts[i][1])
        if d > CORRIDOR_M:
            return None
        return i * step, d

    out = []
    for r in j["roundabouts"]:
        hit = project(*to_xy(r["lon"], r["lat"]))
        if hit is None:
            continue
        s, d = hit
        mp = mp0 - s / MI if mp0 else s / MI
        out.append({
            "s": round(s, 1),
            "mp": round(mp, 2),
            "radius": r["radius"],
            "legs": max(3, min(5, r["nodes"] // 3)),
            "offset": round(d, 1),
            "since": ROUNDABOUT_SINCE_DEFAULT,
        })

    out.sort(key=lambda r: r["s"])
    # collapse the split ways OSM uses for one circle
    merged = []
    for r in out:
        if merged and abs(merged[-1]["s"] - r["s"]) < 120:
            merged[-1]["radius"] = max(merged[-1]["radius"], r["radius"])
            continue
        merged.append(r)

    # attach the names and the era gating, matched by milepost
    for r in merged:
        best, bd = None, 1e9
        for mp, info in NAMED:
            d = abs(mp - r["mp"])
            if d < bd:
                bd, best = d, info
        if best and bd < 0.6:
            r.update(best)
        else:
            r["name"] = f"MP {r['mp']:.1f}"
            r["confidence"] = "unnamed"

    payload = {
        "id": stage,
        "source": "OpenStreetMap contributors (ODbL); era gating is testimony",
        "note": ("Modern form is mapped data. Before `since`, the junction is "
                 "drawn as a priority intersection -- a T or Y with stop "
                 "control on the minor leg -- which is what these were."),
        "roundabouts": merged,
    }
    os.makedirs(DATA, exist_ok=True)
    p = os.path.join(DATA, f"junctions_{stage}.json")
    with open(p, "w", encoding="utf-8") as f:
        json.dump(payload, f, separators=(",", ":"))

    print(f"[{stage}] {len(merged)} roundabouts ON the route "
          f"(of {len(j['roundabouts'])} in the region)")
    for r in merged:
        print(f"    MP {r['mp']:6.2f}  r={r['radius']:5.1f} m  "
              f"{r['offset']:5.1f} m off the centreline")


if __name__ == "__main__":
    for st in (sys.argv[1:] or ["baker_stjoe"]):
        if st not in STAGES:
            print(f"unknown stage {st}")
            continue
        build(st)
