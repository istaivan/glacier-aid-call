#!/usr/bin/env python3
"""calibrate_sr20_mileposts.py — fit skagit_sr20 MP scale to WSDOT SRMP points.

Projects every official SR-20 milepost (tools/geo/cache/wsdot_sr20_mileposts.json)
onto live/data/track_skagit_sr20.json and reports:

  * linear fit: mp = start + dir * (s / MI)
  * residuals at Deception Pass, Canoe, Swinomish, Burlington, Ault Field
  * recommended MP_SCALE for track.js / apply_wsdot_structures.py

Also writes a compact sidecar of measured (s, srmp) samples for the stage band.
"""
from __future__ import annotations

import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CACHE = os.path.join(HERE, "cache")
DATA = os.path.join(ROOT, "live", "data")
MI = 1609.344


def enu_factory(lat0, lon0):
    R = 6378137.0
    kx = math.cos(math.radians(lat0)) * math.pi * R / 180.0
    ky = math.pi * R / 180.0

    def to_xy(lon, lat):
        return ((lon - lon0) * kx, (lat - lat0) * ky)

    return to_xy


def main() -> int:
    tr = json.load(open(os.path.join(DATA, "track_skagit_sr20.json"),
                        encoding="utf-8"))
    mps = json.load(open(os.path.join(CACHE, "wsdot_sr20_mileposts.json"),
                         encoding="utf-8"))
    points = mps["points"]
    n = int(tr["count"])
    step = float(tr["stepM"])
    lat = [v / 1e5 for v in tr["lat"]]
    lon = [v / 1e5 for v in tr["lon"]]
    lat0 = tr["origin"]["lat"]
    lon0 = tr["origin"]["lon"]
    to_xy = enu_factory(lat0, lon0)
    pts = [to_xy(lon[i], lat[i]) for i in range(n)]

    CELL = 200.0
    buckets = {}
    for i, (x, y) in enumerate(pts):
        buckets.setdefault((int(x // CELL), int(y // CELL)), []).append(i)

    def nearest(x, y):
        cx, cy = int(x // CELL), int(y // CELL)
        cand = []
        for gx in range(cx - 3, cx + 4):
            for gy in range(cy - 3, cy + 4):
                cand.extend(buckets.get((gx, gy), ()))
        if not cand:
            return None, 1e18
        i = min(cand, key=lambda k: (pts[k][0] - x) ** 2 + (pts[k][1] - y) ** 2)
        d = math.hypot(pts[i][0] - x, pts[i][1] - y)
        return i, d

    # Project every WSDOT SRMP within 80 m of centreline
    samples = []
    for p in points:
        if p.get("lat") is None or p.get("lon") is None:
            continue
        x, y = to_xy(p["lon"], p["lat"])
        i, d = nearest(x, y)
        if i is None or d > 80.0:
            continue
        s = i * step
        samples.append({
            "srmp": float(p["srmp"]),
            "s": round(s, 1),
            "i": i,
            "d_m": round(d, 1),
            "lat": p["lat"],
            "lon": p["lon"],
        })

    if len(samples) < 10:
        print(f"only {len(samples)} projections — widen corridor or check track")
        return 1

    # Linear fit: srmp = a + b * s   (s in metres)
    # For dir=-1 westbound: srmp decreases as s increases → b < 0
    n_s = len(samples)
    sum_s = sum(r["s"] for r in samples)
    sum_m = sum(r["srmp"] for r in samples)
    sum_ss = sum(r["s"] ** 2 for r in samples)
    sum_sm = sum(r["s"] * r["srmp"] for r in samples)
    denom = n_s * sum_ss - sum_s ** 2
    b = (n_s * sum_sm - sum_s * sum_m) / denom
    a = (sum_m - b * sum_s) / n_s

    # Convert to game MP_SCALE form: start + dir * (s/MI)
    # srmp = start + dir * (s/MI)  →  b = dir/MI, start = a
    dir_fit = -1 if b < 0 else 1
    start_fit = a
    # force dir = -1 (station increases toward lower SRMP / Whidbey)
    start_forced = a  # when s=0
    end_mp = a + b * (n - 1) * step

    residuals = []
    for r in samples:
        pred = a + b * r["s"]
        residuals.append(abs(pred - r["srmp"]))
    mae = sum(residuals) / len(residuals)
    mx = max(residuals)

    print(f"track length {tr['lengthM']/1000:.2f} km  ({tr['lengthM']/MI:.2f} mi)")
    print(f"projected {len(samples)} / {len(points)} WSDOT SRMPs onto centreline")
    print(f"linear fit:  srmp = {a:.4f} + {b:.8f} * s")
    print(f"  → MP_SCALE start ≈ {start_forced:.3f}  dir={dir_fit}")
    print(f"  → end station srmp ≈ {end_mp:.3f}")
    print(f"  residual MAE {mae*1609.344:.1f} m  ({mae:.4f} mi)  "
          f"max {mx*1609.344:.1f} m")

    # Landmark table
    landmarks = [
        ("track start (Sedro band)", None, 0),
        ("SR-9 / Sedro-Woolley area", 61.0, None),
        ("United Gen / Burlington approach", 58.5, None),
        ("I-5 Exit 230 band", 57.0, None),
        ("Swinomish / Berentson", 50.85, None),
        ("Canoe Pass bridge", 42.04, None),
        ("Deception Pass bridge", 41.81, None),
        ("State Park Rd overpass", 41.58, None),
        ("Ault Field Rd vicinity", 35.0, None),
        ("Fakkema / Ault Field south", 34.0, None),
        ("track end (NAS approach)", None, (n - 1) * step),
    ]
    print("\nlandmarks (WSDOT SRMP → station):")
    # build srmp→s lookup from samples
    def s_of_mp(mp):
        # invert: s = (mp - a) / b
        return (mp - a) / b

    def mp_of_s(s):
        return a + b * s

    for name, want_mp, want_s in landmarks:
        if want_s is not None:
            mp = mp_of_s(want_s)
            # nearest WSDOT sample
            near = min(samples, key=lambda r: abs(r["s"] - want_s))
            print(f"  {name:36s}  s={want_s:8.0f}  fit MP {mp:6.2f}  "
                  f"nearest sample MP {near['srmp']:.2f} @ s={near['s']:.0f} "
                  f"(d={near['d_m']:.0f}m)")
        else:
            s = s_of_mp(want_mp)
            near = min(samples, key=lambda r: abs(r["srmp"] - want_mp))
            print(f"  {name:36s}  WSDOT MP {want_mp:5.2f}  → s={s:8.0f}  "
                  f"frac={s/tr['lengthM']:.3f}  "
                  f"(sample MP {near['srmp']:.2f} d={near['d_m']:.0f}m)")

    # Recommend start rounded to 0.01
    rec_start = round(start_forced, 2)
    rec_end = round(end_mp, 2)
    print(f"\nRECOMMENDED track.js MP_SCALE:")
    print(f"  skagit_sr20: {{ start: {rec_start}, dir: -1, unit: 'mi', "
          f"conf: 'wsdot' }}")
    print(f"  covers WSDOT SRMP ~{rec_start:.2f} → ~{rec_end:.2f}")
    print(f"  Ault Field Rd (WSDOT ~MP 35) at s ≈ {s_of_mp(35.0):.0f} m  "
          f"frac {s_of_mp(35.0)/tr['lengthM']:.3f}")
    print(f"  Deception Pass (WSDOT 41.81) at s ≈ {s_of_mp(41.81):.0f} m  "
          f"frac {s_of_mp(41.81)/tr['lengthM']:.3f}")

    # Sidecar for furniture / harness
    out = {
        "source": "WSDOT All State Route Points projected onto track_skagit_sr20",
        "fit": {
            "a": a, "b": b,
            "start": rec_start, "dir": -1, "unit": "mi",
            "end_mp": rec_end,
            "mae_mi": mae, "max_mi": mx,
            "n_samples": len(samples),
        },
        "landmarks": {
            "sedro_start_mp": rec_start,
            "deception_pass_mp": 41.81,
            "canoe_pass_mp": 42.04,
            "ault_field_rd_mp": 35.0,
            "fakkema_mp": 34.0,
            "swinomish_mp": 50.85,
            "nas_end_mp": rec_end,
        },
        "samples": samples[:: max(1, len(samples)//200)],  # thin for size
    }
    path = os.path.join(CACHE, "wsdot_sr20_mp_calibration.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, indent=2)
    print(f"\nwrote {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
