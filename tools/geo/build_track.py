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
from usgs3dep import sample_points as sample_usgs  # noqa: E402
from terrain_tiles import sample_points as sample_global  # noqa: E402

# USGS 3DEP is 1 m lidar and stops dead at the 49th parallel. Anything north of
# the line — the Peace Arch and Sumas crossings, the Fraser Valley, Vancouver —
# comes from the global terrain tiles instead. Split the query by latitude and
# stitch the answers back together, so a route that crosses the border is
# draped correctly on both sides without the caller knowing.
BORDER_LAT = 48.997


def sample_points(points, label=""):
    pts = list(points)
    south, north, si, ni = [], [], [], []
    for i, (lon, lat) in enumerate(pts):
        if lat < BORDER_LAT:
            south.append((lon, lat)); si.append(i)
        else:
            north.append((lon, lat)); ni.append(i)

    out = [None] * len(pts)
    if south:
        for i, z in zip(si, sample_usgs(south, label + " US")):
            out[i] = z
    if north:
        print(f"    {len(north)} points north of the 49th — global DEM")
        for i, z in zip(ni, sample_global(north, label + " BC")):
            out[i] = z
    return out

STEP_M = 20.0           # centreline resample spacing
GAP_BRIDGE_M = 400.0    # max hop when welding disconnected OSM components
# Multi-route stages weld separate extracts together — a freeway's split
# carriageways and an international crossing both leave wider seams than a
# two-lane ever does, so those stages get a longer reach.
# MEASURED, v2.12: the Sumas / Huntingdon seam between the last US node on
# SR-9 (48.99275 N) and the first BC-11 node (49.00240 N) is 1,080 m, because
# the carriageway THROUGH the port of entry is in neither extract. 1500 m
# already bridges it. Raising this to 2600 changed NOTHING -- same 27
# components, same 19 bridges, same 7 left aside -- so the bridger has its own
# internal cap and this constant is not the lever it looks like.
GAP_BRIDGE_MULTI_M = 1500.0
# Non-uniform corridor: dense near the road, sparse out to the valley walls.
# Cheap in requests, and it is exactly the falloff an OutRun camera can see.
OFFSETS = [-1200, -600, -320, -170, -90, -45, -18, 0,
           18, 45, 90, 170, 320, 600, 1200]

# stage id -> (osm route file, start lon/lat, end lon/lat, display name)
# start = the high/mountain end, end = the hospital. The ambulance runs down.
STAGES = {
    # The state route designation ends at the I-5 interchange, but the
    # ambulance does not: it carries on down Sunset, turns at Ellis, and runs
    # to the hospital doors. Those are CITY streets with no `ref`, so a
    # ref-based extract could never see them -- which is why this stage used to
    # stop half a mile short and call it St Joseph. `bham` is the named street
    # network from Chance Road in to the hospital.
    "baker_stjoe": (
        ["sr542", "bham"],
        (-121.6906, 48.8470),   # Artist Point / Mt Baker Ski Area
        # PeaceHealth St Joseph, 2901 Squalicum Parkway. Earlier endpoints
        # landed downtown (48.7519) or on Irving/Broadway (48.7625) — both
        # miss the real ambulance approach: Sunset → Ellis → Squalicum Pkwy
        # to the hospital doors. Nominatim/OSM put the campus at ~48.7736 N,
        # -122.4737 W; pin the end on Squalicum Parkway at the campus face.
        (-122.4737, 48.7725),
        "Artist Point -> PeaceHealth St Joseph",
    ),
    "nooksack_sr9": (
        "sr9",
        (-122.2035, 48.8290),   # Deming, SR-542 x SR-9
        (-122.2380, 48.5060),   # Sedro-Woolley, SR-9 x SR-20
        "Deming -> Sedro-Woolley",
    ),
    "kendall_sr547": (
        "sr547",
        (-122.1387, 48.9171),   # Kendall, SR-542 x SR-547
        (-122.2650, 48.9928),   # Sumas, the border town
        "Kendall -> Sumas",
    ),
    # ---- THE NORTHERN ROUTES, DE-BORROWED --------------------------------
    #
    # Douglas: "get. all. those. roads. authentic on the same level as SR-542
    # in ANY way lacking."
    #
    # These five replace TRACK_ALIAS entries -- stages that have been standing
    # on another road's centreline since the jam. Each is now its own surveyed
    # road, which also unlocks its furniture pipeline, its real crossroads and
    # mileposts, and the BPA/Puget crossings that could not be projected onto
    # borrowed geometry without putting a real line at a false coordinate.
    "guide_sr539": (
        "sr539",
        (-122.4870, 48.7860),   # the Guide at Squalicum Lake Pkwy, north Bellingham
        (-122.4850, 49.0020),   # the Lynden/Aldergrove border approach
        "Bellingham -> the border, up the Guide",
    ),
    # ---- ENDPOINTS TAKEN FROM THE DATA, NOT FROM MEMORY ------------------
    #
    # The first pass at these two was typed from a mental map and BOTH east
    # ends fell outside the fetched extract -- SR-544 was given -122.156 when
    # its data stops at -122.322. The router does not fail on that; it snaps to
    # the nearest node it can see and builds whatever short path it finds, so
    # SR-544 came out as 1.29 km of a 14 km road and reported success.
    #
    # That silent-success mode is the dangerous one, and the lesson is the same
    # one this session keeps teaching: the extract knows where the road is, so
    # ASK IT. These are the true extreme nodes of each cached route.
    "polerd_sr544": (
        "sr544",
        (-122.4846, 48.8915),   # the Guide, west end of Pole Road
        (-122.3219, 48.9202),   # east toward Everson
        "Pole Road, the Guide -> Everson",
    ),
    "lynden_sr546": (
        "sr546",
        (-122.4852, 48.9642),   # the Guide at Badger Road
        (-122.3092, 48.9638),   # Lynden
        "the Badger -> Lynden",
    ),
    # THE LAST STAND-IN, retired. Axton Road runs west off the Guide to
    # Ferndale and the I-5 exit. Endpoints taken from the extract's own extreme
    # nodes, as they should have been the first time -- see the note above.
    "axton_rd": (
        "axton",
        (-122.4100, 48.8479),   # east end, toward the Guide
        (-122.5599, 48.8457),   # west into Ferndale and I-5
        "Axton Road, the Guide -> Ferndale",
    ),
    "southpass_rd": (
        "southpass",
        (-122.1620, 48.9660),   # South Pass Rd at SR-547
        (-122.3060, 48.9540),   # west into the SR-544 / SR-546 net
        "South Pass Road, west off SR-547",
    ),
    "silverlake_rd": (
        "silverlake",
        (-122.0930, 48.9330),   # Maple Falls, SR-542 x Silver Lake Road
        (-122.0740, 48.9880),   # north to the lake and the county line
        "Maple Falls -> Silver Lake",
    ),
    # Extended west over Deception Pass to NAS Whidbey (Ault Field Rd / SR-20).
    # United General stays mid-corridor as a care campus; the stage terminus is
    # the naval air station Douglas asked for (helo + surface continuity).
    "skagit_sr20": (
        "sr20",
        (-122.2380, 48.5060),   # Sedro-Woolley, SR-9 x SR-20
        (-122.6550, 48.3380),   # SR-20 x Ault Field Rd — NAS Whidbey approach
        "Sedro-Woolley -> NAS Whidbey (Deception Pass)",
    ),
    "harborview_i5": (
        "i5",
        (-122.4790, 48.7690),   # I-5 at Bellingham (exit 255, the SR-542 tie)
        (-122.3245, 47.6050),   # I-5 at James St -- Harborview on the hill
        "Bellingham -> Harborview Medical Center",
    ),
    # ---- DE-CLONED: true geometry where stages used to ride a donor track --
    #
    # i5_north_peacearch rode harborview_i5 (90 mi southbound) with a span
    # hack to fake MP 262→276. everson_north / sumas_north rode nooksack_sr9
    # (Deming→Sedro southbound). Both were lies about the world.
    # Endpoints from Nominatim + WSDOT LRS / OSM extremes.
    "i5_north_peacearch": (
        "i5",
        (-122.4663, 48.7741),   # I-5 at Bellingham / SR-542 (exit 255 class)
        (-122.7547, 48.9994),   # Peace Arch / last US mile of I-5
        "Bellingham -> Ferndale -> Blaine -> Peace Arch",
        # clip: only the northbound US leg — nothing south of Bellingham
        (48.70, -122.90, 49.02, -122.20),
    ),
    "sr9_north": (
        "sr9",
        (-122.2881, 48.8435),   # Nugents Corner / SR-9 x SR-542 (WSDOT ~MP 80)
        (-122.2650, 48.9928),   # Sumas / Canada border (WSDOT SR-9 end ~MP 98)
        "Nugents Corner -> Everson -> Nooksack -> Sumas border",
    ),
    # ---- BELLINGHAM-EAST COUNTY SPURS (short detours off SR-542) ---------
    # OSM name extracts; endpoints on the junctions. Forkable both ways for
    # short voluntary detours — missions stay sticky on 542.
    "smith_rd": (
        "smith",
        (-122.30530, 48.83208),   # SR-542 / Smith–Allison (WSDOT MP 8.86)
        (-122.48600, 48.83334),   # I-5 corridor / East×West Smith
        "Smith Road, SR-542 -> I-5",
    ),
    "noon_rd": (
        "noon",
        (-122.39800, 48.83335),   # Noon × Smith (north end of detour segment)
        (-122.39870, 48.80334),   # SR-542 / Noon (WSDOT MP 3.80)
        "Noon Road, Smith Rd -> SR-542",
    ),
    "kelly_rd": (
        "kelly",
        (-122.32700, 48.81820),   # SR-542 / Kelly (WSDOT MP 7.48)
        (-122.48600, 48.81877),   # I-5 corridor
        "Kelly Road, SR-542 -> I-5",
    ),
    "kline_rd": (
        "kline",
        (-122.44010, 48.81510),   # east end of Kline segment
        (-122.48600, 48.81517),   # I-5 corridor
        "Kline Road, short county connector",
    ),
    "vanwyck_rd": (
        "vanwyck",
        (-122.39600, 48.80409),   # SR-542 / Van Wyck (WSDOT MP 3.9)
        # Main tertiary ends ~-122.443; west of that OSM is gapped residential
        # (1+ km seam). Short detour uses the continuous tertiary only.
        (-122.44296, 48.80411),
        "Van Wyck Road, SR-542 -> west (continuous tertiary)",
    ),
    # WSDOT State Highway Log: Dewey Rd jct on SR-542 at MP 2.10.
    # Track runs south→north: 542 (south) -> Van Wyck fringe (north), so
    # STAGE_ENTRY from 542 lands at f≈0 like the other county spurs.
    "dewey_rd": (
        "dewey",
        (-122.42524, 48.78647),   # south @ SR-542 / Dewey (WSDOT MP 2.10)
        (-122.42071, 48.80407),   # north (Van Wyck / 542 fringe)
        "Dewey Road, SR-542 MP 2.10 -> Van Wyck fringe",
    ),
    # --- THE BELLINGHAM-NORTH GRID (Douglas, 2026-09-18) --------------------
    # "ordinary Hannegan": SR-542 / Woburn (node 37073520) north through the
    # dip and up to Bakerview, then the farm country to Lynden.
    "hannegan_lynden": (
        "hannegan_farm",
        (-122.44533, 48.776717),   # SR-542 / Woburn / Hannegan
        (-122.446676, 48.941764),  # Lynden, south edge of town
        "Hannegan Road, SR-542 -> Lynden",
    ),
    # Bakerview Road from the Guide (node 37087207) east past James Street,
    # Iron Gate and Hannegan to its east end. Clipped so the I-5 exit 258
    # ramps west of the Guide cannot be threaded.
    "bakerview_rd": (
        "bakerview",
        (-122.486038, 48.789758),  # Guide Meridian / Bakerview
        (-122.429585, 48.79305),   # east end
        "Bakerview Road, the Guide -> east of Hannegan",
        (48.786, -122.4900, 48.7955, -122.4280),
    ),
    # the Irongate complex: four streets that close a loop with Hannegan
    "division_st": (
        "division",
        (-122.442561, 48.782124),  # Hannegan
        (-122.456126, 48.782308),  # west end
        "Division Street, Hannegan -> Iron Gate",
    ),
    "irongate_rd": (
        "irongate",
        (-122.453501, 48.778634),  # south end
        (-122.448119, 48.793073),  # north bend, east end
        "Iron Gate Road, south end -> Bakerview -> north",
    ),
    "midway_ln": (
        "midway",
        (-122.456098, 48.785861),  # west end
        (-122.442527, 48.786865),  # Hannegan
        "Midway Lane, Iron Gate -> Hannegan",
    ),
    "bakerview_spur": (
        "bakerview_spur",
        (-122.448025, 48.782168),  # Division
        (-122.44799, 48.79124),    # north end
        "Bakerview Spur, Division -> north",
    ),
    # Wells Creek Road, SR-542 (MP 40.67) -> the Nooksack Falls parking.
    # Gravel switchbacks; the primitive conditions are the point (Douglas).
    "wellscreek_rd": (
        "wellscreek",
        (-121.80972, 48.90728),   # SR-542 / Wells Creek Road
        (-121.80839, 48.90547),   # the informal parking west of the falls
        "Wells Creek Road, SR-542 -> Nooksack Falls parking",
        (48.9040, -121.8120, 48.9090, -121.8030),
    ),
    # East Hemmi Road — E→W parallel to Smith, ~3 km north (lat ~48.862).
    # East tip: Goshen / Cedarville fringe a little west of the Smith–542
    # junction complex (Douglas: 5-way mess, back way into Cedarville).
    # West: Guide Meridian (E Hemmi ends; W Hemmi continues toward Ferndale).
    "hemmi_rd": (
        "hemmi",
        (-122.34800, 48.86180),   # east residential tip / Goshen–Cedarville
        (-122.48593, 48.86241),   # Guide Meridian (E Hemmi west end)
        "East Hemmi Road, Goshen/Cedarville fringe -> Guide Meridian",
    ),
    # Hannegan Pass Road / NF 32 — high mountain spur off SR-542 ~MP 46.5
    # toward Hannegan Campground (border / Chilliwack approach). OSM Forest
    # Road 32 ends at trailhead; WTA: ~5.4 mi past Ruth Creek fork.
    "hannegan_rd": (
        "hannegan",
        (-121.69368, 48.90668),   # SR-542 × Forest Road 32 (furniture s≈16503)
        (-121.59171, 48.91049),   # Hannegan Campground / trailhead class
        "Hannegan Pass Road NF-32, SR-542 -> Hannegan Campground",
    ),
    # Church Mountain Road NF 3040 — short climb off 542 ~MP 38.8
    "church_mtn_rd": (
        "churchmtn",
        (-121.84578, 48.90648),   # SR-542 × Church Mountain Road
        (-121.83242, 48.90907),   # upper road / trailhead approach
        "Church Mountain Road NF-3040",
    ),
    # ---- SR-11 CHUCKANUT (Bow → Lakeway). South extension is a STUB only —
    # do NOT re-drape the whole coastal climb when linking Burlington Blvd.
    # See tools/geo/_extend_chuckanut_south.py (suture south stub + this file).
    "chuckanut_sr11": (
        ["sr11", "bham"],
        (-122.42207, 48.56414),   # Bow / Edison on Chuckanut Drive
        (-122.44503, 48.74530),   # Lakeway Drive × Woburn Street
        "Bow/Edison -> Lakeway Drive (Bellingham)",
    ),
    # South stub only: SR-20 × North Burlington Blvd → Bow (joins existing
    # chuckanut north file). Built + sutured by _extend_chuckanut_south.py.
    # 2026-09-18: + osm_sr11_exit231 (SR-11 family ways from the exit 231
    # map call). Without it the sr11 extract lacked way 22709235 (the SR-11
    # climb from North Burlington Boulevard, ref "SR 11", not "WA 11"), the
    # graph split at the overpass and the component weld chorded the stub
    # straight across the I-5 mainline at grade (km 0.64-1.12 of the shipped
    # v6.31-v7.91 chuckanut_sr11 file). Pre-change copies: _out/pre-exit231/.
    "chuckanut_south_stub": (
        ["sr11", "sr20", "sr11_exit231"],
        (-122.33562, 48.47556),   # SR-20 × North Burlington Boulevard
        (-122.42207, 48.56414),   # Bow / Edison = south end of existing track
        "Burlington Blvd / SR-20 -> Bow / Edison (Chuckanut south stub)",
        (48.46, -122.50, 48.58, -122.30),
    ),
    # ---- LAKE PADDEN / WHATCOM → ALABAMA HILL → BRITTON → SR-542 ---------
    # Douglas: SR-9 west into Bellingham around Lake Whatcom / Lake Padden;
    # link the top of Alabama Hill coming down to Lake Padden, shoreline
    # streets, then Britton Road west to SR-542 at the HV corridor east of
    # Chance Road (WSDOT Britton MP 2.79; Chance 2.46).
    #
    # OSM path (bham extract): Yew Street Road (Padden) → Yew → Lakeway →
    # Electric Ave (Alabama Hill band) → North Shore Drive → Britton Road
    # to Mount Baker Highway. Ends on Britton just south of 542 so the
    # handoff lands on the real jct, not via East Sunset.
    "whatcom_lakes": (
        "bham",
        (-122.44520, 48.70649),   # Yew Street Road @ Lake Padden fringe
        (-122.41100, 48.79050),   # Britton Road just south of SR-542
        "Lake Padden / Yew -> Alabama Hill / Electric -> Britton -> SR-542",
    ),

    # --- across the line --------------------------------------------------
    # These are not invented. Cascade Ambulance Service, out of Whatcom
    # County, runs transports into southern British Columbia, and the
    # documented example is exactly this shape: a patient collected at
    # PeaceHealth St Joseph in Bellingham and delivered to Abbotsford
    # Regional Hospital and Cancer Centre. See docs/GEODATA_PROVENANCE.md.
    #
    # A stage may now name SEVERAL route files; their ways are merged into one
    # graph before routing, because a real transport does not care which
    # highway number it is on and neither should the router.
    "peacearch_vgh": (
        ["i5", "bc99"],
        (-122.4790, 48.7690),   # I-5 at Bellingham
        (-123.1230, 49.2620),   # Vancouver General, Oak St at 12th Ave
        "Bellingham -> Peace Arch -> Oak Street -> Vancouver General",
        # CLIP: nothing south of Bellingham. Without this the router ran to
        # within sight of Seattle and back before heading north -- 348 km for a
        # 90 km journey. South edge sits just below the start point.
        (48.70, -123.40, 49.35, -122.20),
    ),
    # KENDALL ALTERNATE. This failed to build for six versions with "route not
    # connected", and the error message's advice -- widen the bbox -- was
    # wrong. The real fault was that BOTH ENDPOINTS SAT OFF THE ROUTE NETWORK:
    # the recipe started at PeaceHealth St Joseph and ended at Abbotsford
    # Regional, and not one of the six named highways passes either hospital.
    # The router reported "entry 3424 m from start" because it could not reach
    # the beginning, never mind the end.
    #
    # So the endpoints now sit ON the road, which is also what Douglas actually
    # asked for -- "Kendall and Maple Falls alternate routes". The stage starts
    # at the SR-542 / SR-547 junction at Kendall (MP 22.89, taken from our own
    # built centreline rather than guessed) and runs north to the Sumas /
    # Huntingdon crossing and on to Abbotsford. A MISSION handles the last mile
    # to the hospital door, exactly as the Mount Baker runs do.
    # THE GUIDE. Douglas: "what if our doctor with the reflector sends them from
    # St Joe's WEST to the Guide, then all the way up the Guide to the Canadian
    # border without using I-5" -- and "both possibilities would exist to go
    # from exit 256 up the Guide onto I-5, then to Peace Arch, to also get to
    # VGH that way."
    #
    # So SR-539 (the Guide Meridian) runs north out of Bellingham through
    # Lynden to the Aldergrove crossing, where it becomes BC-13 and runs up to
    # Highway 1. That is a genuine alternative to the I-5 / Peace Arch route
    # and it is the one a crew takes when the freeway is not the answer.
    "lynden_vgh": (
        ["sr539", "bc13", "bc1", "bc99"],
        (-122.4850, 48.7620),   # St Joseph / north Bellingham, on the Guide
        (-123.1230, 49.2620),   # Vancouver General
        "St Joseph -> the Guide -> Lynden / Aldergrove -> Vancouver General",
        # clipped north of Bellingham, same reason as peacearch_vgh
        (48.70, -123.40, 49.40, -122.20),
    ),
    "sumas_abbotsford": (
        ["sr547", "sr9", "sr546", "sr544", "bc11", "bc1"],
        (-122.13749, 48.91719),  # SR-542 / SR-547 at Kendall, MP 22.89
        (-122.3200, 49.0300),    # Abbotsford Regional Hospital & Cancer Centre
        "Kendall -> SR-547 -> Sumas crossing -> Abbotsford Regional",
    ),
    "fraser_vgh": (
        ["bc1", "bc99"],
        (-122.3200, 49.0300),   # Abbotsford Regional
        (-123.1230, 49.2620),   # Vancouver General
        "Abbotsford -> Trans-Canada 1 west -> Vancouver General",
    ),
    # Point Roberts exclave → Tsawwassen (BC-17) → Richmond → Oak / VGH.
    # Was a pure alias onto peacearch_vgh (Blaine corridor). Own extract now.
    "point_roberts_vgh": (
        ["pointroberts", "bc17", "bc99"],
        (-123.0560, 48.9869),   # Point Roberts town centre
        (-123.1230, 49.2620),   # Vancouver General, Oak St at 12th
        "Point Roberts -> Tsawwassen -> Hwy 17 -> Oak Street -> VGH",
        (48.96, -123.30, 49.30, -122.70),
    ),
    # WHISTLER -> VANCOUVER GENERAL (2026-09-17). Douglas's long goal: ski-area
    # accidents at Whistler pathed SOUTH to VGH the way Mt Baker's are pathed
    # west to St Joseph. One signed highway does it: BC 99 from Whistler
    # Village down the Sea-to-Sky through Squamish to Horseshoe Bay, the Upper
    # Levels (Hwy 1/99 concurrency) to Taylor Way exit 13, Marine Drive, the
    # Lions Gate Bridge, the Stanley Park Causeway, West Georgia, then the
    # SOUTHBOUND downtown couplet (Howe Street, not Seymour) over the Granville
    # Bridge, Granville Street to West 12th Avenue and east to the Oak Street
    # corner every other VGH corridor already ends on -- the same node, so the
    # graph can join them there. Era: Whistler Mountain opened 1966, the
    # Village/Blackcomb 1980 (whistler.ca/about/whistler-history). The extracts
    # are bounded name/ref unions (fetch_osm_routes.py); nothing here is drawn.
    "whistler_vgh": (
        ["whistler_village", "bc99_seatosky", "van_lionsgate", "van_howe",
         "van_granville_12th"],
        (-122.9560, 50.1140),   # Whistler Village, Village Gate Blvd at Blackcomb Way
        # The exact node the other four VGH corridors end on (Oak Street
        # between 12th and 10th, 49.26188 N), so a surveyed junction can
        # join this corridor to the rest of the network at the hospital.
        (-123.12666, 49.26190),
        "Whistler Village -> Sea-to-Sky BC 99 -> Lions Gate -> Granville -> Vancouver General",
        # South edge just below VGH so nothing south of 12th is offered; the
        # Peace Arch BC 99 extract is not in this recipe at all.
        (49.255, -123.35, 50.14, -122.85),
    ),
    # THE PACIFIC HIGHWAY CROSSING (2026-09-17, the fourth crossing). The
    # extracts were fetched on 2026-08-01 with this exact shape in mind --
    # "Four crossings, one finale" -- and never built. I-5 exit 275 -> SR-543
    # north to the Pacific Highway port of entry -> BC 15 (176 Street) north
    # through Cloverdale to the Fraser Highway. This is the truck crossing
    # and the road a Surrey or Langley crew actually takes toward Abbotsford;
    # without it the graph sends a White Rock patient to Abbotsford through
    # the United States twice. The stage starts on the SR-543 mainline (way
    # 24632536, the first two-way trunk piece north of the exit 275 ramps,
    # which are authored separately as ramps) and ends at the 176 Street /
    # Fraser Highway signal (OSM node 5999499506), which is where fraser_vgh
    # and lynden_vgh already turn onto 176 Street -- their built geometry is
    # Fraser Highway -> 176 -> SFPR -> Hwy 99, not the Trans-Canada (found
    # 2026-09-17: the "BC 1" extract ends where the ways are tagged "TCH 1"),
    # so the three corridors meet on one surveyed node here.
    "pacific_hwy15": (
        ["sr543", "bc15"],
        (-122.73493, 48.98934),  # SR-543 at the exit 275 ramp merge
        (-122.7348405, 49.1383179),  # 176 Street at Fraser Highway
        "I-5 exit 275 -> SR-543 -> Pacific Highway crossing -> 176 Street -> Fraser Highway",
        (48.989, -122.80, 49.145, -122.70),
    ),
    # 8 AVENUE (2026-09-17): the in-Canada link between Highway 99 at exit 2A
    # and 176 Street, so a White Rock crew bound for Cloverdale, Langley or
    # Abbotsford never has to re-enter the United States. Extract is the
    # named 8 Avenue ways from the bounded public map around exit 2A
    # (tools/geo/cache/osm_eighth_ave.json); the exit 2A ramps are authored
    # separately. Ends on OSM node 4902019743, the 176 Street west
    # carriageway node the pacific_hwy15 track passes 1.2 m from.
    "eighth_ave": (
        ["eighth_ave"],
        (-122.7622, 49.0146),      # 8 Avenue just west of the Hwy 99 ramps
        (-122.735409, 49.0166656), # 8 Avenue at 176 Street (west carriageway)
        "Highway 99 exit 2A -> 8 Avenue east -> 176 Street",
        (49.010, -122.766, 49.020, -122.733),
    ),
    # THE TRUE TRANS-CANADA (2026-09-18). fraser_vgh and lynden_vgh leave
    # Highway 1 at exit 73 (264 Street) and never drive it west of there;
    # the TCH 1 pavement was in the bc1 extract all along -- the router
    # simply preferred the shorter Fraser Highway / SFPR / Hwy 99 line. This
    # stage is fed ONLY the TCH 1 motorway ways (osm_tch1), the exit 28
    # links, and the Grandview Highway / 12th Avenue arterials, so it is
    # Highway 1 through Langley, Surrey, the Port Mann Bridge, Coquitlam and
    # Burnaby to the Grandview exit, then Grandview -> East 12th -> West 12th
    # to the Oak Street corner every VGH corridor ends on (node 571700365).
    # Starts on the last Trans-Canada sample of fraser_vgh before 264 Street
    # (km 22.10), which is the exit 73 divergence.
    "transcanada_vgh": (
        ["tch1", "van_grandview_12th"],
        (-122.492200, 49.101080),     # Highway 1 westbound at exit 73 (264 Street)
        (-123.1267, 49.2619),    # West 12th Avenue at Oak Street, VGH
        "Highway 1 exit 73 -> Trans-Canada west -> Port Mann -> Grandview Highway -> 12th Avenue -> Vancouver General",
        (49.08, -123.14, 49.31, -122.44),
    ),
    # HIGHWAY 1, THE NORTH SHORE (2026-09-18). transcanada_vgh leaves Highway
    # 1 at the Grandview exit; the Trans-Canada itself continues over the
    # Second Narrows (Ironworkers Memorial Bridge) and the Upper Levels to
    # West Vancouver, where whistler_vgh already drives it from Horseshoe Bay
    # to its Taylor Way exit. Without this the graph sends a Trans-Canada
    # patient to Whistler through White Rock (3.48x straight-line). Starts
    # on the mainline node the transcanada_vgh track departs from (km 44.30)
    # and ends on the last Upper Levels sample of whistler_vgh before the
    # Taylor Way ramp (km 112.32).
    "hwy1_northshore": (
        ["hwy1_northshore"],
        (-123.01356, 49.25755),   # Highway 1 at the Grandview divergence
        (-123.14116, 49.33811),   # Upper Levels at the Taylor Way exit
        "Highway 1 north shore: Grandview -> Second Narrows -> Upper Levels -> Taylor Way",
        (49.245, -123.17, 49.36, -122.99),
    ),
    # KINCAID STREET (2026-09-18): I-5 exit 226 in Mount Vernon to Skagit
    # Valley Hospital (1415 East Kincaid Street), the divert hospital the
    # missions have named since the Skagit hospitals were added but which no
    # road ever reached -- SKAGIT VALLEY - THE DIVERT ended on the I-5
    # mainline at a fraction. West Kincaid west of the diamond to East
    # Kincaid at the hospital; the exit 226 ramps are authored separately
    # (author_interchange_ramps.py 'kincaid').
    "kincaid_st": (
        ["kincaid_st"],
        (-122.33921, 48.41762),    # West Kincaid Street, west of the diamond
        (-122.32402, 48.41949),    # Hospital Parkway, Skagit Valley Hospital
        "I-5 exit 226 -> Kincaid Street -> Broad Street -> East Broadway -> South 13th -> Skagit Valley Hospital",
        (48.4115, -122.345, 48.4235, -122.3155),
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
def route_graph(ways, start_ll, end_ll, gap=GAP_BRIDGE_M):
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
                if best and best[0] <= gap:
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

    # THE BBOX GUARD.
    #
    # Three separate failures this session were all one mistake: a bbox edge
    # that cut off the thing being looked for. SR-542's ref was anchored so
    # concurrencies fell out; I-5's north edge stopped south of the border;
    # then I-5's WEST edge stopped east of the Peace Arch, which sits at
    # -122.756 while the box ended at -122.60.
    #
    # Every one of them presented as "route not connected", which points at
    # the router and not at the extract. So say the real thing: if the nearest
    # node to an endpoint is kilometres away, the data does not reach where it
    # was asked to go, and no routing tolerance will save it.
    d_src = hav(pos[src], start_ll)
    d_dst = hav(pos[dst], end_ll)
    for label, d, ll in (("start", d_src, start_ll), ("end", d_dst, end_ll)):
        if d > 4000:
            lons = [p[0] for p in pos.values()]
            lats = [p[1] for p in pos.values()]
            print(f"  !! the {label} point {ll} is {d / 1000:.1f} km from the "
                  f"nearest node in the extract.")
            print(f"     extract covers lat {min(lats):.4f}..{max(lats):.4f}, "
                  f"lon {min(lons):.4f}..{max(lons):.4f}")
            print(f"     WIDEN THE BBOX in fetch_osm_routes.py — this is not "
                  f"a routing problem.")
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
def resample(chain, to_xy, step, exact_end=False):
    """-> (points in local metres, source-vertex index per point, length)."""
    xy = [to_xy(lon, lat) for lon, lat in chain]
    cum = [0.0]
    for i in range(1, len(xy)):
        cum.append(cum[-1] + math.dist(xy[i - 1], xy[i]))
    total = cum[-1]
    n = max(2, (math.ceil(total / step) if exact_end else int(total / step)) + 1)
    if exact_end:
        step = total / (n - 1)
    out, src, j = [], [], 0
    for k in range(n):
        s = total if exact_end and k == n - 1 else k * step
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
def build(stage, *, authored_route=None, output_dir=OUT_DIR):
    spec = STAGES[stage]
    # an optional 5th element clips the graph to a bounding box
    clip = spec[4] if len(spec) > 4 else None
    route, start_ll, end_ll, title = spec[0], spec[1], spec[2], spec[3]
    routes = route if isinstance(route, list) else [route]
    ways = []
    missing = []
    for r in ([] if authored_route is not None else routes):
        src = os.path.join(CACHE, f"osm_{r}.json")
        if not os.path.isfile(src):
            missing.append(r)
            continue
        with open(src, "r", encoding="utf-8") as f:
            part = json.load(f)["ways"]
        if clip:
            # CLIP THE GRAPH.
            #
            # peacearch_vgh built 348 km for a 90 km journey: it ran Bellingham
            # SOUTH almost to Seattle, turned round, came back, and only then
            # headed for Vancouver. A 190 km round trip before it started.
            #
            # The cause is that the shared `i5` extract spans the whole state,
            # and its northern and southern halves are separate components in
            # the graph -- so the only path the router could find between them
            # ran down to the weld at the southern end and back. Widening the
            # bbox or raising the bridge distance cannot help; the fix is to
            # stop feeding the router road it has no business using.
            #
            # A stage that only needs part of a long extract now says so.
            s_lat, w_lon, n_lat, e_lon = clip
            kept = []
            for w in part:
                g = w.get("geometry") or []
                if not g:
                    continue
                if any(s_lat <= p["lat"] <= n_lat and w_lon <= p["lon"] <= e_lon
                       for p in g):
                    kept.append(w)
            part = kept
        ways.extend(part)
    if missing:
        print(f"[{stage}] missing extracts: {', '.join(missing)} -- "
              f"run fetch_osm_routes.py for them first")
        if not ways:
            return
    print(f"[{stage}] {title}")
    print(f"  routing across {len(ways)} OSM ways from "
          f"{len(routes) - len(missing)} route(s) ...")
    if authored_route is None:
        chain, edge_tags = route_graph(ways, start_ll, end_ll,
            GAP_BRIDGE_MULTI_M if len(routes) > 1 else GAP_BRIDGE_M)
    else:
        # Short, explicitly authored connectors only. The long surveyed
        # corridors remain untouched. No endpoint snapping or gap welding.
        chain = authored_route['coordinates']
        tags_by_way = {w['id']: w['tags'] for w in authored_route['ways']}
        edge_tags = [tags_by_way[w] for w in authored_route['wayIds']]
        if (len(chain) < 2 or len(edge_tags) != len(chain) - 1
                or authored_route.get('fabricatedEdges') != 0):
            raise ValueError('Authored connector must contain a complete directed node chain')
    lat0 = sum(p[1] for p in chain) / len(chain)
    lon0 = sum(p[0] for p in chain) / len(chain)
    to_xy, to_ll = enu_factory(lat0, lon0)
    pts, src_i, total = resample(chain, to_xy, STEP_M, exact_end=authored_route is not None)
    n = len(pts)
    step_m = total / (n - 1) if authored_route is not None else STEP_M
    if step_m <= 0:
        raise ValueError('A connector needs positive road length')
    print(f"  centreline {total / 1000:.2f} km -> {n} samples @ {step_m:.3f} m")

    # per-sample OSM attributes (era system rewrites the posted number later)
    limit_now = [parse_maxspeed(edge_tags[min(j, len(edge_tags) - 1)]
                                .get("maxspeed")) for j in src_i]
    seg_name = [edge_tags[min(j, len(edge_tags) - 1)].get("name", "") for j in src_i]
    names = sorted({s for s in seg_name if s})

    # ---- STRUCTURE FLAGS (bridge / elevated / cut) -------------------------
    # Douglas, playtesting v2.26: bridges dipped into the river because the DEM
    # under a structure is water/ground, not the deck. OSM already tags that:
    #
    #   bridge=yes     on a structure
    #   layer>0        elevated relative to ground (Ship Canal is layer=3)
    #   layer<0        cut / depressed / tunnel — DEM centreline is correct
    #
    # USGS 3DEP is bare-earth. On elevated I-5 through Seattle it returns the
    # streets and ground UNDER the deck, not the roadway the ambulance is on.
    # So: mark structure from OSM, level the deck from abutments, and never let
    # a deck sit below the 3DEP street ribbon by less than a real clearance.
    # Cuts (layer<0) are left alone — I-5 below First Hill is supposed to be
    # below the streets.
    seg_bridge = []
    seg_layer = []
    for j in src_i:
        t = edge_tags[min(j, len(edge_tags) - 1)]
        b = t.get("bridge")
        is_br = bool(b and b not in ("no", "false"))
        try:
            lay = int(float(t.get("layer") or 0))
        except (TypeError, ValueError):
            lay = 0
        # elevated structure: explicit bridge, or positive layer (not a cut)
        if lay > 0:
            is_br = True
        seg_bridge.append(1 if is_br else 0)
        seg_layer.append(lay)

    print(f"  named ways: {', '.join(names[:6])}"
          f"{' ...' if len(names) > 6 else ''}")
    n_br = sum(seg_bridge)
    n_cut = sum(1 for L in seg_layer if L < 0)
    print(f"  structure stations: {n_br} elevated/bridge, {n_cut} cut/tunnel")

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
    if authored_route is not None and any(row[ci] is None for row in grid):
        raise ValueError('Connector centreline elevation is incomplete; no zero-height substitute written')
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

    # Street ribbon: blocks off the ROW, not the shoulder. Bare-earth 3DEP
    # here is the metro street grade Douglas wants the deck measured against.
    street_oi = [oi for oi, off in enumerate(OFFSETS)
                 if 70.0 <= abs(off) <= 220.0]

    def street_z_at(i, ceiling=None):
        vals = [grid[i][oi] for oi in street_oi
                if grid[i][oi] is not None]
        # HILLSIDE GUARD (2026-09-18, SR-11 over I-5 at exit 231): a sample
        # 70-220 m out that stands ABOVE the abutment chord is not a street
        # under the deck -- it is the hill beside it (Burlington Hill lifted
        # that deck from the surveyed ~15 m to 26 m). Only ribbon samples at
        # or below the chord can be beneath a structure.
        if ceiling is not None:
            vals = [v for v in vals if v <= ceiling]
        if not vals:
            return grid[i][ci]
        vals.sort()
        return vals[len(vals) // 2]

    # Raw centreline DEM (under-structure on elevated freeways).
    road_z = smooth([grid[i][ci] for i in range(n)], passes=3, w=0.28)

    # ---- DECK LEVELLING ----------------------------------------------------
    # For each elevated/bridge run:
    #   1. chord between abutments (never dip into the river)
    #   2. never sit below the 3DEP street ribbon + real clearance
    #      (urban ~6 m; water/low ground under the span ~16 m minimum from
    #      the street sample — Ship Canal abutments still win when higher)
    # Cuts (layer<0, not bridge) keep bare-earth centreline.
    CLEAR_URBAN = 6.0
    CLEAR_WATER = 16.0
    WATER_STREET = 28.0   # m MSL — street ribbon this low is water/valley floor

    spans, bk = [], 0
    n_seg = len(seg_bridge)
    while bk < n_seg:
        if not seg_bridge[bk]:
            bk += 1
            continue
        ba = bk
        while bk < n_seg and seg_bridge[bk]:
            bk += 1
        spans.append((ba, bk - 1))

    # Bare-earth snapshot — chord abutments come from this so approach ramps
    # cannot inflate the deck on a second pass.
    bare_z = list(road_z)

    lifted_m = 0.0
    for (ba, bb) in spans:
        pa = max(0, ba - 1)
        pb = min(n_seg - 1, bb + 1)
        za, zb = bare_z[pa], bare_z[pb]
        span_n = max(1, pb - pa)
        for bi in range(ba, bb + 1):
            bf = (bi - ba) / max(1, bb - ba)
            # prefer structure-end bare elevations for the chord when the
            # immediate outside sample is also under-structure
            za_use = max(za, bare_z[ba])
            zb_use = max(zb, bare_z[bb])
            chord = za_use + (zb_use - za_use) * bf
            st = street_z_at(bi, ceiling=chord + 1.0)
            # WATER NEEDS A DIP (2026-09-18, SR-11 over I-5 at exit 231): the
            # whole Skagit delta lies below 28 m MSL, so the MSL test alone
            # gave a road overpass in Burlington the 16 m Ship Canal
            # clearance (deck 26 m over abutments surveyed at ~12 m). Water
            # or a valley floor under a span sits well below the abutments;
            # a street or freeway under an overpass sits at their level.
            # The water clearance now also needs the street ribbon >= 4 m
            # below the abutment chord. Ship Canal / Deception Pass are
            # unchanged (chord and WSDOT heights win there anyway).
            water_dip = (min(za_use, zb_use) - st) >= 4.0
            clear = CLEAR_WATER if (st < WATER_STREET and water_dip) else CLEAR_URBAN
            lay = seg_layer[bi] if bi < len(seg_layer) else 0
            if lay >= 2:
                clear = max(clear, 18.0)
            elif lay >= 1:
                clear = max(clear, CLEAR_URBAN)
            # A SHORT SPAN IS AN OVERPASS (2026-09-18, 8 Avenue over Hwy 99):
            # three samples of deck cross a road or a rail line, not a river.
            # The street ribbon 70-220 m out says nothing about what is under
            # it; the bare centreline under the span does. Urban clearance
            # over that, and the chord between the abutments.
            if (bb - ba + 1) * step_m <= 120.0:
                under = sorted(bare_z[ba:bb + 1])
                st = under[len(under) // 2]
                # A coarse DEM (CDEM north of the 49th) carries the deck
                # itself, so "under" is already the deck: no clearance to
                # add unless the span's samples really are lower than the
                # abutments (a true bare-earth dip).
                clear = CLEAR_URBAN if (min(za_use, zb_use) - st) >= 4.0 else 0.0
            deck = max(chord, st + clear, bare_z[bi])
            if os.environ.get("GAC_DECK_DEBUG"):
                print(f"    deck[{bi}] za {za:.1f} zb {zb:.1f} bare_ba {bare_z[ba]:.1f} "
                      f"bare_bb {bare_z[bb]:.1f} bare {bare_z[bi]:.1f} chord {chord:.1f} "
                      f"st {st:.1f} clear {clear:.1f} lay {lay} -> {deck:.1f}")
            if deck > road_z[bi]:
                lifted_m += deck - road_z[bi]
            road_z[bi] = deck

    # Approach ramps: ease into each structure so the deck lift does not
    # create a cliff at the abutment. Length scales with lift @ ~5%.
    for (ba, bb) in spans:
        for i_abut, step_dir in ((ba, -1), (bb, +1)):
            i_out = i_abut + step_dir
            if i_out < 0 or i_out >= n_seg:
                continue
            lift = max(0.0, road_z[i_abut] - bare_z[i_out])
            ramp_m = max(80.0, min(400.0, lift / 0.05))
            ramp_n = max(4, int(round(ramp_m / step_m)))
            z_deck = road_z[i_abut]
            for k in range(1, ramp_n + 1):
                t = 1.0 - k / (ramp_n + 1.0)
                i = i_abut + step_dir * k
                if i < 0 or i >= n_seg:
                    break
                if seg_bridge[i]:
                    break
                # blend bare ground toward deck — never dig, never raise
                # above the deck itself
                target = bare_z[i] * (1.0 - t) + z_deck * t
                if target > road_z[i]:
                    road_z[i] = min(target, z_deck)

    # Re-assert: no station on a span (incl. the samples the harness treats
    # as abutments, pa/pb = ends ±1) may sit below the straight chord.
    # Matches tools/harness_placement.mjs "deck does not dip".
    for (ba, bb) in spans:
        pa = max(0, ba - 1)
        pb = min(n_seg - 1, bb + 1)
        za, zb = road_z[pa], road_z[pb]
        span_n = max(1, pb - pa)
        for bi in range(pa, pb + 1):
            chord = za + (zb - za) * ((bi - pa) / span_n)
            if road_z[bi] < chord:
                road_z[bi] = chord

    if spans:
        # NOT `total` -- that name already holds the centreline length and is
        # what "lengthM" is written from. Clobbering it made every track claim
        # to be 1.26 km long, which the mission harness caught instantly.
        deck_m = sum((bb - ba + 1) for (ba, bb) in spans) * step_m
        print(f"  {len(spans)} elevated/bridge spans, {deck_m:.0f} m of deck "
              f"levelled (+{lifted_m:.0f} m total lift vs bare DEM)")

    # Continuous elevated structure through Seattle is stamped from the
    # official WSDOT WSBIS inventory AFTER this build:
    #   python tools/geo/fetch_wsdot_bridges.py …
    #   python tools/geo/apply_wsdot_structures.py harborview_i5
    # Do NOT invent continuous viaduct by DEM morphology — that was inaccurate.

    lo, hi = min(road_z), max(road_z)
    print(f"  road profile {hi:.0f} m -> {lo:.0f} m  (drop {hi - lo:.0f} m)")

    # ---- curvature, grade, superelevation ----------------------------------
    curv = [0.0] * n
    for i in range(1, n - 1):
        # signed turn rate: cross product of successive headings / arc length
        cz = hx[i - 1] * hy[i + 1] - hy[i - 1] * hx[i + 1]
        dot = max(-1.0, min(1.0, hx[i - 1] * hx[i + 1] + hy[i - 1] * hy[i + 1]))
        ang = math.acos(dot) * (1.0 if cz >= 0 else -1.0)
        curv[i] = ang / (2.0 * step_m)
    curv = smooth(curv, passes=3, w=0.3)

    grade = [0.0] * n
    for i in range(n):
        a, b = max(0, i - 2), min(n - 1, i + 2)
        grade[i] = (road_z[b] - road_z[a]) / ((b - a) * step_m or 1.0)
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
            "deck": ("OSM bridge=yes / layer>0 structure; deck = max(abutment "
                     "chord, 3DEP street ribbon + clearance); cuts layer<0 "
                     "keep bare-earth centreline"),
        },
        "origin": {"lat": lat0, "lon": lon0},
        "stepM": step_m,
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
        # 1 where the carriageway is on a structure. The renderer builds the
        # deck, the trusses and the piers from these runs.
        "bridge": seg_bridge,
    }
    if authored_route is not None:
        data['source']['connector'] = {'directed': True, 'fabricatedEdges': 0,
            'osmNodes': authored_route['nodes'], 'osmWays': authored_route['wayIds']}
    os.makedirs(output_dir, exist_ok=True)
    out = os.path.join(output_dir, f"track_{stage}.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(data, f, separators=(",", ":"))
    kb = os.path.getsize(out) / 1024
    tight = max(abs(c) for c in curv)
    print(f"  tightest radius {1.0 / tight if tight else math.inf:.0f} m · max grade "
          f"{max(abs(g) for g in grade) * 100:.1f}%")
    print(f"  -> {out}  ({kb:.0f} KB)\n")
    return data


if __name__ == "__main__":
    for st in (sys.argv[1:] or list(STAGES)):
        if st not in STAGES:
            print(f"unknown stage {st}; known: {', '.join(STAGES)}")
            continue
        build(st)
