#!/usr/bin/env python3
"""fetch_osm_routes.py — pull the REAL highway centrelines from OpenStreetMap.

AID CALL (Micro Jam 062 · SPEED) drives actual Washington State highways, not
invented curves. This script asks Overpass for the tagged ways and writes raw
geometry to tools/geo/cache/osm_<route>.json.

Routes (design doc):
  SR-542  Mount Baker Highway ...... Artist Point -> Glacier -> Deming -> Bellingham
  SR-9    Nooksack valley .......... Deming -> Sedro-Woolley
  SR-20   North Cascades ........... Sedro-Woolley -> Burlington
  I-5     the corridor ............. Bellingham -> Seattle (Harborview run)

Data (c) OpenStreetMap contributors, ODbL. Attribution ships in docs/ and on
the credits page per SPLASH_AND_CREDITS_PLAYBOOK (short, dry, once).

Usage:  python tools/geo/fetch_osm_routes.py [route ...]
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

# A route's ref is not always its own: WSDOT concurrencies tag ways
# "WA 542;WA 9", and inside Bellingham the highway wears street names. Anchored
# regexes silently drop both, which shows up much later as a disconnected
# graph -- so match the ref as a substring and union in the road's names.
#
# name -> (overpass ref regex, name regex or None, bbox s,w,n,e)
ROUTES = {
    "sr542": ("WA 542", "Mount Baker Highway|Sunset Dr", (48.60, -122.60, 48.95, -121.60)),
    "sr9":   ("WA 9",   None,                            (48.35, -122.40, 48.95, -122.00)),
    "sr20":  ("WA 20",  None,                            (48.35, -122.45, 48.62, -121.60)),
    "i5":    ("I 5",    None,                            (47.55, -122.60, 48.85, -122.20)),
}


def query(ref_re, name_re, bbox):
    s, w, n, e = bbox
    clauses = [f'  way["highway"]["ref"~"{ref_re}"]({s},{w},{n},{e});']
    if name_re:
        clauses.append(f'  way["highway"]["name"~"{name_re}",i]({s},{w},{n},{e});')
    body = "\n".join(clauses)
    return f"""[out:json][timeout:300];
(
{body}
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
    wanted = argv[1:] or list(ROUTES)
    for name in wanted:
        if name not in ROUTES:
            print(f"unknown route {name}; known: {', '.join(ROUTES)}")
            continue
        ref_re, name_re, bbox = ROUTES[name]
        out = os.path.join(CACHE, f"osm_{name}.json")
        print(f"[{name}] overpass ref~{ref_re} name~{name_re} bbox={bbox}")
        data = fetch(query(ref_re, name_re, bbox))
        ways = [el for el in data.get("elements", []) if el.get("type") == "way" and el.get("geometry")]
        pts = sum(len(w["geometry"]) for w in ways)
        with open(out, "w", encoding="utf-8") as f:
            json.dump({"route": name, "ref": ref_re, "bbox": bbox, "ways": ways}, f)
        print(f"[{name}] {len(ways)} ways, {pts} nodes -> {os.path.relpath(out, HERE)}")


if __name__ == "__main__":
    main(sys.argv)
