#!/usr/bin/env python3
"""lift_elevated_i5.py — DEPRECATED shim.

Elevated I-5 deck height (Northgate → First Hill and every other structure)
is now built correctly inside build_track.py from:

  • OSM bridge=yes / layer>0  (elevated) and layer<0 (cut — leave alone)
  • USGS 3DEP bare-earth corridor (street ribbon vs under-structure DEM)
  • deck = max(abutment chord, street_ribbon + clearance)

Do not post-process. Rebuild:

    python tools/geo/build_track.py harborview_i5
"""
import sys

print(__doc__)
print("Refusing to patch. Run:  python tools/geo/build_track.py harborview_i5")
sys.exit(2)
