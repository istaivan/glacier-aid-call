#!/usr/bin/env python3
"""One-shot: make the geometry loops write into reusable corner scratch.

A fresh {x,y,z} per vertex is ~40,000 short-lived objects per rebuild, which
is precisely the allocation churn that caused the stutter. The fix must not
reintroduce the disease it is curing.
"""
import io
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, "live", "js", "render3d.js")

PAIRS = [
    ("""          var v00 = this.worldAtF(f0, oA, hA0);
          var v01 = this.worldAtF(f0, oB, hB0);
          var v10 = this.worldAtF(f1, oA, hA1);
          var v11 = this.worldAtF(f1, oB, hB1);""",
     """          var v00 = this.worldAtF(f0, oA, hA0, _q0);
          var v01 = this.worldAtF(f0, oB, hB0, _q1);
          var v10 = this.worldAtF(f1, oA, hA1, _q2);
          var v11 = this.worldAtF(f1, oB, hB1, _q3);"""),

    ("""          var v00 = this.worldAtF(f0, oA, k0 * oA + 0.06);
          var v01 = this.worldAtF(f0, oB, k0 * oB + 0.06);
          var v10 = this.worldAtF(f1, oA, k1 * oA + 0.06);
          var v11 = this.worldAtF(f1, oB, k1 * oB + 0.06);""",
     """          var v00 = this.worldAtF(f0, oA, k0 * oA + 0.06, _q0);
          var v01 = this.worldAtF(f0, oB, k0 * oB + 0.06, _q1);
          var v10 = this.worldAtF(f1, oA, k1 * oA + 0.06, _q2);
          var v11 = this.worldAtF(f1, oB, k1 * oB + 0.06, _q3);"""),

    ("""          var v00 = this.worldAtF(f0, oA, b0 * oA + 0.09);
          var v01 = this.worldAtF(f0, oB, b0 * oB + 0.09);
          var v10 = this.worldAtF(f1, oA, b1 * oA + 0.09);
          var v11 = this.worldAtF(f1, oB, b1 * oB + 0.09);""",
     """          var v00 = this.worldAtF(f0, oA, b0 * oA + 0.09, _q0);
          var v01 = this.worldAtF(f0, oB, b0 * oB + 0.09, _q1);
          var v10 = this.worldAtF(f1, oA, b1 * oA + 0.09, _q2);
          var v11 = this.worldAtF(f1, oB, b1 * oB + 0.09, _q3);"""),

    ("  var _w = {};",
     "  var _w = {}, _q0 = {}, _q1 = {}, _q2 = {}, _q3 = {};"),
]

s = io.open(P, encoding="utf-8").read()
missed = []
for old, new in PAIRS:
    if old not in s:
        missed.append(old.strip().splitlines()[0])
        continue
    s = s.replace(old, new, 1)
io.open(P, "w", encoding="utf-8", newline="").write(s)

print(f"scratch call sites patched: {s.count('_q0')}")
if missed:
    print("NOT FOUND (check by hand):")
    for m in missed:
        print("  " + m)
