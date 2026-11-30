#!/usr/bin/env python3
"""fetch_water.py - the sea and the lakes, for flying over.

Douglas: "we've done nothing for USGS appearance of flying the helicopter out
over Puget Sound, the San Juans, etc." He is right, and the reason is that
NOTHING in this project has ever fetched a water polygon. `build_river.py`
(v2.01) projects waterway=river LINES onto a road centreline, which is the
right thing for the Nooksack beside SR-542 and completely useless for an
aircraft over open water.

An air transfer from Victoria, or out to the San Juans, is mostly water. Without
this the helicopter would fly over bare terrain where the sea should be, which
is worse than not flying at all.

So this fetches AREAS rather than lines:
    natural=water        lakes, bays, inlets
    natural=coastline    the land/sea boundary itself
    waterway=riverbank   the wide braided reaches of the Nooksack and Fraser

Coverage is the whole flight region Douglas named -- south to Harborview's
latitude, north to Whistler, west far enough for Vancouver Island and Victoria,
and east to the Cascades. That is a big box, so the query asks only for water
and only above a minimum size: a farm pond is not scenery at 140 knots.

    python tools/geo/fetch_water.py [--region NAME]

Writes tools/geo/cache/osm_water_<region>.json in the same shape as the other
extracts, so build_water.py can consume it the way build_river.py consumes
osm_feat_*.
"""
import json
import os
import sys
import time
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")
ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]

# south, west, north, east
REGIONS = {
    # The whole air-transfer theatre. Douglas named its corners: Harborview in
    # the south, Whistler in the north, Victoria in the west.
    "salish": (47.50, -123.90, 50.20, -121.90),
    # A tighter box for the ground game's own lakes -- Whatcom, Samish, Baker,
    # Picture Lake -- which is all `baker_stjoe` and the Bellingham approach
    # ever need.
    "whatcom": (48.55, -122.65, 49.05, -121.60),
    # Boundary Bay and the exclave. Douglas: "we'll have to skimp a little and
    # have that vague scenery all the way to Point Roberts."
    "pointroberts": (48.95, -123.15, 49.20, -122.75),
}


def query(bbox):
    s, w, n, e = bbox
    box = f"{s},{w},{n},{e}"
    return f"""
[out:json][timeout:180];
(
  way["natural"="water"]({box});
  relation["natural"="water"]({box});
  way["natural"="coastline"]({box});
  way["waterway"="riverbank"]({box});
);
out geom;
"""


def fetch(q):
    data = q.encode("utf-8")
    last = None
    for ep in ENDPOINTS:
        for attempt in range(3):
            try:
                req = urllib.request.Request(
                    ep, data=data,
                    headers={"User-Agent": "GlacierAidCall/2.27 (geodata build)"})
                with urllib.request.urlopen(req, timeout=240) as r:
                    return json.loads(r.read().decode("utf-8"))
            except (urllib.error.URLError, urllib.error.HTTPError,
                    TimeoutError, json.JSONDecodeError) as ex:
                last = ex
                wait = 8 * (attempt + 1)
                print(f"    {type(ex).__name__}; retrying in {wait}s")
                time.sleep(wait)
    raise SystemExit(f"overpass failed: {last}")


def build(region):
    bbox = REGIONS[region]
    print(f"[{region}] fetching water for {bbox} ...")
    raw = fetch(query(bbox))
    els = raw.get("elements", [])

    water, coast = [], []
    for e in els:
        g = e.get("geometry")
        if not g or len(g) < 3:
            continue
        tags = e.get("tags") or {}
        pts = [[round(p["lat"], 5), round(p["lon"], 5)] for p in g]
        # a pond smaller than this is not scenery from a helicopter
        lat_s = max(p[0] for p in pts) - min(p[0] for p in pts)
        lon_s = max(p[1] for p in pts) - min(p[1] for p in pts)
        if tags.get("natural") == "coastline":
            coast.append({"pts": pts})
        elif lat_s > 0.0025 or lon_s > 0.0035:
            water.append({
                "name": tags.get("name", ""),
                "kind": tags.get("natural") or tags.get("waterway") or "water",
                "pts": pts,
            })

    os.makedirs(CACHE, exist_ok=True)
    p = os.path.join(CACHE, f"osm_water_{region}.json")
    with open(p, "w", encoding="utf-8") as f:
        json.dump({"region": region, "bbox": bbox,
                   "water": water, "coastline": coast},
                  f, separators=(",", ":"))

    named = [w["name"] for w in water if w["name"]][:10]
    print(f"[{region}] {len(water)} water bodies, {len(coast)} coastline ways "
          f"-> {os.path.getsize(p)/1024:.0f} KB")
    if named:
        print(f"    named: {', '.join(named)}")


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("-")]
    for r in (args or ["whatcom"]):
        if r not in REGIONS:
            print(f"unknown region {r}; known: {', '.join(REGIONS)}")
            continue
        build(r)
