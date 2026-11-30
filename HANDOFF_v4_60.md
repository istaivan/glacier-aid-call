# HANDOFF → v4.60 · GROK BUILD SESSION

**Glacier Aid Call · written 2026-08-05 · for an intense de-borrowing session.**

**v4.55 is shipped, verified, 2,702 assertions green.** Nothing here is a
rescue. This is a *runway*: the hard part is solved, the tooling is fixed, and
what remains is largely mechanical repetition across five more roads.

**The headline: SR-547 IS REAL.** It built at 17.4 km with 3 bridge spans, a
tightest radius of 51 m and a 10.4% max grade — the Reese Hill traverse of
Sumas Mountain. The road that has blocked the de-borrow since the jam is done.

---

## 0. THE PRIZE

Six stages still stand on another road's centreline. `harness_missions` prints
the census every run and **fails on a seventh**:

```
everson_north  ← nooksack_sr9      lynden_west   ← skagit_sr20
sumas_north    ← nooksack_sr9      axton_west    ← skagit_sr20
polerd_west    ← skagit_sr20       i5_north_peacearch ← harborview_i5
```

**Every one of them can now be retired**, because the thing that made it
impossible is fixed. Watch that number count *down*.

---

## 1. WHAT WAS ACTUALLY WRONG — read this, it saves you hours

The de-borrow failed for a year for **one reason, in three layers**:

**Layer 1 — the query asked the wrong question.** `fetch_osm_routes.py` matched
`ref` on individual ways. SR-547 returned **7 ways, 7.8 km of a 17.36 km road**,
because only the *ends* carry `ref=WA 547`. Almost all of Kendall Road is
unref'd and belongs to the route **only through the route relation**. Result: a
route in 4 disconnected components with a **7 km hole**, unroutable, unbuildable
— so it borrowed.

**Layer 2 — the union did not chain.** Adding `rel[...]; way(r);` *inside* the
Overpass union does nothing: within `( … )` each statement writes to the
union's collector, not the default set. The relation has to be captured into a
**named set outside** the union (`->.rt`, then `way(r.rt)`).

**Layer 3 — a relation's ref is not the way's ref.** Ways say `WA 547`; the
relation says bare **`547`** with `network=US:WA`. This is why the fix worked
for SR-539 (7→138 ways), SR-546 (7→50) and SR-544 (7→18) but *not* SR-547.

**All three are fixed.** SR-547 is additionally **pinned by relation id
`3254748`** — the least clever, most reliable option, and appropriate for the
one route that cost the project a borrowed stage.

**The lesson worth carrying:** when a route comes back short, suspect the
*query*, not the data. Check the relation before touching bbox or tolerances.

---

## 2. THE LOOP — repeat per road

```bash
python tools/geo/fetch_osm_routes.py <route>     # expect a big way-count jump
python tools/geo/build_track.py <stage>
python tools/geo/build_furniture.py <stage>
```

**Sanity check each fetch.** A route that returns ~7 ways is the old failure
signature. Diagnose with:

```
[out:json][timeout:120];
rel["type"="route"]["route"="road"]["ref"~"<NUMBER>"](<bbox>);
out tags;
```

Read the relation's actual `ref`, then either widen the pattern or pin the id
in `ROUTES` as a 4th tuple element — that path is already wired.

**Overpass throws 429 and 504 constantly.** The fetcher retries 3× across two
endpoints. Just run it again; it is not your bug.

### Recipes already staged in `build_track.py`

| stage | route | retires |
|---|---|---|
| `kendall_sr547` | sr547 | — **BUILT** |
| `guide_sr539` | sr539 | (new: the Guide) |
| `polerd_sr544` | sr544 | `polerd_west` |
| `lynden_sr546` | sr546 | `lynden_west` |
| `southpass_rd` | southpass | (new: the connector) |
| `silverlake_rd` | silverlake | (new: Maple Falls north) |

Endpoints are **derived, not surveyed**. If a build says `route not connected`,
check the endpoints against the fetched bbox *before* suspecting the data.

---

## 3. THEN RETIRE THE BORROWS

Once a real track exists and its furniture builds:

1. Delete the stage's entry from **`TRACK_ALIAS`** in `live/js/track.js`.
2. Delete its **`mpSpan`** from `MP_SCALE` — spans exist *only* to paper over
   borrowed length. A real road wants a real milepost scale.
3. Point the stage at its own track id.
4. Re-run `harness_missions` — the bound-direction check re-verifies every
   scale against real length automatically, and the borrow census drops.

**`i5_north_peacearch` is the easy one** — it borrows I-5, which *is* I-5, just
different miles. Cut it from the existing pull rather than re-fetching.

---

## 4. WHAT DOUGLAS ASKED FOR, IN HIS WORDS

Unbuilt, in priority order:

1. **"get. all. those. roads. authentic on the same level as SR-542 in ANY way
   lacking"** — the whole of section 2/3 above.
2. **SR-547 + Silver Lake crossings at SR-542 parity** — run
   `fetch_osm_features.py` per corridor, then `build_furniture.py`. SR-542 has
   121 crossroads, 57 mileposts, 13 limit spans; match that depth.
3. **South Pass Road** west off SR-547 into the SR-544/546 net.
   **Cloudy Mountain Pottery is already placed** in `local_knowledge.json` at
   the junction — **SE corner**, which Douglas specified unprompted and which is
   the driver's side *before* the turn coming up from Kendall.
4. **The Guide Meridian full length** — St Joseph → west on Squalicum Lake
   Parkway → north up the Guide → I-5 *or* the border, with west turns onto
   Axton and Pole Road. **The north Bellingham belt is already staged** in
   `local_knowledge.json` under `guide_sr539`, era-gated: single-screen cinema
   1960–1990, Park Bowl 1958–present, older strip frontage dying mid-90s as the
   big boxes open, dairy country north of it throughout. **The era gating is the
   point** — that stretch is a different place in 1965, 1985 and 2015.
5. **Restore the Kendall SR-547 fork** — now that the road is real. It was
   withdrawn because it pointed at `sumas_north`, which starts at Nugent's
   Corner and teleported the player 13 miles onto a different highway. Re-add
   with `turn: 'N'` and target `kendall_sr547`.

---

## 5. THE OTHER BIG ONE: REBUILD THE WASM

`tools/build_wasm.ps1` on a machine with **clang**. This is the single
highest-value command in the repo and needs no thought.

Two finished features are **written, agreed across both paths, and not running**:

- **Car-on-car following and contact.** Cannot be papered over — traffic state
  lives inside the wasm. Right now cars still drive through each other.
- **`ac_pole_design_route`** — the Lynden pole distribution. Currently masked by
  a twin fallback, so it *looks* fine.

The traffic parity test **SKIPs with a printed reason** until the rebuild. When
it starts running, it compares every car's position, lateral and behaviour over
400 steps — and it is sensitive, because car-following couples the whole pack.

---

## 6. STANDING RULES — do not let a fast session erode these

1. **Three version numbers must agree** (`main.js`, `aid_kernel.c`,
   `kernel.js`) and the UE5 kernel copy must be **byte-identical**:
   `cp tools/wasm/aid_kernel.c ue5/Source/GlacierAidCall/Private/aid_kernel.c`
2. **CITIES and STRIPS both contain a key `nooksack_sr9`.** Editing near a
   neighbour rather than seeking past `var STRIPS = {` has put a strip in the
   wrong table **three times**. Place by key.
3. **A fork's side is not a constant.** Declare `turn: 'N'|'S'|'E'|'W'`;
   `sidesFor()` computes left/right from travel direction. A stage driven both
   ways has the same junction on opposite hands.
4. **Douglas's firsthand knowledge outranks the GROK corpus**, which is
   AI-generated and says so in its own header. The corpus outranks inference.
   Label with `confidence`: `douglas` / `record` / `derived` / `guess`.
5. **Archetypes only** — no names, logos or trade dress. Two deliberate
   exceptions: the Dasher, and HOLY SMOKE.
6. **A borrow must be labelled**, and a labelled borrow is a bug with a
   deadline, not a design.
7. **Ship nothing red.** `package_zips.py` runs eleven harnesses as a blocking
   gate. Do not bypass it.

---

## 7. SHIP

```bash
# bump all three version numbers to 4.60, then:
cp tools/wasm/aid_kernel.c ue5/Source/GlacierAidCall/Private/aid_kernel.c
python tools/package_zips.py
```

Expect `DELIVERY OK: both zips for v4.60`.

**Baseline: v4.55, 239 entries, 2,702 assertions, 0 failures.**

**Deliver the itch zip AND the FULL zip on every version bump.** The itch zip is
the deliverable — it must upload to Itch.io and simply play.
