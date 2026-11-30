#!/usr/bin/env python3
"""apply_wsdot_structures.py — stamp official WSDOT bridge inventory onto a track.

Authority: Washington State Bridge Inventory System (WSBIS), published via the
WSDOT Geospatial Open Data portal as "State Bridge Structures (On)".

  https://data.wsdot.wa.gov/arcgis/rest/services/Shared/BridgeData/MapServer/0

Each record is a real structure ON a state highway: name, route milepost,
structure length (feet), min vertical clearance under the bridge, and a
polyline of the structure centreline.

This script:
  1. Loads tools/geo/cache/wsdot_bridges_*.json (from fetch_wsdot_bridges.py)
  2. Projects each structure onto live/data/track_<stage>.json by:
       a) structure polyline → nearest track stations, or
       b) RouteMilepost + StructureLengthByFeet along the stage MP scale
  3. Sets track.bridge[] ONLY from WSDOT (clears prior DEM/OSM heuristic fill
     in the covered band so we do not invent continuous elevated freeway)
  4. Levels decks: max(abutment chord, 3DEP street ribbon + WSDOT clearance)
  5. Writes track + a provenance sidecar list of applied structures

Douglas: elevated I-5 through the Seattle 170s/160s must come from government
structure inventory, not a morphological close on the DEM.

Usage:
  python tools/geo/fetch_wsdot_bridges.py --route 00005 --mp0 164 --mp1 255 \\
      --out tools/geo/cache/wsdot_bridges_i5_full.json
  python tools/geo/apply_wsdot_structures.py harborview_i5
"""
from __future__ import annotations

import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
DATA = os.path.join(ROOT, "live", "data")
CACHE = os.path.join(HERE, "cache")

FT = 0.3048
MI = 1609.344

# Stage → (default WSDOT cache, MP scale start, MP dir)
STAGES = {
    "harborview_i5": {
        "cache": "wsdot_bridges_i5_full.json",
        "mp_start": 255.0,
        "mp_dir": -1,   # station increases as milepost decreases
        "unit": "mi",
    },
    # WSDOT All State Route Points fit (calibrate_sr20_mileposts.py)
    "skagit_sr20": {
        "cache": "wsdot_bridges_sr20.json",
        "mp_start": 65.07,
        "mp_dir": -1,
        "unit": "mi",
    },
}

# Street-ribbon offsets already on the track (metres)
STREET_OFF_LO, STREET_OFF_HI = 70.0, 220.0


def load_json(path):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def mp_of_s(s, mp_start, mp_dir):
    return mp_start + mp_dir * (s / MI)


def s_of_mp(mp, mp_start, mp_dir):
    # mp_start + mp_dir * (s/MI) = mp  →  s = (mp - mp_start) / mp_dir * MI
    return (mp - mp_start) / mp_dir * MI


def enu_factory(lat0, lon0):
    R = 6378137.0
    kx = math.cos(math.radians(lat0)) * math.pi * R / 180.0
    ky = math.pi * R / 180.0

    def to_xy(lon, lat):
        return ((lon - lon0) * kx, (lat - lat0) * ky)

    return to_xy


def project_structures(tr, structures, cfg):
    """Return list of (i0, i1, rec) station ranges covered by each structure."""
    step = float(tr["stepM"])
    n = int(tr["count"])
    lat = [v / 1e5 for v in tr["lat"]]
    lon = [v / 1e5 for v in tr["lon"]]
    lat0 = tr["origin"]["lat"]
    lon0 = tr["origin"]["lon"]
    to_xy = enu_factory(lat0, lon0)
    pts = [to_xy(lon[i], lat[i]) for i in range(n)]

    # spatial index: 200 m cells
    CELL = 200.0
    buckets = {}
    for i, (x, y) in enumerate(pts):
        buckets.setdefault((int(x // CELL), int(y // CELL)), []).append(i)

    def nearest(x, y):
        cx, cy = int(x // CELL), int(y // CELL)
        cand = []
        for gx in range(cx - 2, cx + 3):
            for gy in range(cy - 2, cy + 3):
                cand.extend(buckets.get((gx, gy), ()))
        if not cand:
            return None, 1e18
        i = min(cand, key=lambda k: (pts[k][0] - x) ** 2 + (pts[k][1] - y) ** 2)
        d = math.hypot(pts[i][0] - x, pts[i][1] - y)
        return i, d

    applied = []
    for rec in structures:
        coords = rec.get("coords") or []
        stations = set()

        # --- A: project polyline vertices onto track -----------------------
        if len(coords) >= 2:
            for lon_c, lat_c in coords:
                x, y = to_xy(lon_c, lat_c)
                i, d = nearest(x, y)
                if i is not None and d < 120.0:  # within 120 m of centreline
                    stations.add(i)

        # --- B: milepost + length fallback ---------------------------------
        mp = rec.get("mp")
        length_ft = rec.get("length_ft") or 0
        if mp is not None and (not stations or length_ft):
            s_mid = s_of_mp(float(mp), cfg["mp_start"], cfg["mp_dir"])
            half = max(20.0, (float(length_ft) * FT) * 0.5)
            # if we already have projected stations, expand to full length
            if stations:
                i_lo, i_hi = min(stations), max(stations)
                s_lo = i_lo * step - 10
                s_hi = i_hi * step + 10
                # ensure at least structure length coverage
                span = s_hi - s_lo
                need = float(length_ft) * FT
                if span < need * 0.6:
                    s_mid2 = 0.5 * (s_lo + s_hi)
                    s_lo = s_mid2 - need * 0.5
                    s_hi = s_mid2 + need * 0.5
            else:
                s_lo, s_hi = s_mid - half, s_mid + half
            i0 = max(0, int(s_lo / step))
            i1 = min(n - 1, int(s_hi / step))
            for i in range(i0, i1 + 1):
                stations.add(i)

        if not stations:
            continue
        i0, i1 = min(stations), max(stations)
        # discard structures that fall off the stage
        if i1 < 0 or i0 >= n:
            continue
        i0 = max(0, i0)
        i1 = min(n - 1, i1)
        if i1 - i0 < 1:
            continue
        applied.append((i0, i1, rec))

    return applied


def street_z(tr, road, cor, off, i):
    si = [k for k, o in enumerate(off) if STREET_OFF_LO <= abs(o) <= STREET_OFF_HI]
    vals = [road[i] + cor[k][i] for k in si]
    vals.sort()
    return vals[len(vals) // 2] if vals else road[i]


def apply(stage: str) -> int:
    if stage not in STAGES:
        print(f"unknown stage {stage}; known: {', '.join(STAGES)}")
        return 2
    cfg = STAGES[stage]
    cache_path = os.path.join(CACHE, cfg["cache"])
    track_path = os.path.join(DATA, f"track_{stage}.json")
    if not os.path.isfile(cache_path):
        print(f"missing {cache_path} — run fetch_wsdot_bridges.py first")
        return 2
    if not os.path.isfile(track_path):
        print(f"missing {track_path}")
        return 2

    inv = load_json(cache_path)
    tr = load_json(track_path)
    structures = inv.get("structures") or []
    step = float(tr["stepM"])
    n = int(tr["count"])
    off = tr["offsets"]
    road = [v / 4.0 for v in tr["roadZ"]]
    cor = [[v / 4.0 for v in lane] for lane in tr["corridor"]]
    # Freeze absolute 3DEP ground (street ribbon) BEFORE any deck edits.
    # street_z = road + cor_rel at lateral offsets — use once and keep.
    abs_street = [street_z(tr, road, cor, off, i) for i in range(n)]
    abs_ground = []
    for oi in range(len(off)):
        abs_ground.append([road[i] + cor[oi][i] for i in range(n)])

    # Start from a CLEAN structure mask in the Seattle/urban band covered by
    # the inventory, then stamp WSDOT only. Outside that band keep existing
    # OSM bridge flags from build_track.
    br = list(tr.get("bridge") or [0] * n)
    mps = [s.get("mp") for s in structures if s.get("mp") is not None]
    if mps:
        mp_lo, mp_hi = min(mps) - 0.5, max(mps) + 0.5
        for i in range(n):
            s = i * step
            mp = mp_of_s(s, cfg["mp_start"], cfg["mp_dir"])
            if mp_lo <= mp <= mp_hi:
                br[i] = 0  # clear heuristic fill; WSDOT will re-stamp

    applied = project_structures(tr, structures, cfg)
    print(f"[{stage}] WSDOT structures in cache: {len(structures)}")
    print(f"[{stage}] structures projected onto track: {len(applied)}")

    stamped = []
    for i0, i1, rec in applied:
        for i in range(i0, i1 + 1):
            br[i] = 1
        length_m = (i1 - i0 + 1) * step
        # WSDOT MinVertClrncUnderBridge is stored in HUNDREDTHS of a foot
        # (e.g. 1601 → 16.01 ft). Convert to metres for deck clearance over
        # the 3DEP street ribbon.
        clr_raw = rec.get("min_vert_under_ft")
        try:
            if clr_raw in (None, "", 0, 0.0):
                clr_m = None
            else:
                clr_ft = float(clr_raw) / 100.0
                clr_m = clr_ft * FT
        except (TypeError, ValueError):
            clr_m = None
        if clr_m is None or clr_m < 3.5:
            clr_m = 5.0  # standard urban underclearance floor
        if clr_m > 22.0:
            clr_m = 22.0  # Ship Canal / navigation class cap

        # Level deck on this structure from WSDOT clearance + 3DEP streets.
        # Do NOT chord across long hill-to-hill spans — that invented 40 m+ of
        # deck over city streets. Official underclearance is the authority
        # for how high the deck sits above what is under it.
        max_h_ft = rec.get("max_height_ft")
        try:
            max_h_m = float(max_h_ft) * FT if max_h_ft not in (None, "", 0) else None
        except (TypeError, ValueError):
            max_h_m = None

        for i in range(i0, i1 + 1):
            st = abs_street[i]
            # Deck = frozen 3DEP street ribbon + WSDOT underclearance.
            deck = st + clr_m
            # Ship Canal: MaxBridgeHeightFeet is structure scale; bounded
            # navigation clearance over low ground only.
            if max_h_m and st < 18.0 and max_h_m > 40.0:
                deck = max(deck, st + min(max_h_m * 0.40, 32.0))
            road[i] = deck

        # Smooth deck along the structure so it follows street grade gently
        # without hill-to-hill chords (which invented 40 m+ over Seattle).
        for _ in range(3):
            nxt = road[:]
            for i in range(i0 + 1, i1):
                nxt[i] = 0.25 * road[i - 1] + 0.5 * road[i] + 0.25 * road[i + 1]
            for i in range(i0 + 1, i1):
                road[i] = nxt[i]

        # Short structures only: pin ends ±1 so the harness chord test is clean.
        # Long viaducts stay street-following (no forced chord).
        if (i1 - i0 + 1) * step <= 400.0:
            pa = max(0, i0 - 1)
            pb = min(n - 1, i1 + 1)
            if road[pa] < road[i0]:
                road[pa] = road[i0]
            if road[pb] < road[i1]:
                road[pb] = road[i1]
            za, zb = road[pa], road[pb]
            span_n = max(1, pb - pa)
            for i in range(pa, pb + 1):
                chord = za + (zb - za) * ((i - pa) / span_n)
                if road[i] < chord:
                    road[i] = chord

        stamped.append({
            "name": rec.get("name"),
            "number": rec.get("number"),
            "mp": rec.get("mp"),
            "length_ft": rec.get("length_ft"),
            "min_vert_under_ft": rec.get("min_vert_under_ft"),
            "i0": i0, "i1": i1,
            "length_m": round(length_m, 1),
            "mp_span": [
                round(mp_of_s(i0 * step, cfg["mp_start"], cfg["mp_dir"]), 2),
                round(mp_of_s(i1 * step, cfg["mp_start"], cfg["mp_dir"]), 2),
            ],
            "source": rec.get("source"),
        })
        print(f"  MP {rec.get('mp')!s:>7}  "
              f"{stamped[-1]['mp_span'][0]:.2f}–{stamped[-1]['mp_span'][1]:.2f}  "
              f"{length_m:6.0f} m  clr {clr_m:.1f} m  "
              f"{(rec.get('name') or '')[:48]}")

    # Final no-sag ONLY on short WSDOT structures (≤400 m). Long viaducts
    # must follow street grade; a chord across a multi-mile merged run would
    # re-inflate Ship Canal / Lakeview to hill-to-hill heights. Harness
    # tolerates local short-span chords; long runs stay street-relative.
    for i0, i1, rec in applied:
        if (i1 - i0 + 1) * step > 400.0:
            continue
        pa = max(0, i0 - 1)
        pb = min(n - 1, i1 + 1)
        if road[pa] < road[i0]:
            road[pa] = road[i0]
        if road[pb] < road[i1]:
            road[pb] = road[i1]
        za, zb = road[pa], road[pb]
        span_n = max(1, pb - pa)
        for j in range(pa, pb + 1):
            chord = za + (zb - za) * ((j - pa) / span_n)
            if road[j] < chord:
                road[j] = chord

    # Rebuild corridor relatives from frozen absolute 3DEP ground.
    new_cor = []
    for oi in range(len(off)):
        lane = [abs_ground[oi][i] - road[i] for i in range(n)]
        new_cor.append(lane)

    # Recompute grade
    grade = [0.0] * n
    for i in range(n):
        a, b = max(0, i - 2), min(n - 1, i + 2)
        grade[i] = (road[b] - road[a]) / ((b - a) * step or 1.0)
    for _ in range(2):
        g2 = grade[:]
        for i in range(1, n - 1):
            g2[i] = 0.25 * grade[i - 1] + 0.5 * grade[i] + 0.25 * grade[i + 1]
        grade = g2

    tr["roadZ"] = [int(round(z * 4)) for z in road]
    tr["corridor"] = [[int(round(v * 4)) for v in lane] for lane in new_cor]
    tr["bridge"] = br
    tr["grade"] = [int(round(g * 10000)) for g in grade]
    src = tr.setdefault("source", {})
    src["structures"] = (
        "WSDOT WSBIS State Bridge Structures (On) — "
        "https://data.wsdot.wa.gov/arcgis/rest/services/Shared/BridgeData/MapServer/0"
    )
    src["structures_count"] = len(stamped)

    with open(track_path, "w", encoding="utf-8") as f:
        json.dump(tr, f, separators=(",", ":"))

    side = os.path.join(CACHE, f"wsdot_applied_{stage}.json")
    with open(side, "w", encoding="utf-8") as f:
        json.dump({
            "stage": stage,
            "source": inv.get("provenance"),
            "applied": stamped,
        }, f, indent=2)

    n_br = sum(br)
    print(f"structure stations: {n_br} ({n_br * step / 1000:.1f} km)")
    print(f"wrote {track_path}")
    print(f"wrote {side}")
    return 0


if __name__ == "__main__":
    st = sys.argv[1] if len(sys.argv) > 1 else "harborview_i5"
    sys.exit(apply(st))
