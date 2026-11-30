# HANDOFF → v4.75 · GROK BUILD SESSION

**Glacier Aid Call · written 2026-08-05 · baseline v4.70, shipped and green.**

**v4.70: 247 entries, 2,739 assertions, 0 failures.** Everything below is
verified and packaged. This is a runway, not a rescue.

---

## 0. WHERE THINGS STAND

**SR-547 IS REAL AND PLAYABLE.** 17.4 km surveyed on 3DEP — three bridge spans,
tightest radius 51 m, 10.4% max grade, the Reese Hill traverse produced by the
terrain rather than drawn. It has its own WSDOT milepost scale (0 at Kendall to
10.79 at Sumas), its own furniture, six checkpoints, and the Kendall fork now
leads there instead of teleporting the player onto SR-9.

Also built: **South Pass Road** (12.7 km) and **Silver Lake Road** (7.35 km).
Ten tracks on disk, up from seven.

**Six stages still borrow.** `harness_missions` prints the census every run and
fails on a seventh. Three of the six now have real tracks waiting.

---

## 1. THE FASTEST WINS, IN ORDER

### 1a. Retire the borrows that already have real roads

```bash
# in live/js/track.js: delete these TRACK_ALIAS entries and any mpSpan they
# justified, then point the stage at its own track id
polerd_west  → track_polerd_sr544   (build it: see 1b)
lynden_west  → track_lynden_sr546   (build it: see 1b)
i5_north_peacearch → cut from the existing I-5 pull; it IS I-5
```

`harness_missions`' bound-direction check re-verifies every scale against real
length automatically. **Watch the borrow census count down from 6.**

### 1b. Build the two remaining northern roads

```bash
python tools/geo/fetch_osm_routes.py sr544 sr546      # already relation-aware
python tools/geo/build_track.py polerd_sr544 lynden_sr546
python tools/geo/build_furniture.py polerd_sr544 lynden_sr546
```

Recipes are staged. sr544 came back 18 ways, sr546 50 ways after the relation
fix — both should route.

### 1c. The Guide Meridian, which Douglas asked for by name

```bash
python tools/geo/build_track.py guide_sr539
python tools/geo/build_furniture.py guide_sr539
```

sr539 fetched **138 ways / 840 nodes**. The recipe runs from Squalicum Lake
Parkway north to the border. **The north Bellingham commercial belt is already
written** in `local_knowledge.json` under `guide_sr539`, era-gated: single-screen
cinema 1960–1990, Park Bowl 1958–present, older strip frontage dying mid-90s as
the big boxes open, dairy country north of it throughout. **The era gating is
the point** — that stretch is a different place in 1965, 1985 and 2015.

### 1d. REBUILD THE WASM — still the highest-value single command

`tools/build_wasm.ps1` on a machine with **clang**. Two finished features are
written, agreed across both paths, and **not running**:

- **Car-on-car following and contact.** Cannot be papered over — traffic state
  lives inside the wasm. Cars still drive through each other today.
- **`ac_pole_design_route`** — masked by a twin fallback, so it *looks* fine.

The traffic parity test SKIPs with a printed reason until this is done.

---

## 2. THE BUG CLASS TO KEEP KILLING

Douglas: *"fix all other parallel semantic issues like that."* **Four instances
found and fixed in v4.65 — expect more.**

1. Route table demanded a `ref`; a county road had to invent `NO-SUCH-REF`,
   which produced an Overpass **HTTP 400** with no cache file and no clue.
2. The features fetcher kept a **second** route table — four corridors against
   sixteen — so a road could be fetched and then silently get no features.
3. **A road was a crossroad of itself**: self-exclusion matched the route
   *number*, and most of Kendall Road is unref'd.
4. The travel-order harness assumed mileposts **count down** — true until
   SR-547 arrived with a scale counting up.

**`_playbooks/ADDITIVE_IDENTITY_PLAYBOOK.md`** has the detection questions. The
rule: *if adding a legitimate member requires inventing a value that is not
true, widen the schema.*

**Still suspect, listed in the playbook:** `mp` vs `frac` placement, `fork` vs
`forks`, and `mpSpan` — which exists *only* because of borrows and should vanish
with them.

---

## 3. WHAT DOUGLAS ASKED FOR MOST RECENTLY

1. **THE RIVER.** No water surface exists anywhere yet. `build_river.py` and
   `osm_water_whatcom.json` are ready. He wants it **visible in the ravine with
   flow**, wants it to **glisten**, and wants it **muddy in flood season** — the
   flood state is already in `weather.js`. See the v4.70 roadmap entry; the
   glisten is mostly one trick (a sharp specular of a real sun) and is the
   highest return.
2. **BRIDGE CLEARANCE.** Is the ravine deep enough under every bridge? Deck
   heights are measured and tabulated in the roadmap. **Prime suspect:
   `clampNearRoad()` may be filling the cut in under the deck — bridges should
   be exempt from that clamp.** Applies to Warnick and every creek bridge.
3. **Roundabouts** — all four are mapped and era-gated (Nugent's 2009, Kendall
   2011, Deming 2012, Smith Rd 2015) and the forks are now pinned to their
   surveyed centres. Douglas also wants the one **in front of where Dodson's IGA
   stood before the newer supermarket** — not yet in the data.
4. **SR-547 + Silver Lake crossings at SR-542 parity.** Features are fetched;
   SR-542 has 121 crossroads and 57 mileposts, the new roads have 18 and 3.
   Deepen with `fetch_osm_features.py` per corridor.
5. **South Pass Road into the SR-544/546 net**, with **Cloudy Mountain Pottery
   already placed** on the **SE corner** of its junction with SR-547.

---

## 4. A CORRECTION TO TRUST

**`roadZ` is metres × 4, quantised.** An earlier roadmap entry claimed the DEM
was wrong by a factor of four around Hilltop. **That was my unit error and is
retracted** — Artist Point reads 1,533 m (5,030 ft, correct) and Hilltop reads
136 m (448 ft, correct). **Do not go re-surveying that corridor.**

---

## 5. STANDING RULES

1. **Three version numbers must agree** (`main.js`, `aid_kernel.c`,
   `kernel.js`), and copy the kernel to UE5 before packaging:
   `cp tools/wasm/aid_kernel.c ue5/Source/GlacierAidCall/Private/aid_kernel.c`
2. **CITIES and STRIPS both contain `nooksack_sr9`.** Editing near a neighbour
   instead of seeking past `var STRIPS = {` has put a strip in the wrong table
   **three times**. Place by key.
3. **A fork's side is not a constant** — declare `turn: 'N'|'S'|'E'|'W'`.
4. **Douglas's firsthand knowledge outranks the GROK corpus** (AI-generated, and
   it says so). The corpus outranks inference. Label with `confidence`.
5. **Archetypes only** — two deliberate exceptions: the Dasher, and HOLY SMOKE.
6. **A borrow must be labelled**; a labelled borrow is a bug with a deadline.
7. **Ship nothing red.** `package_zips.py` gates on eleven harnesses.
8. **Both zips every bump** — the itch zip is the deliverable and must simply
   upload and play.

---

## 6. SHIP

```bash
# bump all three to 4.75, then:
cp tools/wasm/aid_kernel.c ue5/Source/GlacierAidCall/Private/aid_kernel.c
python tools/package_zips.py
```

Expect `DELIVERY OK: both zips for v4.75`.
