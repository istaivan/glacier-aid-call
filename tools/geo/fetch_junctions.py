#!/usr/bin/env python3
"""fetch_junctions.py - roundabouts and junction form along the corridor.

Douglas: the Smith Road junction was not always a roundabout, nor was Nugent's
Corner, nor the SR-547 junction at Kendall. He wants each one correct from the
1950s to the 2020s.

There is nothing sensitive about any of this. A junction on a state highway is
public infrastructure, its geometry is a matter of public record, and OSM tags
roundabouts explicitly with `junction=roundabout`. So the MODERN form can be
read straight from data rather than guessed -- and the earlier form is then a
documented inference: before a roundabout went in, the same junction was a
priority intersection, which is a different and much simpler shape.

What this fetches:
  - every roundabout on or adjacent to the corridor, with its geometry so the
    real radius and leg count are known
  - the junction nodes where named roads meet the highway
  - the businesses at those junctions, which are what actually make a
    crossroads legible from the road

Data (c) OpenStreetMap contributors, ODbL.

    python tools/geo/fetch_junctions.py
"""
import json
import math
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")
ENDPOINTS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
)

# the SR-542 corridor plus the SR-9 valley
BBOX = (48.70, -122.60, 49.00, -121.60)

QUERY = """[out:json][timeout:300];
(
  way["junction"="roundabout"]({s},{w},{n},{e});
  way["junction"="circular"]({s},{w},{n},{e});
  node["highway"="stop"]({s},{w},{n},{e});
  node["highway"="give_way"]({s},{w},{n},{e});
  node["highway"="traffic_signals"]({s},{w},{n},{e});
);
out geom;
"""


def fetch(ql):
    body = urllib.parse.urlencode({"data": ql}).encode()
    last = None
    for ep in ENDPOINTS:
        for attempt in range(3):
            try:
                req = urllib.request.Request(
                    ep, data=body,
                    headers={"User-Agent": "AidCall-MicroJam062/1.5"})
                with urllib.request.urlopen(req, timeout=300) as r:
                    return json.loads(r.read().decode("utf-8"))
            except (urllib.error.URLError, urllib.error.HTTPError,
                    TimeoutError) as ex:
                last = ex
                print(f"    retry {ep} ({attempt + 1}/3): {ex}")
                time.sleep(12 * (attempt + 1))
    raise SystemExit(f"overpass failed: {last}")


def centroid(geom):
    lon = sum(p["lon"] for p in geom) / len(geom)
    lat = sum(p["lat"] for p in geom) / len(geom)
    return lon, lat


def radius_m(geom, c):
    R = 6378137.0
    best = 0.0
    for p in geom:
        dy = math.radians(p["lat"] - c[1])
        dx = math.radians(p["lon"] - c[0]) * math.cos(math.radians(c[1]))
        best = max(best, R * math.hypot(dx, dy))
    return best


def main():
    os.makedirs(CACHE, exist_ok=True)
    s, w, n, e = BBOX
    print(f"[junctions] bbox={BBOX}")
    data = fetch(QUERY.format(s=s, w=w, n=n, e=e))
    els = data.get("elements", [])

    rounds = []
    for x in els:
        if x.get("type") != "way":
            continue
        g = x.get("geometry") or []
        if len(g) < 3:
            continue
        c = centroid(g)
        rounds.append({
            "id": x["id"],
            "lon": round(c[0], 6), "lat": round(c[1], 6),
            "radius": round(radius_m(g, c), 1),
            "nodes": len(g),
            "name": x.get("tags", {}).get("name", ""),
            "ref": x.get("tags", {}).get("ref", ""),
        })

    controls = {}
    for x in els:
        if x.get("type") != "node":
            continue
        k = x.get("tags", {}).get("highway")
        controls[k] = controls.get(k, 0) + 1

    out = os.path.join(CACHE, "osm_junctions.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"bbox": BBOX, "roundabouts": rounds,
                   "controls": controls}, f)

    print(f"  {len(rounds)} roundabouts, control nodes: {controls}")
    print("  -> cache/osm_junctions.json\n")

    # which of Douglas's junctions are among them?
    WANT = {
        "Nugent's Corner": (-122.2530, 48.8630),
        "Kendall / SR-547": (-122.1430, 48.9160),
        "Smith Road": (-122.3990, 48.8330),
        "Deming / SR-9": (-122.2035, 48.8290),
    }
    R = 6378137.0
    print("  Douglas's junctions, nearest mapped roundabout:")
    for nm, (wlon, wlat) in WANT.items():
        best, bd = None, 1e18
        for r in rounds:
            dy = math.radians(r["lat"] - wlat)
            dx = math.radians(r["lon"] - wlon) * math.cos(math.radians(wlat))
            d = R * math.hypot(dx, dy)
            if d < bd:
                bd, best = d, r
        if best and bd < 3000:
            print(f"    {nm:22s} roundabout {bd:6.0f} m away, "
                  f"r={best['radius']:.0f} m")
        else:
            print(f"    {nm:22s} no roundabout within 3 km "
                  f"(nearest {bd/1000:.1f} km)")


if __name__ == "__main__":
    main()
