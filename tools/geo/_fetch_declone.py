#!/usr/bin/env python3
"""Fetch missing OSM pieces for de-cloned tracks (SR-9 north, BC-17, Point Roberts)."""
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")
ENDPOINTS = (
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass-api.de/api/interpreter",
)


def fetch(ql, label):
    body = urllib.parse.urlencode({"data": ql}).encode()
    last = None
    for ep in ENDPOINTS:
        for attempt in range(3):
            try:
                req = urllib.request.Request(
                    ep, data=body,
                    headers={"User-Agent": "AidCall-MicroJam062/5.40"})
                with urllib.request.urlopen(req, timeout=240) as r:
                    data = json.loads(r.read().decode("utf-8"))
                ways = [x for x in data.get("elements", [])
                        if x.get("type") == "way" and x.get("geometry")]
                print(f"[{label}] {len(ways)} ways from {ep}")
                return ways
            except Exception as ex:
                last = ex
                print(f"  retry {ep} ({attempt+1}/3): {ex}")
                time.sleep(8 * (attempt + 1))
    raise SystemExit(f"overpass failed for {label}: {last}")


def merge_and_write(route, ways, extra=None):
    by_id = {}
    if extra:
        for w in extra:
            by_id[w["id"]] = w
    for w in ways:
        by_id[w["id"]] = w
    merged = list(by_id.values())
    path = os.path.join(CACHE, f"osm_{route}.json")
    out = {"route": route, "source": "overpass de-clone", "ways": merged}
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f)
    pts = sum(len(w.get("geometry") or []) for w in merged)
    print(f"  -> cache/osm_{route}.json  {len(merged)} ways, {pts} nodes")


def main():
    os.makedirs(CACHE, exist_ok=True)

    # --- SR-9 full corridor including Sumas (north of old 48.95 cap) ---
    # Keep existing southern ways, union with northern pull.
    old = {}
    p = os.path.join(CACHE, "osm_sr9.json")
    if os.path.isfile(p):
        with open(p, encoding="utf-8") as f:
            old = {w["id"]: w for w in json.load(f).get("ways", [])}
        print(f"[sr9] existing {len(old)} ways")

    north_ql = """[out:json][timeout:240];
(
  way["highway"]["ref"~"WA 9"](48.84,-122.40,49.02,-122.10);
);
out geom;
"""
    north = fetch(north_ql, "sr9-north")
    merge_and_write("sr9", north, list(old.values()))

    # --- BC-17 ---
    bc17_ql = """[out:json][timeout:240];
(
  way["highway"]["ref"~"BC 17"](48.99,-123.20,49.20,-122.70);
  way["highway"]["name"~"Highway 17|Tsawwassen Highway"](48.99,-123.20,49.20,-122.70);
);
out geom;
"""
    merge_and_write("bc17", fetch(bc17_ql, "bc17"))

    # --- Point Roberts streets ---
    pr_ql = """[out:json][timeout:240];
(
  way["highway"~"^(primary|secondary|tertiary|residential|unclassified|trunk)$"]
     ["name"](48.96,-123.10,49.01,-122.98);
);
out geom;
"""
    merge_and_write("pointroberts", fetch(pr_ql, "pointroberts"))


if __name__ == "__main__":
    main()
