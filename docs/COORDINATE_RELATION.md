# Coordinate relation — forks, cities, hospitals, junctions

**Glacier Aid Call · for every agent · 2026-08-05 (with v5.59)**

Read this as a **map of the game**, not a list of stage IDs. The player
experiences one continuous region: mountains → Nooksack valley → Skagit →
I-5 → border → metro last-miles. Forks, cities, and hospitals only make sense
when their **lat/lon (and track station)** agree at the places they meet.

---

## 1. The patient story in space

```
                    [ SCENE ]
                 incident / condition
                   (on a real road)
                         │
            RESPONSE empty │  TRANSPORT loaded
                         ▼
              [ HOSPITAL / MEDICAL FACILITY ]
                 St Joe · United · Harborview
                 VGH · Abbotsford · hall · LZ
```

- **Scene** is a place on a **surveyed centreline** (usually Baker MP 44–55 for
  home calls; never a foreign stage’s random end).
- **Care** is a **campus or bay** on a stage that owns that facility
  (`STAGES[id].dest`, `careDest`, `AidCity.HOSPITALS`).
- A fork that drops the rig far from both the real junction **and** the care
  geometry is a **logic bug**, even if the stage id is “connected” in a graph.

---

## 2. Coordinate systems in play (one truth, many views)

| Layer | What it is | Where |
|---|---|---|
| **WGS84 lat/lon** | Real-world position on each track sample | `live/data/track_*.json` (`lat`/`lon` ×1e−5) |
| **Station metres `s`** | Distance along that track’s polyline | `s = i * stepM`, length `lengthM` |
| **WSDOT / route MP** | Signed mileposts on some stages (esp. baker) | `track.js` `mpStart` / `mpDir` / `mpSpan` |
| **Frac 0–1** | Fraction of **file** length (not always the mission window) | Forks + STAGE_ENTRY on borrowed stages |
| **STAGE_ENTRY** | Intended landings when changing stage | `live/js/game.js` `STAGE_ENTRY` |

**Danger:** name-indirection stages (`everson_north`, `sumas_north`,
`i5_north_peacearch`, …) **borrow** another file’s full polyline. A `frac`
is of the **whole file**, while missions may only use a **span**. Always
check landings in lat/lon, not only “frac looks fine.”

---

## 3. Corridor skeleton (track ends, ~WGS84)

Rough endpoints from current track JSON (start → end of file order):

| Stage / file | ~Length | Start (lat,lon) | End (lat,lon) | Care / role |
|---|---|---|---|---|
| **baker_stjoe** | 92 km | 48.847, −121.691 (mountain) | 48.772, −122.474 (**St Joe / Squalicum**) | Scene mid-mountain; **St Joe** at west end |
| **nooksack_sr9** | 39 km | 48.823, −122.213 (Deming area) | 48.507, −122.244 (**Sedro**) | Valley; United via SR-20 |
| **skagit_sr20** | 8 km | 48.507, −122.244 (Sedro) | 48.476, −122.336 (I-5 / Burlington) | **United General** west |
| **harborview_i5** | 145 km | 48.774, −122.466 (Bellingham) | 47.604, −122.327 (**Seattle / Harborview**) | Trauma last-mile |
| **kendall_sr547** | 17 km | 48.917, −122.139 (Kendall) | 48.993, −122.265 (Sumas) | Mountain spur |
| **guide_sr539** | 24 km | 48.786, −122.486 (Bellingham) | 49.002, −122.485 (border) | Guide Meridian |
| **peacearch_vgh** | 84 km | (file start) | 49.262, −123.127 (**VGH**) | BC-99 last-mile |
| **fraser_vgh** | 114 km | 49.036, −122.314 | 49.262, −123.127 (**VGH**) | Hwy 1 corridor |
| **sumas_abbotsford** | 25 km | 48.917, −122.138 | 49.036, −122.314 | **Abbotsford Regional** |

Cities sit **on or beside** these centrelines (see `AidCity.CITIES` / strips):
Glacier, Maple Falls, Kendall, Deming, Bellingham, Sedro-Woolley, Burlington,
Mount Vernon, Everett, Seattle, Lynden, Sumas, border towns, Vancouver last-mile
only.

---

## 4. Care facilities (patient must be able to *reach* these)

| Care dest (stage.dest / mission) | Stage that owns it | Approx track position |
|---|---|---|
| **PEACEHEALTH ST JOSEPH** | `baker_stjoe` | West end / Squalicum (~48.772, −122.474) |
| **GLACIER FIRE HALL** | `baker_stjoe` | ~MP 33.4 band (short transport) |
| **UNITED GENERAL** | `skagit_sr20` (via SR-9 south + SR-20 west) | West of Sedro on SR-20 |
| **HARBORVIEW MEDICAL CENTER** | `harborview_i5` | South end / First Hill last-mile |
| **VANCOUVER GENERAL** | `peacearch_vgh` / `fraser_vgh` / `lynden_vgh` / `point_roberts_vgh` | Oak / 12th last-mile (~49.26, −123.13) |
| **ABBOTSFORD REGIONAL** | `sumas_abbotsford` | North end of Sumas–Abby stage |
| Air **LZ** | Baker scene band | Hand-off, not a full hospital |

`careDestination()` and `G.careDest` must stay sticky across forks. Finishing
at “end of wrong polyline” is a regression.

---

## 5. Junctions that must *coincide* in the world

These are the places two roads (or two stage files) claim to meet. In a healthy
build, the lat/lon of both sides of a `STAGE_ENTRY` pair are within a few
hundred metres (one city block to a short approach).

| Junction (fiction) | Stages that meet | Intended landings |
|---|---|---|
| **Deming / SR-9 × SR-542** | `baker_stjoe` ↔ `nooksack_sr9` | baker ~MP **14.56**; nooksack ~frac **0.03** |
| **Nugent’s / SR-9 N** | `baker_stjoe` ↔ `everson_north` | baker ~MP **9.98** |
| **Kendall / SR-547** | `baker_stjoe` ↔ `kendall_sr547` | baker ~MP **22.88** |
| **Sedro / SR-9 × SR-20** | `nooksack_sr9` ↔ `skagit_sr20` | nooksack ~**0.965**; skagit ~**0.06–0.12** |
| **Bellingham / 542 × I-5** | `baker_stjoe` ↔ `harborview_i5` / `i5_north_*` | baker ~MP **2.5** |
| **Lakeway / Exit 253** | `chuckanut_sr11` ↔ `harborview_i5` | chuckanut ~frac **0.96**; I-5 ~frac **0.023** (King/Moore ramps) |
| **Woburn → 542 / St Joe** | `chuckanut_sr11` ↔ `baker_stjoe` | chuckanut end Lakeway×Woburn; baker **MP 0.93** (Woburn/Hannegan; ~3 km N up Woburn) |
| **Cook Rd / SR-20 × I-5** | `skagit_sr20` ↔ `harborview_i5` | skagit west; I-5 ~frac **0.30** |
| **Sumas crossing** | `sumas_north` ↔ `sumas_abbotsford` | north end of US SR-9 / BC-11 |
| **Peace Arch** | `i5_north_peacearch` ↔ `peacearch_vgh` | border |
| **Guide × Pole / Lynden** | `guide_sr539` ↔ `polerd_west` / `lynden_west` | mid–north Guide |

### Measured gaps (re-audited 2026-08-05 v6.28)

Nearest-polyline `STAGE_ENTRY` landings after Chuckanut + Whidbey extension:

| Join | Approx Δ | Notes |
|---|---|---|
| Deming baker ↔ nooksack | **~140 m** | Acceptable |
| Nugent baker ↔ everson | **~25 m** | everson frac **0.001** (was ~0.02 / bad) |
| Sedro nooksack ↔ skagit | **~110 m** | track ends (0.998 ↔ 0.001); **not** frac 0.14×2 |
| Baker I-5 ↔ harborview | **~60 m** | baker frac **0.988** ↔ I-5 **0.003** |
| Cook / Burlington I-5 ↔ skagit | **~20 m** | skagit **0.185** ↔ I-5 **0.278** |
| Chuckanut Lakeway ↔ Exit 253 | **~20 m** | chuck **0.943** ↔ I-5 **0.023** |
| Chuckanut Lakeway ↔ 542 Woburn | **~2.7–3.8 km** | honest hop up Woburn (no street extract yet) |
| Exit 231 Bow ↔ Chuckanut start | **~5 km** | residual; `leftEntry` lands Bow end of SR-11 |

**When you fix a teleport or a “wrong town” after a fork, re-check this table
in lat/lon.** Graph connectivity without spatial coincidence is how the ski-area
dump class of bugs returns.

---

## 6. Mental model for Claude / Grok / any agent

1. **Draw the patient’s path first** (Scene → care), then which stages that path
   uses, then which forks are legal shortcuts — not the reverse.
2. **Every fork edge** needs:
   - a real world junction (or honest named connector),
   - `STAGE_ENTRY['from>to']` whose landing is near that junction in lat/lon,
   - optional reverse entry or mirror fallback.
3. **Cities** are massing on the same centrelines; they should appear when the
   ambulance is near their surveyed MP/frac, not when a bad entry drops you 10 km
   away.
4. **Hospitals** are last-mile geometry on specific stages (`HOSPITALS` in
   `city.js` + stage `dest`). A VIP to Harborview that finishes in Lynnwood is
   wrong even if the I-5 file is “the same road.”
5. Prefer **one shared coordinate check** when adding a fork:
   - load both tracks,
   - compute lat/lon at both entry pins,
   - fail if Δ > ~500 m (tune for rural vs urban).
6. **Also design for voluntary detours and dispatch re-routes** (§9–10). The
   “shortest path” is only the default story; the graph and care list must
   still make sense when the player or the radio changes the plan.

---

## 7. How to re-audit (short)

```bash
# Endpoints + rough STAGE_ENTRY projections (extend as needed)
python -c "..."   # or add tools/geo/audit_coordinate_relation.py later

# Junction MP audit (existing)
python tools/geo/audit_junctions.py
```

After any change to forks / STAGE_ENTRY / track rebuilds: re-open this file and
update §5 measured gaps if you close them.

---

## 8. Tie-in to handoff

Full session handoff: `HANDOFF_v5_59.md`  
Patient fiction: **Scene (incident) → hospital / medical facility**  
Fork contract: **v5.58** SPACE + STAGE_ENTRY (do not regress)  
Voluntary + redispatch: **§9–10 below**

---

## 9. VOLUNTARY DRIVING — every choice the player can make

The road network is **open**. Douglas wanted full logical interoperability:
empty unit out of United can go “wrong” at Nugent’s (Everson → 547 / South Pass
→ Kendall → Glacier) while the proper call path still exists. **ROOKIE never
intercepts** for stage roaming. Design every junction as if the player *will*
take both arms eventually.

### 9.1 What is voluntary (player agency)

| Choice | How it is committed | What must stay true in coordinates |
|---|---|---|
| **Stage fork** (highway ↔ highway) | A/D **arms**, **SPACE takes**; drive past = stay | Landing pin co-located with real junction; never 2%/97% of wrong end |
| **Stay on road** | Drive past fork window, or SPACE with no arm | No stage change; no teleport |
| **Circuitous path** | Chain of forks (e.g. United → west 20 → I-5 north → 542 east) | Every hop has `STAGE_ENTRY`; cities/hospitals appear when near them |
| **U-turn / turnaround** | In-game turnaround / interchange systems | Still on same centreline relation; do not invent a new stage mid-U |
| **Side-road diversion** | **OFF by default** (`SIDE_ROADS_ENABLED = false`) | If re-enabled: spur is local geometry only; rejoin highway; never warp to Baker |
| **Free roam (wrong corridor)** | Fork off home stage while mission sticky | `G.roaming = true`; **no false finish** at end of wrong road |
| **Return to assigned corridor** | Fork back to home / care stage | Clear roaming; re-aim goal toward Scene or `careDest` as appropriate |

### 9.2 Mission sticky vs geometry free

| Sticky (do not silently swap) | Free (player may leave) |
|---|---|
| `G.mission` id / kind | Current `G.stage` / track |
| `G.careDest` until redispatch | Path taken through the graph |
| Scene identity for Baker-scene missions | Detours, backtracks, scenic wrong turns |
| Whether patient is aboard (`G.carrying`) | Which city massing is visible |

**Success** still means:

- **Empty RESPONSE:** arrive at **Scene** (incident), then load / hand-off rules apply.  
- **Loaded TRANSPORT / VIP / post-hand-off:** arrive at a **CARE** place (`isCare`), not “end of polyline.”  
- **Roaming:** open road until back on a stage that **serves** the mission (`stageServesMission`); soft radio only (NORMAL+), never ROOKIE intercept for stage forks.

### 9.3 Voluntary path catalogue (examples that must *work*)

These are not missions; they are **player-possible sequences**. Each hop needs
a real junction + entry pin.

**A. Baker home (Scene ↔ St Joe)**  
- Shortest: stay on `baker_stjoe` end-to-end.  
- Detour south valley: Scene → Deming → SR-9 south → Sedro → (wrong) … then back via Deming or Nugent’s.  
- Detour north: Nugent’s → Everson → Pole/Axton/Lynden west → I-5 → back to Bellingham → 542.  
- Mountain spurs: Kendall 547, South Pass, Silver Lake — out and back to 542.

**B. United General (SR-9 south + SR-20)**  
- Proper: SR-9 south → Sedro fork → **SR-20 west** → United.  
- Voluntary: stay on SR-9 past Sedro (if offered) / go Everson north / take Cook onto I-5 north to Bellingham then 542.  
- Empty RESPONSE reverse: United → east 20 → up 9 → (any fork) → Scene.

**C. Harborview / I-5**  
- Proper: I-5 south last-mile to First Hill.  
- Voluntary: Cook Rd east to Skagit / United; Ferndale connectors to Peace Arch corridor; Bellingham exit to 542 Scene.  
- Northbound twin stage `i5_north_peacearch` shares I-5 geometry — entries must still land at the **Bellingham / connector** end for north, not Seattle.

**D. Peace Arch / VGH / Point Roberts**  
- Proper: border → BC-99 → Oak / VGH last-mile.  
- Voluntary: Point Roberts exclave hop; return to I-5 US; divert toward Abbotsford / Fraser paths if forks allow.

**E. Sumas / Abbotsford / Fraser**  
- Proper: Sumas crossing → BC-11 → Abbotsford Regional or on to VGH corridor.  
- Voluntary: back to US Sumas; link Fraser ↔ Lynden VGH corridors.

### 9.4 Invariants for *any* voluntary choice

1. **No coordinate teleport** — only `requestStage` landings at co-located junctions.  
2. **No false care** — loaded finish only if `isCare(careDest)` and geometry is that campus’s stage.  
3. **No false Scene** — empty-to-scene finish only on the mission’s scene stage / scene station.  
4. **Cities are not destinations** — Sedro, Lynden, Everett massing are landmarks on the way; finishing “in town” without a care facility is wrong.  
5. **Every fork arm is either a real road or “stay”** — null target = stay on road, never a fake stage.  
6. **Difficulty only changes pressure** (redispatch rate, radio anger, frailty) — not whether a physical road exists.

---

## 10. DISPATCH CHANGE-OF-MIND (redispatch)

Dispatch may **change the care destination mid-run** while the patient is
aboard. That is not a new Scene; it is a new **hospital / medical facility**
on the same regional map.

### 10.1 When it can fire (`tryRedispatch`)

| Gate | Rule (current code) |
|---|---|
| Patient | `G.carrying` only — empty RESPONSE is not re-routed to a new wreck |
| Once | `G.redispatched` — one roll per run |
| Difficulty | ROOKIE `redispatch: 0`; NORMAL ~0.08; VETERAN ~0.28; ARCADE ~0.48 |
| Progress | Mid-leg only (~45–75% of leg), ≥45 s elapsed, ≥1.2 km travelled |
| Outcome | Clinical progression (`DX_PROGRESSION`) + ladder pick; or radio “solved” (no change) |

### 10.2 Care set (`CARE` / `isCare`) — only legitimate ends when loaded

| Destination | Role |
|---|---|
| **PEACEHEALTH ST JOSEPH** | Primary Whatcom Level II–class end (Squalicum / Baker west) |
| **UNITED GENERAL** | Sedro-Woolley district (SR-20) |
| **SKAGIT VALLEY HOSPITAL** | Mount Vernon / I-5 exit 226 class divert |
| **HARBORVIEW MEDICAL CENTER** | Seattle Level I trauma |
| **VANCOUVER GENERAL** | Metro Vancouver trauma last-mile |
| **ABBOTSFORD REGIONAL** | Fraser Valley / Sumas path |
| **GLACIER FIRE HALL** | Aid station / short hand-over (not “the scene”) |
| **GLACIER L.Z.** | Aircraft takes over |

**“THE SCENE” is never a care destination.** Code comment: *where you FOUND
them and can never be where you leave them.*

### 10.3 Corridor ladders (`CORRIDOR.*.up` / `.down`)

Redispatch picks a **different** care place on a **corridor-specific** ladder
so a Peace Arch VIP is not ordered to Glacier Fire Hall and a Baker run is not
randomly ordered to Abbotsford without a geographic story.

| Corridor | Typical `up` (worse / higher capability) | Typical `down` (better / nearer) |
|---|---|---|
| **baker** | St Joe → Skagit Valley → Harborview | Glacier hall → St Joe → United |
| **skagit** | United → Skagit Valley → St Joe → Harborview | United / Skagit Valley / St Joe |
| **i5** | Skagit Valley → Harborview → St Joe | St Joe / Skagit Valley / Harborview |
| **peacearch** | VGH → Abbotsford → St Joe | St Joe / Abbotsford / VGH |
| **fraser** / connectors | (see `CORRIDOR` in `game.js`) | same family — BC + Whatcom care |
| **point_roberts** | first-class exclave corridor, not a renamed Peace Arch ticket | |

After a redispatch:

- `G.careDest` updates; **mission id stays sticky**.  
- **`retargetCareGoal`** moves `G.goal` to campus metres on the current
  centreline (`careCampusMetres` — exit MP first, then HELI_PAD, then stage
  terminus). **Never leave goal at the old hospital.**  
- If the new campus is **behind** travel dir → `G.needReverse`, arm
  **over-the-crossroad turnaround** (`armTurnaround('REDISPATCH')` on
  freeways via `INTERCHANGES`; shoulder bay on two-lanes).  
- Freeway reverse **offers** use `reverseOfferAhead` (interchanges), not only
  two-lane `TURNAROUNDS` — otherwise I-5 never prompts U.  
- `armExit` / last mile place **only** at the new campus; never hang EXIT 226
  on Seattle coordinates because goal was still Harborview.  
- Arriving at a **different** care campus while loaded → `bounceWrongCare`
  (full / wave through), retarget, reverse — **not** `finish(true)`.  
- Clock may gain time on longer haul (`worse` or reverse).  
- **Player may still voluntarily fork** — roaming rules still apply if they
  leave the stage that can serve the new care dest.  
- The **new care campus must be reachable** in the coordinate graph (stage +
  entry chain exists). Do not add a ladder name that has no stage geometry.

### 10.4 Dispatch change-of-mind vs player change-of-path

| | **Dispatch redispatch** | **Player voluntary fork** |
|---|---|---|
| Changes | `careDest` (and clinical line) | Current road / stage |
| Keeps | Mission, carrying, Scene history | Mission, careDest (until radio) |
| Coordinate duty | New care campus is a real place on a real stage | Every hop lands at a real junction |
| Finish | At **new** care if loaded | At Scene or careDest when on a serving stage |

Both can happen on the same run (radio upgrades to Harborview; player still
takes Cook Rd “the long way”). The map must support **both**.

### 10.5 RESPONSE hand-off (second leg)

RESPONSE outbound ends at **Scene**. After patient aboard:

- Destination becomes **care** via `returnDest` / `careDestination()` (hall that
  toned out, or stage hospital — never “THE SCENE”).  
- That is a **planned** change-of-mind at the wreck, not mid-leg redispatch.  
- Player can still take voluntary forks on the return; same roaming rules.

---

## 11. Combined checklist (voluntary + radio + coordinates)

When adding or changing anything in the network:

- [ ] Patient: Scene = incident; loaded end ∈ `CARE`  
- [ ] Shortest path works  
- [ ] At least one **silly voluntary** path works (one wrong fork and recovery)  
- [ ] Redispatch ladder only names places in `CARE` with stage geometry  
- [ ] Every fork hop: lat/lon co-location for `STAGE_ENTRY`  
- [ ] Roaming: no false finish; return to corridor re-aims goal  
- [ ] ROOKIE: no stage-fork intercept; redispatch rate 0  
- [ ] No ladder or fork invents a destination that is not a place of care or a real road  

---

*Append dated notes when you close a coordinate gap or add a voluntary route.
Do not claim a junction is “wired” until lat/lon says so. Do not claim a care
divert is “wired” until a stage can actually arrive there.*
