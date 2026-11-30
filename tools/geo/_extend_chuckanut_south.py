#!/usr/bin/env python3
"""HISTORICAL one-shot: Chuckanut south into Burlington Blvd (v6.31).

Prefer the generic tool next time so we never do a full re-drape twice:

  python tools/geo/extend_track_suture.py \\
      --stage chuckanut_sr11 \\
      --stub chuckanut_south_stub \\
      --side south \\
      --title "Burlington Blvd / SR-20 -> Chuckanut SR-11 -> Lakeway Drive" \\
      --backup bow_lakeway \\
      --build-stub

See docs/GEODATA_PROVENANCE.md § Track extensions.
"""
from __future__ import annotations
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
DATA = os.path.join(ROOT, "live", "data")
sys.path.insert(0, HERE)

import build_track  # noqa: E402

NORTH_ID = "chuckanut_sr11"
STUB_ID = "chuckanut_south_stub"
OUT = os.path.join(DATA, f"track_{NORTH_ID}.json")
NORTH_BACKUP = os.path.join(DATA, f"track_{NORTH_ID}_bow_lakeway.json")


def main():
    north_path = OUT
    if not os.path.isfile(north_path):
        raise SystemExit(f"missing existing north track {north_path}")
    with open(north_path, "r", encoding="utf-8") as f:
        north = json.load(f)
    # Keep a one-shot backup of the pure Bow→Lakeway file if not already there
    if not os.path.isfile(NORTH_BACKUP):
        with open(NORTH_BACKUP, "w", encoding="utf-8") as f:
            json.dump(north, f)
        print(f"backed up Bow→Lakeway to {NORTH_BACKUP}")

    # If north was already extended (title mentions Burlington), restore backup first
    title = north.get("title") or ""
    if "Burlington" in title and os.path.isfile(NORTH_BACKUP):
        with open(NORTH_BACKUP, "r", encoding="utf-8") as f:
            north = json.load(f)
        print("restored pure Bow→Lakeway north from backup before re-suture")

    print(f"north (keep): {north['count']} samples, {north['lengthM']/1000:.2f} km — {north.get('title')}")
    print(f"building south stub only ({STUB_ID})…")
    build_track.build(STUB_ID)

    stub_path = os.path.join(DATA, f"track_{STUB_ID}.json")
    with open(stub_path, "r", encoding="utf-8") as f:
        south = json.load(f)
    print(f"south stub: {south['count']} samples, {south['lengthM']/1000:.2f} km — {south.get('title')}")

    # Join: south then north[1:] (drop duplicate Bow sample)
    # Arrays that are parallel to samples:
    keys_1d = ["roadZ", "curv", "grade", "bank", "lat", "lon", "limitNow", "wayName", "bridge"]
    # optional keys
    for k in list(keys_1d):
        if k not in south and k not in north:
            keys_1d.remove(k)

    # wayNames: merge vocabularies
    sn = list(south.get("wayNames") or [])
    nn = list(north.get("wayNames") or [])
    name_index = {nm: i for i, nm in enumerate(sn)}
    for nm in nn:
        if nm not in name_index:
            name_index[nm] = len(sn)
            sn.append(nm)
    def remap_way(arr, old_names):
        if not arr or not old_names:
            return arr
        out = []
        for idx in arr:
            if idx is None or idx < 0 or idx >= len(old_names):
                out.append(0)
            else:
                out.append(name_index[old_names[idx]])
        return out

    s_way = remap_way(south.get("wayName") or [], south.get("wayNames") or [])
    n_way = remap_way(north.get("wayName") or [], north.get("wayNames") or [])

    # drop last sample of south if it coincides with first of north (same step)
    # keep all south; drop first of north
    n0 = 1 if north["count"] > 1 else 0
    count = south["count"] + (north["count"] - n0)
    step = south.get("stepM") or north.get("stepM") or 20.0

    out = {
        "id": NORTH_ID,
        "title": "Burlington Blvd / SR-20 -> Chuckanut SR-11 -> Lakeway Drive",
        "source": {
            "centreline": "OpenStreetMap contributors (ODbL)",
            "elevation": "USGS 3DEP via The National Map (public domain)",
            "note": "South stub (Burlington→Bow) newly draped; Bow→Lakeway "
                    "retained from prior build — no full coastal re-drape.",
            "deck": (south.get("source") or {}).get("deck")
                    or (north.get("source") or {}).get("deck"),
        },
        "origin": south.get("origin") or north.get("origin"),
        "stepM": step,
        "count": count,
        "lengthM": round((count - 1) * step, 1),
        "offsets": south.get("offsets") or north.get("offsets"),
        "wayNames": sn,
    }

    for k in keys_1d:
        if k == "wayName":
            continue
        sa = south.get(k) or []
        na = north.get(k) or []
        if not sa and not na:
            continue
        out[k] = list(sa) + list(na[n0:])

    if s_way or n_way:
        out["wayName"] = list(s_way) + list(n_way[n0:])

    # corridor: list of offset lanes
    sc = south.get("corridor") or []
    nc = north.get("corridor") or []
    if sc and nc and len(sc) == len(nc):
        out["corridor"] = [list(sc[i]) + list(nc[i][n0:]) for i in range(len(sc))]
    elif sc:
        out["corridor"] = sc
    elif nc:
        out["corridor"] = nc

    # bridge flags if present
    if "bridge" in south or "bridge" in north:
        sb = south.get("bridge") or [0] * south["count"]
        nb = north.get("bridge") or [0] * north["count"]
        out["bridge"] = list(sb) + list(nb[n0:])

    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))
    print(f"wrote {OUT}")
    print(f"  combined {out['count']} samples, {out['lengthM']/1000:.2f} km")
    sca = 1e5
    print(f"  start {out['lat'][0]/sca:.5f},{out['lon'][0]/sca:.5f}")
    print(f"  end   {out['lat'][-1]/sca:.5f},{out['lon'][-1]/sca:.5f}")
    # find Bow join residual
    bow_lat, bow_lon = 48.56414, -122.42207
    bi = south["count"] - 1
    print(f"  join @ sample {bi} lat {out['lat'][bi]/sca:.5f},{out['lon'][bi]/sca:.5f} (Bow target {bow_lat},{bow_lon})")


if __name__ == "__main__":
    main()
