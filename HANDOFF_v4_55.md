# HANDOFF → v4.55

**Glacier Aid Call · written 2026-08-05 · for Grok Build to pick up and ship.**

Everything in this file is **staged on disk and unexecuted**. A Claude Code
permission-classifier outage (`claude-sonnet-5[1m]` unavailable, `auto` mode
could not adjudicate any command) blocked every shell call, so nothing since
**v4.50** has been validated or packaged.

**Nothing here is known-broken. It is known-UNVERIFIED.** That distinction is
the whole reason this file exists — do not trust it, run the gate.

---

## 0. THE ONE-LINER

```bash
cd "D:\DPS Phaser Projects\SPEED Micro Jam 62 2026-07-31"
node --check live/js/game.js && node --check live/js/input.js && node --check live/js/ui.js && node --check live/js/render3d.js && node --check live/js/signs.js && node --check live/js/furniture.js && node --check live/js/aircraft.js && echo JS_OK
python -c "import json,io,ast; json.load(io.open('tools/geo/local_knowledge.json',encoding='utf-8')); ast.parse(io.open('tools/geo/fetch_osm_routes.py',encoding='utf-8').read()); ast.parse(io.open('tools/geo/build_track.py',encoding='utf-8').read()); print('DATA_OK')"
for f in tools/harness_*.mjs; do echo "--- $f"; node "$f" 2>&1 | tail -2; done
```

If all three come back clean, go straight to **section 3 (SHIP v4.55)**. The
geo work in section 4 is a *separate, riskier* release — **ship 4.55 first.**

---

## 1. WHAT IS STAGED, FILE BY FILE

### Code — expected to pass with no further work

| file | change | risk |
|---|---|---|
| `live/js/input.js` | `KeyU → 'uturn'` in MAP; `s.uturnEdge` exposed | low |
| `live/js/game.js` | `TURNAROUNDS` table + `turnaroundAhead()`; undivided branch of `armTurnaround()` now uses a real named site; player U-turn commit block in `step()` | **medium — largest insert** |
| `live/js/ui.js` | `'U .............. U-TURN'` added to the CONTROLS page | low |
| `tools/harness_faults.mjs` | `frameLocalCheck()` strips comments **before** slicing | low, and it *fixes* a red |

### Geo tooling — staged, needs network to exercise

| file | change |
|---|---|
| `tools/geo/fetch_osm_routes.py` | relation-aware query; pinned relation id support; `southpass` + `silverlake` routes; way dedupe |
| `tools/geo/build_track.py` | five new recipes: `guide_sr539`, `polerd_sr544`, `lynden_sr546`, `southpass_rd`, `silverlake_rd` |
| `tools/geo/local_knowledge.json` | new `stage_places` blocks for `guide_sr539` and `kendall_sr547` |

---

## 2. THE ONE CHANGE MOST LIKELY TO NEED A SECOND LOOK

`live/js/game.js`, in `step()`, immediately **above** the comment
`/* THE FORKS. Plural, now.` — around line 2216:

```js
if (!G.turn && !G.junction && G.phase === PHASE.PLAYING) {
  var ta2 = turnaroundAhead(t, G.distance, G.dir);
  ...
}
```

Verified by eye: `turnaroundAhead` and `armTurnaround` are **hoisted function
declarations** so order of definition does not matter; `t`, `input`, `PHASE`
and `say` are all in scope at that point. `node --check` will confirm.

**If `harness_faults` reports `game step declares 'now'`** — that is a FALSE
POSITIVE and the fix is already staged. The scanner used to slice 40,000 chars
and strip comments *afterwards*; a large enough insert pushes the boundary into
the middle of a block comment, leaves an unterminated `/*`, and scans prose as
code. Every `now` in `game.js` is inside a comment. If it still fires, the
`frameLocalCheck` edit did not land — re-apply it.

---

## 3. SHIP v4.55  ← DO THIS FIRST

**Three version numbers must agree or the packager refuses.**

```bash
# 1. bump all three
#    live/js/main.js        var VERSION = '4.55';
#    tools/wasm/aid_kernel.c  #define AC_VERSION 455
#    live/js/kernel.js      ac_version: function () { return 455; },

# 2. the UE5 copy must be byte-identical, or the gate blocks delivery
cp tools/wasm/aid_kernel.c ue5/Source/GlacierAidCall/Private/aid_kernel.c

# 3. package (runs all 11 harnesses as a blocking gate)
python tools/package_zips.py
```

Expect `DELIVERY OK: both zips for v4.55` and **238 entries** in the FULL zip
(`aircraft.js` joined at v4.50).

### v4.55 release note

- **U-turn key.** Player commits with **U**, then the manoeuvre plays on rails.
  Turnarounds are at real named places — **Wickersham** on SR-9 among them.
- **The undivided branch of `armTurnaround()` existed but nothing ever called
  it** — only divided stages reached it. That is why two-lane reversals never
  worked.
- **`harness_faults` false-positive fixed.**

---

## 4. THE GEO WORK — separate release, v4.60

Needs network. **Do not let this block v4.55.**

### 4a. Fetch

```bash
python tools/geo/fetch_osm_routes.py sr547 sr544 sr546 sr539 southpass silverlake
```

**Expect roughly:** sr547 **~23 ways / 17.26 km** (was 7 / 7.77 km),
sr539 ~138, sr546 ~50, sr544 ~18.

**If sr547 still returns 7 ways**, the pinned relation is not being honoured.
Verify by hand — this query is known-good and was run successfully:

```
[out:json][timeout:120];
rel(3254748);
way(r);
out geom;
```

Overpass throws intermittent **429** and **504**; the fetcher retries three
times across two endpoints. Just run it again.

### 4b. Build

```bash
python tools/geo/build_track.py kendall_sr547 guide_sr539 polerd_sr544 lynden_sr546 southpass_rd silverlake_rd
python tools/geo/build_furniture.py
```

**Success looks like** `route not connected` **disappearing** for
`kendall_sr547`. Previously: `4 components; bridged 0 (none); 3 left aside` —
caused by a **7 km hole** between Kendall Road and Reese Hill Road, because
most of Kendall Road is unref'd and belongs to the route only via the relation.

Endpoint coordinates in the recipes are **derived, not surveyed**. If a build
reports `route not connected`, check the endpoints against the fetched bbox
before assuming the data is bad.

### 4c. Then, and only then

Delete the matching `TRACK_ALIAS` entries in `live/js/track.js` and the
`mpSpan` values that exist only to paper over them. `harness_missions` prints a
**borrow census** every run and **fails on a seventh borrow** — it should count
*down* from 6 as these land.

---

## 5. WHAT IS DELIBERATELY NOT DONE

- **`aid_kernel.wasm` is still stale.** Car-on-car following/contact and
  `ac_pole_design_route` are in the C and in the twin and **do not run**. The
  pole function is papered over by a twin fallback; the traffic model **cannot
  be** — state lives inside the wasm. Needs `tools/build_wasm.ps1` on a machine
  with **clang**. The traffic parity test SKIPs with a printed reason until then.
- **Driveway cars are not collidable.** You can drive through one. Left visible
  rather than faked — borrowing a traffic slot would make the kernel and the
  renderer fight over the car's position, which is the v2.57 desync bug.
- **Kendall SR-547 fork is withdrawn**, not re-aimed. It pointed at
  `sumas_north`, which begins at Nugent's Corner — taking it teleported the
  player thirteen miles onto a different highway. **Restore the fork only after
  `kendall_sr547` builds**, with `turn: 'N'`.

---

## 6. STANDING RULES — do not let a build erode these

1. **Three version numbers must agree** and the UE5 kernel must be byte-identical.
2. **CITIES and STRIPS both contain a key `nooksack_sr9`.** Editing near a
   neighbour instead of seeking past `var STRIPS = {` has put a strip in the
   wrong table **three times**. Place by key.
3. **A fork's side is not a constant** — declare `turn: 'N'|'S'|'E'|'W'` and let
   `sidesFor()` compute left/right from travel direction.
4. **Douglas's firsthand knowledge outranks the GROK corpus**, which is
   AI-generated and says so. The corpus outranks inference.
5. **Archetypes only** — two deliberate exceptions: the Dasher, and HOLY SMOKE.
6. **A borrow must be labelled**, and a labelled borrow is a bug with a
   deadline, not a design.

---

## 7. IF SOMETHING IS RED

Ship nothing red. `package_zips.py` runs all eleven harnesses as a **blocking
gate** and refuses on any failure — that is intended; do not bypass it.

Last fully green state: **v4.50**, 2,702 assertions, 0 failures.
