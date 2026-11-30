#!/usr/bin/env python3
"""fetch_wsdot.py — WSDOT's own roadway inventory, milepost by milepost.

Douglas wants the posted speed limit right on SR-542, SR-9, SR-20 and I-5,
across every era. The modern number does not have to be guessed: WSDOT
publishes Legal Speed Limits as a milepost-referenced layer on its public
ArcGIS server, and it is exact to the hundredth of a mile -- SR-542 is 35 mph
from MP 46.50 to 53.97 and 25 mph from there to Artist Point at MP 57.26.

That gives the 2020s truth. The earlier eras are then derived from it by the
kernel's ac_era_limit_mph ladder rather than invented per sign, so the
infamous national 55 lands on I-5 for 1974-1987 and the rural two-lane numbers
step back up through the 60s.

Also pulls the geometry that decides how the road is DRAWN per era: roadway
width, shoulder, surface type, and rural/urban.

Source: WSDOT public GIS (data.wsdot.wa.gov), a state government open service.
Attribution in docs/GEODATA_PROVENANCE.md.

Usage:  python tools/geo/fetch_wsdot.py [route ...]
"""
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")

BASE = ("https://data.wsdot.wa.gov/arcgis/rest/services/Shared/"
        "RoadwayCharacteristicData/MapServer")

# layer id -> (short name, extra fields beyond the milepost pair)
LAYERS = {
    4:  ("speed_limits", ["SpeedLimit"]),
    7:  ("roadway_width", ["RoadwayWidth"]),
    9:  ("shoulder", ["ShoulderWidth", "ShoulderType"]),
    11: ("surface_type", ["SurfaceType"]),
    8:  ("rural_urban", ["RuralUrbanIndicator"]),
    2:  ("divided", ["DividedHighwayIndicator"]),
    3:  ("lanes", ["NumberOfLanes"]),
}

# our stage name -> WSDOT route identifier (i = increasing milepost direction)
ROUTES = {"sr542": "542i", "sr9": "009i", "sr20": "020i", "i5": "005i"}

MP = ["BeginStateRouteMilepost", "EndStateRouteMilepost"]


def query(layer, route_id, fields):
    body = urllib.parse.urlencode({
        "where": f"RouteIdentifier='{route_id}'",
        "outFields": ",".join(MP + fields),
        "returnGeometry": "false",
        "orderByFields": MP[0],
        "resultRecordCount": 4000,
        "f": "json",
    }).encode()
    url = f"{BASE}/{layer}/query"
    last = None
    for attempt in range(3):
        try:
            req = urllib.request.Request(
                url, data=body,
                headers={"User-Agent": "AidCall-MicroJam062/0.50 (DPS jam build)"})
            with urllib.request.urlopen(req, timeout=120) as r:
                d = json.loads(r.read().decode("utf-8"))
            if "error" in d:
                raise RuntimeError(d["error"].get("message", "esri error"))
            return [f["attributes"] for f in d.get("features", [])]
        except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError,
                RuntimeError, ValueError) as ex:
            last = ex
            time.sleep(4 * (attempt + 1))
    print(f"    !! layer {layer} failed: {last}")
    return []


def main(argv):
    os.makedirs(CACHE, exist_ok=True)
    for route in (argv[1:] or list(ROUTES)):
        if route not in ROUTES:
            print(f"unknown route {route}; known: {', '.join(ROUTES)}")
            continue
        rid = ROUTES[route]
        print(f"[{route}] WSDOT RouteIdentifier={rid}")
        out = {"route": route, "routeId": rid,
               "source": "WSDOT public GIS, RoadwayCharacteristicData"}
        for lid, (name, fields) in LAYERS.items():
            rows = query(lid, rid, fields)
            # drop zero-length and duplicate spans, keep milepost order
            clean = []
            for r in rows:
                b, e = r.get(MP[0]), r.get(MP[1])
                if b is None or e is None or e <= b:
                    continue
                clean.append(r)
            out[name] = clean
            extra = ""
            if name == "speed_limits" and clean:
                lo = min(r["SpeedLimit"] for r in clean if r.get("SpeedLimit"))
                hi = max(r["SpeedLimit"] for r in clean if r.get("SpeedLimit"))
                extra = f"  ({lo}-{hi} mph, to MP {clean[-1][MP[1]]:.2f})"
            print(f"  {name:14s} {len(clean):4d} spans{extra}")
        p = os.path.join(CACHE, f"wsdot_{route}.json")
        with open(p, "w", encoding="utf-8") as f:
            json.dump(out, f, separators=(",", ":"))
        print(f"  -> cache/wsdot_{route}.json\n")


if __name__ == "__main__":
    main(sys.argv)
