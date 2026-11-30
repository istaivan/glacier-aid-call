# HANDOFF → v5.59 · FOR CLAUDE (continue Glacier Aid Call)

**Glacier Aid Call · Micro Jam 062 SPEED · written 2026-08-05**  
**Baseline: v5.59 shipped dual zips, all packager harnesses green.**  
This is a **runway**, not a rescue. Grok Build session ending here; you pick up cold.

**Ship of record**

| Artifact | Path |
|---|---|
| Itch | `glacier-aid-call-v5_59-itch.zip` |
| FULL | `glacier-aid-call-v5_59_FULL.zip` |
| Live tree | `live/` · `VERSION = '5.59'` in `live/js/main.js` |
| Kernel | `AC_VERSION 559` · twin `ac_version: 559` · wasm rebuilt |
| Build log | `ROADMAP.md` (newest entries at top) |

```bash
# Always ship both zips; never Compress-Archive for itch
python tools/package_zips.py 5.59   # or next version after you bump
# Version bump triad when you ship:
#   live/js/main.js          var VERSION = 'X.YY'
#   live/js/kernel.js        ac_version: function () { return XYY; }
#   tools/wasm/aid_kernel.c  #define AC_VERSION XYY
#   powershell -NoProfile -File tools\build_wasm.ps1
```

---

## 0. WHERE THINGS STAND (one page)

Glacier Aid Call is a **dual-path** on-rails ambulance game: HTML/Three.js +
shared C kernel (wasm + UE5 copy), surveyed roads (OSM + USGS 3DEP + WSDOT),
era-gated roadside, missions with forks across Whatcom / Skagit / I-5 / BC.

**Philosophy:** additive only. Archetypes, not trade dress. Douglas testimony
outranks scraped data when they conflict; survey outranks guess.

---

## 0b. MISSION FICTION — THE PATIENT (non-negotiable)

**Remember this above fork cleverness and scenery.**

Every meaningful run is about a **patient**:

| End of the story | Meaning |
|---|---|
| **THE SCENE** | Incident or condition on the road / mountain / corridor — wreck, medical call, the place care **starts**. |
| **A HOSPITAL / MEDICAL FACILITY** | Where the patient **ends up** — St Joseph, United General, Harborview, VGH, Glacier hall as short transport, air LZ as hand-off to higher care — a real place of care, not a random dead-end of a wrong highway. |

### How the legs map

| Kind | Empty / loaded | From → To |
|---|---|---|
| **RESPONSE** | Empty unit | Station / hospital / hall **→ THE SCENE** (incident) |
| **TRANSPORT** | Patient aboard | **THE SCENE → hospital / medical facility** (`careDest`) |
| **AIR** | Patient aboard | **THE SCENE → LZ** (bird takes them to higher care) |
| **VIP / long-haul** | Patient aboard | Corridor toward a **named care facility** (Harborview, VGH, etc.) — never a fake Baker ski MP as the “scene” |

Code anchors (do not hollow out):

- `fromScene` / `toScene` / `careDest` / `careDestination()` in `live/js/game.js`
- `G.carrying` — true when the patient is on board
- `stageServesMission` — wrong road while loaded = **roaming**, not a false “arrived at care”
- Finish at a **care destination**, not merely “end of whatever stage you forked onto”

### What must stay true when you change forks / missions

1. A **loaded** leg ends at a **hospital or medical facility** (or honest LZ hand-off), not at a scenic overlook or the dead-end of a wrong county road.
2. A **RESPONSE** ends at the **Scene** (incident), then hand-off / return / transport continues the patient story — the Scene is not optional scenery.
3. Forks are open roads for free roam, but **mission success** still means the patient story: scene and/or care, sticky `mission` + `careDest` across stage changes (v5.13+).
4. Never reintroduce “dispatch ticket says ski-area MP, rig is at Peace Arch” or “arrived because the polyline ended.”

If a change makes the patient finish somewhere that is not Scene (when empty-to-call) or care (when loaded), **it is a regression**, even if the road graph is prettier.

---

## 0c. FULL SPATIAL RELATION (coordinates — how to think)

**Do not treat stages as abstract graph nodes.** Acquire (and keep) a sense of
the **full relation in coordinates** among:

| Kind | Role in space |
|---|---|
| **Fork / junction** | Where two roads *physically* meet — Deming, Nugent’s, Sedro SR-9×20, Cook×I-5, Kendall, Sumas, Peace Arch, Guide×Pole… |
| **Cities** | Massing on those same centrelines (Glacier → Sedro → Burlington → metro last-miles) |
| **Hospitals / medical** | Care campuses at real ends of care stages (St Joe, United, Harborview, VGH, Abbotsford…) |
| **STAGE_ENTRY landings** | Must sit **near the same lat/lon** as the junction they claim, not “somewhere on that file” |

**Canonical map + voluntary + redispatch:** `docs/COORDINATE_RELATION.md`
(especially **§9 voluntary driving** and **§10 dispatch change-of-mind**).

### Working rules

1. **Patient path first in geography** — Scene MP/latlon → care campus latlon —
   then which stages and forks that path uses.
2. When adding/changing a fork: load **both** track JSON files, project both
   entry pins to lat/lon, require them within ~**500 m** (tighter in town).
3. Name-indirection stages (`everson_north`, `sumas_north`, `i5_north_*`) borrow
   full polylines — **frac is of the whole file**. Verify in coordinates.
4. Known **large gaps** (Nugent ~9 km, Baker↔I-5 ~10 km, Cook ~7 km in a 2026-08-05
   projection) are **open coordinate bugs** — fix STAGE_ENTRY / spans before
   adding more scenic forks. See `docs/COORDINATE_RELATION.md` §5.
5. Cities and hospitals should “show up” when the ambulance is **near them on
   the centreline**, which only happens if entry pins and MPs are co-located
   with those places.
6. **Voluntary driving is first-class:** every fork arm (including circuitous
   wrong routes) lands at a real junction; roaming never false-finishes;
   return to corridor re-aims Scene or `careDest`.
7. **Dispatch change-of-mind is first-class:** redispatch only retargets CARE
   places (corridor ladders); never THE SCENE; mission sticky; new hospital
   reachable in the coordinate graph.
8. Player detour **and** radio divert can both happen on one run — support both.

Graph connectivity without spatial coincidence is how the ski-area teleport
class of bugs returns. Care ladders without campus geometry are how
arrived-at-nowhere returns.

### 0d. Voluntary choice + dispatch change-of-mind (summary)

**Player:** stage forks (A/D arm, SPACE take); drive past = stay; circuitous
multi-fork roam allowed; mission + careDest sticky; finish only Scene
(empty-to-call) or CARE (loaded) on a serving stage. Side roads OFF by default.
ROOKIE: no stage-fork intercept, redispatch 0.

**Dispatch:** loaded only, once per run, mid-leg; changes `careDest` on corridor
up/down ladders (St Joe, United, Skagit Valley Hospital, Harborview, VGH,
Abbotsford, Glacier hall, L.Z.). Never a new Scene. Full path catalogues:
`docs/COORDINATE_RELATION.md` §9–10.

**Today’s Grok arc (this handoff’s parent session)** moved the game from ~v5.40
playtest complaints through **v5.59**:

| Band | What landed |
|---|---|
| **5.40–5.53** | I-5 half-side, Exit 173, Guide/Bellis, elevated I-5 + WSDOT bridges, Seattle track skyline, **foothills not white towers** |
| **5.54–5.57** | Sedro SR-20 survey strip: industrial park / chair crane, Les Schwab, Food Pavilion, **BK on shoulder**, McD, **A.R.E. A-frame**, **Hometown Pharmacy** |
| **5.58** | **CRITICAL teleport fix** — no more SR-9 → ski-area dumps |
| **5.59** | Modest fork/mission-flow sweep + STAGE_ENTRY fill + reverse paths |

**Harness (packager gate):** smoke + harness\* all green at 5.59  
(`harness_missions` PASS 341 · `harness_faults` PASS 685 · parity 603 · land 1661).

---

## 1. CRITICAL FIX YOU MUST NOT REGRESS (v5.58)

Douglas playtest on 5.55: *south on SR-9 past Rutsatz / Van Zandt → suddenly
ski area westbound on 542.*

**Two root causes, both fixed:**

1. **`requestStage` ignored the junction** — always spawned at 2% or 97% of the
   *new* track with the *old* `dir`. Southbound SR-9 (`dir>0`) + baker ⇒
   high-MP (ski) end, westbound.
2. **Stage forks committed on steer edges (A/D)** — lane-change taps took the
   fork (same class as the v5.11 side-road yank).

**Current contract (do not undo):**

| Piece | Location | Rule |
|---|---|---|
| `STAGE_ENTRY` | `live/js/game.js` | Every real `from>to` has a landing pin (mp/frac + dir + clear) |
| `resolveStageEntry` | same | Mirror fallback if only reverse link exists |
| `requestStage(id, entry)` | `live/js/main.js` | Lands at pin; rejects unknown/same-stage; grace after change |
| Fork UX | `game.js` + `ui.js` | **A/D arms, SPACE takes**; drive past = stay |
| Deming fork | `nooksack_sr9` | frac **0.032** (near Deming), not 0.08 (Van Zandt) |

If a new fork edge is added: **also add `STAGE_ENTRY['from>to']`** or the
player lands mid-stage with a console warn.

---

## 2. SEDRO SR-20 STRIP (v5.56–5.57) — survey pins

Authority: Nominatim + Overpass + NPI/address; `lat` overrides for shoulder pads.
`build_furniture.py` emits optional `lat` from `stage_places`.

| Place | On-stage (approx) | Notes |
|---|---|---|
| Skagit Industrial + **chair crane** | f≈0.01–0.02, lat +42…+48 | East end works; not mid-corridor |
| **Les Schwab** class | f≈0.005, lat −22 | 204 W Moore (just east of stage start) |
| **A.R.E. A-frame** | f≈0.028, lat −18 | **330 SR-20**; skew archetype only |
| Food Pavilion / Cost Cutter | f≈0.061, lat −24 | 530 Crossroads Sq; size succession 1992+ |
| **Burger King** | f≈0.068, **lat −16** | 600 Crossroads Sq — almost on SR-20 shoulder |
| **Hometown Pharmacy** | f≈0.076, lat −18 | 640 SR-20; **open 1997+** only |
| McDonald’s | f≈0.160 | Overpass pin |

Rebuild furniture after `local_knowledge.json` edits:

```bash
python tools/geo/build_furniture.py skagit_sr20
```

---

## 3. PROCESS — READ BEFORE A LONG DAY

**PowerShell / agent freezes** killed seven+ sessions this afternoon. Not
Glacier-only — portfolio law for all DPS games.

| Doc | Role |
|---|---|
| `_playbooks/AGENTIC_SESSION_HYGIENE_PLAYBOOK.md` | **Canonical** — prevent freezes before incident |
| Landing pads | `D:\DPS Phaser Projects\` and `D:\DPS Unreal Engine Projects\` same file |
| `MIGRATION_BATCHING_PLAYBOOK 1.0.md` | Belt hygiene + dual zip law |
| `you have to migrate in AGENTIC not CHAT because LOCAL MACHINE.txt` | Pointer |

**Operating rules (short):**

1. **1–2 features → one package alone** (no parallel geo + zip + UBT).
2. Free RAM often ~5–7 GB on a 32 GB box — packaging is high risk when tight.
3. After freeze: disk zips + `VERSION` are truth; do not re-litigate full transcripts.
4. Ship **itch + FULL** every version (`package_zips.py`), never bare `Compress-Archive`.
5. Prefer new short sessions over mega freeze-recovery chains.

---

## 4. PLAYBOOKS CLAUDE SHOULD KNOW

| Playbook | When |
|---|---|
| `AGENTIC_SESSION_HYGIENE_PLAYBOOK.md` | Every agentic session on this machine |
| `ADDITIVE_IDENTITY_PLAYBOOK.md` | Schema / “don’t invent sentinels” |
| `NATIVE_WASM_3D_PLAYBOOK.md` | Kernel / four-target / package version gate |
| `JPEG_TO_3D_PLAYBOOK.md` | Reference photos → meshes |
| `SPLASH_AND_CREDITS_PLAYBOOK.md` | Player-facing credits (no influence DNA) |
| `docs/GEODATA_PROVENANCE.md` | Survey authority ranks |
| `ROADMAP.md` | Full build log (top = newest) |

---

## 5. NEXT WORK (ordered by value — modest picks first)

### A. Playtest verify (do first)

- [ ] **Patient story:** RESPONSE ends at Scene; TRANSPORT / VIP ends at hospital / care (or honest LZ)  
- [ ] Loaded + wrong fork = roaming, **not** false arrival at end of wrong road  
- [ ] SR-9 south past **Rutsatz** — no teleport; Deming fork only near Deming  
- [ ] Fork UX: A/D arms amber, SPACE takes, drive past stays  
- [ ] Sedro westbound: works → A-frame → grocery → **BK shoulder** → pharmacy (post-1997) → McD  
- [ ] 542 foothills near Picture Lake / ski area — green ridges, not white towers  
- [ ] I-5 southbound half + oncoming still correct after 5.40 fix  

### B. Fork / mission / **coordinate** graph (continue v5.59 carefully)

- [ ] Any new fork edge ⇒ matching `STAGE_ENTRY` **and** lat/lon co-location check  
- [ ] Close **coordinate gaps** in `docs/COORDINATE_RELATION.md` §5 (Nugent, Baker×I-5, Cook, Sedro)  
- [ ] Every TRANSPORT/VIP `careDest` is a **real medical facility** at a real campus position  
- [ ] Cities / hospitals appear when near their centreline pins — not after a 10 km snap  
- [ ] Canada corridors: return paths exist; landings still coarse — tighten in lat/lon  
- [ ] If Douglas reports another impossible sequence, fix **one edge + one entry + one coordinate check**, don’t rewrite the graph  
- [ ] Never “win” because the stage polyline ended while the patient still needs a hospital  

### C. Content Douglas has named (backlog)

- [ ] City-centre **identity** beyond massing placeholders (Lynden Front, Burlington Avon, etc.)  
- [ ] Driveway cars **collidable** (kernel driveway class — still open in older ROADMAP)  
- [ ] Big chair crane era `until` if Douglas confirms it came down  
- [ ] Aircraft night lights / sound  
- [ ] NAS Whidbey / Deception Pass (large; post-jam scale)  

### D. Do not reopen without cause

- Side-road diversions remain **OFF** (`SIDE_ROADS_ENABLED = false`) — free drive like v5.01  
- Additive philosophy — no feature removal to “make room”  
- Archetypes only — no logos / chain colors  

---

## 6. KEY FILES

| Concern | File(s) |
|---|---|
| Version | `live/js/main.js`, `live/js/kernel.js`, `tools/wasm/aid_kernel.c` |
| Forks / missions / STAGE_ENTRY | `live/js/game.js` |
| Stage load / requestStage | `live/js/main.js` |
| Tracks / aliases / lat·lon samples | `live/js/track.js`, `live/data/track_*.json` |
| **Coordinate relation (read this)** | **`docs/COORDINATE_RELATION.md`** |
| Roadside places | `tools/geo/local_knowledge.json`, `tools/geo/build_furniture.py`, `live/js/furniture.js` |
| City / hospitals / skyline | `live/js/city.js` (`HOSPITALS`, `CITIES`), `live/js/render3d.js` |
| Package / harness gate | `tools/package_zips.py`, `tools/harness_*.mjs` |
| Provenance | `docs/GEODATA_PROVENANCE.md` |

---

## 7. SESSION START CHECKLIST (Claude)

```text
[ ] Read this HANDOFF + docs/COORDINATE_RELATION.md + top of ROADMAP.md
[ ] Confirm live VERSION and highest dual zips match (or note gap)
[ ] Free RAM rough check before package_zips
[ ] Patient contract: Scene (incident) → hospital / medical facility — do not hollow out
[ ] Spatial contract: forks/cities/hospitals co-located in lat/lon — not only stage ids
[ ] One concern → implement → harness/package once → ROADMAP entry
[ ] Do not regress v5.58 fork/entry contract
[ ] Dual zip every ship; wasm rebuild if AC_VERSION changed
```

---

## 8. BREADCRUMB LINE (for AURA / multi-agent ledgers)

```
[GAC-HANDOFF v5.59 2026-08-05] dual zips green; patient Scene→CARE hospital;
voluntary forks+roam+redispatch ladders in docs/COORDINATE_RELATION.md §9–10;
fix Nugent/I-5/Cook latlon entry gaps; teleport 5.58; Sedro 5.56–57; foothills 5.53;
next=playtest voluntary+radio paths + close coords; hygiene mandatory.
```

---

## 9. TONE FOR CONTINUATION

Douglas drives the fiction and the junctions. Prefer **measured MPs / OSM /
WSDOT / Nominatim** over invention; when you invent placement, label
`confidence` and say so in ROADMAP. Fix bugs that make the road lie before
adding scenery. Ship both zips. Keep the host alive.

**The patient is the point of the game:** they begin at an **incident or
condition at the Scene**, and they should **end at a hospital or medical
facility** (or an honest air hand-off).

**Space is the other half of the truth:** forks, cities, hospitals, and road
junctions form one **coordinate relation** (lat/lon + station). Wiring stage
ids without co-located landings is how teleports and “wrong town” finishes
return.

**Agency is the third half:** the player may take **any voluntary fork path**
the graph offers (including circuitous “wrong” routes), and dispatch may
**change care mid-run** on corridor trauma ladders. Both must remain coherent
with the map and with Scene→CARE. Read `docs/COORDINATE_RELATION.md` §9–10
until that is in your head.

**You are not starting from a crash.** v5.59 is green. Continue downhill.
