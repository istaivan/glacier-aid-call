#!/usr/bin/env python3
"""usgs3dep.py — batched elevation sampling against the USGS 3DEP ImageServer.

The National Map publishes 3DEP as an ArcGIS ImageServer whose `getSamples`
operation accepts an esriGeometryMultipoint and returns one elevation per point
in a single request. Around Mount Baker the served raster is 1 m resolution, so
the corridor this returns is real lidar-derived ground, not a synthesised hill.

Public domain (USGS 3DEP). Attribution lives in docs/GEODATA_PROVENANCE.md.

Used as a module:
    from usgs3dep import sample_points
    zs = sample_points([(lon, lat), ...])   # -> [metres | None]

Or from the CLI as a smoke test:
    python tools/geo/usgs3dep.py -121.6906 48.8470
"""
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE_DIR = os.path.join(HERE, "cache")
CACHE_FILE = os.path.join(CACHE_DIR, "elev_cache.json")

URL = ("https://elevation.nationalmap.gov/arcgis/rest/services/"
       "3DEPElevation/ImageServer/getSamples")
BATCH = 400          # points per request; 500+ starts timing out
QUANT = 1e-6         # cache key precision (~0.1 m) so re-runs are free

_cache = None


def _load_cache():
    global _cache
    if _cache is None:
        try:
            with open(CACHE_FILE, "r", encoding="utf-8") as f:
                _cache = json.load(f)
        except (OSError, ValueError):
            _cache = {}
    return _cache


def save_cache():
    if _cache is None:
        return
    os.makedirs(CACHE_DIR, exist_ok=True)
    tmp = CACHE_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(_cache, f, separators=(",", ":"))
    os.replace(tmp, CACHE_FILE)


def _key(lon, lat):
    return f"{round(lon / QUANT)},{round(lat / QUANT)}"


def _post(points):
    geom = {"points": [[round(x, 7), round(y, 7)] for x, y in points],
            "spatialReference": {"wkid": 4326}}
    body = urllib.parse.urlencode({
        "geometry": json.dumps(geom, separators=(",", ":")),
        "geometryType": "esriGeometryMultipoint",
        "returnFirstValueOnly": "true",
        "f": "json",
    }).encode()
    req = urllib.request.Request(
        URL, data=body,
        headers={"User-Agent": "AidCall-MicroJam062/0.50 (DPS jam build)",
                 "Content-Type": "application/x-www-form-urlencoded"})
    with urllib.request.urlopen(req, timeout=180) as r:
        return json.loads(r.read().decode("utf-8"))


def _batch(points):
    """One batch -> list of floats aligned to `points` (None where no data)."""
    out = [None] * len(points)
    last = None
    for attempt in range(4):
        try:
            data = _post(points)
            if "error" in data:
                raise RuntimeError(data["error"].get("message", "esri error"))
            for s in data.get("samples", []):
                i = s.get("locationId")
                v = s.get("value")
                if i is None or v in (None, "", "NoData"):
                    continue
                try:
                    out[int(i)] = float(v)
                except (ValueError, IndexError):
                    pass
            return out
        except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError,
                RuntimeError, ValueError) as ex:
            last = ex
            time.sleep(3 * (attempt + 1))
    print(f"    !! batch failed after retries: {last}")
    return out


def sample_points(points, label="", flush_every=20):
    """points: iterable of (lon, lat). Returns list of elevations in metres."""
    points = [(float(x), float(y)) for x, y in points]
    cache = _load_cache()
    result = [None] * len(points)
    todo, todo_idx = [], []
    for i, (x, y) in enumerate(points):
        hit = cache.get(_key(x, y))
        if hit is None:
            todo.append((x, y))
            todo_idx.append(i)
        else:
            result[i] = hit
    if todo:
        nb = (len(todo) + BATCH - 1) // BATCH
        print(f"    3DEP {label}: {len(points)} pts, {len(todo)} uncached "
              f"({nb} batches)")
        for b in range(nb):
            chunk = todo[b * BATCH:(b + 1) * BATCH]
            idxs = todo_idx[b * BATCH:(b + 1) * BATCH]
            vals = _batch(chunk)
            for (x, y), i, v in zip(chunk, idxs, vals):
                if v is not None:
                    cache[_key(x, y)] = v
                    result[i] = v
            if (b + 1) % flush_every == 0:
                save_cache()
            print(f"      batch {b + 1}/{nb}", end="\r", flush=True)
        save_cache()
        print(" " * 40, end="\r")
    else:
        print(f"    3DEP {label}: {len(points)} pts, all cached")
    return result


if __name__ == "__main__":
    if len(sys.argv) >= 3:
        pts = [(float(sys.argv[1]), float(sys.argv[2]))]
    else:
        pts = [(-121.6906, 48.8470),   # Artist Point
               (-121.9410, 48.8890),   # Glacier
               (-122.2100, 48.8250),   # Deming
               (-122.4787, 48.7519)]   # PeaceHealth St Joseph, Bellingham
    for (x, y), z in zip(pts, sample_points(pts, "smoke")):
        print(f"  {y:.4f},{x:.4f}  ->  {z} m")
