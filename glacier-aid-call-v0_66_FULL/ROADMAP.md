# GLACIER AID CALL — Roadmap & Build Log

**Micro Jam 062 · SPEED** · © 2026 Douglas P. Stoothoff
Mount Baker Highway (SR-542), Artist Point → PeaceHealth St Joseph.
Philosophy: **additive only.** Nothing below gets removed to make room.

---

## Build Log

### 2026-07-31 — v0.66 — the scramble

Douglas answered the open question: **yes, the crew get up and run to the rig**
— the way a flight crew runs to an aircraft in every scramble scene ever shot,
and the way a Darius-lineage cabinet launches you before it lets you fly.

**`live/js/cutscene.js`** — a beat machine, not an animation. What makes a
scramble work is not detail, it is timing: the alarm lands and *nothing* moves,
then everything moves at once, then a door, then you are already going. Each
scene is a list of timed beats and the draw code asks "how far into which beat
am I". Skippable throughout, because a cutscene you cannot skip is one you come
to hate.

Five scenes, all drawn from code in side elevation — silhouettes, one key
light, the beacon doing the colour work:

| Scene | Beats |
|---|---|
| `scramble_stjoe` | quiet · alarm · run · board · doors · roll |
| `scramble_glacier` | same, tighter — a hall, not a hospital |
| `load_scene` | arrive · carry · load · doors · roll |
| `handoff_hospital` | arrive · doors · carry · inside |
| `handoff_air` | arrive · inbound · doors · carry · lift |

The running figure is two-segment legs on a counter-phase cycle with an arm
swing and a vertical bob. At silhouette scale that is indistinguishable from
real running and anything more would be wasted. The patient is a shape under a
blanket — restraint reads better than detail there.

**The ambiguity Douglas reported is fixed structurally.** "We're not really
sure if we're still in the cutscene" was a state problem, so `SCRAMBLE` and
`HANDOFF` are now their own phases rather than something layered over the
drive. The scramble runs *before* the sim starts, so the crew reaching the rig
is literally what hands you the wheel.

**`tools/harness_scenes.mjs` — 141 assertions, all green.** Making the phases
real made the phase graph something that can be wrong, so it is now tested:
every scene runs to completion at 15/30/60/144 Hz, every declared beat is
proven reachable, beat progress is asserted inside 0..1, `past()` is proven
monotonic (a flickering latch would strobe the whole scene), skip always works,
missions route to the right opening and closing scenes, and no phase in the
graph is a dead end or unreachable from SPLASH.

**`package_zips.py` now gates on all three harnesses**, not just the kernel
smoke test.

---

### 2026-07-31 — v0.60 — stable, and it drives

Douglas: *"it renders and is erratic and not really a driving game yet."* Built
a real driving harness (`tools/harness.mjs`) before touching anything, because
the smoke test had been answering the wrong question — it proved the kernel
returned numbers, not that anyone could hold the road.

**Harness: 54 assertions, all green.** It runs an autopilot modelled on a
competent player over the real track, every era, and asserts on holdability,
pace, completion, patient outcome, determinism and frame-rate independence.

**What it found, and what got fixed**

| Bug | Evidence | Fix |
|---|---|---|
| **The camera snapped 20 m, 1.4×/sec** — this was the erraticism, and it was the view, not the physics | camera base and look target both indexed the spline with *integer* station numbers | `posAtMetres()`: everything the camera touches now interpolates continuously, plus a frame-rate-independent exponential follow |
| **The rig slid out from under you** | the camera tracked only 55% of your lateral, so up to 3 m of drift | tracks 90% now; OutRun keeps the car anchored and slides the *road* |
| **The mountainside lay on the road** | the corridor's innermost DEM samples are at ±18 m, often already up the cut bank, so the quad from 0→18 sloped straight over the asphalt | `clampNearRoad()` holds ground near road level within 20 m, then lets it climb |
| **Traffic stuttered in 20 m jumps** | every vehicle's station was rounded | continuous, same as the camera |
| **The patient model was hollow** | a flat-out reckless run scored 0.995 against a clean run's 1.000 | it measured `accel_lat`, the NET of corner and correction — so holding a line perfectly meant the patient felt nothing. Now measures the **cornering load itself**. Reckless now costs 0.609 vs clean 1.000 |
| **120–194 collisions per descent** | yielding traffic moved to −4.1 m while the player held −2.2 m: a 1.9 m gap against a 2.05 m contact threshold, so the ambulance hit *every vehicle it overtook* | yield clears properly, contact threshold is a real two-vehicle half-width, and a 2.5 s per-car cooldown makes one scrape one event |
| UTF-8 mojibake in `main.js` | `Set-Content` re-encoded through the ANSI codepage | `tools/fix_encoding.py`, and it normalises BOMs across `live/` too |

**A correction I owe Douglas.** I read the harness's "nobody finishes" result
and concluded the 92.86 km road was "not an arcade course," and started
chopping it into legs. He pushed back: his mother drove EMT on this route and
made the run in 28 minutes. The arithmetic is his, not mine —

- Glacier (MP 33) → St Joseph is 33.0 mi; 28 min is **70.7 mph** average.
- Artist Point → St Joseph in 28 min would need 122.6 mph, so the 28-minute
  run was the Glacier leg.
- The autopilot was already averaging 60–64 mph.

The pace was fine. **The bug was my 900-second cap in the harness**, asserting
a 33-mile drive should finish in fifteen minutes. Caps raised to the real
thing; every era now completes the full descent, and the harness asserts
against the 28-minute benchmark rather than a number I invented.

**The Glacier leg now runs in 28.9 minutes at 69.6 mph, off-road 0.0%.**

**Missions** (Douglas's ask, kept — as variety, not as a length workaround):
`TRANSPORT` from the scene, `RESPONSE` climbing east to it, `AIR` to the
Glacier landing zone, and the full marathon. `dir = -1` flips curvature, grade
and banking so a climb genuinely drives like a climb, and the kernel is fed a
signed coordinate so traffic works unchanged in both directions.

**Known and not yet fixed:** the autopilot takes ~140 contacts across a full
descent because it makes no attempt to avoid traffic — a human steers around
them. The patient survives it (0.83–0.93), but real avoidance behaviour and a
smarter reference driver are wanted.

---

### 2026-07-31 — v0.52 — the summit band gets populated

Chasing Douglas's Picture Lake note turned up a gap worth more than the note.
A probe of the built furniture found **nothing placed above MP 41** — the
Nooksack Falls powerhouse was the top of the world. Since every aid call
originates between MP 44 and MP 55, the most-driven stretch in the game was
also its emptiest.

**Added to `local_knowledge.json`** (all mileposts approximate, all Douglas's
to correct):
- **Mount Baker Ski Lodge ×3** — like the Chandelier, it burned more than once
  and each incarnation looked different. Three dated entries with deliberate
  gaps, so an era lands on a bare site rather than silently showing the wrong
  building. They still share the generic `lodge` archetype; distinct
  silhouettes are the real work, tracked at ROADMAP 11b.
- **Heather Meadows**, **Picture Lake**, **Chain Lakes trailhead**,
  **Artist Point**.

**Picture Lake, located properly.** Douglas: it is *right in* the ski area —
the second-to-last segment of the highway, around **MP 55**, immediately before
the parking lot people walk from to the Chain Lakes. Moved from my MP 54.6
guess to 55.0, with the trailhead lot at 55.6 as the anchoring landmark.

**Fixes**
- `build_furniture.py` crashed with `KeyError: 'mp'` on the human-readable
  section markers in `local_knowledge.json`. It now skips any entry without
  `mp` and `id`.
- `lake` is not a building archetype. `furniture.js` returned a generic box for
  it; it now renders nothing at all. A marker is honest, a box is not — real
  water is v0.58.

Places on `baker_stjoe`: 15 → 22.

---

### 2026-07-31 — v0.51 — showstopper fix: dispatch threw on SPACE

**Symptom** — pressing SPACE at the dispatch screen threw at `game.js:172`,
propagating through `main.js:215`. The run never started.

**Cause** — `ac_traffic_reset` and the whole traffic + gearbox family were
added to `aid_kernel.c`, exported correctly by `tools/build_wasm.ps1` (the
binary genuinely had all 34 symbols), and implemented in the JS twin — but
`wrapWasm()` in `live/js/kernel.js` was never taught to re-export them. Over
`http://` the wasm path wins, so `k.ac_traffic_reset` was `undefined` at the
exact line that starts a run, while the complete twin sat unused beside it.

This was mine: I extended the kernel in three places and updated two of them.

**Fix**
1. `wrapWasm()` now re-exports every traffic, gearbox and `ac_pole_design_at`
   entry point.
2. Added a `REQUIRED` manifest of the 34 entry points the game actually calls.
   A wasm instance missing any of them now **demotes to the twin at boot with a
   console warning naming the missing symbols**, instead of exploding three
   screens later. Drift between the `.c`, the export list and the wrapper can no
   longer reach the player.
3. Dropped `ac_rand` / `ac_randf` from the wrapper — their C signatures take a
   pointer, so exposing them raw was a misleading API the game never called.
4. `tools/smoke_kernel.mjs` — a node harness that instantiates the real
   `live/aid_kernel.wasm` and performs the exact `startRun()` sequence, then
   drives 1,800 frames. `node --check` cannot catch a missing export; calling it
   can. **This runs before every package from now on.**
5. Inline SVG favicon, removing the last 404 in the load log.

**Verified** — smoke harness green (34/34 exports, 30 s run: 13.93 m/s, 763 m,
gear 4, patient 0.824, sideways-E pole variant resolving at MP 27). Full page
load in Chrome: every asset 200, including `MusicManager.js`, `titlebgm.mp3`
and all three data files. Zero 404s.

**Still unproven:** on-screen rendering. Headless Chrome will not return a
screenshot or a DOM dump in this sandbox, so the visual pass remains your first
run.

---

### 2026-07-31 — v0.50 — first playable, real geodata, real kernel

**Data pipeline (all real, all fetched this session)**

| Source | What it gave us |
|---|---|
| OpenStreetMap (Overpass, ODbL) | SR-542 / SR-9 / SR-20 / I-5 centrelines; 2,751 mapped poles & towers; 115 power lines; 157/235/248 named cross roads; the Nooksack Power Plant (1906, 1.5 MW, Puget Sound Hydro LLC) |
| USGS 3DEP via The National Map (public domain) | 1 m lidar elevation, 69,645 samples on the Baker corridor alone |
| WSDOT public GIS | Legal Speed Limits, milepost-exact — SR-542 is 35 mph MP 46.50–53.97 and 25 mph to MP 57.26 |

**Stages built**

| Stage | Length | Profile | Tightest | Poles |
|---|---|---|---|---|
| `baker_stjoe` Artist Point → St Joseph | 92.86 km | 1533 m → 31 m | 27 m radius | 1,563 |
| `nooksack_sr9` Deming → Sedro-Woolley | 38.50 km | 122 m → 17 m | 54 m radius | 631 |
| `skagit_sr20` Sedro-Woolley → United General | 7.90 km | 18 m → 10 m | 53 m radius | 127 |

**Kernel** — `tools/wasm/aid_kernel.c`, 8.5 KB of WebAssembly via
`clang --target=wasm32 -nostdlib`, plus a JS twin for `file://`. Native parity
battery green under gcc. Owns: OutRun handling, the patient-stability model,
era vehicle envelopes, per-decade gearboxes (4/3/3/4/4/5/6/10 speeds), traffic
AI, era speed-limit ladder, pole design ladder, winter grip, score and rank.

**Systems shipped**

- Flat-shaded DEM corridor terrain (Flight Sim Toolkit / Hard Drivin' register)
  with razor-sharp procedurally-rendered signage over it
- 10 pole head designs, era- and location-correct, with cream `N mile/index`
  plates calibrated to the **N 32/15** anchor
- Sight-distance striping model with crash-accretion era admission
- Period-generic traffic ($10-note idiom), 18% reckless, oncoming lane
- Voxel-shell ambulance with 1024 px raster livery; 3 rig types per decade
  with notional Road & Track spec cards
- Pole Position HUD: 1UP / HI-SCORE / TIME, dual time readout to hundredths,
  tachometer arc, big speed numeral, gear, mph↔km/h toggle
- Patient monitor with live strain trace
- 5-page how-to-play, 50-place score table, initials entry
- On-rails fork handler at Deming
- WebAudio-only engine/siren/road/monitor synthesis
- Music System: `GlacierMusic`, phase bridge `GLACIER_AID_CALL.getState()`,
  **titlebgm = "Sempiternal Skid Canticle"** (Weekly Note Composing Jam 16,
  *Grand Prix*)
- Cascading copyright line — "Beacon Sweep", the lightbar as a text animation
- Press Start 2P vendored locally (OFL), **no font CDN**

**Verified** — every script, `aid_kernel.wasm`, and all three data files serve
200 in a real browser load; all 16 JS files pass `node --check`; the native
parity battery prints green. **Not verified:** on-screen rendering. Headless
Chrome would not produce a screenshot in this sandbox, so the first visual pass
on a real machine should be treated as unproven and is the top of the v0.51
list.

---

## Queued — Douglas's asks, in his words, not yet built

These are all recorded because chat is not the archive. Nothing here was
declined; it is sequencing.

### v0.51 — prove and polish the picture
1. **Visual verification pass** on a real GPU; first-run rendering fixes.
2. Corridor mesh LOD — 150 stations × 15 lanes rebuilt per station may need
   thinning on weak hardware.
3. Orange speed-limit plate colour: Douglas has said "orange" for the limit
   signage several times. Currently drawn as the standard white plate with an
   era-warm grade. **Open question — confirm the intent** (amber plate face vs
   remembered advisory/construction signage) before it is locked.

### v0.52 — the I-5 Harborview run
4. `harborview_i5` stage: routing fails today because I-5's split carriageways
   exceed the 400 m component-bridge tolerance. Needs a per-route gap setting
   and a wider south bbox.
5. Era-correct freeway signage, **including the national 55 for 1974–1987** —
   the kernel ladder already returns it; it needs the stage to exist.
6. Exit-ramp on-rails handling at the I-5 junctions, same handler as Deming.

### v0.53 — the pole line, finished
7. Bespoke pole configurations **around the substations** — correct insulator
   style and wood-strut arrangement where the line lands, distinct from the
   running line.
8. Verify the sideways-**E** heads (design 9) sit on the right stretch toward
   **Al Leavitt's gravel pit**; adjust the MP 25–28.3 window against Douglas's
   memory.
9. Substation yards: **Substation 106** near Graham's, and the **Kendall**
   substation near what is now the Texaco, are placed but generic — give them
   their real arrangement.

### v0.54 — the buildings, era by era
10. **North Fork Restaurant** opposite Graham's, present 1950s–1970s, gone from
    the 1980s. Placed and dated; facade is archetype-derived, not photographic.
11. **The Chandelier** — each rebuild after each fire is its own dated entry;
    the fire years in `local_knowledge.json` are approximate and need Douglas's
    correction.
11b. **Mount Baker Ski Lodge** — same treatment, same reason: it burned down
    several times over the decades and each incarnation looked different.
    Three dated entries now exist (`ski_lodge_1/2/3`) with deliberate gaps
    where the site stood empty, so an era lands on a bare site rather than
    silently showing the wrong building. **The fire and rebuild years are
    approximate and are Douglas's to correct.** Each incarnation currently
    shares the generic `lodge` archetype — giving them genuinely distinct
    silhouettes is the actual work here.
12. **Frosty / Frosty's / Frosty Inn** and **Der Storehausen**, Maple Falls.
13. **La Lomita III** — present only in the 2000s era, absent either side.
14. **Carol's Coffee Cup** near Deming, gone after the mid-90s.
15. The mouths of **The Glen, Mount Baker Rim, Snowater, Snowline**.
16. **SR-547 at Kendall** and **SR-9 north from Nugent's Corner to Everson**.

### v0.61 — cutscenes, and knowing you are in one

Douglas: *"we're not really sure if we're still in the cutscene."* That is a
legibility failure as much as a missing feature — the dispatch screen and the
drive need to be unmistakably different states. Every mission variant gets its
own bookends:

- **Response, from St Joseph** — do the crew get up from their desks and jog to
  the rig? Douglas's question, and the answer decides the whole tone of the
  opening. Needs a decision before it is built.
- **Response, from Glacier** — toned out at the hall.
- **At the scene** — EMTs loading the patient into the back. This is the one
  that makes the game legible: you see *why* you are carrying someone.
- **Arrival at a hospital** — hospital staff taking the patient and moving to
  their notional next step.
- **Arrival at the Glacier L.Z.** — the helicopter crew doing the same, and the
  bird leaving. Pairs with the air-transfer mission.
- **Hard Drivin' crash replay** (Douglas's idea, and the right one): on a
  serious contact, cut to a dissociated exterior camera and replay it. The sim
  is deterministic and the kernel already records the state, so a replay is a
  recording of inputs rather than a special case.

### v0.55 — mission selector
17. Full selector: **origin AND destination**, not only decade — plus the
    **air-transfer** option as a mission type.
18. **Air Transfer mission**: the run ends at the clearing behind the Glacier
    post office, between it and Substation 106, roughly where the funded public
    restroom now stands. Historically used for helicopter transfer, current at
    least through the 1980s. Recorded in `local_knowledge.json` as `glacier_lz`,
    gated 1955–1992.
19. **Helicopter cutscene** at the end of that mission.
20. Aid-call cutscenes generally: the accident scene, seasonal and snowy,
    always above Glacier — MP 44 for ice, MP 55 at the ski area.

### v0.56 — music curation
21. Curate the 30 gameplay slots from **OST-JAM** and, as Douglas specified,
    heavily from **`SoundCloud tracks\320 for COBY`** — the earlier catalogue,
    four-digit track numbers **0573 and up** — **including its "Holding" album
    subdirectories** (`Naděžnъ Holding`, `Tišēešrā Holding`, `Тврьдо holding`,
    and siblings), not just the folder root. Instrumental / no-vocal only.
22. Pull the per-service URLs with the **feature.fm / hearthis.at decoder**
    rather than by hand (`FEATURE_FM_DECODER.md`, currently under Life Of
    Rixlor). Today's DB reuses the verified Psionic Xybots entries.

### v0.57 — the UE5 dual path
23. `ue5/` payload: derived identity skeleton, `ACRouteSubsystem` /
    `ACEraSubsystem`, the **same `aid_kernel.c`** compiled natively, Bridge
    JSON on the same stable IDs, static UHT lint before delivery.
    The FULL zip warns loudly until this lands.

### v0.58 — Picture Lake, and water generally

27. **Picture Lake in summer, as the set piece.** Douglas: the ambulance drives
    the perimeter, the blueberry bushes are in, the colour is rich, and the
    lake surface should be near-photographic in its reflection.

    This is the one place where the game's blunt-terrain / sharp-signage
    contract should be broken deliberately — the lake is the postcard, and it
    earns a treatment the rest of the corridor does not get.

    Picture Lake at the **ski area**, in the Heather Meadows band around
    MP 54–55 — on the critical path of every mountain mission, since that is
    exactly where the calls originate, not a detour.

    **Correction to an earlier note in this file: the lake is NOT in the
    geodata yet.** The OSM extract carries only *Picture Lake Path*, tagged
    `highway=path`, which `build_furniture.py` correctly filters out along with
    the other trails — a footpath should not get a street blade. The water body
    itself was never fetched. It needs a `natural=water` polygon pass.

    A probe of the built furniture also turned up a gap worth naming: **nothing
    at all was placed above MP 41** (Nooksack Falls) until v0.51a. The summit
    band, which every aid call runs through, was the emptiest stretch in the
    game. `local_knowledge.json` now carries the ski lodge incarnations,
    Heather Meadows, Picture Lake as a marker, and Artist Point.

    What it needs:
    - **The perimeter loop as real geometry.** The lake has its own loop road
      off the highway; confirm it in the OSM extract and decide whether the run
      is routed around it or whether it is a scenic branch. If routed, it wants
      the same on-rails junction handler as Deming.
    - **A real water surface.** 3DEP returns water as a flat interpolated
      plane, so the lake bed already arrives at the right elevation and the
      right outline — it does not have to be modelled, only *detected*. Two
      candidate detectors: OSM `natural=water` polygons fetched for the
      corridor, or flatness detection across the corridor ribbon. The polygon
      is cleaner and gives a true shoreline.
    - **Reflection.** A planar reflection pass (render the scene once more,
      mirrored through the lake plane, into a texture) is the honest way to get
      the postcard rather than a fake gradient. It is the one extra draw the
      frame budget should be allowed to spend, and only inside this band. Needs
      a distance/quality fallback for weak hardware, per the LOD work in v0.51.
    - **Season-driven ground cover.** Blueberry and heather as an actual
      material state on the corridor mesh, not just a palette shift: lush green
      in summer, the brilliant red the meadows turn in autumn, buried under the
      snow layer in winter. This wants a per-station ground-cover class rather
      than the current altitude-band colouring in `Renderer.groundColour`.
    - **Season should therefore matter visually**, not only for grip. Today the
      month only feeds `ac_surface_grip`; it needs to reach the renderer.

    Worth noting for scope: this item is really *two* — the lake as a place,
    and water/seasonal ground cover as systems. The systems are what make it
    reusable for the Nooksack crossings and the valley runs.

### Later
24. **1985 DOT drive-up video** — cannot be embedded (not ours to
    redistribute). The allowed use is as a *reference* while encoding the
    roadside inventory, cited in `docs/GEODATA_PROVENANCE.md`.
25. Statutory / DOT striping records for historical single-dotted lengths per
    milepost, if any are publicly obtainable — would replace the derived
    sight-distance model with record where record exists.
26. Road camber and alignment changes over the decades — **Al Leavitt's corner
    being eased**, chicanes altered. Today's geometry is current-day OSM for
    every era.

---

## Standing rules for this project

- **Dual zip every release**: `-itch.zip` and `_FULL.zip`, both verified.
- **Version** `var VERSION` in `live/js/main.js`, bumped `0.01 × magnitude`.
  Started at 0.50.
- **This file is updated in the same interaction as any delivery.**
- **Splash and credits stay short and dry** — provenance lives in `docs/`,
  never on the glass. See `SPLASH_AND_CREDITS_PLAYBOOK.md`.
- **Confidence is labelled.** `tools/geo/local_knowledge.json` marks every
  entry `douglas` / `osm` / `guess`. Nothing invented is presented as record.
