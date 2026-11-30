#!/usr/bin/env python3
"""fetch_osm_routes.py — pull the REAL highway centrelines from OpenStreetMap.

AID CALL (Micro Jam 062 · SPEED) drives actual Washington State highways, not
invented curves. This script asks Overpass for the tagged ways and writes raw
geometry to tools/geo/cache/osm_<route>.json.

Routes (design doc):
  SR-542  Mount Baker Highway ...... Artist Point -> Glacier -> Deming -> Bellingham
  SR-9    Nooksack valley .......... Deming -> Sedro-Woolley
  SR-20   North Cascades ........... Sedro-Woolley -> Burlington
  I-5     the corridor ............. Bellingham -> Seattle (Harborview run)

Data (c) OpenStreetMap contributors, ODbL. Attribution ships in docs/ and on
the credits page per SPLASH_AND_CREDITS_PLAYBOOK (short, dry, once).

Usage:  python tools/geo/fetch_osm_routes.py [route ...]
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
ENDPOINTS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
)

# A route's ref is not always its own: WSDOT concurrencies tag ways
# "WA 542;WA 9", and inside Bellingham the highway wears street names. Anchored
# regexes silently drop both, which shows up much later as a disconnected
# graph -- so match the ref as a substring and union in the road's names.
#
# ---------------------------------------------------------------------------
# A ROUTE IS THE UNION OF ITS IDENTIFIERS. THERE IS NO SUCH THING AS A
# "NUMBERED ROUTE" AND A "NAMED ROUTE" HERE.
#
# Douglas: "why is there still-around any such distinction as number and
# no-number (prefixed with SR) routes ... you shouldn't be caught on that you
# should instead fold their resources into a unified system rather than be
# caught on semantics where it would hold up major functions of the app."
#
# He is right, and it had already cost real functionality. The table used to be
# a fixed tuple `(ref_regex, name_regex, bbox)`, so a road with no state route
# number still had to supply a ref -- and the only way to do that was to invent
# an unmatchable sentinel, "NO-SUCH-REF". That sentinel then flowed into the
# relation clause, produced a regex Overpass rejected outright, and returned
# HTTP 400 three times across two endpoints with no cache file and no
# explanation. A SEMANTIC DISTINCTION THAT SHOULD NOT HAVE EXISTED took down
# the fetch for two county roads.
#
# So identity is now ADDITIVE, which is also the project's house style: a route
# declares whatever identifiers it HAS, and the query unions exactly those.
#
#     ref   the way-level ref regex        "WA 542"
#     name  a name regex                   "South Pass Rd|South Pass Road"
#     rel   a pinned OSM route relation id  3254748
#     bbox  (south, west, north, east)     -- the one required key
#
# Nothing is mandatory except the bbox. A road with all three uses all three; a
# road with only a name uses only that. No sentinels, no placeholder values, no
# "if this is the numbered kind" branch anywhere downstream. Adding a new kind
# of identifier later means adding one clause, not a new code path.
#
# Legacy 3- and 4-tuples are still accepted and normalised, so nothing that
# already worked had to be rewritten to get this.
# ---------------------------------------------------------------------------
ROUTES = {
    "sr542": ("WA 542", "Mount Baker Highway|Sunset Dr", (48.60, -122.60, 48.95, -121.60)),
    # North edge was 48.95 — stopped short of Sumas / the border (~49.00),
    # which forced everson_north / sumas_north to borrow the Deming→Sedro
    # SR-9 track. Expand to the border so the north leg can be surveyed.
    "sr9":   ("WA 9",   None,                            (48.35, -122.40, 49.02, -122.00)),
    # West edge was -122.45 — stopped short of Deception Pass (-122.645) and
    # NAS Whidbey / Oak Harbor (~-122.66). South edge was 48.35 — stopped short
    # of Ault Field Rd (~48.34). Expand so the stage can run Sedro-Woolley west
    # over the twin steel arches to the naval air station (Douglas 2026-08).
    "sr20":  ("WA 20",  None,                            (48.28, -122.72, 48.62, -121.60)),
    # Chuckanut Drive — Bow/Edison north into Bellingham (Douglas 2026-08).
    # Scenic coastal alternative to I-5; ends at Lakeway corridor for forks
    # to Exit 253 (Moore/King) or east to Woburn → SR-542 → St Joe.
    "sr11":  ("WA 11",  "Chuckanut Drive|Chuckanut Dr",  (48.52, -122.55, 48.78, -122.35)),
    # The bbox must contain the CROSSING, not just the route number. First
    # attempt stopped at lat 48.85, south of a border at 49.002. Second
    # attempt fixed the north edge and still failed, because I-5 swings WEST
    # toward Blaine and the Peace Arch sits at lon -122.756 — outside a west
    # edge of -122.60. Two different edges, same mistake. Check the endpoint
    # coordinates against the box before trusting a route.
    "i5":    ("I 5",    None,                            (47.55, -122.90, 49.02, -122.15)),

    # --- the border approaches -------------------------------------------
    # Douglas's question: does reaching Sumas mean SR-547 to SR-544 (Pole
    # Road)? Fetch both and let the router answer it with the real network
    # rather than guessing from a map in the head.
    # SR-547 RESISTED EVERY GENERIC QUERY, so it is pinned by relation id.
    #
    # Douglas: "if you need to shift it by some redefinition of stuff so SR-547
    # is more amenable, do so."
    #
    # The ref query returns SEVEN ways -- 7.8 km of a 17.36 km road -- because
    # only the ends carry ref=WA 547 on the way itself. Adding the route
    # relation fixed SR-539 (7 -> 138 ways), SR-546 (7 -> 50) and SR-544
    # (7 -> 18), but not this one, because a RELATION'S REF IS NOT THE WAY'S
    # REF: the ways say "WA 547" and the relation says bare "547" with
    # network="US:WA".
    #
    # A hand-run query against relation 3254748 returns 23 ways and 17.26 km
    # against a real 17.36 km -- so the data is there and complete, and the
    # only thing standing between us and it is pattern-matching. Naming the
    # relation outright removes the guesswork entirely. It is the least clever
    # and most reliable thing available, and for the ONE route that has cost
    # this project a borrowed stage, an unmissable literal is the right answer.
    "sr547": ("WA 547", None,   (48.85, -122.45, 49.02, -122.05), 3254748),
    "sr544": ("WA 544", None,   (48.85, -122.45, 49.01, -122.05)),
    "sr546": ("WA 546", None,   (48.90, -122.60, 49.01, -122.20)),
    # Guide Meridian — the way a Bellingham unit actually gets north
    "sr539": ("WA 539", "Guide Meridian",                (48.72, -122.55, 49.01, -122.35)),

    # --- the connectors Douglas named -------------------------------------
    # South Pass Road runs WEST off SR-547 and links into the SR-544 / SR-546
    # net, which is how a unit gets across the north county without going back
    # down to the valley. Silver Lake Road runs north off SR-542 at Maple
    # Falls. Both are county roads with no state ref, so they are fetched by
    # NAME -- which is exactly the case the name clause exists for.
    # NO REF AT ALL, and no sentinel needed to say so -- they simply do not
    # declare one. That is the whole point of the additive form above.
    "southpass":  {"name": "South Pass Rd|South Pass Road",
                   "bbox": (48.88, -122.35, 49.00, -122.05)},
    # THE LAST STAND-IN. Axton Road runs west off the Guide into Ferndale and
    # the I-5 exit; it is a county road with no state ref, so it is found by
    # name -- the additive form again.
    "axton": {"name": "Axton Rd|Axton Road",
              "bbox": (48.82, -122.62, 48.92, -122.42)},
    "silverlake": {"name": "Silver Lake Rd|Silver Lake Road",
                   "bbox": (48.90, -122.20, 49.02, -122.00)},

    # --- Bellingham-east county net (short detours off SR-542) -------------
    # Douglas: Smith 542→I-5, Noon Smith→542, Kelly / Kline / Van Wyck / Dewey
    # as forkable spurs for short mission detours — not VIP corridors.
    "smith": {
        "name": "East Smith Road|West Smith Road|Smith Road|Smith Rd",
        "bbox": (48.825, -122.56, 48.845, -122.27),
    },
    "noon": {
        "name": "Noon Road|Noon Rd",
        "bbox": (48.80, -122.42, 48.88, -122.38),
    },
    "kelly": {
        "name": "East Kelly Road|Kelly Road|Kelly Rd",
        "bbox": (48.81, -122.50, 48.83, -122.30),
    },
    "kline": {
        "name": "Kline Road|Kline Rd",
        "bbox": (48.81, -122.50, 48.83, -122.43),
    },
    "vanwyck": {
        "name": "Van Wyck Road|Van Wyck Rd",
        "bbox": (48.80, -122.50, 48.82, -122.39),
    },
    "dewey": {
        "name": "Dewey Road|Dewey Rd",
        "bbox": (48.78, -122.44, 48.81, -122.41),
    },
    # East Hemmi Road — dead-straight E–W county tertiary north of Smith Rd
    # (lat ~48.862). East tip near Goshen / Cedarville / 542 fringe (Douglas:
    # weird 5-way near the Smith–542 junction complex, back way into
    # Cedarville); west to Guide Meridian then West Hemmi continues.
    "hemmi": {
        "name": "East Hemmi Road|West Hemmi Road|Hemmi Road|E Hemmi Road|"
                "W Hemmi Road|East Hemmi Rd|West Hemmi Rd",
        "bbox": (48.855, -122.53, 48.870, -122.34),
    },
    # Hannegan Pass Road / Forest Road 32 — leaves SR-542 ~MP 46.5, climbs
    # toward Hannegan Campground / trailhead (Canadian border approach).
    "hannegan": {
        "name": "Forest Road 32|Hannegan Pass Road|Ruth Creek Road|"
                "Hannegan Road",
        "bbox": (48.89, -121.72, 48.93, -121.55),
    },
    # --- THE BELLINGHAM-NORTH GRID (Douglas, 2026-09-18) --------------------
    # "ordinary Hannegan" -- the farm-country Hannegan Road north from the
    # Woburn / SR-542 junction, down through the dip (2nd Time Computers,
    # Cowden Gravel), back up the hill to Bakerview, then north past Van
    # Wyck, Kline, Smith, Hemmi, Kelly and Pole Road to Lynden. Not Hannegan
    # Pass Road (that is "hannegan" above).
    "hannegan_farm": {
        "name": "Hannegan Road|Hannegan Rd",
        "bbox": (48.765, -122.465, 48.955, -122.425),
    },
    # Bakerview Road west from Hannegan past James Street to the Guide.
    "bakerview": {
        "name": "East Bakerview Road|West Bakerview Road|Bakerview Road|"
                "E Bakerview Road|W Bakerview Road|E Bakerview Rd|W Bakerview Rd",
        "bbox": (48.780, -122.530, 48.800, -122.425),
    },
    # The Irongate industrial complex between Bakerview and Hannegan.
    "irongate": {
        "name": "Iron Gate Road|Irongate Road|Irongate Rd",
        "bbox": (48.780, -122.465, 48.815, -122.425),
    },
    # the complex's own streets: Division (Hannegan west to Iron Gate),
    # Midway Lane (Iron Gate east to Hannegan), Bakerview Spur (Division
    # north to Iron Gate). Iron Gate Road itself is "irongate" above.
    "division": {
        "name": "Division Street|Division St",
        "bbox": (48.780, -122.460, 48.785, -122.440),
    },
    "midway": {
        "name": "Midway Lane|Midway Ln",
        "bbox": (48.784, -122.460, 48.788, -122.442),
    },
    "bakerview_spur": {
        "name": "Bakerview Spur",
        "bbox": (48.780, -122.450, 48.795, -122.446),
    },
    # Wells Creek Road, the falls end only (Douglas, 2026-09-18): from SR-542
    # at MP 40.67 down the switchbacks to the informal parking on the west
    # side of Nooksack Falls, where the penstock runs behind the wire fence.
    "wellscreek": {
        "name": "Wells Creek Road|Wells Creek Rd",
        "bbox": (48.9040, -121.8120, 48.9090, -121.8030),
    },
    # Church Mountain Road NF 3040 — short high spur off 542 ~MP 38.8
    "churchmtn": {
        "name": "Church Mountain Road|Church Mountain Rd",
        "bbox": (48.90, -121.86, 48.92, -121.82),
    },

    # --- British Columbia -------------------------------------------------
    # BC 99 runs from the Peace Arch crossing north through Surrey and Delta,
    # over the Oak Street Bridge, and becomes OAK STREET into Vancouver —
    # which is exactly the approach Douglas described, and it is the approach
    # because Vancouver General Hospital sits at Oak and 12th. His instinct
    # was right and it is a real piece of geography.
    "bc99":  ("BC 99",  "Oak St",                        (48.99, -123.25, 49.30, -122.70)),
    "bc11":  ("BC 11",  None,                            (48.99, -122.45, 49.10, -122.20)),
    "bc1":   ("BC 1",   "Trans-Canada",                  (49.00, -123.30, 49.35, -122.20)),

    # Four crossings, one finale. Douglas's synthesis, and it is the right
    # shape: whichever way you leave Whatcom County — Peace Arch, Pacific
    # Highway, Lynden-Aldergrove, or Sumas — every route turns west and ends
    # up going up Oak Street to Vancouver General. Branching approaches,
    # converging run-in, which is exactly how OutRun's stage tree worked.
    "sr543": ("WA 543", None,                            (48.95, -122.80, 49.01, -122.70)),
    "bc15":  ("BC 15",  "176 St",                        (48.99, -122.85, 49.20, -122.70)),
    # BC-17 (Tsawwassen Highway) — Point Roberts exclave run joins here after
    # the border and runs to the Richmond / BC-99 interchange.
    "bc17":  ("BC 17",  "Tsawwassen|Highway 17",         (48.99, -123.20, 49.20, -122.70)),
    # Point Roberts US street net — Tyee Drive / APA Rd / Gulf Rd. No state
    # ref; name-union only. Box is the exclave peninsula.
    "pointroberts": {
        "name": "Tyee Drive|APA Road|Gulf Road|Edwards Drive|Benson Road|"
                "Boundary Bay Road|Meadow Lane|Windsor Drive",
        "bbox": (48.96, -123.10, 49.01, -122.98),
    },
    # The Aldergrove crossing is at 264 St, lon ~-122.47. A probe of what is
    # actually tagged there found only `BC 1A` (Fraser Highway) and unref'd
    # numbered streets — so match the name too, and put the box over the
    # right longitude this time.
    "bc13":  ("BC 13",  "264 St|Fraser Hwy|Fraser Highway",
              (48.99, -122.58, 49.15, -122.36)),

    # --- WHISTLER -> VANCOUVER GENERAL (2026-09-17, the ski-area long goal) --
    # Douglas: Whistler ski-area accidents pathed SOUTH to VGH "on the
    # appropriate highway parallel to how the Mt Baker Ski Area stuff is to
    # St Joes". The signed corridor is BC 99 the whole way: Sea-to-Sky from
    # Whistler Village through Squamish to Horseshoe Bay, the Upper Levels
    # (BC 1 / BC 99 concurrency), Taylor Way, Marine Drive, the Lions Gate
    # Bridge, the Stanley Park Causeway and West Georgia Street. Official
    # numbered-route reference: www2.gov.bc.ca ... /numbered-routes (BC 99 via
    # Whistler/Squamish; Highway 1 Taylor Way exit 13). The existing `bc99`
    # box stops at 49.30, south of the Lions Gate, so this is a second box
    # for the same ref, not a replacement of the Peace Arch extract.
    "bc99_seatosky": {"ref": "BC 99",
                      "bbox": (49.29, -123.30, 50.14, -122.85)},
    # The Taylor Way / Marine Drive / Lions Gate links carry the ref in most
    # blocks; the name union guards the few that only carry a street name.
    "van_lionsgate": {"name": "Taylor Way|Marine Drive|Lions Gate Bridge|"
                              "Stanley Park Causeway|West Georgia Street",
                      "bbox": (49.28, -123.16, 49.34, -123.10)},
    # Downtown, Hwy 99 SOUTHBOUND is Georgia -> Howe -> Granville Bridge. The
    # northbound twin (Seymour Street) also wears BC 99, so downtown is
    # fetched by NAME and Seymour is deliberately not asked for: the track
    # router walks ways both directions and would happily take the wrong
    # one-way street if both were offered.
    "van_howe":       {"name": "West Georgia Street|Howe Street|Granville Bridge",
                       "bbox": (49.268, -123.145, 49.295, -123.105)},
    # South of the bridge: Granville Street to West 12th Avenue, east to the
    # Oak Street corner every other VGH corridor already ends on. Box top is
    # below the bridge deck so the downtown Granville transit mall is not
    # offered as a shortcut.
    # Oak Street is in the union so the run can end on the SAME Oak Street
    # node the four southern VGH corridors end on (49.2619, -123.1267);
    # W 12th alone stopped 320 m short at Heather Street.
    "van_granville_12th": {"name": "Granville Street|West 12th Avenue|Oak Street",
                           "bbox": (49.255, -123.15, 49.2695, -123.10)},
    # THE TRANS-CANADA ARRIVAL (2026-09-18): off Highway 1 at the Grandview
    # Highway exit, west on Grandview into East 12th Avenue, across Main
    # into West 12th, ending on the Oak Street corner every VGH corridor
    # ends on. Boundary Road is in the union only for the ramp landing.
    "van_grandview_12th": {"name": "Grandview Highway|Grandview Highway North|"
                                   "East 12th Avenue|West 12th Avenue|Oak Street",
                           "bbox": (49.250, -123.135, 49.275, -123.010)},
    # Whistler Village: the ski-area base. Village Gate Boulevard is the
    # signed entrance off BC 99; the run starts at its village end.
    "whistler_village": {"name": "Village Gate Boulevard|Blackcomb Way",
                         "bbox": (50.108, -122.975, 50.122, -122.945)},
}


def route_spec(entry):
    """Normalise any ROUTES entry into the additive dict form.

    One place understands the shapes, so nothing downstream has to. Legacy
    tuples keep working; new routes declare only what they have.
    """
    if isinstance(entry, dict):
        spec = dict(entry)
    else:
        spec = {"ref": entry[0], "name": entry[1], "bbox": entry[2]}
        if len(entry) > 3:
            spec["rel"] = entry[3]
    # an absent identifier and an empty one mean the same thing: not declared
    for k in ("ref", "name", "rel"):
        if not spec.get(k):
            spec.pop(k, None)
    return spec


def query(spec):
    """Everything belonging to this route, by whatever means it is known.

    THE ROUTE RELATION IS THE AUTHORITY AND WE WERE NOT ASKING IT.

    Every route was fetched by matching `ref` on individual ways, and that
    silently loses most of a highway. SR-547 exposed it: the ref query
    returned SEVEN ways totalling 7.8 km of a road that is 17.36 km long,
    because only the ENDS carry ref=WA 547 on the way itself. The middle --
    almost all of Kendall Road -- is unref'd and belongs to the route only
    through the relation.

    The consequence was not a slightly short road. It was a route that came
    back in four disconnected components with a SEVEN KILOMETRE hole in the
    middle, could not be routed end to end, would not build, and therefore
    had to borrow another road's geometry. Douglas has been driving a
    stand-in for SR-547 because of a query that asked the wrong question.

    So ask the RELATION first, and keep the ref and name clauses as a union
    with it -- a relation is not always complete either, and the belt and
    braces costs one line. Callers dedupe by way id.
    """
    s, w, n, e = spec["bbox"]
    ref_re = spec.get("ref")
    name_re = spec.get("name")
    rel_id = spec.get("rel")

    # EVERY CLAUSE IS OPTIONAL AND THEY SIMPLY ADD UP. No branch decides what
    # "kind" of route this is, because there are no kinds -- see the note above
    # ROUTES. A road contributes one clause per identifier it happens to have.
    #
    # INSIDE AN OVERPASS UNION, `way(r)` DOES NOT CHAIN off a preceding rel
    # statement: within `( ... )` each statement writes to the union's
    # collector rather than to the default set. The relation must be captured
    # into a NAMED SET outside the union.
    clauses = []
    rel_sel = ""
    if rel_id:
        # A PINNED RELATION ID BEATS ANY PATTERN -- see SR-547 in the table.
        rel_sel = f"rel({rel_id})->.rt;"
    elif ref_re:
        # A RELATION'S REF IS NOT THE WAY'S REF. Ways carry "WA 547"; the route
        # relation carries the bare number "547" with network="US:WA". Matching
        # the relation on the way's ref found nothing, so `way(r.rt)` returned
        # nothing and the query silently fell back to the ref'd ways alone --
        # which looked exactly like the relation clause not working at all.
        num = "".join(ch for ch in ref_re if ch.isdigit())
        if num:
            # POSIX ERE ONLY. Overpass's regex engine has no `(?:...)`
            # non-capturing group; it answered HTTP 400 "Invalid regular
            # expression" for every route on 2026-09-17 (Whistler fetch).
            # A plain group is equivalent here.
            rel_sel = ('rel["type"="route"]["route"="road"]'
                       f'["ref"~"^([A-Z]{{2}}[ -]?)?{num}$"]'
                       f"({s},{w},{n},{e})->.rt;")
    if rel_sel:
        clauses.append("  way(r.rt);")
    if ref_re:
        clauses.append(f'  way["highway"]["ref"~"{ref_re}"]({s},{w},{n},{e});')
    if name_re:
        clauses.append(f'  way["highway"]["name"~"{name_re}",i]({s},{w},{n},{e});')
    if not clauses:
        raise SystemExit("route declares no identifiers -- give it a ref, "
                         "a name or a relation id")

    body = chr(10).join(clauses)
    return f"""[out:json][timeout:300];
{rel_sel}
(
{body}
);
out geom;
"""


def fetch(ql):
    body = urllib.parse.urlencode({"data": ql}).encode()
    last = None
    for ep in ENDPOINTS:
        for attempt in range(3):
            try:
                req = urllib.request.Request(
                    ep, data=body,
                    headers={"User-Agent": "AidCall-MicroJam062/0.50 (DPS jam build)"})
                with urllib.request.urlopen(req, timeout=300) as r:
                    return json.loads(r.read().decode("utf-8"))
            except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError) as ex:
                last = ex
                print(f"    retry {ep} ({attempt + 1}/3): {ex}")
                time.sleep(6 * (attempt + 1))
    raise SystemExit(f"overpass failed: {last}")


def main(argv):
    os.makedirs(CACHE, exist_ok=True)
    wanted = argv[1:] or list(ROUTES)
    for name in wanted:
        if name not in ROUTES:
            print(f"unknown route {name}; known: {', '.join(ROUTES)}")
            continue
        spec = route_spec(ROUTES[name])
        out = os.path.join(CACHE, f"osm_{name}.json")
        # report only the identifiers this route actually declares
        ident = " ".join(f"{k}~{spec[k]}" for k in ("ref", "name", "rel")
                         if k in spec)
        print(f"[{name}] overpass {ident} bbox={spec['bbox']}")
        data = fetch(query(spec))
        # the union can return a way twice -- once via the relation and once
        # via its own ref -- so dedupe by id
        ways, seen_ids = [], set()
        for el in data.get("elements", []):
            if el.get("type") != "way" or not el.get("geometry"):
                continue
            if el.get("id") in seen_ids:
                continue
            seen_ids.add(el.get("id"))
            ways.append(el)
        pts = sum(len(w["geometry"]) for w in ways)
        with open(out, "w", encoding="utf-8") as f:
            # carry the whole identifier set, not just a ref -- a consumer that
            # wants to know how this route was found should be able to see it
            json.dump({"route": name, "ref": spec.get("ref"),
                       "name": spec.get("name"), "rel": spec.get("rel"),
                       "bbox": spec["bbox"], "ways": ways}, f)
        print(f"[{name}] {len(ways)} ways, {pts} nodes -> {os.path.relpath(out, HERE)}")


if __name__ == "__main__":
    main(sys.argv)
