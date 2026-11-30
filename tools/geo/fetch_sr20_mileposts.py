#!/usr/bin/env python3
"""fetch_sr20_mileposts.py — official WSDOT SRMP points for SR-20 west band.

Source: WSDOT All State Route Points (LRS)
  https://data.wsdot.wa.gov/arcgis/rest/services/Shared/AllStateRoutePoints/MapServer/0

Pulls every State Route Milepost (SRMP) on route 020 from Keystone / Whidbey
through Deception Pass, Burlington, and Sedro-Woolley — the band that covers
our skagit_sr20 stage (NAS Whidbey ↔ Sedro-Woolley).

Writes tools/geo/cache/wsdot_sr20_mileposts.json
"""
from __future__ import annotations

import json
import os
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")
URL = ("https://data.wsdot.wa.gov/arcgis/rest/services/Shared/"
       "AllStateRoutePoints/MapServer/0/query")

# Whidbey Keystone (~0) through Sedro (~62) and a little east for margin
MP0, MP1 = 0.0, 70.0


def fetch(offset: int = 0, count: int = 2000) -> dict:
    where = (
        f"StateRouteNumber='020' AND SRMP >= {MP0} AND SRMP <= {MP1} "
        f"AND (RelRouteType IS NULL OR RelRouteType='')"
    )
    params = urllib.parse.urlencode({
        "where": where,
        "outFields": "RouteID,ARM,SRMP,Direction,Longitude,Latitude,"
                     "StateRouteNumber,RelRouteType,AheadBackInd,Azimuth",
        "returnGeometry": "true",
        "outSR": "4326",
        "orderByFields": "SRMP",
        "resultOffset": offset,
        "resultRecordCount": count,
        "f": "json",
    })
    req = urllib.request.Request(
        URL + "?" + params,
        headers={"User-Agent": "AidCall-MicroJam062/6.22 (WSDOT open data)"},
    )
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read().decode("utf-8"))


def main() -> int:
    out, off = [], 0
    while True:
        d = fetch(offset=off)
        if d.get("error"):
            raise SystemExit(d["error"])
        feats = d.get("features") or []
        out.extend(feats)
        print(f"  fetched {len(out)} …")
        if not d.get("exceededTransferLimit") or not feats:
            break
        off += len(feats)

    recs = []
    for f in out:
        a = f.get("attributes") or {}
        g = f.get("geometry") or {}
        lon = a.get("Longitude")
        lat = a.get("Latitude")
        if lon is None and "x" in g:
            lon, lat = g["x"], g["y"]
        recs.append({
            "srmp": a.get("SRMP"),
            "arm": a.get("ARM"),
            "dir": a.get("Direction"),
            "route_id": a.get("RouteID"),
            "ahead_back": a.get("AheadBackInd"),
            "azimuth": a.get("Azimuth"),
            "lat": lat,
            "lon": lon,
        })

    # Prefer one point per SRMP (increasing direction when present)
    by_mp = {}
    for r in recs:
        mp = r.get("srmp")
        if mp is None:
            continue
        key = round(float(mp), 2)
        prev = by_mp.get(key)
        if prev is None:
            by_mp[key] = r
        else:
            # keep Increase / 'I' if available
            d = (r.get("dir") or "").upper()
            if d in ("I", "INCREASE", "AHEAD", "A") and (prev.get("dir") or "").upper() not in ("I", "INCREASE", "A"):
                by_mp[key] = r

    points = [by_mp[k] for k in sorted(by_mp)]
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, "wsdot_sr20_mileposts.json")
    payload = {
        "source": URL,
        "provenance": (
            "WSDOT All State Route Points — State Route Milepost (SRMP) "
            "locations on route 020 (SR-20). Public open data."
        ),
        "route": "020",
        "mp0": MP0,
        "mp1": MP1,
        "count": len(points),
        "points": points,
    }
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)
    print(f"wrote {path}  ({len(points)} unique SRMPs)")
    if points:
        print(f"  MP {points[0]['srmp']:.2f} @ "
              f"{points[0]['lat']:.5f},{points[0]['lon']:.5f}")
        print(f"  MP {points[-1]['srmp']:.2f} @ "
              f"{points[-1]['lat']:.5f},{points[-1]['lon']:.5f}")
        # key landmarks
        for want in (34.0, 35.0, 41.58, 41.81, 42.04, 50.85, 56.0, 58.0, 61.0, 65.0):
            near = min(points, key=lambda p: abs(float(p["srmp"]) - want))
            if abs(float(near["srmp"]) - want) < 0.6:
                print(f"  near {want:5.2f}: MP {near['srmp']:.2f}  "
                      f"{near['lat']:.5f},{near['lon']:.5f}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
