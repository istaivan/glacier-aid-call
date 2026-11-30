#!/usr/bin/env python3
"""fetch_osm_features.py — everything that gets a NAME on a sign.

Douglas's brief, in order: name every cross road correctly (BASSETT RD on
SR-9 into Sedro-Woolley, and so on for all of them); show the Puget Power /
PSE substations that are actually there; depict the mouths of the Glen,
Mount Baker Rim, Snowater and Snowline on SR-542; and get the SR-547 junction
at Kendall and the SR-9 north leg at Nugent's Corner right.

All of that is mapped data, so it is fetched rather than invented. The query
is anchored to the route itself with Overpass `around`, which keeps it precise
and small instead of pulling a whole county of street names.

Writes tools/geo/cache/osm_feat_<route>.json.

Data (c) OpenStreetMap contributors, ODbL.

Usage:  python tools/geo/fetch_osm_features.py [route ...]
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

ROUTES = {
    "sr542": ("WA 542", "Mount Baker Highway|Sunset Dr", (48.60, -122.60, 48.95, -121.60)),
    "sr9":   ("WA 9",   None,                            (48.35, -122.40, 48.95, -122.00)),
    "sr20":  ("WA 20",  None,                            (48.35, -122.45, 48.62, -121.60)),
    "i5":    ("I 5",    None,                            (47.55, -122.60, 48.85, -122.20)),
}

TEMPLATE = """[out:json][timeout:300];
(
{seed}
)->.r;
(
  way["highway"]["name"](around.r:90);
  way["highway"~"^(motorway_link|trunk_link|primary_link|secondary_link)$"](around.r:150);
  node["highway"="motorway_junction"](around.r:200);
  node["place"](around.r:2000);
  way["landuse"~"^(residential|commercial)$"]["name"](around.r:1400);
  way["place"](around.r:1400);
  node["amenity"~"^(post_office|fire_station|fuel|cafe|restaurant|ranger_station)$"](around.r:700);
  node["shop"](around.r:500);
  way["power"="substation"](around.r:2500);
  node["power"="substation"](around.r:2500);
  way["power"="plant"](around.r:2500);
  way["waterway"="river"](around.r:200);
  way["bridge"="yes"](around.r:60);
  node["tourism"~"^(hotel|motel|chalet|information)$"](around.r:700);
);
out geom;
"""


def seed_clause(ref_re, name_re, bbox):
    s, w, n, e = bbox
    out = [f'  way["highway"]["ref"~"{ref_re}"]({s},{w},{n},{e});']
    if name_re:
        out.append(f'  way["highway"]["name"~"{name_re}",i]({s},{w},{n},{e});')
    return "\n".join(out)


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
                time.sleep(20 * (attempt + 1))
    raise SystemExit(f"overpass failed: {last}")


def main(argv):
    os.makedirs(CACHE, exist_ok=True)
    for route in (argv[1:] or ["sr542", "sr9", "sr20"]):
        if route not in ROUTES:
            print(f"unknown route {route}")
            continue
        ref_re, name_re, bbox = ROUTES[route]
        print(f"[{route}] named features along the corridor")
        ql = TEMPLATE.format(seed=seed_clause(ref_re, name_re, bbox))
        data = fetch(ql)
        els = data.get("elements", [])

        def has(k, *vals):
            out = []
            for x in els:
                t = x.get("tags", {})
                if k in t and (not vals or t[k] in vals):
                    out.append(x)
            return out

        roads = [x for x in els if x.get("tags", {}).get("highway")
                 and x["tags"].get("name")]
        names = sorted({x["tags"]["name"] for x in roads})
        subs = has("power", "substation", "plant")
        places = has("place")
        landuse = [x for x in has("landuse") if x.get("tags", {}).get("name")]

        p = os.path.join(CACHE, f"osm_feat_{route}.json")
        with open(p, "w", encoding="utf-8") as f:
            json.dump({"route": route, "elements": els}, f)
        print(f"  {len(els)} elements · {len(names)} named roads · "
              f"{len(subs)} power sites · {len(places)} places · "
              f"{len(landuse)} named landuse")
        print(f"  sample roads: {', '.join(names[:8])}")
        if places:
            pn = sorted({x['tags'].get('name', '?') for x in places})
            print(f"  places: {', '.join(pn[:14])}")
        if landuse:
            ln = sorted({x['tags'].get('name', '?') for x in landuse})
            print(f"  developments: {', '.join(ln[:14])}")
        print(f"  -> cache/osm_feat_{route}.json\n")
        time.sleep(8)


if __name__ == "__main__":
    main(sys.argv)
