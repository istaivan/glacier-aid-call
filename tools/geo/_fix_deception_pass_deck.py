#!/usr/bin/env python3
"""Level Deception Pass + Canoe Pass decks to WSDOT-scale high water spans.

build_track + apply_wsdot_structures leave the DEM canyon under the Pass in
the roadZ ribbon (street + 5 m underclearance), so the player drives into a
50 m cliff. Real decks sit ~180 ft above the water on rock abutments at both
ends of each arch (WSDOT MaxBridgeHeightFeet = 180 for both 20/204 and 20/207).

Authority:
  WSDOT WSBIS  DECEPTION PASS 20/204  MP 41.81  length 976 ft  height 180 ft
  WSDOT WSBIS  CANOE PASS     20/207  MP 42.04  length 511 ft  height 180 ft
  Structure flags + levelled deck chord between surveyed abutment peaks.
"""
from __future__ import annotations

import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
TRACK = os.path.join(ROOT, "live", "data", "track_skagit_sr20.json")

# Geographic centres (WSDOT inventory)
DECEPTION = (-122.644573, 48.405016)
CANOE = (-122.644859, 48.408333)
FT = 0.3048


def main():
    tr = json.load(open(TRACK, encoding="utf-8"))
    n = int(tr["count"])
    step = float(tr["stepM"])
    lat = [v / 1e5 for v in tr["lat"]]
    lon = [v / 1e5 for v in tr["lon"]]
    road = [v / 4.0 for v in tr["roadZ"]]
    grade = [v / 10000.0 for v in tr["grade"]]
    br = list(tr.get("bridge") or [0] * n)

    def nearest(lon0, lat0):
        best, bd = 0, 1e18
        for i in range(n):
            d = (lat[i] - lat0) ** 2 + (lon[i] - lon0) ** 2
            if d < bd:
                bd, best = d, i
        return best

    i_d = nearest(*DECEPTION)
    i_c = nearest(*CANOE)
    print(f"Canoe nearest i={i_c} s={i_c*step:.0f}  "
          f"Deception nearest i={i_d} s={i_d*step:.0f}")

    # WSDOT lengths → half-span pads
    half_c = int(round((511 * FT / 2) / step))   # ~4 stations
    half_d = int(round((976 * FT / 2) / step))   # ~7 stations
    # Expand slightly for approaches / guide-stone runs
    c0 = max(0, i_c - half_c - 2)
    c1 = min(n - 1, i_c + half_c + 2)
    d0 = max(0, i_d - half_d - 2)
    d1 = min(n - 1, i_d + half_d + 3)
    # Full complex including Pass Island connector between the arches
    a0 = min(c0, d0)
    a1 = max(c1, d1)
    # Include a little solid approach each side so abutments read
    a0 = max(0, a0 - 3)
    a1 = min(n - 1, a1 + 3)
    print(f"complex stations {a0}..{a1}  "
          f"({(a1-a0+1)*step:.0f} m)  Canoe {c0}..{c1}  Dec {d0}..{d1}")

    # Abutment peaks: max roadZ in ~160 m before north of complex.
    # South of the Pass the DEM often reports canyon/water (~50 m) which is
    # NOT the abutment seat — both ends of the real bridges sit on high rock.
    north = max(road[i] for i in range(max(0, a0 - 10), a0 + 1))
    # South: take max over a longer run and refuse values that look like water
    south_cands = [road[i] for i in range(a1, min(n, a1 + 25)) if road[i] > 70]
    south = max(south_cands) if south_cands else north
    deck_z = max(north, south, 90.0)
    deck_z = min(deck_z, max(north, south) + 1.5)
    print(f"abutment peaks N={north:.1f} S={south:.1f} → deck {deck_z:.1f} m")

    for i in range(a0, a1 + 1):
        road[i] = deck_z
        # Stamp TWO separate arch runs — leave Pass Island unflagged so the
        # renderer builds Canoe and Deception as distinct steel_arch crossings
        # (a continuous flag run would merge them into one anonymous span).
        if c0 <= i <= c1 or d0 <= i <= d1:
            br[i] = 1
        elif min(c1, d1) < i < max(c0, d0):
            br[i] = 0

    # Long soft blend on the south approach — DEM is polluted by canyon there.
    # North is already near deck height so a short blend is enough.
    for k in range(1, 5):
        i = a0 - k
        if i >= 0:
            t = k / 5.0
            road[i] = road[i] * t + deck_z * (1.0 - t)
    for k in range(1, 18):
        i = a1 + k
        if i < n:
            t = k / 18.0
            # ease toward whatever solid ground we can find ahead
            target = road[min(n - 1, a1 + 22)]
            if target < 70:
                target = deck_z - 8.0  # gentle descent off the pass, not a cliff
            road[i] = deck_z * (1.0 - t) + target * t

    # Recompute grade from levelled roadZ
    for i in range(1, n - 1):
        grade[i] = (road[i + 1] - road[i - 1]) / (2 * step)
    grade[0] = (road[1] - road[0]) / step
    grade[n - 1] = (road[n - 1] - road[n - 2]) / step

    tr["roadZ"] = [int(round(z * 4)) for z in road]
    tr["grade"] = [int(round(g * 10000)) for g in grade]
    tr["bridge"] = br
    # provenance note
    src = tr.get("source") or {}
    if isinstance(src, dict):
        src["deception_pass"] = (
            "WSDOT WSBIS 20/204 DECEPTION PASS + 20/207 CANOE PASS; "
            "deck levelled to abutment chord; MaxBridgeHeightFeet=180"
        )
        tr["source"] = src

    json.dump(tr, open(TRACK, "w", encoding="utf-8"), separators=(",", ":"))
    # report
    gmax = max(abs(g) for g in grade[a0 - 5:a1 + 6])
    print(f"wrote {TRACK}")
    print(f"  bridge flags in complex: {sum(br[a0:a1+1])}")
    print(f"  max |grade| in band: {gmax*100:.1f}%")
    print(f"  deck samples: {[round(road[i],1) for i in range(a0, a1+1, 4)]}")


if __name__ == "__main__":
    main()
