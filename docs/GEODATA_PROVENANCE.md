# Geodata Provenance — Glacier Aid Call

Where every piece of the world came from, what licence it carries, and — just
as important — **which parts are not data at all**.

© 2026 Douglas P. Stoothoff · Micro Jam 062

This file is the private record. The player-facing version is the short DATA
SOURCES page in the attract rotation, per `SPLASH_AND_CREDITS_PLAYBOOK`.

---

## 1. Road geometry — OpenStreetMap

**Licence: Open Database Licence (ODbL). Attribution is required and is given
on the in-game DATA SOURCES page.**

| Route | Query | Result |
|---|---|---|
| SR-542 Mount Baker Highway | `ref~"WA 542"` + `name~"Mount Baker Highway\|Sunset Dr"` | 152 ways, 2593 nodes |
| SR-9 | `ref~"WA 9"` | 159 ways |
| SR-20 | `ref~"WA 20"` | 160 ways |
| I-5 | `ref~"I 5"` | 570 ways |
| SR-547 / SR-544 / SR-546 / SR-539 | the Sumas approaches | fetched |
| BC 99 (Peace Arch → Oak Street) | `ref~"BC 99"` + `name~"Oak St"` | fetched |
| BC 11 (Sumas → Abbotsford) | `ref~"BC 11"` | fetched |
| BC 1 Trans-Canada | `ref~"BC 1"` + `name~"Trans-Canada"` | fetched |

Also from OSM: 2,751 mapped poles and towers, 115 power lines, named cross
roads (157 on SR-542, 235 on SR-9, 248 on SR-20), places, landuse, and the
**Nooksack Power Plant** (1906, 1.5 MW, Puget Sound Hydro LLC, `wikidata
Q14713854`) — which is the origin of the north line.

### Track extensions — do this once, not twice (LAW)

**If a stage centreline is already surveyed and 3DEP-draped, do not rebuild
the whole file to add a few kilometres on one end.**

That pattern (Chuckanut 2026-08-05) paid full DEM cost twice for zero gain on
the long coastal segment and froze the host. Douglas: *“was there not a way
to just extend from the south end of what was built?”* Yes.

| Step | Do |
|---|---|
| 1 | Keep `live/data/track_<stage>.json` as the long segment |
| 2 | Add a **SHORT** stub recipe in `build_track.STAGES` (join pin = existing end/start) |
| 3 | `python tools/geo/build_track.py <stub_id>` — drapes stub only |
| 4 | `python tools/geo/extend_track_suture.py --stage … --stub … --side south\|north --build-stub` |
| 5 | Wire `STAGE_ENTRY` / forks; check lat/lon residual at the join (~tens of metres) |

Canonical tool: **`tools/geo/extend_track_suture.py`**.  
Worked example: Burlington Blvd → Bow sutured onto Bow→Lakeway Chuckanut
(`_extend_chuckanut_south.py` is the historical one-shot; prefer the generic).

### The two Overpass traps, both of which cost real time

**1. Anchored refs.** `^WA 542$` silently drops concurrencies tagged
`WA 542;WA 9` and every block where the highway wears a street name. Match the
ref as a substring and union in a name clause.

**2. Bbox edges that cut off the thing you are looking for.** This happened
*three times* and every time it presented as `route not connected`, which
points at the router and is a lie:

| Attempt | What was wrong | Symptom |
|---|---|---|
| SR-542 | anchored ref | 4 components, none joinable |
| I-5 #1 | **north** edge at 48.85, border at 49.002 | no road to cross on |
| I-5 #2 | **west** edge at −122.60, Peace Arch at **−122.756** | 17 km gap to BC 99 |
| BC 13 | **east** edge at −122.55, 264 St at ≈ −122.47 | 0 ways returned |

`build_track.py` now carries a **bbox guard**: if the nearest node to a stage's
start or end is more than 4 km away, it prints the extract's actual coverage
and says plainly that the box needs widening rather than letting the failure
masquerade as a routing problem.

**And BC highway tagging is not what you would guess.** Around the Aldergrove
crossing the only tagged ref is `BC 1A` (Fraser Highway); the numbered streets
that carry the route — 264 St, 176 St — mostly have no `ref` at all. Probe what
is actually tagged before writing the query.

---

## 2. Elevation — two national surveys

### United States: USGS 3DEP

**Public domain.** Queried through The National Map's ImageServer
`getSamples`, which batches ~400 points per request. Around Mount Baker the
served raster is **1 m lidar**.

69,645 points drape the SR-542 corridor alone (4,643 stations × 15 lateral
offsets). Cached on disk, so a rebuild is free.

### Canada: CDEM, via the AWS terrain tiles

**Natural Resources Canada, Canadian Digital Elevation Model.** 3DEP stops at
the 49th parallel, and the Vancouver missions cross it.

This is **not a substitute or an approximation** — CDEM is Canada's own
national public-domain elevation model. It arrives here through the AWS Open
Data *Terrain Tiles* mosaic (Terrarium PNG encoding,
`h = (R*256 + G + B/256) − 32768`) rather than as a portal download, which is a
packaging difference only.

Resolution: CDEM varies 20–400 m with latitude; near 49°N it is toward the fine
end. Coarser than 1 m lidar, so `build_track.py` splits every query at
latitude 48.997 and uses the better source on each side.

**Cross-validated where the two overlap:**

| Point | USGS 3DEP | CDEM/tiles | Δ |
|---|---|---|---|
| Artist Point | 1528.5 m | 1530.2 m | 1.7 m |
| Bellingham | 22.2 m | 22.3 m | 0.1 m |

Two independent national surveys agreeing to under two metres.

The tile mosaic also aggregates SRTM, ArcticDEM, EU-DEM, and other national
models; attribution is required for several and is covered by the aggregate
credit on the DATA SOURCES page.

---

## 3. Posted speed limits — WSDOT

**Washington State DOT public GIS**, `RoadwayCharacteristicData /
Legal Speed Limits`, milepost-referenced and exact to the hundredth of a mile.

SR-542 is 35 mph from MP 46.50 to 53.97 and 25 mph from there to **MP 57.26**
at Artist Point — which also confirmed the route's total length independently
of OSM.

Layers 7/9/11/8/2 (width, shoulder, surface, rural-urban, divided) return 403
and are not public; only speed limits and lanes are used.

Earlier eras are **derived** from these by the kernel's `ac_era_limit_mph`
ladder, not looked up — see §5.

---

## 4. Vancouver missions — the real precedent

The cross-border transports are not invented.

**Cascade Ambulance Service**, operating in Whatcom, Skagit and Island
Counties, provides transport "throughout Western Washington and Southern
British Columbia, Canada." The documented example is exactly the shape of the
Sumas mission: a patient collected at **PeaceHealth St Joseph in Bellingham**
and delivered to **Abbotsford Regional Hospital and Cancer Centre**.

**Peace Arch Hospital**, White Rock BC — 146-bed acute care, Level IV trauma
centre, 15521 Russell Avenue, catchment including South Surrey — sits directly
at the Peace Arch crossing.

**Vancouver General Hospital** is at Oak Street and 12th Avenue. BC 99 from the
Peace Arch crossing runs north through Surrey and Delta, over the **Oak Street
Bridge**, and becomes **Oak Street**. So the Oak Street approach Douglas
described is not a flourish — it is *the* approach to VGH, and the reason the
route reads the way it does.

Sources are listed in ROADMAP.md against the mission entries.

---

## 5. What is NOT data

Stated plainly so nothing here is mistaken for record.

| Thing | Status |
|---|---|
| Historical striping (passing zones) | **Derived**, not recorded. Computed from real sight distance over the real terrain against the MUTCD standard, with an era admission fraction modelling Douglas's account of double lines accreting with crash history. No historical striping dataset exists. |
| Era speed limits before today | **Derived** from the WSDOT numbers by the kernel's ladder. |
| Pole rebuild vintages | **Seeded pseudo-random**, in programme segments, biased toward towns. The *positions* are real where OSM has them (413 mapped nodes, 870 interpolated on mapped conductor); 670 are infilled at realistic span. |
| Pole head designs | Two anchors are Douglas's own observation (the braced "backward 4"; the "]"-with-a-hyphen davit; the sideways **E** between Maple Falls and Kendall). The seven rungs between are a documented best guess. |
| Pole numbering | Calibrated to one observation: **N 32/15**, the pole between the Glacier post office and the fire hall. |
| Roadside businesses | Douglas's testimony — placement, side of road, and years standing. **Facades are archetype-derived**; there is no photographic record available to this build. Every entry in `tools/geo/local_knowledge.json` is marked `douglas` / `osm` / `guess`. |
| Ambulance specs | **Notional.** Output, torque and weight are invented in the road-test idiom. Cd, frontal area, drag area, skidpad and braking distance are *derived from the simulation*, and the panel says which is which. |
| 1985 DOT drive-up video | **Not used.** Not ours to redistribute. Referenced only as a research aid. |

---

## 6. Reproducing all of it

```
python tools/geo/fetch_osm_routes.py          # centrelines
python tools/geo/fetch_osm_power.py           # poles, lines, substations
python tools/geo/fetch_osm_features.py        # cross roads, places
python tools/geo/fetch_wsdot.py               # posted limits
python tools/geo/build_track.py               # drape + differentiate
python tools/geo/build_poles.py               # the north line
python tools/geo/build_furniture.py           # signage and buildings
```

Everything is cached under `tools/geo/cache/`, so a rebuild costs nothing and
the network is only touched once.

### The third Overpass trap (2026-09-17)

**3. Overpass regexes are POSIX ERE.** The relation clause used a `(?:...)`
non-capturing group; every route fetch answered `HTTP 400 Invalid regular
expression` on both endpoints (the retry loop hid the body — fetch it once
by hand with `urllib` and read the XML error). A plain group `(...)` is
equivalent. The Whistler extracts (`bc99_seatosky`, `van_lionsgate`,
`van_howe`, `van_granville_12th`, `whistler_village`) were the first fetch
after the clause was written, which is why it surfaced now.

Whistler -> VGH provenance: OSM ways for BC 99 (Sea-to-Sky, Upper Levels
concurrency, Taylor Way, Marine Drive, Lions Gate, Causeway, Georgia), the
downtown southbound couplet by NAME (Howe Street, Granville Bridge, Granville
Street, West 12th Avenue, Oak Street — Seymour deliberately not asked for,
because the router walks ways both directions), Village Gate Boulevard /
Blackcomb Way at the resort base; elevation CDEM via the terrarium tiles
(77 tiles, 93k points); roadside features from `fetch_osm_features.py
bc99_seatosky` (127 cross roads). Era availability from the municipal
history: Whistler Mountain 1966, the Village and Blackcomb 1980.

### What the "BC 1" extract actually contains (2026-09-17)

The Trans-Canada's ways west of exit 73 are tagged `TCH 1`, not `BC 1`, so
`fraser_vgh` and `lynden_vgh` leave Highway 1 at 264 Street and run the
Fraser Highway, 176 Street, the South Fraser Perimeter Road, Hwy 17A, Hwy 99,
the George Massey Tunnel and the Oak Street Bridge. That is a real route and
the stages now say so. A true Trans-Canada corridor needs a `TCH 1` fetch.

The Pacific Highway crossing (`pacific_hwy15`) is `sr543` + `bc15` from the
2026-08-01 fetches; its exit 275 ramps come from a bounded public map
(`osm_approach_pacific_exit275.json`). The 8 Avenue link is parked: CDEM
under the Hwy 99 overpass carries the freeway fill, so the ramp seams were
9–16 m off — a case where the 20–30 m Canadian DEM is not good enough and
the honest options are a finer source or a declared underpass profile.
