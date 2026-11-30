#!/usr/bin/env python3
"""Fetch SR-20 OSM ways from Sedro-Woolley west to NAS Whidbey / Oak Harbor.

The stock fetch_osm_routes.py overpass relation regex for ref '20' is too
greedy (matches every route number ending in 20) and 400s on a wide bbox.
This script asks only for ways with ref containing WA 20 / SR 20 inside a
Whidbey-west bbox, then unions them into the existing osm_sr20.json cache.
"""
from __future__ import annotations

import json
import os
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

# Two bboxes so each query stays small:
#   east: Sedro → Swinomish / Fidalgo approach
#   west: Fidalgo / Deception Pass → Oak Harbor / Ault Field
BOXES = [
    (48.40, -122.55, 48.55, -122.20),   # Sedro–Burlington–Swinomish
    (48.28, -122.72, 48.48, -122.50),   # Deception Pass–Oak Harbor–Ault Field
]


def query_ql(s, w, n, e):
    # Explicit ref match only — no bare "20" relation sweep.
    return f"""[out:json][timeout:180];
(
  way["highway"]["ref"~"WA[ ]?20"]({s},{w},{n},{e});
  way["highway"]["ref"~"SR[ ]?20"]({s},{w},{n},{e});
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
                    headers={"User-Agent": "AidCall-MicroJam062/6.20 (DPS jam)"})
                with urllib.request.urlopen(req, timeout=240) as r:
                    return json.loads(r.read().decode("utf-8"))
            except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError) as ex:
                last = ex
                print(f"  retry {ep} ({attempt+1}/3): {ex}")
                time.sleep(5 * (attempt + 1))
    raise SystemExit(f"overpass failed: {last}")


def main():
    out_path = os.path.join(CACHE, "osm_sr20.json")
    existing = {}
    if os.path.exists(out_path):
        old = json.load(open(out_path, encoding="utf-8"))
        for w in old.get("ways") or []:
            existing[w["id"]] = w
        print(f"existing cache: {len(existing)} ways")

    for i, box in enumerate(BOXES):
        print(f"box {i+1}/{len(BOXES)}: {box}")
        data = fetch(query_ql(*box))
        n_new = 0
        for el in data.get("elements") or []:
            if el.get("type") != "way" or not el.get("geometry"):
                continue
            wid = el["id"]
            if wid not in existing:
                n_new += 1
            # Keep full Overpass way shape so build_track (nodes/geometry/tags) works.
            existing[wid] = el
        print(f"  +{n_new} new ways (total {len(existing)})")

    # bounds
    lats, lons = [], []
    for w in existing.values():
        for g in w.get("geometry") or []:
            lats.append(g["lat"]); lons.append(g["lon"])
    payload = {
        "route": "sr20",
        "ref": "WA 20",
        "bbox": (48.28, -122.72, 48.62, -121.60),
        "note": "Expanded west to Deception Pass / NAS Whidbey (Ault Field Rd)",
        "ways": list(existing.values()),
    }
    if lats:
        payload["bounds"] = {
            "lat": [min(lats), max(lats)],
            "lon": [min(lons), max(lons)],
        }
    json.dump(payload, open(out_path, "w", encoding="utf-8"))
    print(f"wrote {out_path}: {len(existing)} ways")
    if lats:
        print(f"  lat {min(lats):.4f}..{max(lats):.4f}  "
              f"lon {min(lons):.4f}..{max(lons):.4f}")


if __name__ == "__main__":
    main()
