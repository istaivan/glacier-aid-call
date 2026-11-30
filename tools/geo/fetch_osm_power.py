#!/usr/bin/env python3
"""fetch_osm_power.py — the real transmission and distribution furniture.

Douglas's note: the 55 kV "north line" leaves the Nooksack Hydroelectric plant
at Nooksack Falls and runs down SR-542. Rather than scatter poles procedurally
and hope, ask OSM whether the line itself is mapped -- power=line / minor_line
with a voltage tag, plus power=pole / power=tower vertices. Whatever comes back
is placed exactly; whatever doesn't is filled in by tools/geo/build_poles.py at
realistic span, on the correct side, following the same corridor.

Writes tools/geo/cache/osm_power_<region>.json.

Data (c) OpenStreetMap contributors, ODbL.

Usage:  python tools/geo/fetch_osm_power.py [region ...]
"""
import json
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

# region -> bbox (south, west, north, east)
REGIONS = {
    "whatcom": (48.60, -122.60, 48.95, -121.60),   # SR-542 + SR-9 north
    "skagit":  (48.35, -122.45, 48.62, -121.60),   # SR-9 south + SR-20
    "sound":   (47.55, -122.60, 48.65, -122.10),   # I-5 corridor to Seattle
    # 2026-09-18: the border strip the whatcom box stopped short of -- SR-547
    # Kendall->Sumas, SR-9 north of Nooksack, the Lynden flats up to the line.
    # Douglas asked where the NL-series poles on SR-547 were; the answer was
    # that no poles_kendall_sr547.json had ever been built.
    "border":  (48.93, -122.60, 49.01, -122.05),
    # 2026-09-18 (Douglas: plates on every line through the sweep): the
    # coast strip (Blaine, Birch Bay, Custer, Point Roberts), the Lower
    # Mainland (Abbotsford to Vancouver, Highway 1 / 99 / 91 / 15), and the
    # Sea-to-Sky corridor to Whistler. BC Hydro, not PSE -- see poles.js LINE.
    "coast":         (48.85, -123.10, 49.01, -122.60),
    "lowermainland": (49.00, -123.30, 49.36, -121.90),
    "seatosky":      (49.36, -123.30, 50.20, -122.80),
}

QUERY = """[out:json][timeout:300];
(
  way["power"~"^(line|minor_line)$"]({s},{w},{n},{e});
  node["power"~"^(pole|tower|portal)$"]({s},{w},{n},{e});
  node["power"="generator"]({s},{w},{n},{e});
  way["power"="plant"]({s},{w},{n},{e});
  way["power"="substation"]({s},{w},{n},{e});
  node["power"="substation"]({s},{w},{n},{e});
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
                    headers={"User-Agent": "AidCall-MicroJam062/0.50 (DPS jam build)"})
                with urllib.request.urlopen(req, timeout=300) as r:
                    return json.loads(r.read().decode("utf-8"))
            except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError) as ex:
                last = ex
                print(f"    retry {ep} ({attempt + 1}/3): {ex}")
                time.sleep(6 * (attempt + 1))
    raise SystemExit(f"overpass failed: {last}")


def main(argv):
    os.makedirs(CACHE, exist_ok=True)
    for region in (argv[1:] or list(REGIONS)):
        if region not in REGIONS:
            print(f"unknown region {region}; known: {', '.join(REGIONS)}")
            continue
        s, w, n, e = REGIONS[region]
        print(f"[{region}] power infrastructure in {REGIONS[region]}")
        data = fetch(QUERY.format(s=s, w=w, n=n, e=e))
        els = data.get("elements", [])
        lines = [x for x in els if x.get("type") == "way"
                 and x.get("tags", {}).get("power") in ("line", "minor_line")]
        poles = [x for x in els if x.get("type") == "node"
                 and x.get("tags", {}).get("power") in ("pole", "tower", "portal")]
        plants = [x for x in els if x.get("tags", {}).get("power")
                  in ("plant", "generator", "substation")]
        volts = {}
        for ln in lines:
            volts[ln["tags"].get("voltage", "?")] = volts.get(
                ln["tags"].get("voltage", "?"), 0) + 1
        out = os.path.join(CACHE, f"osm_power_{region}.json")
        with open(out, "w", encoding="utf-8") as f:
            json.dump({"region": region, "bbox": REGIONS[region],
                       "lines": lines, "poles": poles, "plants": plants}, f)
        print(f"  lines={len(lines)} poles/towers={len(poles)} plants={len(plants)}")
        print(f"  voltages: {dict(sorted(volts.items(), key=lambda kv: -kv[1]))}")
        print(f"  -> cache/osm_power_{region}.json")


if __name__ == "__main__":
    main(sys.argv)
