#!/usr/bin/env python3
"""Filter WSDOT SR-20 bridge cache to Island/Skagit mainline (no ferry slips)."""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
path = os.path.join(HERE, "cache", "wsdot_bridges_sr20.json")
d = json.load(open(path, encoding="utf-8"))
clean = [r for r in d["structures"] if str(r.get("route")) in ("00020", "020", "20")]
main = []
for r in clean:
    cty = r.get("county") or ""
    name = (r.get("name") or "").upper()
    if cty in ("Island County", "Skagit County") and "FERRY" not in name and "SLIP" not in name and "TRESTLE" not in name:
        main.append(r)
    elif name in ("DECEPTION PASS", "CANOE PASS"):
        main.append(r)
# de-dupe by structure number
seen = set()
uniq = []
for r in sorted(main, key=lambda x: (x.get("mp") or 0, x.get("name") or "")):
    key = r.get("number") or (r.get("name"), r.get("mp"))
    if key in seen:
        continue
    seen.add(key)
    uniq.append(r)

d["structures"] = uniq
d["count"] = len(uniq)
d["note"] = (
    "Filtered to Island/Skagit SR-20 mainline (no ferry slips/San Juans). "
    "Source: WSDOT WSBIS State Bridge Structures (On)."
)
# Deception Pass high-fidelity summary for the game
summary = []
for r in uniq:
    name = (r.get("name") or "").upper()
    if "DECEPTION" in name or "CANOE" in name or "STATE PARK" in name:
        summary.append({
            "name": r["name"],
            "number": r.get("number"),
            "mp": r.get("mp"),
            "length_ft": r.get("length_ft"),
            "max_span_ft": r.get("max_span_ft"),
            "max_height_ft": r.get("max_height_ft"),
            "year": r.get("year"),
            "lat": r.get("lat"),
            "lon": r.get("lon"),
            "coords": r.get("coords"),
            "county": r.get("county"),
        })
d["deception_pass_complex"] = {
    "provenance": (
        "WSDOT WSBIS — DECEPTION PASS (20/204) structure length 976 ft, "
        "max span 550 ft, deck height 180 ft, year 1935; "
        "CANOE PASS (20/207) structure length 511 ft, max span 350 ft, "
        "deck height 180 ft, year 1935; "
        "SR 20 OVER STATE PARK RD (20/116) 21 ft, year 1935. "
        "Historic twin steel arches open July 31 1935; total steel complex "
        "~1487 ft (Canoe 511 + Deception 976)."
    ),
    "structures": summary,
}
json.dump(d, open(path, "w", encoding="utf-8"), indent=2)
print(f"wrote {len(uniq)} mainline structures")
for r in uniq:
    print(f"  MP {r['mp']:6.2f}  {r['length_ft']:7.1f} ft  "
          f"maxspan {r.get('max_span_ft')}  h {r.get('max_height_ft')}  {r['name']}")
print("deception complex:", len(summary))
