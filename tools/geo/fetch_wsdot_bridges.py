#!/usr/bin/env python3
"""fetch_wsdot_bridges.py — pull WSDOT State Bridge Structures (On) for a route.

Source (public):
  WSDOT BridgeData MapServer
  https://data.wsdot.wa.gov/arcgis/rest/services/Shared/BridgeData/MapServer/0
  Washington State Bridge Inventory System (WSBIS) — state structures ON a
  highway. Geometry is the structure centreline polyline; attributes include
  RouteNumber, RouteMilepost, StructureLengthByFeet, clearances, name.

Usage:
  python tools/geo/fetch_wsdot_bridges.py
  python tools/geo/fetch_wsdot_bridges.py --route 005 --mp0 160 --mp1 185

Writes tools/geo/cache/wsdot_bridges_i5_seattle.json (or similar).
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")
URL = ("https://data.wsdot.wa.gov/arcgis/rest/services/Shared/"
       "BridgeData/MapServer/0/query")

OUT_FIELDS = (
    "StructureName,StructureNumber,StructureLocation,CountyName,CityName,"
    "StructureLengthByFeet,MaximumSpanLengthByFeet,RouteNumber,RouteMilepost,"
    "RouteDirection,FeatureType,MaxBridgeHeightFeet,MinVertClrncUnderBridge,"
    "MinVertClrncOverDeck,BridgeMedian,YearBuilt,Latitude,Longitude,"
    "LRSRouteId,LRSMilepost,Owner"
)


def query(where: str, offset: int = 0, count: int = 1000) -> dict:
    params = urllib.parse.urlencode({
        "where": where,
        "outFields": OUT_FIELDS,
        "returnGeometry": "true",
        "outSR": "4326",
        "f": "json",
        "resultOffset": offset,
        "resultRecordCount": count,
    })
    req = urllib.request.Request(
        URL + "?" + params,
        headers={"User-Agent": "AidCall-MicroJam062/5.50 (WSDOT open data)"},
    )
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read().decode("utf-8"))


def fetch_all(where: str) -> list:
    out, off = [], 0
    while True:
        d = query(where, offset=off)
        if d.get("error"):
            raise SystemExit(d["error"])
        feats = d.get("features") or []
        out.extend(feats)
        print(f"  fetched {len(out)} …")
        if not d.get("exceededTransferLimit") or not feats:
            break
        off += len(feats)
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--route", default="005",
                    help="WSDOT route number as stored (I-5 is usually 005)")
    ap.add_argument("--mp0", type=float, default=158.0)
    ap.add_argument("--mp1", type=float, default=186.0)
    ap.add_argument("--out", default=None)
    args = ap.parse_args()

    # WSDOT WSBIS stores I-5 as RouteNumber '00005' (five digits, leading zeros).
    routes = {
        args.route,
        args.route.lstrip("0") or "0",
        args.route.zfill(5),
        "00005", "0005", "005", "5",
    }
    route_clause = " OR ".join(f"RouteNumber='{r}'" for r in sorted(set(routes)))
    where = (
        f"({route_clause}) AND "
        f"RouteMilepost >= {args.mp0} AND RouteMilepost <= {args.mp1}"
    )
    print(f"querying WSDOT State Bridge Structures (On):\n  {where}")
    feats = fetch_all(where)
    if not feats:
        where2 = (
            f"CountyName LIKE 'King%' AND "
            f"(RouteNumber LIKE '%005%' OR RouteNumber='00005' "
            f"OR StructureName LIKE '%SHIP CANAL%')"
        )
        print(f"empty; retry King County:\n  {where2}")
        feats = fetch_all(where2)

    recs = []
    for f in feats:
        a = f.get("attributes") or {}
        g = f.get("geometry") or {}
        paths = g.get("paths") or []
        # flatten paths to lon/lat rings
        coords = []
        for path in paths:
            for pt in path:
                if len(pt) >= 2:
                    coords.append([pt[0], pt[1]])
        recs.append({
            "name": a.get("StructureName"),
            "number": a.get("StructureNumber"),
            "location": a.get("StructureLocation"),
            "county": a.get("CountyName"),
            "city": a.get("CityName"),
            "route": a.get("RouteNumber"),
            "mp": a.get("RouteMilepost"),
            "dir": a.get("RouteDirection"),
            "length_ft": a.get("StructureLengthByFeet"),
            "max_span_ft": a.get("MaximumSpanLengthByFeet"),
            "max_height_ft": a.get("MaxBridgeHeightFeet"),
            "min_vert_under_ft": a.get("MinVertClrncUnderBridge"),
            "feature": a.get("FeatureType"),
            "year": a.get("YearBuilt"),
            "lat": a.get("Latitude"),
            "lon": a.get("Longitude"),
            "coords": coords,
            "source": "WSDOT WSBIS State Bridge Structures (On)",
        })

    # sort by milepost when present
    recs.sort(key=lambda r: (r.get("mp") is None, r.get("mp") or 0, r.get("name") or ""))

    os.makedirs(CACHE, exist_ok=True)
    out = args.out or os.path.join(
        CACHE, f"wsdot_bridges_route{args.route}_mp{int(args.mp0)}_{int(args.mp1)}.json")
    payload = {
        "source": URL,
        "provenance": (
            "Washington State Department of Transportation — "
            "Washington State Bridge Inventory System (WSBIS), "
            "State Bridge Structures (On). Public open data."
        ),
        "where": where,
        "count": len(recs),
        "structures": recs,
    }
    with open(out, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)
    print(f"wrote {out}  ({len(recs)} structures)")
    for r in recs[:25]:
        print(f"  MP {r.get('mp')!s:>7}  len {r.get('length_ft')!s:>6} ft  "
              f"{(r.get('name') or r.get('location') or '')[:50]}")
    if len(recs) > 25:
        print(f"  … +{len(recs) - 25} more")
    return 0


if __name__ == "__main__":
    sys.exit(main())
