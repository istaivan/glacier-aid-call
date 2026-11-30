#!/usr/bin/env python3
"""Fetch SR-11 Chuckanut + North Burlington Blvd (SR-20 in Burlington -> Exit 231 -> Bellingham)."""
from __future__ import annotations
import json, os, time, urllib.error, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")
ENDPOINTS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
)
# Burlington (SR-20) north through Exit 231 / Bow into Bellingham Lakeway
BBOX = (48.46, -122.55, 48.78, -122.30)

def ql():
    s, w, n, e = BBOX
    return f"""[out:json][timeout:200];
(
  way["highway"]["ref"~"WA[ ]?11"]({s},{w},{n},{e});
  way["highway"]["name"~"Chuckanut"]({s},{w},{n},{e});
  way["highway"]["name"~"Burlington Boulevard|Burlington Blvd"]({s},{w},{n},{e});
  way["highway"]["name"~"Josh Wilson"]({s},{w},{n},{e});
  way["highway"]["name"~"Old Fairhaven"]({s},{w},{n},{e});
  way["highway"]["name"~"Lakeway"]({s},{w},{n},{e});
  way["highway"]["name"~"12th Street|12th St"]({s},{w},{n},{e});
  way["highway"]["name"~"State Street"]({s},{w},{n},{e});
  way["highway"]["name"~"Woburn"]({s},{w},{n},{e});
  way["highway"]["name"~"King Street|King St"]({s},{w},{n},{e});
  way["highway"]["name"~"Moore Street|Moore St"]({s},{w},{n},{e});
  way["highway"]["name"~"Harris Avenue|Harris Ave"]({s},{w},{n},{e});
);
out geom;
"""

def fetch(q):
    body = urllib.parse.urlencode({"data": q}).encode()
    last = None
    for ep in ENDPOINTS:
        for attempt in range(3):
            try:
                req = urllib.request.Request(
                    ep, data=body,
                    headers={"User-Agent": "AidCall-MicroJam062/6.30 (DPS)"})
                with urllib.request.urlopen(req, timeout=260) as r:
                    return json.loads(r.read().decode("utf-8"))
            except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError) as ex:
                last = ex
                print(f"  retry {ep}: {ex}")
                time.sleep(5 * (attempt + 1))
    raise SystemExit(f"overpass failed: {last}")

def main():
    os.makedirs(CACHE, exist_ok=True)
    print("fetching SR-11 + Burlington Blvd corridor...")
    data = fetch(ql())
    ways = [el for el in (data.get("elements") or [])
            if el.get("type") == "way" and el.get("geometry")]
    payload = {
        "route": "sr11",
        "ref": "WA 11",
        "bbox": BBOX,
        "note": "SR-11 Chuckanut + North Burlington Blvd (SR-20 Burlington -> Exit 231 -> Lakeway)",
        "ways": ways,
    }
    path = os.path.join(CACHE, "osm_sr11.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f)
    names = sorted({(w.get("tags") or {}).get("name") for w in ways if (w.get("tags") or {}).get("name")})
    lats, lons = [], []
    for w in ways:
        for g in w.get("geometry") or []:
            lats.append(g["lat"]); lons.append(g["lon"])
    print(f"wrote {path}: {len(ways)} ways")
    print("names sample:", [n for n in names if n and ("urlington" in n or "Chuckanut" in n or "Josh" in n or "Lakeway" in n)][:20])
    if lats:
        print(f"  lat {min(lats):.4f}..{max(lats):.4f}  lon {min(lons):.4f}..{max(lons):.4f}")

if __name__ == "__main__":
    main()
