#!/usr/bin/env python3
"""survey_county_spurs.py — hardcore governmental pin survey for minor roads.

Authority order (local_knowledge.json):
  1. WSDOT State Highway Log / LRS  (wsdot_mileposts.json)
  2. Projected OSM geometry on centreline
  3. WA DoH Group A, Whatcom County GIS-class inventory
  4. Douglas testimony
  5. Water-district membership only (never geometry alone)
  6. guess

Writes tools/geo/cache/county_spur_survey.json for furniture notes + rebuilds.
"""
from __future__ import annotations

import json
import math
import os
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
DATA = ROOT / "live" / "data"
CACHE = HERE / "cache"
MI = 1609.344
MP_START_542 = 56.79

STAGES = [
    "smith_rd",
    "noon_rd",
    "kelly_rd",
    "kline_rd",
    "vanwyck_rd",
    "dewey_rd",
    "hemmi_rd",
]

# WSDOT SR-542 logged junctions (tools/geo/wsdot_mileposts.json)
WSDOT_542 = {
    "dewey": 2.10,
    "noon": 3.80,
    "van_wyck": 3.90,
    "kelly": 7.48,
    "smith_allison": 8.86,
}


def load_track(stage: str):
    tr = json.loads((DATA / f"track_{stage}.json").read_text(encoding="utf-8"))
    scale = 1e5 if abs(tr["lat"][0]) > 1000 else 1.0
    return tr, scale


def haversine(lat1, lon1, lat2, lon2):
    R = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(math.sqrt(a))


def project(tr, scale, lat, lon):
    lats, lons = tr["lat"], tr["lon"]
    step, n, L = tr["stepM"], tr["count"], tr["lengthM"]
    best_i, best_d = 0, 1e18
    for i in range(n):
        d = haversine(lat, lon, lats[i] / scale, lons[i] / scale)
        if d < best_d:
            best_d, best_i = d, i
    s = best_i * step
    f = s / L if L else 0.0
    la = lats[best_i] / scale
    lo = lons[best_i] / scale
    i0, i1 = max(0, best_i - 1), min(n - 1, best_i + 1)
    dlat = (lats[i1] - lats[i0]) / scale
    dlon = (lons[i1] - lons[i0]) / scale
    mx = (lon - lo) * 111320 * math.cos(math.radians(la))
    my = (lat - la) * 110540
    tx = dlon * 111320 * math.cos(math.radians(la))
    ty = dlat * 110540
    # signed lateral meters (left of travel direction +)
    tlen = math.hypot(tx, ty) or 1.0
    cross = (tx * my - ty * mx) / tlen
    side = 1 if cross > 0 else -1
    return {
        "f": round(f, 4),
        "s": round(s, 1),
        "dist_m": round(best_d, 1),
        "side": side,
        "lat_m": round(cross, 1),
        "track_lat": round(la, 6),
        "track_lon": round(lo, 6),
        "pin_lat": round(lat, 6),
        "pin_lon": round(lon, 6),
    }


def mp542_from_s(s_m: float) -> float:
    return round(MP_START_542 - s_m / MI, 2)


def project_onto_542(lat, lon):
    tr, scale = load_track("baker_stjoe")
    p = project(tr, scale, lat, lon)
    p["mp"] = mp542_from_s(p["s"])
    return p


def overpass_pins():
    q = r"""
[out:json][timeout:90];
(
  node["amenity"~"place_of_worship|school|fuel|cafe|fire_station|community_centre"](48.78,-122.52,48.87,-122.28);
  node["man_made"~"water_tower|water_well|storage_tank|silo|pumping_station"](48.78,-122.52,48.87,-122.28);
  node["landuse"="reservoir"](48.78,-122.52,48.87,-122.28);
  way["man_made"~"water_tower|storage_tank|silo"](48.78,-122.52,48.87,-122.28);
  way["building"="barn"](48.78,-122.52,48.87,-122.28);
  node["shop"](48.78,-122.52,48.87,-122.28);
  node["leisure"="horse_riding"](48.78,-122.52,48.87,-122.28);
  way["leisure"="horse_riding"](48.78,-122.52,48.87,-122.28);
  node["name"~"Country Gardens|Kettells|Northside|New Grounds|CTK|Food Share",i](48.78,-122.52,48.87,-122.28);
  way["name"~"Country Gardens|Kelly Park|Northside",i](48.78,-122.52,48.87,-122.28);
);
out center tags 200;
"""
    for endpoint in (
        "https://overpass.kumi.systems/api/interpreter",
        "https://overpass-api.de/api/interpreter",
    ):
        try:
            req = urllib.request.Request(
                endpoint,
                data=q.encode(),
                headers={"User-Agent": "GlacierAidCall-geo/1.0"},
            )
            with urllib.request.urlopen(req, timeout=100) as r:
                data = json.loads(r.read().decode())
            return data.get("elements") or []
        except Exception as e:
            print("overpass fail", endpoint, e)
    return []


def doh_group_a_near(bbox):
    """Parse DoH Group A general xlsx if present; return systems in bbox."""
    path = CACHE / "doh_ageneral.xlsx"
    if not path.is_file():
        return []
    try:
        import openpyxl
    except ImportError:
        print("openpyxl missing — skip DoH")
        return []
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    ws = wb.active
    rows = ws.iter_rows(values_only=True)
    header = [str(h or "").strip() for h in next(rows)]
    # flexible column map
    def col(*cands):
        for c in cands:
            for i, h in enumerate(header):
                if c.lower() in h.lower():
                    return i
        return None

    i_name = col("Water System Name", "System Name", "Name")
    i_id = col("Water System ID", "PWSID", "ID")
    i_county = col("County")
    i_lat = col("Latitude", "Lat")
    i_lon = col("Longitude", "Lon", "Long")
    i_city = col("City")
    i_conn = col("Connections", "Service Connections", "Active Connections")
    i_type = col("Group", "System Type", "Type")
    out = []
    lat0, lon0, lat1, lon1 = bbox
    for row in rows:
        try:
            county = str(row[i_county] or "") if i_county is not None else ""
            if "whatcom" not in county.lower():
                continue
            lat = float(row[i_lat]) if i_lat is not None and row[i_lat] not in (None, "") else None
            lon = float(row[i_lon]) if i_lon is not None and row[i_lon] not in (None, "") else None
            if lat is None or lon is None:
                continue
            if not (lat0 <= lat <= lat1 and lon0 <= lon <= lon1):
                continue
            out.append(
                {
                    "name": str(row[i_name] or "") if i_name is not None else "",
                    "id": str(row[i_id] or "") if i_id is not None else "",
                    "lat": lat,
                    "lon": lon,
                    "city": str(row[i_city] or "") if i_city is not None else "",
                    "connections": row[i_conn] if i_conn is not None else None,
                    "type": str(row[i_type] or "") if i_type is not None else "",
                    "source": "WA DoH Group A general (Sentry export)",
                }
            )
        except (TypeError, ValueError):
            continue
    return out


def main():
    print("=== WSDOT 542 junctions vs track endpoints ===")
    endpoint_check = []
    for stage, end, label, wsdot_key in [
        ("smith_rd", "start", "Smith @ 542", "smith_allison"),
        ("kelly_rd", "start", "Kelly @ 542", "kelly"),
        ("noon_rd", "end", "Noon @ 542", "noon"),
        ("vanwyck_rd", "start", "Van Wyck @ 542", "van_wyck"),
        ("dewey_rd", "start", "Dewey @ 542", "dewey"),
    ]:
        tr, scale = load_track(stage)
        i = 0 if end == "start" else -1
        lat, lon = tr["lat"][i] / scale, tr["lon"][i] / scale
        p = project_onto_542(lat, lon)
        ws = WSDOT_542[wsdot_key]
        endpoint_check.append(
            {
                "stage": stage,
                "label": label,
                "wsdot_mp": ws,
                "projected_mp": p["mp"],
                "delta_mp": round(p["mp"] - ws, 3),
                "dist_to_542_m": p["dist_m"],
                "pin": [lat, lon],
            }
        )
        print(
            f"  {label}: WSDOT {ws:.2f}  proj {p['mp']:.2f}  "
            f"Δ{p['mp']-ws:+.2f}  dist {p['dist_m']:.0f}m"
        )

    print("\n=== Overpass amenities / water works ===")
    els = overpass_pins()
    print(f"  elements {len(els)}")
    pins = []
    for el in els:
        tags = el.get("tags") or {}
        lat = el.get("lat") or (el.get("center") or {}).get("lat")
        lon = el.get("lon") or (el.get("center") or {}).get("lon")
        if lat is None or lon is None:
            continue
        kind = (
            tags.get("amenity")
            or tags.get("man_made")
            or tags.get("shop")
            or tags.get("building")
            or tags.get("leisure")
            or tags.get("landuse")
            or "named"
        )
        pins.append(
            {
                "name": tags.get("name") or "",
                "kind": kind,
                "lat": lat,
                "lon": lon,
                "source": "OSM Overpass",
                "tags": {k: tags[k] for k in tags if k in (
                    "name", "amenity", "man_made", "shop", "building",
                    "leisure", "operator", "denomination"
                )},
            }
        )

    print("\n=== DoH Group A in county-spur bbox ===")
    doh = doh_group_a_near((48.78, -122.52, 48.87, -122.28))
    print(f"  systems {len(doh)}")
    for d in doh[:40]:
        print(f"  {d['id']:10s} {d['name'][:40]:40s} {d['lat']:.5f} {d['lon']:.5f}")

    # Project every pin onto every stage; keep nearest under 800 m
    by_stage = {s: [] for s in STAGES}
    for pin in pins + [
        {
            "name": d["name"],
            "kind": "water_system",
            "lat": d["lat"],
            "lon": d["lon"],
            "source": d["source"],
            "doh_id": d["id"],
            "connections": d["connections"],
        }
        for d in doh
    ]:
        best_stage, best = None, None
        for stage in STAGES:
            tr, scale = load_track(stage)
            p = project(tr, scale, pin["lat"], pin["lon"])
            if p["dist_m"] > 800:
                continue
            if best is None or p["dist_m"] < best["dist_m"]:
                best = p
                best_stage = stage
        if best_stage:
            row = dict(pin)
            row["proj"] = best
            by_stage[best_stage].append(row)

    for stage in STAGES:
        by_stage[stage].sort(key=lambda r: r["proj"]["f"])
        print(f"\n--- {stage} ({len(by_stage[stage])} pins within 800m) ---")
        for r in by_stage[stage][:25]:
            p = r["proj"]
            print(
                f"  f={p['f']:.3f} s={p['s']:.0f} d={p['dist_m']:.0f}m "
                f"side={p['side']} lat_m={p['lat_m']:+.0f}  "
                f"{r['kind']:16s} {r.get('name') or '(unnamed)'}"
            )

    out = {
        "authority": [
            "1 WSDOT State Highway Log (wsdot_mileposts.json)",
            "2 OSM projected onto stage centreline",
            "3 WA DoH Group A general export (membership + source lat/lon when present)",
            "4 Douglas testimony for era/side/order",
            "5 Water-district lists = membership only",
        ],
        "wsdot_endpoint_check": endpoint_check,
        "by_stage": by_stage,
        "doh_group_a_count": len(doh),
        "osm_pin_count": len(pins),
    }
    out_path = CACHE / "county_spur_survey.json"
    out_path.write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(f"\n-> {out_path}")


if __name__ == "__main__":
    main()
