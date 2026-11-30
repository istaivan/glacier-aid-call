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
import os
import re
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
    # A stage may name several extracts now (baker_stjoe is sr542 + bham, so
    # the city streets of the final approach are included). Take the FIRST as
    # the primary for WSDOT milepost purposes, and union the feature files.
    route_spec = STAGES[stage][0]
    routes = route_spec if isinstance(route_spec, list) else [route_spec]
    route = routes[0]

    feat = None
    for r in routes:
        part = load(os.path.join(CACHE, f"osm_feat_{r}.json"))
        if not part:
            # A plain route extract works as a feature source too -- its ways
            # ARE named streets. This is how the Bellingham city network gets
            # its cross-street blades: `bham` was fetched as a route file, and
            # without this the whole final approach had no street signs at all.
            raw = load(os.path.join(CACHE, f"osm_{r}.json"))
            if raw and raw.get("ways"):
                part = {"elements": raw["ways"]}
        if not part:
            continue
        if feat is None:
            feat = part
        else:
            feat["elements"] = feat.get("elements", []) + part.get("elements", [])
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
        return (i * step + along, lateral, i)

    # EVERY WAY THAT IS THIS ROUTE, by id. Used to keep the highway from being
    # signed as its own cross street -- see the note below.
    #
    # PLACE / STREET-NETWORK EXTRACTS are different: osm_pointroberts, osm_bham,
    # county connectors, etc. are the FABRIC itself (every named street in a
    # bbox). Marking every way id as "the route" made Point Roberts emit
    # 0 crossroads — Tyee, Dogwood, 56 Street all excluded as self. Only
    # numbered highway extracts contribute self-ids.
    PLACE_EXTRACTS = {
        "pointroberts", "bham", "axton", "silverlake", "southpass",
        "smith", "noon", "kelly", "kline", "vanwyck", "dewey",
        "hannegan", "churchmtn",
    }
    route_way_ids = set()
    for r in routes:
        if r in PLACE_EXTRACTS:
            continue
        part = load(os.path.join(CACHE, f"osm_{r}.json"))
        if not part:
            continue
        for w in (part.get("ways") or []):
            if w.get("id") is not None:
                route_way_ids.add(w["id"])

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
            # ---- A ROAD IS NOT A CROSSROAD OF ITSELF ---------------------
            #
            # This excluded the route by matching its NUMBER against the way's
            # ref -- which works only for roads whose ways are ref-tagged. The
            # instant SR-547 was built the flaw showed: almost all of Kendall
            # Road is unref'd (that was the whole reason the route would not
            # fetch), so every segment of the highway sailed through this test
            # and was signed as a cross street. The road became a crossroad of
            # itself, ten times over.
            #
            # It is the same fault Douglas named in the fetch table: identity
            # tested by pattern-matching a string that not every member has.
            # The fix is the same shape -- test IDENTITY. We already know
            # exactly which OSM ways are this route, because we fetched them by
            # id; a way that IS the route is excluded because it is the route,
            # not because its name happens to look like one.
            if el.get("id") in route_way_ids:
                continue
            # belt and braces for extracts that predate id capture
            if t.get("ref") and route[2:] in str(t.get("ref", "")):
                continue
            # Name-extract county stages: the extract IS the road, so ways
            # named Smith/Noon/… are not cross streets of themselves.
            OWN_ROAD_NAME = {
                "smith_rd": ("SMITH",),
                "noon_rd": ("NOON",),
                "kelly_rd": ("KELLY",),
                "kline_rd": ("KLINE",),
                "vanwyck_rd": ("VAN WYCK", "VANWYCK"),
                "dewey_rd": ("DEWEY",),
                "hemmi_rd": ("HEMMI",),
                "hannegan_rd": ("HANNEGAN", "FOREST ROAD 32", "RUTH CREEK"),
                "church_mtn_rd": ("CHURCH MOUNTAIN",),
            }
            if stage in OWN_ROAD_NAME:
                nm_u = (t.get("name") or "").upper()
                if any(tok in nm_u for tok in OWN_ROAD_NAME[stage]):
                    continue
            # A PRIVATE DRIVE DOES NOT GET A PUBLIC STREET BLADE.
            #
            # Douglas, from play: "we did see WELCOME RD higher on the mountain
            # wrongly than Glacier when it should be way closer to town like MP
            # 17 almost to deming."
            #
            # He is right, and the cause is upstream of us. OSM way 5259734
            # sits just east of Glacier carrying name="Welcome Road",
            # access="private" and tiger:county="Whatcom, WA" -- a TIGER bulk
            # import, which is the single least reliable name source in OSM and
            # is well known for attaching a nearby community's road name to the
            # wrong driveway. The REAL Welcome Road is down at Welcome near
            # Deming, seventeen miles away, and is not in our pull at all.
            #
            # We cannot fix OSM from here, but we should never have signed this
            # one in the first place: a gated private drive does not carry a
            # green street blade in the real world. Filtering on access is
            # correct on its own terms and it removes this specific wrong sign
            # as a side effect. See ROADMAP for the re-fetch that gets the real
            # Welcome Road placed.
            if t.get("access") in ("private", "no", "customers"):
                continue
            g = el.get("geometry") or []
            # A TWENTY-METRE STUB IS NOT A STREET.
            #
            # The other half of the Welcome Road problem: OSM way 993818396 is
            # a TWO-POINT fragment about 20 m long carrying the same wrong
            # TIGER name as the private drive above, and it has no access tag
            # to catch it. Ways like this are connector fragments, turning
            # bays and driveway aprons that a mapper split off; they are not
            # roads a driver would ever see signed.
            #
            # SIXTY METRES WAS TOO BLUNT. It killed Markel Road at Hilltop,
            # which Douglas then had to report missing: OSM splits it into a
            # 51 m stub that physically meets SR-542 and a 186 m continuation
            # set back from it, and the filter ate the half that touches. A
            # short way that MEETS the highway is an intersection no matter how
            # short it is -- shortness only condemns a way that is also a
            # duplicate name sitting off to one side, which is what the Welcome
            # Road fragment was. Forty metres keeps Markel and still drops that.
            if len(g) >= 2:
                wlen = 0.0
                for a2, b2 in zip(g, g[1:]):
                    ax, ay = to_xy(a2["lon"], a2["lat"])
                    bx2, by2 = to_xy(b2["lon"], b2["lat"])
                    wlen += math.hypot(bx2 - ax, by2 - ay)
                if wlen < 40.0:
                    continue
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
            # ---- WHICH WAY DOES IT ACTUALLY LEAVE? ------------------------
            #
            # Douglas: the side roads' "camber and direction as they leave the
            # main road should align with their real-world behavior, without
            # omission."
            #
            # The bearing is in the OSM geometry and we were throwing it away.
            # Take the way's own direction near the junction, compare it with
            # our centreline heading there, and store the SIGNED RELATIVE ANGLE.
            # A road that leaves at sixty degrees must not be drawn leaving at
            # ninety, and until now every one of them was drawn square.
            brg = 0.0
            try:
                bi = best[2]
                # the node nearest the junction, and one a little way along the
                # side road from it -- that pair is the departure direction
                jx, jy = to_xy(
                    min(g, key=lambda q: (to_xy(q["lon"], q["lat"])[0] - pts[bi][0]) ** 2
                        + (to_xy(q["lon"], q["lat"])[1] - pts[bi][1]) ** 2)["lon"],
                    min(g, key=lambda q: (to_xy(q["lon"], q["lat"])[0] - pts[bi][0]) ** 2
                        + (to_xy(q["lon"], q["lat"])[1] - pts[bi][1]) ** 2)["lat"])
                far = None
                for q in g:
                    qx, qy = to_xy(q["lon"], q["lat"])
                    d2 = math.hypot(qx - jx, qy - jy)
                    if 25.0 < d2 < 160.0:
                        far = (qx, qy)
                        break
                if far:
                    ax, ay = far[0] - jx, far[1] - jy
                    am = math.hypot(ax, ay) or 1.0
                    ax, ay = ax / am, ay / am
                    # angle of the side road relative to our heading, signed so
                    # positive is toward the left normal
                    along_c = hx[bi] * ax + hy[bi] * ay
                    lat_c = -hy[bi] * ax + hx[bi] * ay
                    brg = math.atan2(lat_c, along_c)
                    # A THROUGH ROAD LEAVES IN BOTH DIRECTIONS, and which node
                    # the way happens to list first is arbitrary -- so half of
                    # these came out pointing across the highway at the side
                    # they are not on. Take the branch that agrees with `side`.
                    side_sign = 1.0 if best[1] > 0 else -1.0
                    if (lat_c > 0) != (side_sign > 0):
                        brg = brg + math.pi if brg < 0 else brg - math.pi
                    brg = round(brg, 3)
            except Exception:
                brg = 0.0

            crossroads.append({
                "s": round(best[0], 1),
                "side": 1 if best[1] > 0 else -1,
                "name": name,
                "kind": t.get("highway"),
                "brg": brg,
            })
    crossroads.sort(key=lambda c: c["s"])

    # ---- FOREST SERVICE ROADS ---------------------------------------------
    #
    # Douglas: "add to the eventual roadmap the inclusion of Forest Service
    # roads, both US and Canadian, these minor roads need to come up to the road
    # with T or cross intersections appropriately. they may not have true signs
    # marking their name but they Exist."
    #
    # They exist and they were being thrown away. The crossroad filter drops
    # highway=track, which is correct for a farm two-track and wrong for a
    # numbered Forest Service road -- and above Glacier the FS network IS the
    # side-road network. Eighteen of them in the SR-542 pull alone.
    #
    # THEY ARE NOT CROSS ROADS AND MUST NOT BE SIGNED AS ONE. An FS road gets
    # no green street blade; it gets a small brown-and-white route marker with
    # its number, or nothing at all. It is gravel, it is narrow, and it usually
    # has a gate or a cattle guard at the highway. So it is its own list.
    #
    # The test for one is a NUMBER: NF or FR in the ref, or "Forest Road" plus
    # digits in the name. "Forest Street" in Glacier village and "Forest Ridge"
    # are not Forest Service roads and are correctly left in the crossroads.
    fsroads = []
    if feat:
        for el in feat["elements"]:
            t = el.get("tags", {})
            hw = t.get("highway")
            if hw not in ("track", "unclassified", "service"):
                continue
            ref = str(t.get("ref", "") or "")
            nm = str(t.get("name", "") or "")
            num = ""
            m = re.search(r"(?:NF|FR|FS)[- ]?(\d+)", ref.upper())
            if m:
                num = m.group(1)
            else:
                m2 = re.search(r"FOREST (?:SERVICE )?ROAD\s*(\d+)", nm.upper())
                if m2:
                    num = m2.group(1)
            if not num:
                continue
            g = el.get("geometry") or []
            if len(g) < 2:
                continue
            best = None
            for pt in g:
                r = project(*to_xy(pt["lon"], pt["lat"]), CROSS_TOL)
                if r and (best is None or abs(r[1]) < abs(best[1])):
                    best = r
            if best is None:
                continue
            key = "FS" + num
            if key in seen and abs(seen[key][0] - best[0]) < 400:
                continue
            seen[key] = best
            # the departure bearing, same measurement the cross roads get
            brg = 0.0
            try:
                bi = best[2]
                near = min(g, key=lambda q: (to_xy(q["lon"], q["lat"])[0] - pts[bi][0]) ** 2
                           + (to_xy(q["lon"], q["lat"])[1] - pts[bi][1]) ** 2)
                jx, jy = to_xy(near["lon"], near["lat"])
                far = None
                for q in g:
                    qx, qy = to_xy(q["lon"], q["lat"])
                    if 25.0 < math.hypot(qx - jx, qy - jy) < 160.0:
                        far = (qx, qy)
                        break
                if far:
                    ax, ay = far[0] - jx, far[1] - jy
                    am = math.hypot(ax, ay) or 1.0
                    ax, ay = ax / am, ay / am
                    lat_c = -hy[bi] * ax + hx[bi] * ay
                    brg = math.atan2(lat_c, hx[bi] * ax + hy[bi] * ay)
                    side_sign = 1.0 if best[1] > 0 else -1.0
                    if (lat_c > 0) != (side_sign > 0):
                        brg = brg + math.pi if brg < 0 else brg - math.pi
                    brg = round(brg, 3)
            except Exception:
                brg = 0.0
            fsroads.append({
                "s": round(best[0], 1),
                "side": 1 if best[1] > 0 else -1,
                "num": num,
                "brg": brg,
                # a gate on a spur, a cattle guard on a mainline -- both real
                "gate": 1 if hw == "track" else 0,
            })
    fsroads.sort(key=lambda c: c["s"])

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
    # Stage MP scales (must match live/js/track.js MP_SCALE). dir -1:
    # station metres = (mp_start - mp) * MI.
    MP_STARTS = {
        "sr542": 56.79,
        "sr20": 65.07,   # WSDOT SRMP fit — Sedro→Ault Field (v6.23)
        "sr9": 79.4,
    }
    mp_start = MP_STARTS.get(route)

    def s_from_mp(mp):
        if mp_start is None:
            return None
        return (mp_start - mp) * MI

    # ---- FREEWAY EXITS -----------------------------------------------------
    # Douglas: "get all the freeway exit signage and their chatter about which
    # exits signify what, for the whole I-5 corridor we're using, and the same
    # for the Canada to VGH run."
    #
    # tools/geo/exits.json carries the sequence with real numbers and legends.
    # Washington interstate EXIT NUMBERS ARE MILEPOSTS, so a station is derived
    # from the stage's own scale rather than typed -- an exit can never drift
    # out of step with the road. British Columbia numbers in kilometres from
    # the start of the highway, and for BC-99 that origin is the border.
    exits = []
    EXITS_FILE = os.path.join(HERE, "exits.json")
    if os.path.isfile(EXITS_FILE):
        with open(EXITS_FILE, "r", encoding="utf-8") as f:
            ex_all = json.load(f)
        ex = ex_all.get(stage)
        if ex:
            unit_m = 1000.0 if ex.get("unit") == "km" else MI
            nums = [e[0] for e in ex["exits"]]
            origin = max(nums) if ex.get("descending") else min(nums)
            for e in ex["exits"]:
                num, legend = e[0], e[1]
                note = e[2] if len(e) > 2 else ""
                off = (origin - num) if ex.get("descending") else (num - origin)
                s_m = off * unit_m
                if s_m < 0 or s_m > tr["lengthM"]:
                    continue
                exits.append({
                    "s": round(s_m, 1), "num": num,
                    "legend": legend, "note": note,
                })
            print(f"  {len(exits)} freeway exits placed "
                  f"({ex['exits'][0][0]} to {ex['exits'][-1][0]})")

    places, devs, junctions = [], [], []

    # ---- per-STAGE places ---------------------------------------------------
    # Everything below was gated behind `route == "sr542"`, which is why SR-9,
    # SR-20, I-5 and the Canadian routes all built 0 places while carrying
    # hundreds of cross-road blades: the landmarks had nowhere to live.
    #
    # stage_places keys landmarks to the STAGE and positions them as a FRACTION
    # along the built centreline, because these corridors have no WSDOT
    # milepost scale of their own and inventing one would be the milepost
    # mistake all over again.
    for sp in (lk.get("stage_places", {}).get(stage) or []):
        if "id" not in sp:
            continue
        # Prefer official milepost when present (SR-20 WSDOT SRMP fit, etc.)
        if "mp" in sp and mp_start is not None:
            s = s_from_mp(float(sp["mp"]))
            if s is None or s < -200 or s > tr["lengthM"] + 200:
                continue
            s = max(0.0, min(tr["lengthM"], s))
        elif "f" in sp:
            s = max(0.0, min(1.0, float(sp["f"]))) * tr["lengthM"]
        else:
            continue
        row = {
            "id": sp["id"], "name": sp["name"], "s": round(s, 1),
            "side": sp["side"], "open": sp["open"], "close": sp["close"],
            "archetype": sp["archetype"],
            "confidence": sp.get("confidence", "guess"),
        }
        # Optional surveyed lateral (metres from centreline). When set, the
        # furniture placer uses it instead of side * setback — needed for
        # pads that sit almost on the SR shoulder (e.g. Sedro Burger King).
        if "lat" in sp and sp["lat"] is not None:
            try:
                row["lat"] = float(sp["lat"])
            except (TypeError, ValueError):
                pass
        places.append(row)

    if route == "sr542":
        # places + sunset_drive (Barkley strip / I-5 / St Joe). sunset_drive
        # was a parallel list for years and never emitted — the classic car
        # wash, home centre and drive-thrus never appeared. Merge both.
        for p in list(lk.get("places", [])) + list(lk.get("sunset_drive", [])):
            # the file carries human section markers between the real entries
            if not isinstance(p, dict) or "mp" not in p or "id" not in p:
                continue
            if "archetype" not in p:
                continue
            s = s_from_mp(p["mp"])
            if s is None or s < 0 or s > tr["lengthM"]:
                continue
            places.append({
                "id": p["id"], "name": p.get("name", ""), "s": round(s, 1),
                "side": p.get("side", 0), "open": p["open"], "close": p["close"],
                "archetype": p["archetype"],
                "confidence": p.get("confidence", "guess"),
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
    #
    # A MILEPOST MAY NOT SHARE A POST HOLE WITH A JUNCTION SIGN.
    #
    # A mile is a round number and a level crossing is wherever the railway
    # happens to be, so sooner or later one lands on the other: on SR-9 the
    # BNSF crossing at s=21562 and the MP 66 paddle came out 3.1 m apart, which
    # is two signs occupying the same piece of verge. harness_signs asks for
    # 22 m and it is right to -- that is the real spacing on a two-lane
    # shoulder, and anything closer reads as a mistake even at speed.
    #
    # This was latent rather than new. The shipped furniture file predated a
    # change to junction placement, so nothing surfaced it until the file was
    # regenerated for another reason. That is worth writing down: a cached
    # BUILD PRODUCT can hide a defect in the builder indefinitely, and the
    # defect appears to be caused by whatever finally forced the rebuild.
    #
    # The paddle moves, never the junction: a level crossing is a real fixed
    # thing at a surveyed place, and a milepost is already an approximation of
    # where the state put a small green number. It is nudged BACK along the
    # road (against travel) so the marker is still read before the feature it
    # was crowding.
    # Everything that plants a JUNCTION-class sign, which is what a milepost
    # must not stand on top of. Two sources, and the second is the one that
    # actually bit: furniture.js emits a crossbuck at every `rail_crossing`
    # place and classes it 'junction', so a level crossing occupies junction
    # space without ever appearing in the junctions list.
    MP_CLEAR_M = 24.0
    junction_s = [j["s"] for j in junctions if j.get("s") is not None]
    junction_s += [p["s"] for p in places
                   if p.get("archetype") == "rail_crossing"
                   and p.get("s") is not None]

    def _clear_of_junctions(s):
        for _ in range(6):
            hit = None
            for js in junction_s:
                if abs(s - js) < MP_CLEAR_M:
                    hit = js
                    break
            if hit is None:
                return s
            s = hit - MP_CLEAR_M if s <= hit else hit + MP_CLEAR_M
        return s

    mileposts = []
    if mp_start is not None:
        m = int(mp_start)
        while m >= 0:
            s = s_from_mp(m)
            if 0 <= s <= tr["lengthM"]:
                s2 = _clear_of_junctions(s)
                if 0 <= s2 <= tr["lengthM"]:
                    mileposts.append({"s": round(s2, 1), "mp": m})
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
        "fsroads": fsroads,
        "crossings": crossings,
        "limits": limits,
        "exits": exits,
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
