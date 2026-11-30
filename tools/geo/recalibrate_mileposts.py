#!/usr/bin/env python3
"""recalibrate_mileposts.py - move every hand-placed entry onto measured ground.

I placed everything in local_knowledge.json by memory and was wrong by up to
SEVEN MILES. Douglas caught it: "MP 21.62 is at Hilltop. Deming Elementary is
like milepost 13."

probe_mileposts.py settled it by projecting the OSM place nodes onto our own
centreline. The measured settlement mileposts are:

    Glacier         33.69      (I had ~33.4  -- close)
    Maple Falls     26.24      (I had  27.7  -- 1.5 out)
    Kendall         23.29      (I had  25.4  -- 2.1 out)
    Welcome         17.27
    Deming          14.04      (I had  21.0  -- SEVEN MILES out)
    Nugents Corner  10.41      (I had  15.0  -- 4.6 out)
    Cedarville       9.98
    Rome             7.58      (I had  12.4  -- 4.8 out)

So this rewrites each entry's milepost as an OFFSET FROM ITS ANCHOR
SETTLEMENT rather than an absolute guess. The offsets are the part I actually
know -- "the elementary is east of the high school", "the parking is west of
the fieldhouse" -- and anchoring them to measured ground makes the local
layout right AND puts the cluster in the right place on the road.

Run once. It rewrites tools/geo/local_knowledge.json in place.
"""
import io
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
LK = os.path.join(HERE, "local_knowledge.json")

# measured anchors: prefer WSDOT State Highway Log settlements when available,
# else OSM projection (probe_mileposts.py). Water-district membership is never
# an anchor — see local_knowledge.json _note authority order.
ANCHOR = {
    "glacier": 33.80,       # WSDOT usfs_glacier
    "maple_falls": 25.80,   # WSDOT silver_lake
    "kendall": 22.89,       # WSDOT sr547_kendall
    "welcome": 16.86,       # OSM Welcome place
    "deming": 14.57,        # WSDOT sr9_south (jct); village ~13.63
    "nugents": 9.98,        # WSDOT sr9_north
    "rome": 7.17,           # OSM Rome place
    "stjoe": -0.83,
}

# id -> (anchor, offset in miles; POSITIVE is east / higher milepost)
PLACEMENT = {
    # --- Glacier ---------------------------------------------------------
    "grahams":              ("glacier", -0.10),
    "north_fork":           ("glacier", -0.10),
    "glacier_po":           ("glacier", -0.30),
    "fd_hall":              ("glacier", -0.40),
    "sub_106":              ("glacier", -0.15),
    "glacier_lz":           ("glacier", -0.28),
    "chandelier_1":         ("glacier", -0.90),
    "chandelier_2":         ("glacier", -0.90),
    "chandelier_3":         ("glacier", -0.90),

    # --- Maple Falls -----------------------------------------------------
    "frosty_1":             ("maple_falls", 0.05),
    "frosty_2":             ("maple_falls", 0.05),
    "der_storehausen":      ("maple_falls", 0.18),
    "la_lomita_iii":        ("maple_falls", 0.10),

    # --- Kendall ---------------------------------------------------------
    "sub_kendall":          ("kendall", 0.06),

    # --- Deming: the school campus, west to east -------------------------
    # offsets preserve the layout Douglas described; the anchor makes it land
    # in the right place on the road at last
    "mbhs_ballfield":       ("deming", -0.55),
    "mbhs_access_jct":      ("deming", -0.55),
    "mbhs_openfield":       ("deming", -0.45),
    "mbhs_football":        ("deming", -0.25),
    "mbhs_parking":         ("deming", -0.15),
    "mt_baker_high_old":    ("deming", -0.10),
    "mbhs_fieldhouse":      ("deming",  0.00),
    "deming_elementary":    ("deming",  0.12),

    # --- Deming: the rest ------------------------------------------------
    "nooksack_casino":      ("deming", -0.75),
    "nooksack_market":      ("deming", -0.75),
    "quik_stop":            ("deming",  0.05),
    "grants_burgers":       ("deming",  0.30),
    "hungry_bear":          ("deming",  0.90),
    "carols_coffee_cup":    ("deming",  0.55),

    # --- the straight west of Deming -------------------------------------
    "valley_large_house":   ("deming", -0.95),
    "deming_speedway":      ("deming", -1.20),
    "deming_rail_crossing": ("deming", -1.45),
    "mt_baker_vineyards":   ("deming", -2.10),

    # --- Nugent's Corner and west ----------------------------------------
    "dodsons_iga":          ("nugents",  0.02),
    "rome_grocery":         ("rome",     0.02),
    "salmon_hatchery":      ("welcome", -0.60),
}

with io.open(LK, encoding="utf-8") as f:
    lk = json.load(f)

moved = []
for section in ("places", "developments", "landing_zones", "junctions",
                "sunset_drive"):
    for e in lk.get(section, []):
        if not isinstance(e, dict) or "id" not in e or "mp" not in e:
            continue
        pl = PLACEMENT.get(e["id"])
        if not pl:
            continue
        anchor, off = pl
        new = round(ANCHOR[anchor] + off, 2)
        if abs(new - e["mp"]) > 0.005:
            moved.append((e["id"], e["mp"], new))
            e["mp"] = new

with io.open(LK, "w", encoding="utf-8", newline="") as f:
    json.dump(lk, f, indent=2, ensure_ascii=False)
    f.write("\n")

print(f"recalibrated {len(moved)} entries against measured settlements\n")
print(f"{'ID':24s} {'WAS':>7} {'NOW':>7}  SHIFT")
for i, a, b in sorted(moved, key=lambda r: -r[2]):
    print(f"{i:24s} {a:7.2f} {b:7.2f}  {b - a:+6.2f} mi")
