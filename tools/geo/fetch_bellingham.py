#!/usr/bin/env python3
"""fetch_bellingham.py - the city street network for the final approach.

WHY THIS EXISTS, stated plainly: every previous extract was `ref`-based, and
city streets do not carry a ref. So Ellis Street - which the ambulance must
physically turn onto to reach PeaceHealth St Joseph - was invisible to the
whole pipeline. Douglas noticed. The route "ended" at MP -0.50 not because the
road stops there but because that is where the state route designation stops
and nothing had ever fetched what comes after.

This grabs the named street network across the corridor from Chance Road, out
east of town, all the way in to the hospital: Mount Baker Highway becoming
Sunset Drive, the turn at Ellis, and the approach past the medical district.

Data (c) OpenStreetMap contributors, ODbL.

    python tools/geo/fetch_bellingham.py
    python tools/geo/fetch_bellingham.py --probe   # what did we actually get?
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

# Chance Road sits east of Bellingham on the Mount Baker Highway corridor;
# St Joseph is at 48.7519,-122.4787. This box covers both with room to spare.
BBOX = (48.715, -122.530, 48.830, -122.300)

QUERY = """[out:json][timeout:300];
(
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|motorway_link|trunk_link|primary_link|secondary_link)$"]["name"]({s},{w},{n},{e});
);
out geom;
"""

# Landmarks the approach needs. Confirmed against the extract by --probe.
WANTED = [
    "Chance Road", "Ellis Street", "Sunset Drive", "East Sunset Drive",
    "Mount Baker Highway", "Squalicum Parkway", "Meridian Street",
    "Alabama Street", "James Street", "Iowa Street", "Woburn Street",
    "Orleans Street", "Barkley Boulevard", "King Street",
]


def fetch(ql):
    body = urllib.parse.urlencode({"data": ql}).encode()
    last = None
    for ep in ENDPOINTS:
        for attempt in range(3):
            try:
                req = urllib.request.Request(
                    ep, data=body,
                    headers={"User-Agent": "AidCall-MicroJam062/1.4"})
                with urllib.request.urlopen(req, timeout=300) as r:
                    return json.loads(r.read().decode("utf-8"))
            except (urllib.error.URLError, urllib.error.HTTPError,
                    TimeoutError) as ex:
                last = ex
                print(f"    retry {ep} ({attempt + 1}/3): {ex}")
                time.sleep(12 * (attempt + 1))
    raise SystemExit(f"overpass failed: {last}")


def probe():
    p = os.path.join(CACHE, "osm_bham.json")
    if not os.path.isfile(p):
        print("no extract yet - run without --probe first")
        return
    with open(p, "r", encoding="utf-8") as f:
        ways = json.load(f)["ways"]
    names = {}
    for w in ways:
        nm = w.get("tags", {}).get("name")
        if nm:
            names.setdefault(nm, 0)
            names[nm] += 1
    print(f"{len(ways)} ways, {len(names)} distinct street names\n")
    print("landmarks the approach needs:")
    for want in WANTED:
        hit = [n for n in names if want.lower() in n.lower()]
        mark = "OK " if hit else "!! "
        print(f"  {mark}{want:24s} {', '.join(sorted(hit)[:3]) if hit else 'NOT FOUND'}")
    print("\na sample of what is in there:")
    for n in sorted(names)[:30]:
        print(f"    {n}")


def main():
    if "--probe" in sys.argv:
        probe()
        return
    os.makedirs(CACHE, exist_ok=True)
    s, w, n, e = BBOX
    print(f"[bham] named street network, bbox={BBOX}")
    data = fetch(QUERY.format(s=s, w=w, n=n, e=e))
    ways = [x for x in data.get("elements", [])
            if x.get("type") == "way" and x.get("geometry")]
    pts = sum(len(x["geometry"]) for x in ways)
    out = os.path.join(CACHE, "osm_bham.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"route": "bham", "bbox": BBOX, "ways": ways}, f)
    print(f"[bham] {len(ways)} ways, {pts} nodes -> cache/osm_bham.json")
    probe()


if __name__ == "__main__":
    main()
