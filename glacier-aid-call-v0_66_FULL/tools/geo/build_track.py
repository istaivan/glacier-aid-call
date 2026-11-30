#!/usr/bin/env python3
"""build_track.py — turn real OSM + USGS 3DEP data into AID CALL race stages.

Pipeline
  1. route    Dijkstra over the OSM node graph, ski area -> hospital
  2. orient   from the mountain end to the hospital end (downhill = the run)
  3. project  WGS84 -> local ENU metres (equirectangular about the route mean)
  4. resample at a fixed spacing so the runtime can index by distance
  5. drape    USGS 3DEP elevation on the centreline AND on a corridor of
              cross-section offsets -> a real DEM ribbon of Mount Baker
  6. derive   heading, curvature (1/R), grade, superelevation, cross-slope
  7. emit     live/data/track_<stage>.json  (quantised ints, small enough to
              sit inside the itch zip without a loading screen)

Everything the renderer draws as ground comes out of step 5. No invented hills.

Usage:  python tools/geo/build_track.py [stage ...]
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CACHE = os.path.join(HERE, "cache")
OUT_DIR = os.path.join(ROOT, "live", "data")

sys.path.insert(0, HERE)
from usgs3dep import sample_points  # noqa: E402

STEP_M = 20.0           # centreline resample spacing
GAP_BRIDGE_M = 400.0    # max hop when welding disconnected OSM components
# Non-uniform corridor: dense near the road, sparse out to the valley walls.
# Cheap in requests, and it is exactly the falloff an OutRun camera can see.
OFFSETS = [-1200, -600, -320, -170, -90, -45, -18, 0,
           18, 45, 90, 170, 320, 600, 1200]

# stage id -> (osm route file, start lon/lat, end lon/lat, display name)
# start = the high/mountain end, end = the hospital. The ambulance runs down.
STAGES = {
    "baker_stjoe": (
        "sr542",
        (-121.6906, 48.8470),   # Artist Point / Mt Baker Ski Area
        (-122.4787, 48.7519),   # PeaceHealth St Joseph, Bellingham
        "Artist Point -> PeaceHealth St Joseph",
    ),
    "nooksack_sr9": (
        "sr9",
        (-122.2035, 48.8290),   # Deming, SR-542 x SR-9
        (-122.2380, 48.5060),   # Sedro-Woolley, SR-9 x SR-20
        "Deming -> Sedro-Woolley",
    ),
    "skagit_sr20": (
        "sr20",
        (-122.2380, 48.5060),   # Sedro-Woolley
        (-122.3350, 48.4760),   # United General / Burlington approach
        "Sedro-Woolley -> United General",
    ),
    "harborview_i5": (
        "i5",
        (-122.4790, 48.7690),   # I-5 at Bellingham (exit 255, the SR-542 tie)
        (-122.3245, 47.6050),   # I-5 at James St -- Harborview on the hill
        "Bellingham -> Harborview Medical Center",
    ),
}

R_EARTH = 6378137.0


# ---------------------------------------------------------------- geometry --
def enu_factory(lat0, lon0):
    kx = math.cos(math.radians(lat0)) * math.pi * R_EARTH / 180.0
    ky = math.pi * R_EARTH / 180.0

    def to_xy(lon, lat):
        return ((lon - lon0) * kx, (lat - lat0) * ky)

    def to_ll(x, y):
        return (lon0 + x / kx, lat0 + y / ky)
    return to_xy, to_ll


def hav(a, b):
    """Metres between (lon,lat) pairs."""
    (x1, y1), (x2, y2) = a, b
    dy = math.radians(y2 - y1)
    dx = math.radians(x2 - x1) * math.cos(math.radians((y1 + y2) * 0.5))
    return R_EARTH * math.hypot(dx, dy)


# ------------------------------------------------------------------- route --
def route_graph(ways, start_ll, end_ll):
    """Dijkstra across the OSM node graph.

    Coordinate-proximity stitching breaks wherever the state splits a
    carriageway or a bridge into its own way; node ids don't lie, so the graph
    is keyed on them. Ways are walked in both directions -- we want the
    physical corridor, not a legal turn sequence.

    Returns (polyline [(lon,lat)...], per-vertex way tags).
    """
    import heapq

    pos, adj = {}, {}
    for w in ways:
        nodes, geom = w.get("nodes") or [], w.get("geometry") or []
        if len(nodes) != len(geom) or len(nodes) < 2:
            continue
        tags = w.get("tags", {})
        for nid, p in zip(nodes, geom):
            pos[nid] = (p["lon"], p["lat"])
        for a, b in zip(nodes, nodes[1:]):
            if a == b:
                continue
            d = hav(pos[a], pos[b])
            adj.setdefault(a, []).append((b, d, tags))
            adj.setdefault(b, []).append((a, d, tags))
    if not adj:
        raise SystemExit("no usable ways")

    # Bridge component gaps. An extract is almost never one clean component --
    # a roundabout tagged with a different ref, a bridge the importer split,
    # a block where the highway wears a street name we didn't ask for. Joining
    # components across a short hop is truer to the road than failing.
    comps, seen_c = [], set()
    for n in pos:
        if n in seen_c:
            continue
        stack, c = [n], []
        seen_c.add(n)
        while stack:
            u = stack.pop()
            c.append(u)
            for v, _, _ in adj.get(u, ()):
                if v not in seen_c:
                    seen_c.add(v)
                    stack.append(v)
        comps.append(c)
    if len(comps) > 1:
        comps.sort(key=len, reverse=True)
        main, rest = set(comps[0]), comps[1:]
        joined = []
        # Fixed point, not one pass: a far component often reaches the trunk
        # only through a nearer one it has not absorbed yet.
        progress = True
        while progress and rest:
            progress = False
            for c in list(rest):
                best = None
                for a in c:
                    for b in main:
                        d = hav(pos[a], pos[b])
                        if best is None or d < best[0]:
                            best = (d, a, b)
                if best and best[0] <= GAP_BRIDGE_M:
                    d, a, b = best
                    adj[a].append((b, d, {}))
                    adj[b].append((a, d, {}))
                    main.update(c)
                    rest.remove(c)
                    joined.append(d)
                    progress = True
        gaps = ", ".join(f"{d:.0f} m" for d in joined) or "none"
        print(f"  {len(comps)} components; bridged {len(joined)} "
              f"({gaps}); {len(rest)} left aside")

    def nearest(ll):
        return min(pos, key=lambda n: hav(pos[n], ll))
    src, dst = nearest(start_ll), nearest(end_ll)
    print(f"  graph {len(pos)} nodes / {sum(len(v) for v in adj.values()) // 2} edges"
          f"; entry {hav(pos[src], start_ll):.0f} m from start, "
          f"exit {hav(pos[dst], end_ll):.0f} m from end")

    dist = {src: 0.0}
    prev = {}
    pq = [(0.0, src)]
    seen = set()
    while pq:
        d, u = heapq.heappop(pq)
        if u in seen:
            continue
        seen.add(u)
        if u == dst:
            break
        for v, w_, tags in adj.get(u, ()):
            nd = d + w_
            if nd < dist.get(v, 1e18):
                dist[v] = nd
                prev[v] = (u, tags)
                heapq.heappush(pq, (nd, v))
    if dst not in dist:
        raise SystemExit("route not connected -- widen the bbox or check the ref")

    chain_ids, cur = [dst], dst
    edge_tags = []
    while cur != src:
        cur, tags = prev[cur]
        chain_ids.append(cur)
        edge_tags.append(tags)
    chain_ids.reverse()
    edge_tags.reverse()
    edge_tags.append(edge_tags[-1] if edge_tags else {})
    return [pos[n] for n in chain_ids], edge_tags


# ---------------------------------------------------------------- resample --
def resample(chain, to_xy, step):
    """-> (points in local metres, source-vertex index per point, length)."""
    xy = [to_xy(lon, lat) for lon, lat in chain]
    cum = [0.0]
    for i in range(1, len(xy)):
        cum.append(cum[-1] + math.dist(xy[i - 1], xy[i]))
    total = cum[-1]
    n = max(2, int(total / step) + 1)
    out, src, j = [], [], 0
    for k in range(n):
        s = k * step
        while j < len(cum) - 2 and cum[j + 1] < s:
            j += 1
        span = cum[j + 1] - cum[j]
        t = 0.0 if span <= 1e-9 else (s - cum[j]) / span
        t = min(max(t, 0.0), 1.0)
        out.append((xy[j][0] + (xy[j + 1][0] - xy[j][0]) * t,
                    xy[j][1] + (xy[j + 1][1] - xy[j][1]) * t))
        src.append(j)
    return out, src, total


def parse_maxspeed(v):
    """OSM maxspeed string -> mph int, or 0 when untagged."""
    if not v:
        return 0
    v = str(v).lower().strip()
    num = "".join(ch for ch in v if ch.isdigit())
    if not num:
        return 0
    n = int(num)
    return n if "mph" in v else int(round(n * 0.621371))


def smooth(vals, passes=2, w=0.25):
    v = list(vals)
    for _ in range(passes):
        nv = v[:]
        for i in range(1, len(v) - 1):
            nv[i] = v[i] * (1 - 2 * w) + (v[i - 1] + v[i + 1]) * w
        v = nv
    return v


# -------------------------------------------------------------------- main --
def build(stage):
    route, start_ll, end_ll, title = STAGES[stage]
    src = os.path.join(CACHE, f"osm_{route}.json")
    with open(src, "r", encoding="utf-8") as f:
        ways = json.load(f)["ways"]
    print(f"[{stage}] {title}")
    print(f"  routing across {len(ways)} OSM ways ...")
    chain, edge_tags = route_graph(ways, start_ll, end_ll)
    lat0 = sum(p[1] for p in chain) / len(chain)
    lon0 = sum(p[0] for p in chain) / len(chain)
    to_xy, to_ll = enu_factory(lat0, lon0)
    pts, src_i, total = resample(chain, to_xy, STEP_M)
    n = len(pts)
    print(f"  centreline {total / 1000:.2f} km -> {n} samples @ {STEP_M:.0f} m")

    # per-sample OSM attributes (era system rewrites the posted number later)
    limit_now = [parse_maxspeed(edge_tags[min(j, len(edge_tags) - 1)]
                                .get("maxspeed")) for j in src_i]
    seg_name = [edge_tags[min(j, len(edge_tags) - 1)].get("name", "") for j in src_i]
    names = sorted({s for s in seg_name if s})
    print(f"  named ways: {', '.join(names[:6])}"
          f"{' ...' if len(names) > 6 else ''}")

    # heading + normal per sample
    hx, hy = [0.0] * n, [0.0] * n
    for i in range(n):
        a = pts[max(0, i - 1)]
        b = pts[min(n - 1, i + 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        m = math.hypot(dx, dy) or 1.0
        hx[i], hy[i] = dx / m, dy / m
    nx = [-v for v in hy]           # left normal
    ny = list(hx)

    # ---- USGS 3DEP: centreline + corridor ribbon ----------------------------
    query, meta = [], []
    for i, (x, y) in enumerate(pts):
        for oi, off in enumerate(OFFSETS):
            lon, lat = to_ll(x + nx[i] * off, y + ny[i] * off)
            query.append((lon, lat))
            meta.append((i, oi))
    print(f"  draping USGS 3DEP over {n}x{len(OFFSETS)} = {len(query)} points")
    zs = sample_points(query, stage)

    grid = [[None] * len(OFFSETS) for _ in range(n)]
    for (i, oi), z in zip(meta, zs):
        grid[i][oi] = z
    ci = OFFSETS.index(0)
    # fill gaps along each offset lane so the mesh never tears
    for oi in range(len(OFFSETS)):
        last = None
        for i in range(n):
            if grid[i][oi] is None:
                grid[i][oi] = last
            else:
                last = grid[i][oi]
        nxt = None
        for i in range(n - 1, -1, -1):
            if grid[i][oi] is None:
                grid[i][oi] = nxt
            else:
                nxt = grid[i][oi]
        if grid[0][oi] is None:
            for i in range(n):
                grid[i][oi] = grid[i][ci] if grid[i][ci] is not None else 0.0

    road_z = smooth([grid[i][ci] for i in range(n)], passes=3, w=0.28)
    lo, hi = min(road_z), max(road_z)
    print(f"  road profile {hi:.0f} m -> {lo:.0f} m  (drop {hi - lo:.0f} m)")

    # ---- curvature, grade, superelevation ----------------------------------
    curv = [0.0] * n
    for i in range(1, n - 1):
        # signed turn rate: cross product of successive headings / arc length
        cz = hx[i - 1] * hy[i + 1] - hy[i - 1] * hx[i + 1]
        dot = max(-1.0, min(1.0, hx[i - 1] * hx[i + 1] + hy[i - 1] * hy[i + 1]))
        ang = math.acos(dot) * (1.0 if cz >= 0 else -1.0)
        curv[i] = ang / (2.0 * STEP_M)
    curv = smooth(curv, passes=3, w=0.3)

    grade = [0.0] * n
    for i in range(n):
        a, b = max(0, i - 2), min(n - 1, i + 2)
        grade[i] = (road_z[b] - road_z[a]) / ((b - a) * STEP_M or 1.0)
    grade = smooth(grade, passes=2, w=0.25)

    # superelevation: AASHTO-ish e for the design speed, banked into the turn,
    # clamped to the 8% Washington uses on mountain two-lane.
    bank = []
    for i in range(n):
        k = curv[i]
        e = max(-0.08, min(0.08, k * 900.0))
        bank.append(e)
    bank = smooth(bank, passes=2, w=0.25)

    # ---- pack ---------------------------------------------------------------
    def q(vals, scale):
        return [int(round(v * scale)) for v in vals]

    corridor = []
    for oi in range(len(OFFSETS)):
        lane = [grid[i][oi] - road_z[i] for i in range(n)]
        corridor.append(q(smooth(lane, passes=1, w=0.2), 4))   # 0.25 m units

    lls = [to_ll(x, y) for x, y in pts]
    name_ids = {nm: i for i, nm in enumerate(names)}
    data = {
        "id": stage,
        "title": title,
        "source": {
            "centreline": "OpenStreetMap contributors (ODbL)",
            "elevation": "USGS 3DEP via The National Map (public domain)",
        },
        "origin": {"lat": lat0, "lon": lon0},
        "stepM": STEP_M,
        "count": n,
        "lengthM": round(total, 1),
        "offsets": OFFSETS,
        "roadZ": q(road_z, 4),          # metres * 4
        "curv": q(curv, 100000),        # 1/m * 1e5
        "grade": q(grade, 10000),       # rise/run * 1e4
        "bank": q(bank, 10000),         # e * 1e4
        "corridor": corridor,           # rel height * 4, per offset lane
        "lat": q([p[1] for p in lls], 100000),
        "lon": q([p[0] for p in lls], 100000),
        "limitNow": limit_now,          # OSM maxspeed, mph (0 = untagged)
        "wayNames": names,
        "wayName": [name_ids.get(s, -1) for s in seg_name],
    }
    os.makedirs(OUT_DIR, exist_ok=True)
    out = os.path.join(OUT_DIR, f"track_{stage}.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(data, f, separators=(",", ":"))
    kb = os.path.getsize(out) / 1024
    tight = max(abs(c) for c in curv)
    print(f"  tightest radius {1.0 / tight:.0f} m · max grade "
          f"{max(abs(g) for g in grade) * 100:.1f}%")
    print(f"  -> live/data/track_{stage}.json  ({kb:.0f} KB)\n")
    return data


if __name__ == "__main__":
    for st in (sys.argv[1:] or list(STAGES)):
        if st not in STAGES:
            print(f"unknown stage {st}; known: {', '.join(STAGES)}")
            continue
        build(st)
