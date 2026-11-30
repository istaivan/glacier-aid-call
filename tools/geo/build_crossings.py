#!/usr/bin/env python3
"""build_crossings.py - project real pedestrian crossings onto our centreline.

The other half of fetch_crossings.py. The fetch says WHERE the crossings are in
the world and HOW they are controlled; this says where they fall on the road we
actually built, in metres, exactly as build_junctions.py does for roundabouts.
The road knows where its own crossings are.

Douglas's constraint is the whole design: "only where they really really are in
real life." So this file INVENTS NOTHING. Every crossing it emits came out of
the OSM pull; where the data is silent the game draws bare road.

WHAT THE FETCH ACTUALLY FOUND, across seven corridors:

    signalised      588
    marked          427
    unmarked        348   (drawn as nothing -- an unmarked crossing IS nothing)
    RRFB              1   on BC-99

That last number is the finding, and it is worth stating plainly rather than
papering over: the rapid-flash beacons are essentially NOT MAPPED on these
routes. One instance in seven corridors. So the game gets one, where it is, and
no others -- because the alternative is decorating a rural state highway with
devices nobody has evidence for, which is the milepost mistake again.

The machinery is built for more than the data currently supports, deliberately.
The day a corridor is resurveyed, or Douglas names one from his own knowledge
the way he named Nugent's Corner, it lights up with no code change.

ERA GATING, and every date is a matter of public record about the device:

    1960s   overhead amber flasher at a marked crossing; the BC HALF-SIGNAL
    1997    in-pavement lights -- Kirkland, Washington was the first city in
            the country to install them
    2000s   countdown pedestrian heads
    2008    RRFB: FHWA interim approval
    2009    PHB / HAWK into the MUTCD

A crossing that is an RRFB today was a plain marked crossing in 1985 and very
often nothing at all in 1955, and that is how it is drawn.

Writes live/data/crossings_<stage>.json.

Data (c) OpenStreetMap contributors, ODbL.

    python tools/geo/build_crossings.py
"""
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CACHE = os.path.join(HERE, "cache")
DATA = os.path.join(ROOT, "live", "data")
MI = 1609.344

# how far off the centreline a crossing may be and still be ours
CORRIDOR_M = 30.0

# which OSM pull feeds which stage
STAGE_SOURCE = {
    "baker_stjoe":   ["sr542"],
    "nooksack_sr9":  ["sr9"],
    "skagit_sr20":   ["sr20"],
    "harborview_i5": ["i5"],
    "peacearch_vgh": ["bc99"],
    "fraser_vgh":    ["bc1", "bc99"],
    "lynden_vgh":    ["bc13", "bc99"],
}

# stage -> (milepost at station 0, direction, unit)
MP0 = {
    "baker_stjoe":   (56.79, -1, "mi"),
    "nooksack_sr9":  (79.4, -1, "mi"),
    "skagit_sr20":   (61.0, -1, "mi"),
    "harborview_i5": (255.0, -1, "mi"),
    "peacearch_vgh": (0.0, 1, "km"),
    "fraser_vgh":    (0.0, 1, "km"),
    "lynden_vgh":    (0.0, 1, "km"),
}

# when each treatment became available. See the header.
SINCE = {
    "rrfb": 2008,
    "hawk": 2009,
    "signal": 1935,          # a signalised crossing is as old as signals
    "marked": 1935,
    "unmarked": 0,
}


def enu_factory(lat0, lon0):
    k = math.cos(math.radians(lat0))
    R = 6378137.0

    def to_xy(lon, lat):
        return (math.radians(lon - lon0) * R * k,
                math.radians(lat - lat0) * R)
    return to_xy, None


def load(p):
    if not os.path.isfile(p):
        return None
    with open(p, "r", encoding="utf-8") as f:
        return json.load(f)


def build(stage):
    tr = load(os.path.join(DATA, f"track_{stage}.json"))
    if tr is None:
        print(f"[{stage}] no track file -- skipping")
        return

    crossings = []
    for route in STAGE_SOURCE.get(stage, []):
        c = load(os.path.join(CACHE, f"osm_cross_{route}.json"))
        if c:
            crossings.extend(c["crossings"])
    if not crossings:
        print(f"[{stage}] no crossing cache -- skipping")
        return

    n = tr["count"]
    step = tr["stepM"]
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

    mp0, mpd, unit = MP0.get(stage, (0.0, 1, "mi"))
    per = 1000.0 if unit == "km" else MI

    out = []
    seen = set()
    for c in crossings:
        # an unmarked crossing is not a thing you can see, so it is not drawn
        if not c.get("pedestrian") or c.get("kind") == "unmarked":
            continue
        hit = project(*to_xy(c["lon"], c["lat"]))
        if hit is None:
            continue
        s, d = hit
        # crossings cluster in pairs at a junction (one each side); collapse
        # anything within 12 m so a signalised intersection is one crossing
        key = round(s / 12.0)
        if key in seen:
            continue
        seen.add(key)
        out.append({
            "s": round(s, 1),
            "mp": round(mp0 + mpd * (s / per), 3),
            "off": round(d, 1),
            "kind": c["kind"],
            "markings": c.get("markings"),
            "button": bool(c.get("button")),
            "island": bool(c.get("island")),
            "tactile": bool(c.get("tactile")),
            "since": SINCE.get(c["kind"], 1935),
        })

    out.sort(key=lambda r: r["s"])
    path = os.path.join(DATA, f"crossings_{stage}.json")
    kinds = {}
    for r in out:
        kinds[r["kind"]] = kinds.get(r["kind"], 0) + 1
    with open(path, "w", encoding="utf-8") as f:
        json.dump({
            "id": stage,
            "source": "OpenStreetMap contributors (ODbL)",
            "note": "Every entry is mapped data. Nothing here is inferred: "
                    "where OSM is silent the game draws bare road. Era dates "
                    "are public record about the DEVICES, not about these "
                    "particular installations.",
            "count": len(out),
            "kinds": kinds,
            "crossings": out
        }, f)
    print(f"[{stage}] {len(out)} crossings  {kinds}")


def main():
    for stage in STAGE_SOURCE:
        build(stage)


if __name__ == "__main__":
    main()
