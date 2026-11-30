#!/usr/bin/env python3
"""export_track_bin.py — the road, as something C can read in one fread.

The JS client parses track_<stage>.json. The native renderer should not carry
a JSON parser to do the same job, so the same data is emitted as a flat
little-endian binary that maps straight onto float arrays.

Layout (all little-endian):

    char[4]   "AIDT"
    uint32    format version (1)
    uint32    n              station count
    float32   stepM
    float32   lengthM
    float32   mpStart        milepost at station 0
    uint32    lanes
    int32     offsets[lanes] lateral offsets, metres
    float32   x[n]           world X, metres (integrated centreline)
    float32   z[n]           world Z
    float32   roadZ[n]       elevation
    float32   head[n]        heading, radians
    float32   curv[n]
    float32   grade[n]
    float32   bank[n]
    float32   corridor[lanes][n]   ground height relative to the road

Usage:  python tools/native/export_track_bin.py [stage ...]
"""
import json
import math
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
DATA = os.path.join(ROOT, "live", "data")
OUT = os.path.join(HERE, "data")


def build(stage):
    src = os.path.join(DATA, f"track_{stage}.json")
    if not os.path.isfile(src):
        print(f"[{stage}] no track json — skipping")
        return
    with open(src, "r", encoding="utf-8") as f:
        t = json.load(f)

    n = t["count"]
    step = t["stepM"]
    offsets = t["offsets"]
    lanes = len(offsets)

    roadZ = [v / 4.0 for v in t["roadZ"]]
    curv = [v / 100000.0 for v in t["curv"]]
    grade = [v / 10000.0 for v in t["grade"]]
    bank = [v / 10000.0 for v in t["bank"]]

    # integrate the centreline exactly as live/js/track.js does, so the two
    # renderers cannot disagree about where the road is
    x = [0.0] * n
    z = [0.0] * n
    head = [0.0] * n
    ang = 0.0
    for i in range(1, n):
        ang += curv[i - 1] * step
        head[i] = ang
        x[i] = x[i - 1] + math.sin(ang) * step
        z[i] = z[i - 1] + math.cos(ang) * step

    os.makedirs(OUT, exist_ok=True)
    p = os.path.join(OUT, f"track_{stage}.bin")
    with open(p, "wb") as f:
        f.write(b"AIDT")
        f.write(struct.pack("<I", 1))
        f.write(struct.pack("<I", n))
        f.write(struct.pack("<f", step))
        f.write(struct.pack("<f", t["lengthM"]))
        f.write(struct.pack("<f", 56.79 if stage == "baker_stjoe" else 0.0))
        f.write(struct.pack("<I", lanes))
        f.write(struct.pack(f"<{lanes}i", *offsets))
        for arr in (x, z, roadZ, head, curv, grade, bank):
            f.write(struct.pack(f"<{n}f", *arr))
        for L in range(lanes):
            lane = [v / 4.0 for v in t["corridor"][L]]
            f.write(struct.pack(f"<{n}f", *lane))

    kb = os.path.getsize(p) / 1024
    print(f"[{stage}] {n} stations x {lanes} lanes -> "
          f"native/data/track_{stage}.bin ({kb:.0f} KB)")


if __name__ == "__main__":
    for s in (sys.argv[1:] or ["baker_stjoe"]):
        build(s)
