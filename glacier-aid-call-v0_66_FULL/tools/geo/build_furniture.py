#!/usr/bin/env python3
"""build_furniture.py — everything that stands beside the road, placed.

Merges three sources into one per-stage file the runtime can read without
thinking:

  OpenStreetMap   cross-road names, places, substations, transmission lines
  WSDOT GIS       the real posted speed limit, milepost-referenced
  local_knowledge Douglas's testimony about which businesses stood when

Cross roads are found by genuinely intersecting each named way with the route
polyline, so BASSETT RD ends up at the milepost where Bassett Road actually
meets SR-9 rather than somewhere plausible.

Transmission crossings are found the same way, which is how the 115 kV and
230 kV towers end up exactly where the lines really span the highway.

Writes live/data/furniture_<stage>.json.

Usage:  python tools/geo/build_furniture.py [stage ...]
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CACHE = os.path.join(HERE, "cache")
DATA = os.path.join(ROOT, "live", "data")

sys.path.insert(0, HERE)
from build_track import STAGES, enu_factory, hav  # noqa: E402

MI = 1609.344
CROSS_TOL = 45.0        # a named way this close to the centreline is a junction
LINE_TOL = 60.0         # a conductor this close is crossing overhead


def load(path):
    if not os.path.isfile(path):
        return None
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def seg_dist(p, a, b):
    """Distance from point p to segment ab, all in local metres."""
    ax, ay = a
    bx, by = b
    px, py = p
    dx, dy = bx - ax, by - ay
    L2 = dx * dx + dy * dy
    if L2 < 1e-9:
        return math.hypot(px - ax, py - ay), 0.0
    t = ((px - ax) * dx + (py - ay) * dy) / L2
    t = max(0.0, min(1.0, t))
    return math.hypot(px - (ax + dx * t), py - (ay + dy * t)), t


def build(stage):
    tr = load(os.path.join(DATA, f"track_{stage}.json"))
    if tr is None:
        print(f"[{stage}] no track file -- skipping")
        return
    route = STAGES[stage][0]
    feat = load(os.path.join(CACHE, f"osm_feat_{route}.json"))
    wsdot = load(os.path.join(CACHE, f"wsdot_{route}.json"))
    lk = load(os.path.join(HERE, "local_knowledge.json")) or {}
    power = []
    for fn in sorted(os.listdir(CACHE)):
        if fn.startswith("osm_power_"):
            power.extend((load(os.path.join(CACHE, fn)) or {}).get("lines", []))

    n = tr["count"]
    step = tr["stepM"]
    lat0, lon0 = tr["origin"]["lat"], tr["origin"]["lon"]
    to_xy, _ = enu_factory(lat0, lon0)
    lat = [v / 100000.0 for v in tr["lat"]]
    lon = [v / 100000.0 for v in tr["lon"]]
    pts = [to_xy(lon[i], lat[i]) for i in range(n)]

    # heading + left normal, for deciding which side a thing is on
    hx, hy = [0.0] * n, [0.0] * n
    for i in range(n):
        a, b = pts[max(0, i - 1)], pts[min(n - 1, i + 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        m = math.hypot(dx, dy) or 1.0
        hx[i], hy[i] = dx / m, dy / m

    CELL = 150.0
    buckets = {}
    for i, (x, y) in enumerate(pts):
        buckets.setdefault((int(x // CELL), int(y // CELL)), []).append(i)

    def project(x, y, tol):
        cx, cy = int(x // CELL), int(y // CELL)
        cand = []
        for gx in (cx - 1, cx, cx + 1):
            for gy in (cy - 1, cy, cy + 1):
                cand.extend(buckets.get((gx, gy), ()))
        if not cand:
            return None
        i = min(cand, key=lambda k: (pts[k][0] - x) ** 2 + (pts[k][1] - y) ** 2)
        dx, dy = x - pts[i][0], y - pts[i][1]
        d = math.hypot(dx, dy)
        if d > tol:
            return None
        lateral = -hy[i] * dx + hx[i] * dy
        along = hx[i] * dx + hy[i] * dy
        return (i * step + along, lateral)

    # ---- cross roads ------------------------------------------------------
    crossroads, seen = [], {}
    if feat:
        for el in feat["elements"]:
            t = el.get("tags", {})
            if not t.get("highway") or not t.get("name"):
                continue
            # a trail head is not a cross road and does not get a street blade
            if t["highway"] in ("path", "footway", "track", "cycleway",
                                "steps", "bridleway", "pedestrian",
                                "construction", "proposed", "service"):
                continue
            if t.get("ref") and route[2:] in str(t.get("ref", "")):
                continue                       # that's the route itself
            g = el.get("geometry") or []
            best = None
            for p in g:
                r = project(*to_xy(p["lon"], p["lat"]), CROSS_TOL)
                if r and (best is None or abs(r[1]) < abs(best[1])):
                    best = r
            if best is None:
                continue
            name = t["name"]
            key = name.upper()
            if key in seen and abs(seen[key][0] - best[0]) < 400:
                continue
            seen[key] = best
            crossroads.append({
                "s": round(best[0], 1),
                "side": 1 if best[1] > 0 else -1,
                "name": name,
                "kind": t.get("highway"),
            })
    crossroads.sort(key=lambda c: c["s"])

    # ---- transmission crossings -------------------------------------------
    crossings = []
    for ln in power:
        t = ln.get("tags", {})
        volts = t.get("voltage") or ""
        g = ln.get("geometry") or []
        hit = None
        for p in g:
            r = project(*to_xy(p["lon"], p["lat"]), LINE_TOL)
            if r and (hit is None or abs(r[1]) < abs(hit[1])):
                hit = r
        if hit is None:
            continue
        kv = 0
        try:
            kv = int(str(volts).split(";")[0]) // 1000
        except (ValueError, TypeError):
            kv = 0
        crossings.append({
            "s": round(hit[0], 1),
            "kv": kv,
            "power": t.get("power", "line"),
            "op": t.get("operator", ""),
        })
    crossings.sort(key=lambda c: c["s"])
    # one record per crossing, not one per mapped node
    dedup = []
    for c in crossings:
        if dedup and abs(dedup[-1]["s"] - c["s"]) < 150 and dedup[-1]["kv"] == c["kv"]:
            continue
        dedup.append(c)
    crossings = dedup

    # ---- WSDOT posted limits ----------------------------------------------
    limits = []
    if wsdot:
        for r in wsdot.get("speed_limits", []):
            limits.append({
                "mp0": round(r["BeginStateRouteMilepost"], 2),
                "mp1": round(r["EndStateRouteMilepost"], 2),
                "mph": r.get("SpeedLimit") or 0,
            })
        limits.sort(key=lambda r: r["mp0"])

    # ---- Douglas's places --------------------------------------------------
    mp_start = 57.2 if route == "sr542" else None

    def s_from_mp(mp):
        if mp_start is None:
            return None
        return (mp_start - mp) * MI

    places, devs, junctions = [], [], []
    if route == "sr542":
        for p in lk.get("places", []):
            # the file carries human section markers between the real entries
            if "mp" not in p or "id" not in p:
                continue
            s = s_from_mp(p["mp"])
            if s is None or s < 0 or s > tr["lengthM"]:
                continue
            places.append({
                "id": p["id"], "name": p["name"], "s": round(s, 1),
                "side": p["side"], "open": p["open"], "close": p["close"],
                "archetype": p["archetype"], "confidence": p.get("confidence", "guess"),
            })
        for d in lk.get("developments", []):
            s = s_from_mp(d["mp"])
            if s is None or s < 0 or s > tr["lengthM"]:
                continue
            devs.append({
                "id": d["id"], "name": d["name"], "s": round(s, 1),
                "side": d["side"], "open": d["open"], "close": d["close"],
                "confidence": d.get("confidence", "guess"),
            })
        for j in lk.get("junctions", []):
            s = s_from_mp(j["mp"])
            if s is None or s < 0 or s > tr["lengthM"]:
                continue
            junctions.append({
                "id": j["id"], "route": j["route"], "name": j["name"],
                "s": round(s, 1), "side": j["side"], "kind": j["kind"],
            })

    # ---- milepost paddles ---------------------------------------------------
    mileposts = []
    if mp_start is not None:
        m = int(mp_start)
        while m >= 0:
            s = s_from_mp(m)
            if 0 <= s <= tr["lengthM"]:
                mileposts.append({"s": round(s, 1), "mp": m})
            m -= 1

    out = {
        "id": stage,
        "route": route,
        "sources": {
            "crossroads": "OpenStreetMap contributors (ODbL)",
            "limits": "WSDOT public GIS, Legal Speed Limits",
            "places": "local knowledge (tools/geo/local_knowledge.json)",
        },
        "crossroads": crossroads,
        "crossings": crossings,
        "limits": limits,
        "places": places,
        "developments": devs,
        "junctions": junctions,
        "mileposts": mileposts,
    }
    os.makedirs(DATA, exist_ok=True)
    p = os.path.join(DATA, f"furniture_{stage}.json")
    with open(p, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))
    kb = os.path.getsize(p) / 1024
    kvs = sorted({c["kv"] for c in crossings if c["kv"]})
    print(f"[{stage}] {len(crossroads)} cross roads · {len(crossings)} line "
          f"crossings {kvs} kV · {len(limits)} posted-limit spans · "
          f"{len(places)} places · {len(devs)} developments · "
          f"{len(mileposts)} mileposts · {kb:.0f} KB")
    if crossroads:
        print("  first few: " + ", ".join(c["name"] for c in crossroads[:6]))


if __name__ == "__main__":
    for st in (sys.argv[1:] or ["baker_stjoe", "nooksack_sr9", "skagit_sr20"]):
        if st not in STAGES:
            print(f"unknown stage {st}")
            continue
        build(st)
