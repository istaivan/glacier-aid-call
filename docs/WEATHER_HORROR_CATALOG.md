# Weather-block “horror” catalog — game corridor (WA + BC)

Anecdotal / news-record sweep **1950s–2020s** for progressive path-block missions.  
**Use for mission design only** — not legal history, not exact recreations of named disasters or victims.  
Sources (public): Bellingham Herald / Cascadia Daily / WhatcomTalk / WSDOT / NWS / HistoryLink / USGS / BC gov flood recovery / Skagit CFHMP / period reporting.

Authority for *where* roads fail still follows the game stack (WSDOT logs, OSM, elevation).  
These stories supply **dispatch progressive failure** beats: first plan dies, then the detour dies.

**Player copy rule:** no named dead, no disaster cosplay of victims — dispatch radio + path geometry only.

---

## Decade sweep (anecdotal “newspaper” beats)

### 1950s — Skagit streets under water

| Date | Story (public memory) | Progressive road beat |
|---|---|---|
| **Feb 1951** | Chinook + warm rain; Skagit near-record at Mount Vernon. West Mount Vernon streets (Front / Division) under water; dike pressure Sedro–Burlington; **Hwy 20 between Burlington–Sedro** in period photos as flood corridor. Concrete Herald: “flash floods… slides, dug out roads.” | Hospital run south on 9/20 dies at the valley floor → long north-around or wait the wall. |
| Mid-century CFHMP series | Skagit repeatedly at flood stage (60+ times in modern counts for the basin memory). | Same ladder every major crest: Nine, Twenty, then only the long way. |

**Mission seed:** `flood_skagit_harbor` already owns this pattern. Optional era flavor: “1951 WALL” brief if decade-gated.

---

### 1960s — timber across the pavement (not water)

| Date | Story | Progressive road beat |
|---|---|---|
| **12 Oct 1962 — Columbus Day / “Big Blow”** | Remnant typhoon → extratropical cyclone. Bellingham airport **98 mph** all-time record. Herald aftermath: collapsed barns, lifted roofs, trees strewn far and wide. Lynden & Ferndale **city parks impassable** for trees. Ferndale HS football: punt sailed *back* over the kicker. Battersby Field grandstand roof onto Girard. Power ~6 days. Ferries shut; Chief Kwina sank at moorings. Birch Bay cabins smashed. County damage >$1M (1962). | **Trees block grid + highway shoulders** — not river overflow. Path kills are reverse/detour, not flood water. |
| BC same storm | Interior W WA / S BC timber blowdown; power/phone chaos. | Cross-border radio noise; detours “if the wires are still up.” |

**Mission seed:** `storm_columbus` — **October only**, high redispatch, tree-block fiction via reverse/detour legs. Tag: `BLOW`.

---

### 1970s–1980s — fans, lakes, coast

| Date | Story | Progressive road beat |
|---|---|---|
| **Mar 1975 / Dec 1982 coastal** | Sandy Point / coastal flood memory (later compared to 2000 event). | Seafront pads under; last-mile abort. |
| **Jan 1983** | Whatcom memory of severe flooding; Lake Whatcom watershed storm often cited; homes/banks in local lore. Lowland development later argued against. | Local grid / Northshore-class cuts; not always Nooksack-mainstem. |
| **1989–90 lead-in** | County flood chronology lists 1989 then the twin 1990s. | Warm-up radio before the big Everson breach era. |

**Mission seed:** optional coastal `storm_sandy_point` on Blaine/seafront stages if staged; else flavor only.

---

### 1990s — Everson → Sumas Overflow becomes doctrine

| Date | Story | Progressive road beat |
|---|---|---|
| **Nov 1990 (twin floods)** | Two Nooksack floods; structures breached near **Everson**; water into **Sumas Overflow / Prairie**. Academic + Ecology memory: *the* modern transboundary template. Spurred cross-border thinking (later TFI). | Everson / SR-9 / SR-544 first → Sumas / Badger / border → Prairie (BC). |
| **20 Jan 1993 — Inauguration Day** | Regional windstorm (Puget Sound worst; 6 WA deaths, ~¾–870k without power). Trees on roads/power. North Sound felt it less than Columbus but same **tree-block** grammar. | Secondary wind module; Jan gate; less Whatcom-specific than 1962. |
| **1995, 1999** | County significant-flood list includes 1995; Baker ski area **record snow** seasons around late 90s. | High 542 / Artist Point winter cutoffs while valley still wet. |

**Mission seed:** Nooksack ladder already in `flood_nooksack_vgh`. Wind: merge with Columbus-class or Jan-only `storm_inaugural`.

---

### 2000s — records and Hanukkah Eve

| Date | Story | Progressive road beat |
|---|---|---|
| **15 Dec 2000** | Sandy Point coastal flood (~20-yr class): 60 homes damaged; logs, bulkheads. | Seafront last-mile. |
| **Nov 2006** | Major Nooksack crest; Nugent’s-class records referenced for years after. | Same Everson–Sumas ladder as 1990. |
| **14–15 Dec 2006 — Hanukkah Eve windstorm** | ~1.5–1.8M without power statewide; trees on roads; I-5 sections closed regionally; foothill / Sedro-class outages noted. | Tree blocks + blackout dispatch; December; combines with flood season if double-stacked carefully. |

**Mission seed:** wind `storm_hanukkah` (Dec) or keep one regional wind module with month weights Oct + Dec + Jan.

---

### 2010s — quiet relative, same map

| Date | Story | Progressive road beat |
|---|---|---|
| Recurring winters | Artist Point / upper 542 seasonal close; county “water over road” on Hemmi / Kelly / Smith class. | Seasonal gates already in weather.js + flood_grid. |
| **Feb 2017** (example) | WSDOT: 542 closed ~5 mi class, snow + trees, crews delayed. | Glacier / upper 542 reverse-only. |

---

### 2020s — atmospheric river as the default villain

| Date | Story | Progressive road beat |
|---|---|---|
| **2020–21 border** | Land border restrictions; **Point Roberts** land-cut from US mainland; ferry / air emphasis. | Policy + weather combo: Tyee / 56 St “closed”; stay peninsula or water. |
| **Nov 2021 PNW floods** | **The big modern stack:** Nooksack → Everson–Sumas → **Abbotsford Sumas Prairie** (lake-bottom reflood); SR-544 damage; hundreds of roads. **I-5 slides S of Bellingham**. Skagit major test of Mount Vernon wall. BC: **Coquihalla (Hwy 5)** 20+ sites, bridges collapsed, Hope cut from Interior; Hwy 1 / 3 / 7 also cut — Metro Vancouver road-isolated from rest of Canada for a stretch. 600k+ farm animals lost on Prairie (news figures). | Full progressive ladder: Nine dies → Sumas dies → Prairie dies → Guide/Lynden only; I-5 plan dies; BC mountain roads not in game — flavor radio only unless Fraser stages exist. |
| **Post-rain 2020s** | City notice: **Hannegan Rd culvert** Bakerview–Van Wyck; detour **Guide + Smith**. | Grid horror already: `flood_grid_stjoe`. |
| **Dec 2025** | Nooksack **above 2021** at Nugent’s class (~150.49 ft peak cited); Sumas/Everson/Nooksack evacuations; **Sumas border closed** (Badger @ Van Buren); Silver Lake Rd mudslides; Kendall slide; levees (Mount Baker Rim, Twin View, Hovander) overtop/damage class. **542 closed Maple Falls ~MP 27.5** then east of Glacier (~MP 35) repair windows; Glacier access cut. Skagit record Mount Vernon (~37.7 ft) but wall held; **SR-9 S of Sedro** near South Skagit Hwy **no detour on Nine**; **SR-20** Collins-class closes. Deming-area house swept (news video) — **do not recreate victims**. | Same ladders, worse radio: “HIGHER THAN TWENTY-ONE.” Glacier stranded → reverse west only. |

---

## Corridor → mission mapping (game stages)

### 1. Nooksack overflow → Sumas Prairie (transboundary)

| Era anchors | Progressive story |
|---|---|
| 1990, 2006, 2021, 2025 | Everson / 9N / 544 → Sumas border / Badger → Prairie / Abby → abort to Guide / Lynden / VGH |

**In game:** `flood_nooksack_vgh` (winter, Feb weight high).  
**Upgrade beat:** mid-mission “PRAIRIE UNDER — ABBOTSFORD DIVERT” after Sumas dies (`storm_prairie_abby` as *extension* or second module).

### 2. Mount Baker Highway (SR-542) cutoffs

| Era anchors | Progressive story |
|---|---|
| Seasonal; 1999 snow; 2017 trees; 2021 debris; **2025 Maple Falls + east Glacier** | Eastbound dies at water/debris; Glacier stranded; Hannegan / Church / Twin Lakes cut with upper 542 |

**Candidate:** `storm_glacier_cutoff`  
**Already hard weather:** `hannegan_high_*` on crest MPs.

### 3. Skagit (Sedro / Mount Vernon / SR-9 / SR-20)

| Era anchors | Progressive story |
|---|---|
| 1951, CFHMP, 2021 wall test, **2025 record + Nine/Twenty closes** | Nine dies → Twenty dies → long north via 542 / I-5 |

**In game:** `flood_skagit_harbor`.

### 4. County grid (Hemmi / Hannegan / Smith / Kelly / Noon)

| Era anchors | Progressive story |
|---|---|
| Every flood season; Hannegan culvert 2020s | Grid dies one-by-one; force Guide / Smith |

**In game:** `flood_grid_stjoe`.

### 5. I-5 / Peace Arch / Blaine

| Era anchors | Progressive story |
|---|---|
| **2021 landslides NB I-5 S of Bellingham**; winter chains / border queues | Freeway plan dies → Guide / back roads |

**Candidate:** `storm_i5_slide` (Harborview or Peace Arch bound).

### 6. Point Roberts exclave

| Era anchors | Progressive story |
|---|---|
| 2020–21 border; seasonal drainage | Land line dies; water/air only (if air armed) |

**Candidate:** on `point_roberts_vgh` — land abort mid-mission.

### 7. Wind (timber, not river)

| Era anchors | Progressive story |
|---|---|
| **1962 Columbus**; 1993 Inaugural; 2006 Hanukkah Eve | Tree blocks; power/radio chaos; reverse/detour without inventing roads |

**Candidate:** `storm_columbus` (Oct primary; optional Dec/Jan weights for other named storms).

### 8. Fraser / Abbotsford / Hwy 1 (BC)

| Era anchors | Progressive story |
|---|---|
| 1894 / **1948** Fraser memory; **2021** Prairie + highway isolation; 2025 repeat | Sumas→Abby dies; divert Lynden; Coquihalla radio flavor only if no Hope stage |

**Candidate:** legs on `sumas_abbotsford` / `fraser_vgh` if staged.

---

## Proposed progressive mission templates (not yet all in code)

Design rules (all modules):

1. **Progressive** — each radio kills the last plan; never invent a road we don’t have staged.  
2. **Season** — flood/prairie: `months: [11,12,1,2]`, Feb weight high; wind: Oct (+ optional Dec/Jan); snow cutoffs: Nov–Mar.  
3. **Minimap short tags:** `FLOOD`, `CUTOFF`, `PRAIRIE`, `BLOW`, `SLIDE`.  
4. **No victim cosplay** in player copy.

### A. `storm_glacier_cutoff` — “GLACIER CUTOFF” (542)

**Anchors:** Dec 2025 Maple Falls MP ~27.5 close; east Glacier MP ~35 repair; Reddit/WSDOT “residents stranded” class; seasonal Artist Point.  
**Season:** `months: [11,12,1,2,3]`, weight Dec/Jan high.  
**Spine (example):**

| Leg | Intent | Radio kill |
|---|---|---|
| 1 | East on 542 toward Glacier / ski / aid | — |
| 2 | Approach Maple Falls band | “WATER ON THE ROAD. MAPLE FALLS. NO ETA.” |
| 3 | Reverse west only | “GLACIER IS STRANDED BEHIND YOU. DO NOT TRY THE CLOSURE.” |
| 4 | Optional: Hannegan / Church abort if mid-run | “HANNEGAN HIGH CLOSED WITH THE HIGHWAY.” |
| 5 | Final pad west (St. Joe / Deming / alternate) | “YOU ARE THE WEST-SIDE CAR. EAST IS DONE.” |

**Weather:** high-FS storm/snow on mountain MPs (share `hannegan_high` grip path).  
**Tag:** `CUTOFF`.

### B. `storm_prairie_abby` — “PRAIRIE UNDER” (Sumas → Abbotsford die)

**Anchors:** 1990 breach doctrine; 2021 lake-bottom return; 2025 Badger @ Van Buren border close.  
**Season:** same as Nooksack flood.  
**Spine:** either **extension** after Sumas leg of `flood_nooksack_vgh` or standalone from Sumas:

| Leg | Intent | Radio kill |
|---|---|---|
| 1 | Sumas border / Badger intent | “SUMAS STILL OPEN — PUSH.” |
| 2 | Into Prairie / Abby class | “PRAIRIE UNDER. ABBOTSFORD DIVERT. DO NOT COMMIT.” |
| 3 | Reverse to Lynden / Guide | “BORDER PERSONNEL EVACUATED. LYNDEN IS THE LINE.” |
| 4 | VGH or US hospital | “YOU BEAT THE OVERFLOW THE LONG WAY.” |

**Tag:** `PRAIRIE`.

### C. `storm_columbus` — “BIG BLOW” (trees)

**Anchors:** 12 Oct 1962 WhatcomTalk/Herald: parks impassable, barns, 98 mph BLI, power days.  
**Season:** `months: [10]` (strict) or `[10,12,1]` with Oct dominant.  
**Spine:** any multi-leg county run (grid or 542→9) where **each radio is timber**, not water:

| Leg | Radio kill |
|---|---|
| mid | “TREES ON HANNEGAN. GUIDE IS SLOWER BUT OPEN.” |
| mid | “NINE BLOCKED AT THE PARK BAND. REVERSE.” |
| late | “POWER OUT. DISPATCH ON BACKUP. STAY ON THE HIGHWAY.” |

No new mesh — reverse/detour only.  
**Tag:** `BLOW`.

### D. `storm_i5_slide` — “FREEWAY OUT”

**Anchors:** Nov 2021 NB I-5 slides S of Bellingham.  
**Season:** flood months.  
**Spine:** Harborview / southbound plan dies at I-5 → force Guide or wait north staging.

### E. Point Roberts cut-off

**Anchors:** 2020–21 land isolation.  
**Spine:** mid-mission “LINE CLOSED — LAND ONLY VIA CANADA” → abort to ferry/air fiction or stay US pads.

### F. Coquihalla / Hope isolation (flavor)

**Anchors:** 2021 Hwy 5 washouts, bridges; 2025 Hwy 3 Hope–Princeton washout weeks.  
**In-game:** radio-only unless Hope/Fraser mountain stages exist. Do not invent a Coquihalla track.

---

## Implemented vs backlog

| Status | Id / idea |
|---|---|
| **In game** | `flood_nooksack_vgh`, `flood_skagit_harbor`, `flood_grid_stjoe`, `hannegan_high_*` |
| **In game (v5.81)** | `storm_glacier_cutoff`, `storm_prairie_abby`, `storm_columbus`, `storm_i5_slide`, `storm_point_roberts` (+ `horror_storm_*` aliases) |
| **Backlog** | Coquihalla/Fraser mountain cut (radio flavor only), coastal Sandy Point, Hanukkah/Inaugural as separate wind variants (Big Blow covers timber grammar) |

---

## Quick “newspaper lead” bank (dispatch flavor — paraphrase freely)

Use tone only; do not paste real victim names or claim exact recreations.

- *“Nooksack higher than twenty-one. Everson, Nooksack, Sumas — evacuate.”* (2025-class)  
- *“Sumas border closed. Water on Badger at Van Buren.”*  
- *“Five-forty-two closed Maple Falls. No ETA. Glacier cut off.”*  
- *“Nine south of Sedro — no detour on Nine. Twenty closed Collins-class.”*  
- *“I-5 northbound slides south of Bellingham. Freeway plan is dead.”*  
- *“Lynden and Ferndale parks impassable. Trees on every grid road.”* (1962-class)  
- *“Prairie under. Abbotsford divert. Do not commit east of the line.”* (2021-class)  
- *“Hannegan culvert out Bakerview to Van Wyck. Detour Guide and Smith.”*  
- *“Silver Lake Road mudslide. Kendall slide. Stay off the fans.”*  
- *“Mount Vernon wall holding — but the valley roads are not.”* (2025 Skagit contrast)

---

## Sources (starting points, not exhaustive)

- WhatcomTalk — Columbus Day Storm Whatcom retrospective (Jack Carver / Whatcom Museum photos)  
- Cascadia Daily / Bellingham Herald — 2021 & 2025 flood & road coverage  
- WSDOT — SR 542 closure/repair notices (Maple Falls, east Glacier)  
- Whatcom County Public Works / Ready — road closures, flood updates  
- Skagit CFHMP / skagitriverhistory.com — 1951 photos (Hwy 20, west Mount Vernon)  
- Ecology WA — Nooksack–Sumas Transboundary Flood Initiative (1990 / 2021 doctrine)  
- BC gov — Coquihalla 2021 recovery; Hwy 3 2025 washout notices  
- NWS / Wikipedia summaries — Columbus 1962, Hanukkah Eve 2006, Inauguration Day 1993, 2021 PNW floods  

*Last expanded: 2026-08-05 — full 1950s–2020s anecdotal sweep for horror mission design.*
