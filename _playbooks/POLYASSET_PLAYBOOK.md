# Polyasset Playbook — extra file formats in a browser zip

## 2026-11-07 — polyasset 1.35.0 (vork: the official headless 3D/VFX renderer, called and never vendored; a GitHub check on every call and clean, licence-gated upgrades; the general forecaster; Gentle and the easy button)

Grok installed vork 0.1.0 on `D:\toolchains\vork` and hit its weekly limit before polyasset could call it.
1.35.0 finishes that: `polyasset vork` (status · check · upgrade · render · turntable · scenes · guard · run ·
learned · license · baseline), which checks GitHub for a newer vork **every call**; the first such check found
0.2.0 and did the clean upgrade, with its learnings folded back in. New general modules: `forecast.py` (how
long, how much RAM, and a caution when a job is slow even for the tool) and `gentle_glue.py` (Gentle and the
easy button for any heavy verb). `suggest` names vork for glTF models; `doctor` shows pending vork learnings.
Doctrine: **§vork**.



## 2026-10-31 — It's Time To Get Catty! v5.22 / polyasset 1.33.0 (16-Bit SNES Wingcat Breeds, Asymmetric Option Projectiles & Hidden Codicil DSP)

Extended `polyasset/shmup.py` (`wingcats` kit, 15 new procedural kinds -> 43 total STG visual/CAD/DSP kinds across 5 kits) for 16-bit SNES pixel-art companion escorts, asymmetric sub-weapons, and hidden easter-egg codicil systems:
- **Visual & CAD (`snescat`, `optshot`, `codicilsigil`, `optarray`)**: `render_snes_breed_frame(breed, frame)` paints crisp 2×-integer-scaled `16×16 -> 32×32` 16-bit Super Nintendo pixel-art cat pilot heads across 8 breeds (Siamese, Calico, Russian Blue, Orange Tabby, Tuxedo, Persian, Bengal, Scottish Fold) and 10 cycling animation frames (indexed DOI native); `render_option_projectile(0..23)` paints 8 breed-exclusive regular shots, 8 breed-exclusive kitten-missiles, and 8 hidden easter-egg codicil tokens (QOI / DOI native); `optarray` drafts an AutoCAD R12 DXF 8-Option orbital & Whisker-Canopy multi-lock web diagram.
- **11 Deterministic 48 kHz Option & Secret-Codicil DSP Kinds**: `optpickup`, `optform` (grain-aligned GLD), `codicilchime`, `boomerclaw`, `confettipop` (GLD), `billiardping`, `buzzbiscuit`, `steplaser` (GLD), `staticpuff`, `pouncefang`, and `purrhalo`.


## 2026-10-31 — It's Time To Get Catty! v4.86 / polyasset 1.32.0 (2000s Raizing / Eighting & Cave Vertical Shooter Suite)

"We play a wide open system": previously `polyasset/create.py` carried twenty feudal/4X strategy kits (`dominion`..`chronicle`), space-sim PBR/IR tools (`photoreal.py`), and RPG music-variation/stem engines, yet zero procedural generators or kits for arcade vertical shoot-'em-ups, and `cli.py`'s `_guess_version()` missed `CATTY_VERSION` in `live/main.js`. Added `polyasset/shmup.py` (wired into `create.py` across four new kits: `shmup`, `pinkstorm`, `ordnance`, `rpsarsenal`):
- **6 Visual STG Kinds** (PNG twins paired): `danmaku` (QOI white-core / chromatic-corona / dark-rim projectile strip), `warhead` (indexed DOI tandem cold-launch & subdividing MIRV missile), `capsule` (indexed DOI synchronized color + outer bezel + inner weapon-glyph cycling power-up), `blaststrip` (QOI 5-frame quantized pixel-art detonation strip), `ordfont` (8×8-tile TLD military-stencil split-horizon ordnance numeral ledger, 27% of PNG), and `stgmedal` (indexed DOI dark-vignette mastery emblem).
- **2 Layered AutoCAD R12 DXF Vector Schematics**: `gunship` (heavy boss hull, 3 crew stations, 4 cold-launch missile pods, 2D Lissajous flight envelope) and `mirvplot` (two-stage subdividing ordnance diagram for `(a)` ballistic→homing and `(b)` homing→ballistic split cones + intercept arc).
- **20 Deterministic 48 kHz Arcade DSP Audio Kinds** (DOA 4-bit IMA ADPCM at 25% of WAV for continuous FM/sub-bass sweeps; grain-aligned 440-sample GLD at 27%–32% of WAV for repeated-pulse bursts): 8 shot-discharge synthesizers (`vulcan`, `prismrail`, `phaseripple`, `plasmalash`, `steppedarc`, `helixcoil`, `harploom`, `chakramgyre`), 6 missile-ignition synthesizers (`houndrack`, `coldtorpedo`, `sonarmortar`, `arcseeker`, `netbeacon`, `gyreboom`), 4 scaling warhead-explosion tiers (`flakpop`, `warheadhit`, `mirvblast`, `machboom`), and 2 Rock-Paper-Scissors matchup cues (`armorcrunch`, `armorplink`).
- **`_guess_version()`**: inspects `(?:[A-Z0-9_]+_)?VERSION` in `live/main.js` / `ItchWeb/static/main.js` and `"version"` in `export-metadata.json`.


## 2026-10-12 — Riders of the Nine Planes 8.60 / polyasset 1.28.0 (Feudal 4X Grand Strategy Sweep)

Invented twenty new procedural kinds across four strategic kits (`hierarchy`, `tactics`, `affinities`, `chronicle`) expanding the 4X Great Game suite to fifty-seven matched pairs (114 files). Native formats enforce the polyasset twin rule with 100% browser-safe PNG/WAV counterparts:
- **Political Hierarchy & Cadastre**: `kind_hegemony` (DXF) diagrams the 3-layer political unit hierarchy (Planar Hegemony -> Regional Duchies -> Municipal Burgage charters) with full vector line and text layout; `kind_investiture` (DOI) provides three-tier wax-sealed letters patent; `kind_edict` (DOA) and `kind_senate` (GLD) deliver legislative soundscapes; `kind_coronation` (DOA) provides investiture brass fanfare.
- **Tactical Doctrine**: `kind_phalanx` (DXF) drafts Call to Power 4-row tactical battleline formations (Shock, Battleline, Skirmish, Arcana); `kind_battlemap` (DOI) maps four-band echelon staging fields; `kind_tactics` (GLD) generates multi-stack marching cadence alongside `kind_insurgency` (DOA).
- **Affinities & Relics**: `kind_manawheel` (DXF) produces Fall from Heaven 2 / MoM 9-plane mana sphere affinity enneagrams with cross-polarity chords; `kind_relicbox` (DOI) renders arcane gemstone reliquaries; `kind_relic` (DOA) and `kind_conduit` (DOA) synthesize holy shimmer and dimensional warp flux; `kind_goldenage` (DOA) produces triumphant harp arpeggios.
- **Chronicles & Edge Pressures**: `kind_powergraph` (DXF) charts Civ 1/2/3 multi-faction demesne power curves; `kind_council` (DXF) plots the Civ 2 5-advisor debate dais; `kind_armageddonseal` (DXF) maps FfH2 edge pressure dials with Blight/Wrath markers; `kind_tribute` (GLD) and `kind_espionage` (GLD) generate casket slam and lockpick audio.
All 45 feudal/4X kinds pass unit tests in `polyasset/tests/test_kits.py`; all 57 pairs staged cleanly for zero-mutation UE5/Aura execution.


## 2026-10-06 — Wording Well 2.40 / polyasset 1.26.10

`doctor` reported `doa.js` and `gld.js` as honesty debt ("the glue never loads it") on a game whose `arcade.js` imports `'./polyasset/' + format + '.js'` with the formats as literal lists, and whose muted browser probes play through both decoders. Every computed import was debt before. A bounded computed import now counts: literal prefix ending in `polyasset/`, literal extension suffix (or a template literal of the same shape), and the stem as a quoted literal in live code. Comments, help strings, `fetch` and an unnamed stem still do not count; seven cases in one regression; sixteen shared tests pass. The game's badge sheet (15 cells) and flash atlas (7 rows) were rebaked from its painters: SLD bank 1,485 bytes versus 3,034 PNG, QOI 974/1,750 versus PNG 1,019/2,015, DOI and TLD larger and not shipped. Five new DOA voices hold 17.4–22.4 dB SNR beside their WAV twins.

## 2026-10-06 — Wording Well 2.20 / polyasset 1.26.9

TLD decoding previously trusted dimensions/body sizes and ignored version/channel metadata, allowing malformed or oversized allocations and invalid tile indices. Python and browser decoders now validate exact lengths, positive dimensions, version/channels, uint16 indices and a 16 MiB output ceiling before allocation; the producer enforces matching limits and complete RGBA input. Typed-array views retain their offsets. All fifteen shared tests pass. An actual SLD bank serves two existing game atlases at 1107 bytes versus 2258 PNG bytes, with exact pixel parity. The flame TLD is 1424 versus PNG 389; study GLD is lossless at 10653 versus WAV 10628, explicitly larger brag choices. Ordered runtime cascades retain QOI/DOA then PNG/WAV; both consumers share one SLD load. Real muted probes separately exercise normal, all-missing, corrupt-primary and all-codec-failure routes.


## 2026-10-06 — Wording Well 2.00 / polyasset 1.26.8

GLD encoding could accept zero, fractional or oversized grains until division/struct packing failed, and could create outputs exceeding the decoder's sample limit. The producer now validates header ranges and padded output size before encoding. Thirteen shared tests pass, including valid round trips and invalid producer sizes. New combat/flame atlases retain pixel-identical PNG twins; three new DOA voices retain WAV twins and independent quality receipts. QOI is 838/890 bytes for badges and 1341/1368 for flashes; the flame QOI is 400/389, an explicitly larger brag file. Missing and corrupted optional assets retain real renderer/playback fallbacks.


## 2026-10-06 — Wording Well 1.90 / polyasset 1.26.7

GLD's browser decoder previously ignored the version byte, used signed counts, and could silently fill truncated grains with zero samples or allocate an enormous declared output. JS and Python now validate the exact body length, nonzero rate/channel/grain dimensions, version and sequence indices before decoding, with a 16,777,216-sample ceiling. Typed-array views retain their offsets. Twelve shared tests pass; actual corrupt GLD playback reaches WAV without disturbing DOA voices. The repeated-grain ember cue is PCM-identical to its WAV twin: 933 versus 7,084 bytes (denominator WAV). Brag mode is explicit; bigger DOI/TLD badge candidates remain scratch, with QOI 703 versus PNG 786 adopted. Decoder copies match byte for byte.


## Astra asset tailings (user clarification, 2026-09-27)

Explicitly authorized end-of-window **tailings** mean generating requested assets and
wiring them through existing consumers, not inventing new game mechanics. Radio
portrait replacements/cast expansion and established ship-surface material work are
examples. Follow MIGRATION_BATCHING_PLAYBOOK §Astra tailings for meter checks and the
detached-shipping reserve. Keep the acceptance gates below: a generated sheet is not
accepted until its actual extracted crops and runtime use are checked. Do not stop at
an acknowledgement, ask again for already-given authorization, or call an unwired
asset shipped.

## Created method: measured portrait crops and acceptance gate (FOTF, 2026-09-26)

Codex implemented this method after radio faces visibly straddled two painted rows.
An imagegen prompt saying "4 x 8" is not evidence of equal cell heights: FOTF's
civilians sheet drifted almost half a face by its last row. Keep the source art;
repair its crop metadata before considering replacement generation.

1. Declare every delivered sheet in `live/portrait-layout.js`, including reference
   dimensions and grid size. Measure painted seams; use explicit `x`/`y` boundary
   arrays for irregular grids and `rects[tile] = [x,y,w,h]` for individual framing.
   Preserve heads/ears and avoid squashing an oversized torso row into a square.
2. Serve the project root over HTTP and open `tools/portrait_atlas_review.html`.
   Review **every extracted tile**, not only the intact sheet: green boxes are
   production crops; red lines are the old equal grid. Preview measured Y edges,
   then copy accepted metadata into the module. It never silently rewrites art.
3. All renderers use `portraitRect()` normalized coordinates: native WebP, packed
   DOI, SVG, Nuance, and the talking head's cloned image layers. Correct metadata
   overrides saved rows/columns while keeping the person's tile and nuance code.
   Include crop coordinates in caches; inset seams to prevent filtered edge bleed.
4. Run `npx electron tools/eval_probe.cjs tools/probe_portrait_layout.js --init
   --wait 8000 --mute-audio --shot tools/_perf/portrait_layout_cells.png`.
   Require `bad:[]`, `frameErrs:0`; inspect the shot. The probe compares actual SVG
   pixels with Canvas source crops, checks decoded native/packed dimensions,
   saved identities, real comms presentation, and high-confidence painted seams.
   Contrast detection is a review aid, not an image recognizer: feathers/collars
   can mimic seams, so inspect flagged rows and never blindly move boundaries.
5. After visual review AND that probe, certify the named sheets with
   `node tools/portrait_asset_gate.mjs --record-reviewed <atlas> ...`.
   `docs/portrait-masters/LAYOUT_REVIEW.json` binds approval to both the art SHA-256
   and crop metadata hash. `node tools/portrait_asset_gate.mjs` rejects unregistered,
   missing, changed, or uncertified art. `ship_all.ps1` runs this gate even when
   smoke is skipped; smoke separately includes `portraitLayout.selfCheck()`.
6. For future image generation, request consistent eye lines, safe space around
   ears/crests, and equal cells, but repeat this acceptance procedure regardless.
   If no crop can isolate an intact head (merged cells, missing anatomy), generate
   a replacement using the approved reference and preserve the original master;
   record its prompt/provenance and recertify. Never hide bad slicing with Nuance.

Validated initial repair: civilians, cabinet-6, and open-channel measured rows;
the last civilians row uses four square head crops rather than compressed torsos.
This method does not guarantee semantic/anatomical quality without human inspection.

**v1.20 (2026-09-10) adds the five field notes at the foot of this file: a
format that shipped for seventy versions unread, a generated glue that cannot
hold a local fix, `--pack` and the loaders that did not know, a refusal list
that was only a list of names, and two pictures doing the work of sixteen.
v1.7 · 2026-08-13 · sibling of `POLYGLOT_ITCH_PLAYBOOK`. Born the day
the game was already polyglot and the next honest showcase was not
another language, it was another *kind of file*. v1.1 is the
web-primary / UE5-parallel / Electron-later floor. v1.2 adds
**create / invent** — weird assets from a seed, nothing prior. v1.3–v1.6
add CAD / dawn / id-era / OLAP cubes / cute advanced math. v1.7 adds
**better vs brag** — the tool names the motive, Douglas chooses it.
v1.8 makes the browser able to read every format the graft ships, and
writes down the two standing rules: **every game is a recursion** and
**console over GUI**. **Need vs brag** (v1.16, 2026-08-15) is the third motive: a need run
may invent formats from papers and niche compression tricks. First
invention: **`.sld` Sprite Ledger**. `--why need` and `polyasset bank`
ship.**

© 2026 Douglas P. Stoothoff · **Philosophy: additive only. The itch zip
is still a web browser game. The PNG / WAV / MP3 twin is the fallback.**

**Landing pads — keep in sync:**
`D:\DPS Phaser Projects\POLYASSET_PLAYBOOK.md`
`D:\DPS Unreal Engine Projects\POLYASSET_PLAYBOOK.md`
`D:\DPS Polyasset UE5 Tool\POLYASSET_PLAYBOOK.md`
Game copies: `<game>/_playbooks/POLYASSET_PLAYBOOK.md`

Related: `POLYGLOT_ITCH_PLAYBOOK` · `MUSIC_CONVERSION_PLAYBOOK` ·
`WEB_TO_UE5_MODERNIZATION_PLAYBOOK` · `REMASTERING_PLAYBOOK` ·
`MULTI_ENGINE_REMASTER_PLAYBOOK` · `NATIVE_WASM_3D_PLAYBOOK` ·
`TOOLCHAIN_REGISTRY.md` · `SPLASH_AND_CREDITS_PLAYBOOK` ·
`AGENTIC_SESSION_HYGIENE_PLAYBOOK`

Tool: `D:\DPS Polyasset UE5 Tool\polyasset` · launcher `tools\polyasset.ps1`

**Agents (Claude Code, Grok Build, Aura, Codex, Cursor, any other game LLM):**
read **§Standing rules** and **§When to suggest** before you invent a
format or run a convert over a whole catalogue.

---



## THE THOUSAND-FILE CAP — pack, do not cut

**itch.io caps an HTML5 upload at 1000 FILES.** Not megabytes: files. A project
that keeps multiplying its asset corpus — and these projects do, because the
brief keeps asking for more — will hit it, and it will hit it at PACKAGING time,
which is the worst moment to discover a structural problem.

Anjin Bay v1.90 hit it at **1,566**: 980 rasters, 220 heightfields, and the house
formats. The instinct is to generate fewer assets. **That is the wrong answer.**
Stop paying a file per asset instead:

* **Strips, not atlases, for anything that TILES.** Every weathering state of a
  material, and every hour of a sky, ships as one horizontal strip and is sliced
  apart at load into its own canvas. It must be a strip and not an atlas because
  a repeat wrap on an atlased region wraps the *whole atlas* — a sliced cell
  copied into its own canvas stays a genuinely independent tileable image. One
  file and one request instead of eight. 980 authored surfaces became 344 files.
* **Atlases are still right for anything that does NOT tile** — icons, portraits,
  mon, plates, UI. Use `polyasset consolidate --pack --atlas`.
* **Pair files where a format allows it.** A per-site `.json` beside a per-site
  `.bin` doubles a heightfield set for no reason.
* **Count before you ship, not at the end.** `find dist -type f | wc -l` is a
  one-line tripwire and it belongs in the verify chain, not in the packaging
  step where it is already too late to be cheap.

### The bug that hides under the cap

Investigating the count turned up the worse problem: **almost none of the new
rasters were being fetched by anything.** Authored-but-not-delivered, in the
asset corpus itself — the same defect that eats systems, eating assets.

So when a generated corpus grows, ask the second question immediately: *what
fetches this?* If the answer is nothing, the file count is not the problem, it
is the symptom. Wire it, and add a lane that fails the release when a generated
asset family has no consumer.

## THE REALITY CHECK — a scene may only contain what belongs in it

**Field incident, Anjin Bay, v1.70.** A game with three centuries, fifteen
surveyed theatres and four continents had been adding every prop to the scene at
construction and never removing any of them. Nobody noticed for eighty versions.
The result: the opening at **Bremerton Navy Yard in 1946** was standing in
**Sagami Bay** — a Japanese fishing village, a vermilion torii, three period
junks, the coastal standards, a Dutch ship that had not been built yet, and the
United States reserve fleet moored among them, on Japan's heightfield.

An audit of the *writing* then found the same class of error three more times: a
1600s colonial capital painted with a 1946 photograph, **Goa** played in a
European court chamber, the **northern Australian coast** played on the Americas
backdrop, and the **Ming and Chosun emperors receiving in a Renaissance room**.

This is not a bug you find by playing. It is a bug you find by *asking a
question the code cannot currently answer*, which is why it needs a mechanism.

### The mechanism, in three parts

**1. Declare where and when everything belongs.** Every prop family, every
backdrop, every character gets an allow-list of eras and regions, **and a
sentence saying why**. The sentence is the load-bearing part: it is what tells a
future session (or a future model) what it is about to break.

```js
reserve_fleet: {
  eras: ['Y1946'], sites: ['bremerton'],
  why: 'Mothballed hulls. They exist in Puget Sound in 1946 and nowhere and nowhen else.'
}
```

**2. Check the RULES with one lane, and the LIVE ARTEFACT with another.** A
coherent rule set that nothing obeys is worth nothing. Anjin Bay runs both: a
node test that walks every declared theatre and re-runs *the historical broken
scene as a fixture*, and a headless-browser check that walks the shipped scene
graph and fails the release if anything is somewhere it cannot be.

**3. Keep the broken scene as a test fixture, forever.** The exact jumbled
combination that shipped is the best regression test you will ever have, and it
costs one array.

### Why this belongs in the toolchain rather than in one game

Every DPS game with more than one setting has this exposure: a remaster with
several eras, a planar game with several planes, anything with a hub and
theatres. And it is *specifically* a failure mode of LLM-assisted development,
for a reason worth stating plainly: a model adding a beautiful new prop, scene or
backdrop is working on the thing in front of it, and has no mechanism for
noticing that the thing three files away now contradicts it. Humans catch this by
looking at the screen; a model needs to be able to ASK.

So: **when a project has more than one setting, generate the rule table and the
two lanes with it, and treat the first violation as a release blocker rather than
a note.**

`polyasset realitycheck --path <game>` scaffolds the pair for a new project;
`--audit` reports on an existing one. See `POLYASSET_PLAYBOOK` §The reality check.

### The exception: authored jumble

A jam brief sometimes says, in so many words, **be weird**. Anachronism is then
the deliverable, not the defect — and a checker that cannot tell an authored
anachronism from an accidental one is worse than no checker at all, because it
either blocks the good one or gets switched off. A switched-off checker is
exactly how the original conflation survived eighty versions.

So the rule is not *no anachronism*. The rule is **no UNSIGNED anachronism**.
Two ways to sign one:

* **MODE.** If the whole game is meant to be a jumble, set the rule table's
  `MODE` to `'jumble'`. The check still runs and still names every collision,
  but the lanes print them as a *manifest of intentional weirdness* rather than
  failing the release. You still get to see the torii on the Tagus — you just
  chose it, and you can see the list of what you chose.
* **DELIBERATE.** If the game is otherwise coherent and ONE thing is meant to be
  wrong — a vision, a bleed, a haunting, one glorious brief-mandated gag —
  declare that exact combination in the `DELIBERATE` list with a reason.
  Anything not on the list is still a bug.

The reason field is not decoration. An exemption without one is
indistinguishable from the bug it exempts, six months later.

## Vite web trunk (shared DPS default)

For new or greenfield browser games, Vite is the local development and production-build layer around the JavaScript client. It does not replace the game runtime or polyasset. Build the authored web tree to `dist/`, then let polyasset graft house-format files and browser-safe PNG/WAV/MP3 twins into the same playable web root. `index.html` remains the itch entry point; generated output is never hand-edited.

Use `base: './'` for an itch HTML zip and verify the production build offline. Polyasset must preserve Vite's relative asset URLs, use forward-slash archive entries, and keep `node_modules/`, caches, and source-only tooling out of the lean playable zip. When both tools run, build the Vite web trunk first, run polyitch next when present, then run polyasset so its shared budget decision sees the actual generated file set.

**Boundary:** Vite owns bundling and static asset copying; polyasset owns optional file-format representations and their browser-safe twins. A decoder or format loader must fail-soft to the twin and must never block the Vite-built game from booting.

### Launcher field note — Windows sandbox invocation

**Early diagnostic (Codex, FOTF 2026-09-26):** If Windows Store Python says
"The file cannot be accessed by the system", Python has not started; changing
PYTHONPATH or retrying python3/versioned aliases cannot fix that layer. Use the
ordinary approval mechanism for the required Python command; approved Python
and Pillow were verified working. For missing Node on PATH, use the installed
`C:\Program Files\nodejs` directory. The package workaround below still applies
when Python starts but package/cwd/encoding resolution fails. FOTF's AGENTS.md
now carries this preflight so it is seen before tool experimentation.

The PowerShell launcher is authoritative because it sets `PYTHONUTF8=1`, `PYTHONPATH` to the tool root, and invokes `python -X utf8 -m polyasset`. If the execution host cannot change into the sibling tool directory, preserve the caller's project cwd and use the equivalent form from the target project:

```powershell
$env:PYTHONUTF8='1'
$env:PYTHONPATH='D:\DPS Polyasset UE5 Tool'
python -X utf8 -m polyasset doctor
python -X utf8 -m polyasset detect --path '<game>'
```

A direct `python <tool>\polyasset\__main__.py` call is invalid because relative imports lose their package context. A plain Windows code page can also make `doctor` fail after doing useful work; `PYTHONUTF8=1` or `-X utf8` is required for reliable diagnostics. `ENOENT` for a configured Bash path is an execution-host problem, not user permission evidence. Record this distinction before escalating or changing tools.

---

## The one sentence

> **Polyglot puts extra languages in the zip. Polyasset puts extra file
> formats.** Niche, retro, and house-invented stills and sounds ride
> *inside the same Kind=HTML zip*, each with a browser-safe twin
> (PNG / WAV / MP3) so a missing decoder cannot take the page down.
> **The web game is the ship.** UE5 is the same design at native
> fidelity, fed from the same authored source. Electron / Steam is
> later, and it is the *same* `live/` folder in a window — not a
> third asset tree. UE5 still does not export HTML5.
>
> **Convert turns a file. Create authors one.** A Tile Ledger that
> never was a PNG, a Grain Ledger hoof that never was a WAV, a ZX
> `.scr` that never was anything else — that is a first-class job,
> not a trick after import.

---

## The three floors (web · UE5 · Electron)

Douglas P. Stoothoff. This is the house architecture both polyitch and
polyasset serve. It outranks a "just put it in Unreal" impulse.

```
  FLOOR 1 — WEB (primary, now)
      live/  or  ItchWeb/static
      Kind=HTML. Offline. Forward slashes. The jam ship.
      House formats + PNG/WAV twins in live/polyasset/
      JS decoders fail-soft.

  FLOOR 2 — UE5 (parallel, the things you already make)
      ue5/  or  D:\DPS Unreal Engine Projects\<title>
      Same design language. Same stable IDs.
      ImportStaging/Polyasset/Art/*.png + Audio/*.wav
      Bridge/polyasset_manifest.json + PolyassetStills.csv
      CONTENT tables stay with export_bridge.mjs.
      Never the itch upload. Never a reason to delete live/.

  FLOOR 3 — ELECTRON / STEAM (later, keep in the back of the mind)
      desktop/main.js points at ../live
      package.json files: ["desktop/**", "live/**"]
      No second copy of the art. The EXE is the web game in a window.
      Doctrine: ELECTRON_DESKTOP_PLAYBOOK.
```

| Floor | What the player launches | What polyasset writes |
|---|---|---|
| Web | itch Play button | `live/polyasset/` + glue |
| UE5 | editor / packaged host | `ImportStaging/Polyasset` + Bridge CSVs |
| Electron | Steam / NSIS EXE | **nothing extra** — it *is* floor 1 |

**Interlink.** One authored file (a `.webp`, a generator PNG, a `.mod`,
a `.doi`) becomes:

1. a house format (DOI/TLD/DOA/GLD) for the zip that wants to show off
2. a PNG or WAV twin the browser (and Electron) always understand
3. the same PNG/WAV under `ImportStaging`, with a `pa_still_*` /
   `pa_sound_*` ID the UE DataTable can bind

The web client remains **design authority for content**. The C kernel
remains **design authority for rules**. Polyasset is authority for
**how the bytes are stored and staged**. It does not rewrite
`export_bridge.mjs`.

**Commands for the floors**

```powershell
.\tools\polyasset.ps1 convert --path "<game>" --graft   # floor 1
.\tools\polyasset.ps1 bridge  --path "<game>"           # floor 2
# floor 3: do not run a convert. Point Electron at live/. See
# ELECTRON_DESKTOP_PLAYBOOK. A reminder file is written as
# docs/POLYASSET_ELECTRON.md (or desktop/ if that folder exists).
```

`bridge --dry-run` prints the plan and writes nothing.

---

## Standing rules for every "go polyasset"

Douglas P. Stoothoff. Common to every "enrich the assets", "unusual
formats", "tokenize the sheets", "polyasset this game" ask.

### MUST

1. **Additive only.** Originals stay. Converted house files and PNG/WAV
   twins go *beside* them, under `live/polyasset/` (or `ItchWeb/polyasset/`).
   Do not delete a PNG to "make room" for a `.doi`.
2. **The playable page stays the game.** A player who never heard of DOI
   still sees the same art and hears the same hoofbeat. New work is *on top*.
3. **Every house format has a browser twin.** DOI/TLD/QOI → PNG.
   DOA/GLD → WAV. If the JS decoder is late, missing, or throws, the
   twin answers. Same doctrine as `polyglot.js`.
4. **Each format does a real job.** Do not emit a `.scr` of the title
   card for the sake of a file extension. Map the format to what it is
   good at *and* to the game (tilesheets → TLD, hoofbeats → GLD,
   indexed sprites → DOI, tracker modules sitting unused → WAV twin).
5. **If polyasset stumbles, fix the tool *and* this playbook.** Every
   present or future problem — on this game or a future one — is a
   recursive improvement of *both*: the CLI / formats / JS decoders *and*
   this document (plus a one-line pointer in the sister playbooks).
   **Every game polyasset is used on is one of these cycles, the first
   and every subsequent time.** Expect to ship a tool change on each
   go-polyasset; a sitting that converted a game and left
   `D:\DPS Polyasset UE5 Tool` untouched is the suspicious one. Do not
   patch only the game and walk away. See §The playbook and the tool
   grow together.
6. **`doctor` first, then `detect` / `suggest`, then `convert --graft`.**
   Show the summary box. **Console over GUI, always** — do not open
   Mixcraft, Photoshop, the UE editor, or any other heavy desktop app for
   this. See §Console over GUI.
7. **KEEP-FOREVER.** A `.pax` bundle is a lockfile, not a cleanup pass.
   Never `rm` a prior convert to tidy up.
8. **The HTML zips just work as Kind=HTML.** `index.html` at the archive
   root, forward slashes. Extra formats are fail-soft. Glue-relative
   fetches (`./polyasset/doi.js`) are what make the formats *actually*
   load on itch, not only locally.
   Three designations stay the polyglot ones: `-itch.zip`, `_FULL.zip`
   (≤ ~1000 files), `_ARCHIVE_FULL.zip` (blossoming, not Kind=HTML).
   House sources belong in FULL. Compiler dumps / huge `.pax` archives
   belong in ARCHIVE_FULL if they would blow the cap.
9. **Generated directory names are descriptive ASCII only.** Use short
   `kebab-case` or `snake_case` paths for asset batches, profiles, caches and
   scratch output; never emit random, garbled, localized or non-ASCII directory
   names. For Electron/Chromium probes, set both `userData` and `appData` to
   pre-created ASCII paths under `%TEMP%`; `--user-data-dir` alone did not
   prevent `Microsoft\Spelling\neutral` sidecars from appearing under garbled
   workspace names. Verify the project root after each probe and stop to identify
   the producer if any unexpected path appears.
9. **Version the way this house always does.** Increment =
   `0.01 × magnitude`. First go-polyasset on a game is an abrupt,
   modestly impressive jump (**+0.05 to +0.10**), written in the
   ROADMAP interaction log, not a silent `VERSION` bump. Later
   convert-only polish can be ordinary 0.01 × items.
10. **New installs live on D:.** `D:\toolchains\<name>` for ffmpeg,
    libwebp, oxipng, sox, flac, opus-tools. The packager itself lives
    at `D:\DPS Polyasset UE5 Tool`. Probe `TOOLCHAIN_REGISTRY.md` first.
    Do not `winget install` a codec pack onto C:. **Keep C: above
    150 GB free.** That floor is the point of reclaiming C:. A 2 GB
    default install that lands on `C:\Program Files` is still a C:
    write — put it on D: instead. **Obviously do not put a brand-new
    ~50 GB anything on C:** (a second UE, a VS workload, another
    emsdk). `polyasset doctor` prints C: / D: free space and flags
    the floor.
11. **Do not replace the Music System.** `MUSIC_CONVERSION_PLAYBOOK`
    owns the Stoothoff catalogue (the HUD, the streaming buttons, the
    masters). Polyasset is for *game* stills and SFX *pictures*, for
    chip/tracker modules, and for house formats. It may emit a WAV twin
    of a `.mod`; it does not rewrite `MusicManager.js`. The mass encode
    of every master — music and SFX — is `polyitch -opus`: Vorbis Ogg in
    every itch zip, 96 kbps Opus in the Electron exe, masters kept.
    Opus is not an itch file. Polyasset still has no `-opus` flag.
    The first pass (Rider 11.66) twins the ornament wavs, because those
    quotes are played audio, and does not twin house-format wavs outside
    `polyasset/ornaments` (a thoroughfare ambience stays on its wav).
    An ornament still prefers the house `.doa`, then the pax, then the
    shell twin. The game asks `window.RNPPlayed.playedFile` for that last
    step and falls back to the wav only if the twin is missing.
    `polyasset_glue.js` still names the wav. Do not teach the glue a
    shell: a regenerated glue would fight every title. `soundtest.js`
    stays the shared file, and a `polyasset soundtest` regen wipes a
    game's fallback graft. The descriptor keeps the wav path; the page
    rewrites the extension at play time. Re-encoding a catalogue mp3 is
    still forbidden. Twins beside the master are the played bed, not an
    excerpt. The measured pass is `MUSIC_CONVERSION_PLAYBOOK`
    §What the first pass taught.
12. **Splash / attract / HUD stay in-fiction.** Do not put "encoded as
    DOI/TLD" on the title, the story, the Library, or the HUD. HOW THIS
    WAS MADE (last in the deck) may name formats **by job**, the same
    way it may name languages by job. Doctrine:
    `SPLASH_AND_CREDITS_PLAYBOOK`.
13. **Web is the ship. UE5 is parallel. Electron is later.**
    `convert --graft` feeds the page. `bridge` feeds
    `ImportStaging` + Bridge CSVs. The EXE, when it exists, points at
    the same `live/`. Do not invent a third asset tree for Steam.
    Do not make UE5 a reason to hollow out the itch zip.
14. **Create from nothing is a first-class job.** `create` / `invent`
    author house and retro files from a seed. They are not a
    consolation prize when there is nothing to convert. The PNG/WAV
    twin still emits. A generator (`tools/gen_*.py`) may call the
    same recipes. Do not require a prior PNG "so we have something
    to encode."
15. **Name the motive. Do not pick it for him.** A sitting is **need**
    (a real constraint; invent or adopt a format if the shelf loses),
    **better** (this file earns its keep — a verdict, not a sitting),
    or **brag** (showcase). All three are legitimate. State which one
    you are offering, with the ratio. Never dress a fatter file as a
    size win, never refuse a showcase he asked for, and never invent
    a format as brag unless he asked for the costume. When you quote
    a ratio, **say the denominator** — TLD at 2% of *raw RGBA* can
    still lose to a good PNG. See §Better vs brag · §Need vs brag.

### NEVER

- Replace `live/assets` with only `.doi` files and hope the browser
  opens them
- Delete the PNG/WAV twin after a successful decoder test
- Upload a `.pax` as the itch Kind=HTML zip
- Invent a second ffmpeg on C:
- Run `convert` unasked across Cola-Coffee's 30k PNGs
- Mention "tokenization scheme" or "proprietary container" on the glass
  (a need-run format is still named *by job* on HOW THIS WAS MADE only)
- Invent a format and call it need when the shelf already wins
- Skip the spec, the JS decoder, or the PNG/WAV twin because the paper
  was exciting
- Confuse this with polyitch (languages) or with the Music System (the
  32-track catalogue)
- Copy `live/polyasset/` into `desktop/` "for Steam"
- Treat a UE5 packaged build as the itch upload
- Run the in-editor `import_polyasset.py` from this CLI and call that
  a web ship

---

## The two tools, side by side

| | **polyitch** | **polyasset** |
|---|---|---|
| Home | `D:\DPS Polyglot UE5 Tool` | `D:\DPS Polyasset UE5 Tool` |
| What it adds | extra *languages* (Wasm) | extra *file formats* |
| Twin | JS function in `polyglot.js` | PNG / WAV next to the house file |
| Glue | `live/polyitch/polyitch_glue.js` | `live/polyasset/polyasset_glue.js` |
| Doctor | compilers on `D:\toolchains` | converters on `D:\toolchains` |
| First jump | +0.08 to +0.15 | +0.05 to +0.10 |
| Talk in | JS (web frame) | JS (web frame) — the *assets* are the distillate |

A game may have both grafts. They do not replace each other. A peristaltic
sweep after a JS art pass is a *polyasset* sweep. A peristaltic sweep
after a JS rules pass is a *polyglot* sweep.

---

## House formats (the ones we made)

Invented for this house. Specs under `D:\DPS Polyasset UE5 Tool\specs\`.

| Ext | Name | Job |
|---|---|---|
| **`.doi`** | DPS OK Image | QOI-shaped still. Indexed palette + animation. The usual jam sprite. |
| **`.doa`** | DPS OK Audio | IMA ADPCM (the 4-bit codec every 90s console shipped) or an inlined grain table. |
| **`.tld`** | Tile Ledger | Unique N×N tiles + a map of indices. Picture tokenization. |
| **`.gld`** | Grain Ledger | Unique audio grains + a sequence. Sound tokenization. |
| **`.pax`** | PolyAsset eXchange | Zip + `pax.json` lockfile of a convert pass. Not Kind=HTML. |
| **`.ndc`** | N-Dimensional Cube | Proprietary hypercube. Named dims, f32/u8 cells, OLAP slice/dice/rollup/pivot. |
| **`.sld`** | Sprite Ledger | TLD pointed at a corpus. Named stills share a tile dictionary and an exact palette per family. Need-run format. |

**Tokenization, in this house, is not an LLM vocabulary.** It is
content-defined reuse:

- Two identical 8×8 cells in a sheet become one tile in a TLD.
- A hoofbeat that is the same 40 ms twelve times becomes one grain in
  a GLD.

If the ratio is not better than the PNG/WAV, keep the PNG/WAV and say
so. A convert that loses is still information.

---

## Existing formats we actually implement

Not a shopping list to dump on a splash page. The backends that
`encode` / `decode` / `convert` know today:

**Stills, modern-unusual.** QOI (Quite OK Image, 2021 — implemented
here, no extra binary). WebP via `cwebp` on D:. JPEG XL via `cjxl` if
present (optional). Farbfeld (suckless).

**Spinning GIFs (2026-11-04, ALTARCATION v1.10 — DPS Cortex mints, polyasset ships).**
A turntable GIF of a cut-out, made because the internet's spinning Ea-nasir head turned
out to be (a) not Ea-nasir — an anonymous Tell Asmar worshipper a millennium older — and
(b) a modern render whose rights nobody verified. The line:

1. Source = ONE alpha cut-out whose licence you can name (a PD work's own figure, a CC0
   museum photo). No licence, no spin: `spin_gif` refuses without the string.
2. Mint in DPS Cortex: `python cortex.py spin-gif sprite.png --out x_spin.gif --licence "..."`
   (pseudo-3D squash turntable; mirrored, darkened back; optional drawn pedestal). Output
   trio: `x_spin.gif` + `x_spin.poster.png` (the still twin) + `x_spin.manifest.json`
   (source, licence, method — the manifest SAYS it is a squash fake, not a render).
3. LOOK at the poster and at least one mid-turn frame before anything ships.
4. Ship rules: GIF is browser-native on all three floors; keep it ≤ 512 px, ≤ ~1 MB,
   24 frames at 80 ms is the house turn; STORE it in zips, never deflate; the poster PNG
   rides beside it for static/canvas contexts and the thousand-file count counts both.
5. In a 3D scene, put it on a real pedestal mesh with a billboarded sprite/plane whose
   CanvasTexture is fed from the GIF `Image` element (`needsUpdate` per frame is cheap
   at this size). The GIF does the spinning; the mesh does the standing there.
6. Provenance outranks virality: if the meme's own file cannot be proven PD, reference
   it in docs and mint your own from a source you can name (Met Open Access `isPublicDomain`
   is the model check). Self-test: `python cortex.py selftest-spingif`.

**Stills, retro / niche.** Netpbm (PPM/PGM), TGA, PCX, NES CHR (2bpp
tiles), ZX Spectrum `.scr` (6912 bytes), C64 Koala Painter, sixel
(write, for TUI games). MacPaint PNTG, XBM/XPM, Sun Raster, Tektronix
4014 vectors, PETSCII block dump.

**Stills, semi-commercial interchange.** AutoCAD **DXF ASCII**, R12
through R2018 on read, R12 on write. We do **not** implement DWG —
that is Autodesk's binary; DXF is the published interchange.
**1.27.0 (Riders v11.51, the fortifications): DXF is read the way CAD
programs write it.** Layers and the LAYER table (colours; a frozen or
switched-off layer is read into `byLayer` / `hidden` but not drawn), ARC,
ELLIPSE, LWPOLYLINE and POLYLINE **bulges** (the sagitta relation), POINT,
TEXT / MTEXT (formatting codes stripped; `%%d %%p %%c`, `\U+XXXX`), SPLINE,
SOLID / 3DFACE / TRACE, and **BLOCK libraries with INSERT / MINSERT** (move,
scale, turn, arrays; a layer-0 entity inherits its INSERT's layer). R12
files in Windows-1252 read; a binary DXF is refused with a clear error and
the twin answers. Caps: 250k entities, 100k from blocks, depth 8. Values
are kept as written (an MTEXT chunk's trailing space is text). The writer
emits TABLES and BLOCKS only when the drawing uses layers, arcs or blocks:
**a plate that uses none is byte-identical to 1.26** (fixture
`tests/fixtures/legacy_plate_1_26.dxf`). `js/dxf.js` and `formats/cad.py`
are twins; `tests/test_dxf.py` checks them against each other on one file.
**Pack, do not cut:** a hundred plans are one DXF block library (one BLOCK
each, inserted on a titled sheet) plus one PNG contact sheet, not two
hundred files against the thousand-file cap. `dxfLayers(geom, prefix)` /
`Drawing.by_layer(prefix)` read one plan back out. HP-GL
(`.plt`) for pen plotters. EPS. RS-274X Gerber. ASCII STL (UE5
imports as a mesh). No AutoCAD, no CAM suite, no C: install.

**id-era game interchange.** Quake 1 **MDL** (`IDPO` version 6) —
the alias model, not Half-Life's studio `.mdl`. Quake 2 **MD2**.
Quake **SPR** sprites. Quake 2 **WAL** textures. **PAK** and **WAD2**
containers. A one-brush Quake **`.map`**. These are published on-disk
layouts. We do not ship `quake.exe`. We do not install an engine on C:.

**Stills, the twin.** PNG (Pillow), always.

**Sound, unusual.** IMA ADPCM inside DOA. Tracker / chip / midi /
BRSTM via ffmpeg on D: → WAV twin. FLAC / Opus if those bins landed.
Sun/NeXT `.au`, Creative Voice `.voc`, Amiga IFF 8SVX.

**Sound, the twin.** WAV (PCM16), always.

Pillow already reads PNG/JPEG/GIF/WEBP/BMP/TIFF. Those are not the
showcase. They are the floor.

---

## Default format → job map

Honest targets only. Skip `add(1, 1)` equivalents (a `.ppm` of a
photograph is not a job).

| If the game has… | Prefer | Twin |
|---|---|---|
| Repeating 8×8 / 16×16 sheets, CP437, UI chrome | TLD | PNG |
| Indexed sprites, short anims, pixel-art mounts | DOI (indexed) | PNG |
| One-off RGBA illustrations | QOI or DOI (rgba) | PNG |
| Hoofbeats, UI ticks, anything looped | GLD | WAV |
| Short SFX where 4-bit is fine | DOA (IMA) | WAV |
| A `.mod` / `.it` / `.vgm` / `.sid` sitting unused | ffmpeg → WAV (+ keep the module) | WAV |
| A `.tga` / `.pcx` / `.chr` / `.scr` / `.koa` | decode → PNG twin + keep source | PNG |
| A generator (`tools/gen_*.py`) | emit DOI/TLD/DOA *as well as* PNG/WAV | both |
| A TUI / terminal skin | sixel write | PNG |
| A CAD plate, title block, plotter rose | DXF / HP-GL / EPS | PNG |
| A height field / UE mesh | ASCII STL | PNG |
| MacPaint / XBM / Sun Raster / PETSCII | those writers | PNG |
| A `.dwg` sitting in the tree | do not invent a DWG reader. Offer DXF twin if they export, or trace a PNG | PNG |
| A Quake-style mesh / skin | MDL (IDPO v6) / MD2 / WAL / SPR | PNG (software raster) |
| A `.map` brush | Quake MAP text | PNG of the hull |
| Half-Life studio `.mdl` | out of scope (different format). Say so. | — |
| A repeating structure none of the rows above beat, and a paper or a strange format's niche property that would | **need run** — invent or adopt. Spec + codec + JS + twin. | PNG / WAV |

If nothing in this table wins and the zip is still tight, that is a
need-run trigger, not a brag-run excuse. §Need vs brag.

---

## Closer to real: stills AND sounds (polyasset v1.24, 2026-09-26)

**The honest premise.** Polyasset cannot invent a photograph or a recording,
and nothing here pretends it can. It *can* run the stages that make CG read as
captured and synthesis read as heard in a real place. It can also bring in real
photographs and recordings that are license-clean, with a provenance record
that the credits must quote. Every output still has its PNG or WAV twin.

| Command | Stills or sounds | What it does | Reach for it when |
|---|---|---|---|
| `photo <url-or-file> -o <stem> --credit … --license …` | still | Ingests a license-clean photograph (NASA imagery is public domain; CC0 is fine), downsamples it, and writes PNG + WebP plus `<stem>.provenance.json` | A signature object has a real-world counterpart: a home planet called Earth, the Moon, a real star field |
| `pbr <albedo-or-height> -o <prefix>` | still | Tangent-space **normal** (Sobel; wraps x for equirect planets; in albedo mode **the sea is one level**, so coasts are not cliffs), **roughness** (water smooth, land rough) and **AO** (cavity) maps | Anything lit in 3D that looks plasticky or flat: planets, hull panels, terrain. The single biggest CG-to-photo step |
| `finish <still> -o <stem>` | still | Photographic finishing: ACES filmic curve, exposure, lens vignette, lateral chromatic aberration, seeded luma grain | Any baked still shown to people: sheets, library thumbnails, store capsules, splash art |
| *path-traced bake* (a game-side page; FOTF `tools/bake/`) | still | three-gpu-pathtracer in its own page with its own import map (it needs a newer three.js than the game), using the game's real model builders; physical material conversion; studio sky | Showcase sheets and library stills, where real-time shading looks like a video game |
| `master <audio> -o <stem> --lufs -16` | sound | BS.1770 K-weighted, gated **LUFS** normalisation, gentle tanh saturation, 4x-oversampled **true-peak limiter**, TPDF dither | Every SFX and voice bank: one loudness, no clipping |
| `radio <audio> -o <stem>` | sound | 300–3400 Hz band, compander, −50 dB noise floor, normalised to −16 LUFS | Any line meant to come over comms or a PA |
| `ir <cockpit\|bridge\|hangar\|corridor\|radio> -o <stem>` | sound | A procedural **impulse response**: shoebox image-source early reflections plus a three-band exponential tail | A place needs a sound but you have no geometry |
| `raytrace <scene.json> -o <stem> --rays 30000` | sound | An impulse response **ray-traced through real geometry** (axis-aligned boxes exported from the game; three absorption bands; specular and diffuse bounces; listener sphere). Reports the measured T60 | You *do* have the geometry (a bridge, a hangar, a cockpit). This is the audio equivalent of path tracing |
| `record <url-or-file> -o <stem> --credit … --license …` | sound | Ingests a license-clean recording, masters it, and writes a WAV twin plus `.provenance.json` | A real sound exists and is free to use: NASA mission audio, CC0 field recordings, CC0 animal calls |
| `calls <recording> -o <prefix> --max 8` | sound | Slices a recording into individual vocalisations (energy onsets; whole-file fallback), ranks them by length × loudness × pitch, and masters each | Turning a real animal recording into a playable call library (a character's voice from real calls) |
| `voiceprint <wav> -o <speaker>.json` | sound | Measures a voice: f0 median and range, 1/3-octave LTAS from 80 Hz, F1/F2, bandwidth, noise floor, a rough decay, syllable rate, and a loudness proxy (`20·log10(rms) − 0.691`, not a certified meter) | You have a reference take and want numbers, not a copy of it |
| `voicematch <wav> --print <speaker>.json -o <wav>` | sound | Nudges a placeholder toward that print. Pitch stays within 3 semitones, each third within 9 dB, formants within 0.92–1.08. A talent file and a CC BY-SA sample are not passed through it | An eSpeak line should sit nearer a measured speaker. The game calls this only on the synthesizer branch, and only when `voice_prints/<speaker>.json` is already on disk |

**MUST**
1. **Provenance is not optional.** `photo`, `record` and every third-party
   `calls` source write a `.provenance.json` (source URL, credit, license).
   The game's credits (HOW THIS WAS MADE, the README, the store page) quote
   the credit, even when CC0 or public domain does not legally require it.
   Verify the license on the source page (Freesound and Commons list it per
   file). "Downloadable" is not a license.
2. **Say what is real.** A path-traced render is a render. A NASA photograph
   is a photograph. Credits and ledgers name which is which.
3. **Runtime twins for runtime art.** When procedural art is generated in the
   game (planet canvases), the game carries a JS twin of the offline recipe
   (FOTF `live/realism.js` `pbrFromImage`, a line-for-line port of `pbr`).
   Derive once per object near the camera, never per frame.
4. **Geometry beats presets.** If the space exists in the game, export it and
   `raytrace` it. The FOTF bridge preset guessed a T60 of 0.9–1.1 s; the real
   bridge, crew included, measured 0.46 s, because bodies absorb sound.
5. **Itch stays lean.** Ship WebP and MP3 in `live/`; keep the PNG and WAV
   masters in a tools folder (it rides in ARCHIVE_FULL). The FOTF real-asset set
   is 4.5 MB in itch.

**NEVER**
- Ingest anything whose license you did not read on its own page.
- Present a render or a synthesis as a photo or a recording.
- Pitch real animal or human recordings across more than a few semitones
  (then it stops being the real voice). Choose calls that already sit where
  you want them.
- Let a bake page's newer three.js leak into the game. Its import map stays in
  the bake page.

**Worked example: FOTF v26.50** (every number measured)
- Earth Sector wears NASA's Blue Marble with derived normal and roughness maps:
  relief on land only, and sun-glint only on the oceans. The home moon wears
  NASA's CGI Moon Kit.
- Procedural worlds get the same maps at runtime from the JS twin.
- The Human fleet sheet is path traced at 128 spp and finished.
- The bridge impulse response was ray-traced through the game's own bridge
  (11 surfaces, 30,000 rays, T60 0.46 s). The cockpit and hangar use presets.
- All comms voices go through a live radio chain.
- NASA's Sputnik signal is the Humans' beacon; Kennedy's 1962 "We choose to go
  to the Moon" is their tape. Both are mastered to −18 LUFS.
- BEANS speaks in real female cat calls: Clementine, a young Siamese (CC0,
  Freesound), sliced by `calls` at 738–873 Hz fundamentals, plus two more
  CC0 cats. Syllables are re-timed to each recording's real length.

## Asset tree-shaking for the itch zip: `shake` (polyasset v1.25, 2026-09-26; motive NEED)

**Why this exists.** FOTF's itch zip reached 489.8 MB against a ~500 MB ceiling.
The obvious lever, trimming or transcoding the music, is the wrong first move:
the user wants every track kept, and asked for **coding innovations** instead.
The real waste was showcase material the game never loads: brag sheets, and a
`bundle.pax` holding three copies of every still (house, twin, source). The
browser only ever reads `house/` members.

**What it does.** The same thing bundlers do for code: what nothing references
does not ship.
`polyasset shake --path <game> [--out lean.pax] [--report plan.json]` scans the
game's own code (`.js/.mjs/.html/.css/.json`, outside `polyasset/`, `vendor/`,
`polyitch/`, `polyglot/`) for every string that names a file, and plans:
- showcase-zone files (`polyasset/stills`, `assets/foundry`) that no reference
  reaches are set aside from the itch zip;
- a lean `bundle.pax` keeps `pax.json` plus only the reachable `house/`
  members, copied byte-identical. The `twin/` and `source/` copies stay home.

FOTF v26.51 result: 57 files and 55.1 MB of bundle members set aside, **91.8 MB
total. Itch went from 489.8 MB to 398.6 MB with every music track kept.**

**MUST (the additive philosophy, rigorously)**
1. **Nothing is deleted.** The project, FULL, ARCHIVE_FULL and the EXE keep
   everything. Only the itch zip's *selection* changes, and the itch zip
   carries the record: `polyasset/itch-shake.json` lists every file set aside
   and every bundle member kept.
2. **Conservative matching.** Prune only inside declared showcase roots.
   Template literals become wildcards (`stills/comms_${x}.doi` keeps every
   `stills/comms_*`). A reference to `stills/x.doi` also reaches its twin
   `x.png`. **Glob fragments are not references:** `*`, `**`, `*/*`, `T*`,
   `*.png` matched every file on the first FOTF run. A pattern counts only
   when it carries a folder, or a bare filename with a 3+ character literal stem.
3. **Twin doctrine.** Every kept house member keeps its loose twin.
4. **Prove it by booting the itch build.** Build the itch zip into a scratch
   path (never overwrite a shipped version), extract it, and run the muted
   smoke and asset probes with `eval_probe.cjs --root <extracted>`. FOTF:
   smoke clean, portrait atlases (packed DOI) load, realism probe green.
5. **Fail-soft packaging.** If the polyasset tool cannot be imported, the itch
   zip packs exactly as before.

**Order of levers when a zip nears its ceiling:** (1) `shake`; (2) pack
(`convert --pack`) to fix file counts; (3) only then media, and only with the
user's blessing. Never drop music tracks unasked. Transcoding the itch copy is
a last resort (FOTF keeps `ITCH_MUSIC_KBPS = None`).

## When to suggest (agents: read this)

Offer Polyasset to the user when **one** of these is true. Do not
invent a pitch.

1. The user said **"polyasset" / "unusual formats" / "tokenize the
   sheets" / "enrich the assets" / "go polyasset"**.
2. `polyasset suggest --path <game>` printed honest triggers
   (40+ all-PNG stills, 12+ all-mp3 sounds, retro files the browser
   cannot open, tracker/chip sitting unused, a generator with no
   house output, no graft yet on a game that already has assets).
3. A feature wave just landed that *made* a lot of new art or SFX
   (Rider after kit/mount portraits; any Token-Jam generator) and
   they did not say "PNG only".
4. The zip is getting fat on repeating tiles or identical SFX and
   they asked about size. Probe TLD/GLD ratios *first*. Convert only
   if the ratio wins.
5. They are mid a **WEB_TO_UE5** port (or the tree already has `ue5/`
   + `live/`) and ImportStaging has no Polyasset folder. Offer
   `bridge` — not a full convert unless they also want house formats.
6. They said **Steam / Electron / EXE** — remind them the wrapper
   points at `live/`. Do not start a new asset pipeline.
7. They said **"from nothing" / "invent" / "weird assets" / "no
   source file"** — or the tree has no stills/sounds, or a Token-Jam
   generator is about to dump PNG-only. That is `create` / `invent`,
   not convert. Offer `create --kind list` and a kit.
8. They said **"need run" / "invent a format" / "tokenize harder" /
   "look at papers"** — or `--pack --best --why better` still does
   not buy the room, or convert lost on repeating structure that a
   new tokenizer / a cited paper / a strange format's niche property
   might actually hold. That is §Need vs brag, not a costume pass.

Do **not** offer when:

- Mid-sentence in a front-foot feature. Finish the feature.
- The only idea is "put the title card in Koala format".
- You would *replace* the Music System.
- You would walk Cola-Coffee's 30k PNGs.
- The jam forbade extra downloads and the twins would blow the
  1000-file HTML cap — then house files go in ARCHIVE_FULL only.

The pitch, when you make it, is one paragraph: what would change,
what would stay identical, the VERSION arithmetic, and that the
originals are not deleted. Then wait.

---


**Itch zip near its ceiling (v1.25):** offer `shake` first (asset tree-shaking; additive; prove it by booting the extracted itch build). Media trimming comes last and only with the user's blessing.

**Closer to real (v1.24): offer these unprompted when you see:**
- flat or plasticky lit 3D (planets, hulls, terrain): offer `pbr` (and a runtime JS twin for procedural art);
- a signature object with a real counterpart (Earth, the Moon, a real place or sound): offer `photo` or `record` from a license-clean source, with provenance;
- showcase or store stills from the real-time renderer: offer a path-traced bake plus `finish`;
- a scene that has a room (bridge, hangar, cockpit, cave, cathedral): offer `raytrace` on exported geometry (or `ir` when there is none);
- SFX and voices at mixed loudness: offer `master`; comms or PA lines: offer `radio`;
- a creature or character that should sound real: offer `calls` on CC0 recordings of the real animal.

## Commands

```powershell
cd "D:\DPS Polyasset UE5 Tool"
.\tools\polyasset.ps1 doctor
.\tools\polyasset.ps1 detect  --path "D:\DPS Phaser Projects\<game>"
.\tools\polyasset.ps1 suggest --path "D:\DPS Phaser Projects\<game>"
.\tools\polyasset.ps1 convert --path "D:\DPS Phaser Projects\<game>" --graft
.\tools\polyasset.ps1 bridge  --path "D:\DPS Phaser Projects\<game>"
.\tools\polyasset.ps1 bridge  --path "D:\DPS Phaser Projects\<game>" --dry-run
.\tools\polyasset.ps1 encode  path\to\sprite.png --to doi
.\tools\polyasset.ps1 decode  path\to\sprite.doi
.\tools\polyasset.ps1 create --kind list
.\tools\polyasset.ps1 create --kind ledger --seed 42
.\tools\polyasset.ps1 create --kind hoof   --seed 7  --to gld
.\tools\polyasset.ps1 invent --kit jam --seed 1 --path "D:\DPS Phaser Projects\<game>"
.\tools\polyasset.ps1 create --kind plate --seed 4          # .dxf + .png
.\tools\polyasset.ps1 create --kind plotter --seed 2        # .plt + .png
.\tools\polyasset.ps1 create --kind relief --seed 5         # .stl + .png
.\tools\polyasset.ps1 invent --kit cad --seed 1 --path "<game>"
.\tools\polyasset.ps1 invent --kit dawn --seed 1 --path "<game>"
.\tools\polyasset.ps1 create --kind alias --seed 3         # Quake 1 .mdl + .png
.\tools\polyasset.ps1 create --kind q2 --seed 2            # Quake 2 .md2 + .png
.\tools\polyasset.ps1 invent --kit id --seed 1 --path "<game>"
.\tools\polyasset.ps1 convert --path "<game>" --graft --why better
.\tools\polyasset.ps1 why "<game>\live\polyasset"          # motive only, writes nothing
.\tools\polyasset.ps1 bank --path "<game>" --graft          # need-run Sprite Ledger
.\tools\polyasset.ps1 vork status
.\tools\polyasset.ps1 vork check                      # GitHub, every call; upgrades cleanly if newer
.\tools\polyasset.ps1 vork render shot.json --out shot.png              # previs first: LOOK
.\tools\polyasset.ps1 vork render shot.json --out shot.png --profile std/final
.\tools\polyasset.ps1 vork render shot.json --out clip.mp4 --frame-end 47 --forecast-only
.\tools\polyasset.ps1 vork turntable model.glb --out sprites\fox --frames 8 --size 256
.\tools\polyasset.ps1 vork scenes --path "D:\DPS Phaser Projects\<game>"
.\tools\polyasset.ps1 vork guard  --path "D:\DPS Phaser Projects\<game>"
```

`doctor` prepends `D:\toolchains`. House formats need only
Python + Pillow (already resident). ffmpeg on D: unlocks tracker /
chip / everything-else.

---

## Graft shape

```
live/
  index.html                 # one extra <script src="./polyasset/polyasset_glue.js">
  polyasset/
    polyasset_glue.js        # fail-soft loader
    doi.js  tld.js  qoi.js  ndc.js  doa.js  gld.js
    stills/*.doi *.tld *.qoi *.png
    sound/*.doa  *.gld  *.wav
    invented/*.ndc *.png     # if `invent --kit olap|math` ran
    manifest.json
    bundle.pax
```

**Every format written into the graft has a decoder here.** If you add a
format to `convert` or `create`, add its `.js` twin in the same sitting
and put it in `graft.py`'s copy list — otherwise the page silently falls
back to the PNG for a format we claim to support. That is how `.qoi`
shipped for six versions unreadable. `python -m polyasset.tests.test_js_parity`
is the tripwire; it checks the JS against Python byte-for-byte with node,
headless (§Console over GUI).

The glue loads each decoder **independently**, so one 404 cannot take the
others down, and dispatches on the file extension.
`window.polyasset.cube(url)` returns an `.ndc` as a cube rather than as
its flattened heatmap.

The game may keep using `assets/foo.png`. The graft is opt-in:
`window.polyasset.still("./polyasset/stills/foo.doi")` returns a
canvas, or `{ ok:false, twin:"…png" }` if the decoder missed.

Do not static-import every decoder in one ES module that parse-fails
the page. The glue loads them as classic scripts, one at a time.

---

## Ornaments — the score answers (iMUSE, by quoting)

**The problem this solves.** A well-made game defeats `convert`. Rider's
art is already tight (TLD 796–4010%, QOI 552–1381%) and its sampled SFX
have no repeating grains (GLD 100%). Convert correctly ships nothing.
Polyasset still had something to offer — it just had to **derive** rather
than **turn**.

> **Read a canon DPS music track, find the phrases that actually carry
> it, and synthesise short SFX that QUOTE those phrases**, so a portal
> opening or a mastery earned *sounds like the score it lives inside*.

This is the LucasArts **iMUSE** trick (Michael Land / Peter McConnell —
X-Wing, TIE Fighter, Monkey Island 2) reached from the other end. iMUSE
kept a live sequencer and transitioned *between* musical states on cue.
**We cannot do that to a 32-track mp3 catalogue and must not try.** So
instead of steering the music, we quote it.

```powershell
.\tools\polyasset.ps1 ornament --event list
.\tools\polyasset.ps1 ornament --track "<game>\live\assets\music\bgm07.mp3" --event swell
```

| Archetype | Gesture | Fits |
|---|---|---|
| `sting` | bright, upward | achievement, mastery, level-up |
| `toll` | low, decaying | death, descent, a plane closing |
| `swell` | crescendo pad | portal, transition, arrival |
| `flourish` | arpeggiated | reward, mount change |
| `pulse` | tight rhythmic | graze, hit, near-miss |
| `drone` | held, unresolved | suspense, a boss noticing you |
| `sitting` → flourish | first parcel, investiture | Rider v2.43 ascent |
| `seizure` → toll | a rival takes your holding | Rider v2.43 ascent |
| `coronation` → swell | the Imperial Seat | Rider v2.43 ascent |

**The pitches come from the track; the voice is ours.** That is what makes
an ornament evoke *that piece* instead of being a generic UI blip.

### NEVER, for ornaments

- **Never modify, re-encode, move, or excerpt a catalogue track.** Open
  read-only. `MUSIC_CONVERSION_PLAYBOOK` owns those 32 tracks. MUST
  rule 11 is not relaxed by this section.
- **Never ship a clip.** We take the *pitch set* and re-synthesise. A cut
  sample is the track in pieces, and that is a different (and worse) act.
- **Never replace an existing SFX.** Ornaments **layer under** the bank
  that is already there, at low gain, on a *few* pivotal events. An
  ornament on everything is wallpaper and stops being pivotal.
- **Never outrank the mute or the SFX slider.** Pass the host's live
  volume in; rate-limit so a long graze run cannot stutter the score.

`--to auto` is the honest default: it emits GLD and DOA and keeps
whichever actually wins. Rhythmic archetypes tokenize; sustained ones do
not, and IMA ADPCM wins there (~25% of the WAV twin either way).

## Accents — sneaky z-layering (the Civ trick)

**Civilization I** never drew "forest on grassland with a road and a
river". It drew grassland, then forest, then road, then river — four
cheap layers. The combinatorial art was free.

> An **accent** reads existing `.webp`/`.png` art and derives a
> **mostly-transparent overlay** that z-layers on top. The base is never
> touched.

```powershell
.\tools\polyasset.ps1 accent --kind list
.\tools\polyasset.ps1 accent --src "<game>\live\assets\mount-dread.webp" --kind runeetch
.\tools\polyasset.ps1 accent --src "<game>\live\assets\ui-panel-frame.webp" --nineslice
```

Kinds: `rimlight` `frost` `cinder` `verdigris` `wear` `runeetch`
`shadowfray`. Also `--mood` (palette-swap variant) and `--nineslice`.

**Borrowed cleverness — all published method, no assets or code taken:**

| Technique | Famous in | Used as |
|---|---|---|
| Terrain overlay z-layering | Civilization I | `accent` |
| Palette cycling | Mark Ferrari / LucasArts skies | `cycle` |
| Palette-swap variants | Mega Man, Metroid | `--mood` |
| 9-slice / 9-patch | Android `.9.png`, every UI toolkit | `--nineslice` |
| Colormap damage tint | Doom's COLORMAP | mood remaps |

**Three rules learned the hard way on Rider:**

1. **Crop, posterise, and match the base's codec.** A full-canvas 24-bit
   RGBA overlay written as PNG against a WEBP base lands *bigger than
   what it decorates*. Cropping to the ink's bbox + few colours/alpha
   steps + the same codec took rimlight 79% → 32%, frost 90% → 28%.
2. **Dense art makes fat overlays.** A 1024×1024 organic plate does not
   accept an accent cheaply — four of Rider's eight were **dropped as
   brag** (frost 105%, wear 263%). Silhouetted subjects (mounts, props)
   take them beautifully (5–32%). Let the ratio decide.
3. **A 9-patch corner is decoration, not the panel.** Keep the inset
   small (≤48 px). Rider's UI frame went **104× smaller** and now scales
   to any size instead of one.

An accent above ~50% of its base is **brag, not better**, and the tool
says so.

## Broken references (the 404 class)

```powershell
.\tools\polyasset.ps1 assetcheck --path "<game>"
.\tools\polyasset.ps1 assetcheck --path "<game>" --strict   # exit 1 if broken
```

**Why this needs a tool.** Fail-soft is the house religion — a missing
sprite falls back to a glyph and the run continues — and that is exactly
why these accumulate. Nobody chases a 404 that does not break anything,
so the itch console fills with them and the *real* error hides in the
noise.

They are nearly always one shape:

> **a path BUILT AT RUNTIME from a data field**, where one value of that
> field has no file behind it.

`assets/gen/enemy-${type}.png` is fine for 32 of Rider's 35 creature
types. The benign Steppe fauna — hare, hart, dove — were added after the
sprite pass, so the browser fetched three PNGs that were never drawn,
took the 404, and rendered the glyph it was always going to render.
Nothing type-checks a template string against a directory listing.

`assetcheck` resolves the templates it can, then checks the filesystem:
literal paths, and every plausible value for a `${…}` hole where *some*
value resolves (which proves it is a real asset path).

**The fix is to stop asking, not to add a placeholder.** Declare the
art-less values — Rider's fauna carry `glyphOnly: true`, mirroring how
mounts declare `portrait` — and return `null` from the path builder. A
placeholder PNG would be a worse lie than the glyph.

### Its cousin: the probe that always fails

Same class, different disguise. polyitch's Pyodide loader used to try
`./pyodide/pyodide.mjs` and fall back to the CDN on failure — but when
Pyodide was not vendored (the common case) **that probe was a guaranteed
404 on every load**, and the `compat.ts` / `VM71:1` console entries that
followed were inside the CDN bundle it then pulled, downstream of the one
fault. Fixed in polyitch 0.1.3.

> **A build-time fact must never be re-discovered at runtime by failing.**

The builder knew whether it had vendored Pyodide. It should emit the
loader that matches, and it now emits one of two — local-only (offline
clean) or CDN-direct (with a plain `console.info`, and a build-time note
that the zip is *not* offline-complete). Neither probes for something
that is not there. Apply the same reasoning to any generated loader,
shim, or optional-dependency path.

## The brag-board (every DPS game's ROADMAP)

**Where.** In the game's **main `ROADMAP.md`**, immediately **below the
line-count totals** — right after `<!-- LINECOUNT:END -->`, before the
first numbered section. Between its own markers:

```
<!-- POLYASSET:START -->   … generated …   <!-- POLYASSET:END -->
```

**Why it goes there.** The line-count table brags about *code*. When
polyasset has been through a game there is a second thing worth bragging
about, and it belongs in the same glance: **the formats**, and the things
that were **derived rather than converted**. A `.doa` in the zip is a
fact about the build that no line count will ever show.

```powershell
.\tools\polyasset.ps1 inventory --path "<game>"           # preview
.\tools\polyasset.ps1 inventory --path "<game>" --write   # splice it in
```

**Regenerated, never hand-edited**, exactly like the line-count block —
same rule, same spot, same discipline. The version label is read from the
game's own `VERSION`, so the board is always labelled like the ship. It
auto-refreshes from the packager where the game wires it (guarded, so a
game that never ran polyasset packages exactly as before).

### What the board says

1. **Unusual formats** — one row per extension, with a **leading dot**
   (`` `.doa` ``, `` `.tld` ``, `` `.ndc` ``), file count, bytes, and a
   sentence on **why it was worth making**. Not a shopping list: the
   sentence has to earn the row. *"IMA ADPCM — the 4-bit codec every 90s
   console shipped"* is a reason; *"an audio format"* is not.
2. **Derived, not converted** — ornaments (with the track quoted, the
   timestamp, the notes taken), accents (base, blend, coverage), and
   9-patches (the shrink factor). Each with its **honest ratio**.
3. **Dropped as brag** — the count and the names of derivations that did
   *not* earn their place. **Keep this line.** A brag-board that only
   lists wins is a advertisement; one that shows what was thrown away is
   a record. §Better vs brag.

Every row keeps the twin doctrine visible: the page plays even if every
decoder misses.

### Standing rule for every DPS game, current and upcoming

- A game that has had a go-polyasset **has this block**. Add it in the
  same sitting as the graft.
- A game that has **not** had polyasset run on it does not get an empty
  block — no board is better than a board that brags about nothing.
- Do not move it above the line count. Code first, then the formats: the
  formats are the *second* brag, and the ordering is the joke.
- Do not hand-edit inside the markers. Regenerate.

## Sound test (the coin-op ROM test)

Every serious 1980s coin-op had one: a **hex-indexed list of every sound
in the ROM**, and a way to trigger each. Capcom shipped it in *1943* and
*Gun.Smoke*; it is what MAME's **F3** service mode still shows you. It
was a *diagnostic* that became a beloved feature by accident, because it
is the only place a player can hear the whole bank **deliberately**
instead of in the middle of being shot at.

```powershell
.\tools\polyasset.ps1 soundtest --path "<game>"
```

Writes `live/polyasset/soundtest.json` and grafts `soundtest.js`. The JS
is **identical in every game**; everything title-specific is in the
descriptor. A game that ships the shell twin instead of the wav has to
ask `window.RNPPlayed.playedFile` in the last fallback. Regenerating
this file removes that ask. The measured rule is
`MUSIC_CONVERSION_PLAYBOOK` §What the first pass taught. Press **F3** (rebind or disable with `openKey`). Arrows
select, Enter plays, `[` `]` page, Esc exits. Ornaments, the game's own
SFX bank, and the music catalogue are listed in that order.

**It never duplicates a sound.** For the game's own bank it calls back
into the game (`window.polyassetSoundTestFx`); for the catalogue it asks
the game's music system. Only ornaments are polyasset's own files. So the
sound test costs the zip **one small JS and one JSON**, whatever the size
of the bank it lists.

### Offer it even when there are no ornaments — even with no polyasset at all

**Be permissive about this.** The sound test is worth proposing whenever
a game has an **event-driven sound vocabulary**, regardless of how that
vocabulary came to exist:

- A game that already synthesises its SFX (Rider's 48-event WebAudio bank
  predates polyasset entirely — it contributed **57 of its 97 entries**).
- **Rosebud-provided SFX-only banks**, or any generator that emitted a
  pile of dings, bongs and stings and nothing else.
- Someone who wrote an iMUSE-flavoured, event-driven music/SFX system
  **unwittingly**, without ever having heard of polyasset. That is a
  sound test waiting to happen, and they have already done the hard part.
- A game with a big music catalogue and no way to audition it.

In every one of those, `polyasset soundtest` is useful **on its own** —
no convert, no ornaments, no house formats, nothing else adopted. It is a
legitimate standalone reason to reach for the tool, and the pitch is one
sentence: *"you already have the bank; this gives the player the ROM test
for it."*

### House flavour, honestly labelled

This is a **DPS house preset** — the arcade styling and the F3 key are a
taste, not a law. A standalone user may not want an arcade overlay bolted
to their game, so it is **opt-in** (never part of `convert`), the title /
subtitle / footer / key are all descriptor fields, and it emits nothing
when there is nothing to list. If polyasset is ever offered outside this
house, this section is the first thing to make optional — and the code is
already shaped for that.

**Splash doctrine.** The sound test is a *tech* screen, so it may name
formats **by job** under the same licence HOW THIS WAS MADE has. The
title, story, Library and HUD still do not. `SPLASH_AND_CREDITS_PLAYBOOK`
governs where it sits in the deck — last, with the making-of, not in
front of the fiction.

## When the jam itself is the constraint (offer this proactively)

**Read this as a `§When to suggest` trigger.** Some jams make severe
**file-count or total-size limits** part of the *theme* — an in-joke in
the itch requirements ("must fit in 64 KB", "under 50 files", "one HTML
file"). When you see that, **offer this section before the user asks.**

That constraint is exactly what polyasset's cleverest modes are for, and
they read as *wit* rather than as compromise:

- **`ornament`** — a whole SFX vocabulary derived from music already in
  the zip. New sound, ~no new bytes.
- **`accent`** — combinatorial visual variety from overlays instead of
  new plates. Nine mounts × four accents = 36 looks for four small files.
- **`--nineslice`** — a UI frame at ~1% of its original size.
- **`cycle`** — animation with **no new frames** at all (palette
  rotation, the Mark Ferrari trick).
- **`--mood`** — a new creature from a remap, not a new sprite.
- **`convert --pack`** — every house file inside one `bundle.pax`;
  *N files become 1* against a file-count cap.
- **`create` / `invent`** — seeded assets that were never a PNG first.
- **maths shelf** — a Julia set or a Hilbert curve *is* its own
  compression: a few numbers that expand into a whole plate.

The pitch is one paragraph: the constraint, which two or three of these
answer it, the byte/file arithmetic, and that nothing existing is
deleted. Then wait. Do not run a catalogue-wide pass unasked — §NEVER
still applies, jam or no jam.

## Two tools, one file budget

Douglas P. Stoothoff. **The problem this section exists for:** polyglot
already took a game near the itch ceiling, and now he wants polyasset run
on the same game too. Both graft into the *same* runnable build.

### The two ceilings

| Ceiling | Warn at | Cap | Applies to |
|---|---|---|---|
| File count | 800 | **~1000** | `-itch.zip` (Kind=HTML) and `_FULL.zip` |
| Total size | 400 MB | **500 MB** | same |
| Single file | — | 150 MB | same |

**`_ARCHIVE_FULL.zip` is exempt.** It is not Kind=HTML and is *supposed*
to blossom. See §The archive cannot hurt the other two.

### Why polyasset is the expensive one

polyitch adds a handful of `.wasm` + glue. Cheap. A naive polyasset
convert writes **four files per still** (`.doi` + `.tld` + `.qoi` +
`.png`) and **three per sound**. A 200-still game is **+800 files on its
own** — enough to blow the cap by itself, never mind what polyitch spent.

So polyasset is the tool that has to be clever, and it is.

### The shared ledger

Both tools write a row into **`.polybudget.json`, beside `index.html`**:

```json
{ "version": 1, "cap_files": 1000, "cap_bytes": 524288000,
  "tools": {
    "polyitch":  { "files": 41, "bytes": 1234,  "note": "languages + glue" },
    "polyasset": { "files": 22, "bytes": 99752, "note": "packed into bundle.pax" }
  } }
```

- Writing your row **never drops the other tool's row**. Additive, like
  everything else here.
- A missing or corrupt ledger is **ignored, never fatal**. It is
  advisory; neither tool is the boss of the build.
- `polyasset budget --path <game>` prints it. `polyitch` prints the same
  combined view after it packages.
- Implementations: `polyasset/budget.py` and `polyitch/src/budget.rs`.
  Both have tests asserting they can read what the other writes.

### The ways to buy room (in order of how much they save)

1. **`convert --pack`** — every house file rides inside **one**
   `bundle.pax` instead of loose. *N files become 1.* The page reads
   members back out with `polyasset.packedStill()`, which uses the
   browser's native `DecompressionStream("deflate-raw")` — **no JSZip, no
   dependency, nothing added to the file count.** This is the big one.
2. **Twin reuse** — a `.png` already shipping in the tree **is** the
   twin. polyasset does not write a duplicate. Free, automatic.
3. **`convert --best`** — emit only the house format that *wins* for each
   asset instead of all three. Roughly 3 → 1.
4. **`--why better`** — drop house files that are pure brag. §Better vs
   brag. Combines with all of the above.
5. **A need run** — invent or adopt a compressor when the four above
   still lose. Research sitting, not a flag until `--why need`.
   §Need vs brag.

```powershell
.\tools\polyasset.ps1 budget  --path "<game>"
.\tools\polyasset.ps1 convert --path "<game>" --graft --pack --best
.\tools\polyasset.ps1 convert --path "<game>" --graft --pack --why better
```

**The twin is never packed away and never skipped.** MUST rule 3 outranks
the budget. Fail-soft survives every one of these switches.

### Order of operations when both tools run

1. `polyitch` first if it is going to run — languages are cheap and its
   count is stable.
2. `polyasset budget --path <game>` — read the headroom *including*
   polyitch's row.
3. Choose the mode from what is left:
   - **> 400 files spare** → a loose convert is fine.
   - **100–400 spare** → `--pack` or `--best`.
   - **< 100 spare** → `--pack --best --why better`, and expect overflow.
4. Convert. polyasset prints the new totals and nags if either ceiling is
   close.
5. Anything that still does not fit goes to `polyasset_archive\` at the
   **project root** — outside the web root — and ships in ARCHIVE_FULL.

### Buying room (the compression menu)

**In this order.** Each buys more than the one below it.

| Tactic | What it does |
|---|---|
| **`convert --pack`** | every house file rides inside **one** `bundle.pax`; the page reads members back with the browser's native `DecompressionStream` — no library, nothing added to the count. **N files become 1.** The big one. |
| **`convert --best`** | emit only the house format that *wins* per asset instead of all of them. ~3 → 1. |
| **`--why better`** | drop house files that are pure brag. Combines with everything above. |
| **a need run** | invent or adopt a compressor when the menu above still loses. Tokenization, a paper, a niche property of a strange format. Research sitting, not a flag (until `--why need`). §Need vs brag. |
| **twin reuse** | a `.png` already shipping **is** the twin. Free, automatic, no duplicate written. |
| **`--nineslice`** | a UI frame at ~1% of its size, and it scales to any size after. |
| **`cycle` / `--mood`** | animation with **no new frames**; a new creature from a remap rather than a new sprite. |
| **`polyasset_archive\`** | whatever will not fit goes to the project root, outside the web root, and ships in the uncapped `_ARCHIVE_FULL.zip`. |

### The advice must outlive the conversation

**A recommendation that lives only in a chat log is already lost.** The next
agent has not read it and the user should not have to remember it. So when a
build is near a ceiling, the tool **writes its own advice into the game's
main `ROADMAP.md`**:

```powershell
.\tools\polyasset.ps1 budget --path "<game>" --write
```

That splices a block between `<!-- POLYBUDGET:START -->` and
`<!-- POLYBUDGET:END -->`, directly under the brag-board — the current file
and byte counts, what is left, and **the compression menu above, in order**.
Regenerated, never hand-edited, never moved. Same discipline as the line
count and the brag-board.

**Standing rule.** Any pass that pushes a game past **800 files** or
**400 MB** ends with `budget --write`. The next person to open that ROADMAP
gets the friendly bonk on the head whether or not anyone remembered to tell
them. Rider crossed it on v2.02 (882/1000 after four brag runs) and the
block went in the same sitting.

### The archive cannot hurt the other two

`_ARCHIVE_FULL.zip` is a *separate archive built from a different file
set*. Growing it does **not** add a byte or a file to `-itch.zip` or
`_FULL.zip`. A 3 GB archive is not a problem to solve.

**But only say that when it has been checked.** The claim is true
*because* the overflow lives outside the shipped web root. If someone
drops it inside `live/`, it is counting against both caps right now, and
that is what the user needs to hear instead. `polyasset budget` and
`polyitch` both verify the directory's actual location and print the
reassurance **or** the warning accordingly. Never offer the comfort
blind.

## Prior versions (and how to date a tool you find)

**The counterweight to recursive improvement.** §The playbook and the
tool grow together says polyasset changes on *every* game it touches.
That is the point — and it is exactly how you get *"these tools used to
work great, now there's a runaway worsening."* Eager self-improvement,
compounded over a dozen games, with nothing to diff against.

So the tools keep `prior versions\` the same way the games do.

```powershell
python "D:\DPS Polyasset UE5 Tool\tools\snapshot.py" "why-i-froze-it"
python "D:\DPS Polyglot UE5 Tool\tools\snapshot.py"  "why-i-froze-it"
```

- **Snapshot AFTER the tests pass**, never before you start. The shelf is
  for *verified-good* states — every zip on it was green when sealed.
- **Never overwrite.** New zip beside the last one, same as a game ship.
- **Never delete one to tidy up.** KEEP-FOREVER (MUST rule 7) applies to
  the tool's own history.
- **Compare the shelf.** `python "D:\dps phaser projects\tools\drift_guard.py"`
  reads `add_parser` names out of the newest `prior versions` zip and out of
  the live `polyasset/cli.py`. A missing command fails. On 2026-10-01 the
  live tree had all 39 commands and every older zip had a subset. The blend
  is the live source. Open an old zip for code only when the guard names a
  command the live tree lost.
- Source only. `target\` and `__pycache__` are build output, not history.
  Test fixtures *are* history — they are what the tests assert against.

### Paleontology: dating a polyasset you did not build

An agent may meet a polyasset that behaves oddly, or a game whose
`live/polyasset/` came from a version nobody remembers. **You can date it
from what it left in the rock.** These are diagnostic — each one is the
first version where the trait appears:

| If you observe… | You are at or after | Notes |
|---|---|---|
| `tools\polyasset.ps1` dies with *"attempted relative import"* | **before v1.7** | the launcher never worked until v1.7 |
| `live/polyasset/` has `.qoi` but no `qoi.js` | **before v1.8** | shipped unreadable for six versions |
| No `specs\NDC.md` but `.ndc` files exist | **before v1.8** | v1.5 added NDC, v1.8 documented it |
| `convert` run twice doubles the file count | **before v1.7** | it inventoried its own output |
| Report says `BETTER (size)` for a file it skipped | **before v1.7** | raw-RGBA ratio printed as a twin ratio |
| `--why` / `polyasset why` missing | **before v1.7** | better vs brag |
| `--why need` / `polyasset bank` / `.sld` missing | **before v1.16** | need run; Sprite Ledger |
| `js/ndc.js`, `js/pax.js` present | **v1.8 / v1.9** | |
| `.polybudget.json` beside `index.html` | **v1.9+** | shared ledger with polyitch |
| `convert --pack` / `--best` accepted | **v1.9+** | |
| `polyasset --version` | authoritative | trust it over every row above |

**The strata are the ROADMAP.** `ROADMAP.md` §1 is a stratigraphic
column, newest layer on top: every version has a dated entry saying what
it added *and what was broken before it*. §3's interaction log is the
same record in one line per layer. Read down through it and you can date
any behaviour you find. **Keep writing it that way** — a version entry
that says only "added X" and not "before this, Y was wrong" is a layer
with no fossils in it.

### When you suspect a runaway

1. `polyasset --version`, then find the nearest `prior versions\` zip.
2. Unzip it *beside* the live tree — do not restore over the top yet.
3. Run **both** suites against each: `test_roundtrip` and
   `test_js_parity`. A real regression usually shows up there first.
4. Diff the module the ROADMAP blames for that layer.
5. Fix forward if you can see the cause; restore the snapshot if you
   cannot. Either way, write the layer down — including what regressed
   and how you spotted it. That is the fossil the next agent needs.

Do not "simplify" a tool by deleting a format, a decoder, a spec, or a
motive. Additive-only is a rule about the tools, not only about the games.

## Console over GUI

Douglas P. Stoothoff, for **both** polyasset and polyitch. The rule that
reads "do not open Mixcraft, Photoshop, or the UE editor" is not about
those three programs. It is the general rule:

> **If a job has a command-line version, run that.** Heavy desktop UIs
> eat RAM to open, are clunky and slow to drive, and push a lot of
> pixels through the agent for very little information. The CLI is
> sleek, quiet, low-bandwidth, scriptable, and it leaves a log.

This is a **host-health** rule as much as a taste one. See
`AGENTIC_SESSION_HYGIENE_PLAYBOOK` — free RAM in single digits is an
early-warning sign, and a GUI opened "just to check something" is the
cheapest thing to not do.

| Instead of opening… | Run |
|---|---|
| Mixcraft / any DAW | `ffmpeg`, `sox` (on `D:\toolchains`) — decode, trim, resample, WAV twins |
| Photoshop / GIMP / Aseprite | `polyasset encode` / `decode`, Pillow, `cwebp`, `oxipng` |
| The Unreal Editor | `polyasset bridge` (stages + CSVs). Editor import is opt-in and runs *inside* UE, later, by hand |
| Unity | `polyitch` doctrine — same answer |
| AutoCAD / LibreCAD | `polyasset create --kind plate`, `encode --to dxf` (R12 ASCII) |
| A hex editor | `polyasset why`, `cube info`, `detect`, or three lines of Python |
| A zip GUI | the project's packager script — never a bare `Compress-Archive` for itch |
| A browser devtools session to "see if it decoded" | `python -m polyasset.tests.test_js_parity` (node, headless) |

**When a GUI is genuinely the only way** — a visual judgement call, a
one-off manual art pass, licensing that has no CLI — say so plainly,
do the smallest possible thing, and close it. Do not leave it open
across a package or a build.

Corollary: prefer **headless verification**. `test_js_parity` checks the
browser decoders with node instead of a real browser for exactly this
reason.

## vork — headless 3D/VFX, called, never vendored (polyasset 1.35.0, 2026-11-07)

<!-- DPS:VORK:2026-11-07 -->
**What it is.** vork (Nullframe, Inc., `github.com/voyager-so/vork`) is a headless GPU renderer built for
agents: scene JSON in; PNG, PNG frames, MP4, MOV or EXR out. It is installed **unmodified** at
`D:\toolchains\vork` (on the user PATH). Retired versions sit in `D:\toolchains\vork-prior\<ver>`, kept and
never deleted (vork's own upgrade guide says keep the old binary; `VORK_BIN` selects one for the SDKs). Shader
cache: `%LOCALAPPDATA%\vork` (~70 MB; `VORK_CACHE_DIR` moves it). On this machine it runs on the RTX 3060
Laptop GPU (Vulkan, ray queries, OIDN denoiser on the GPU).

**Always through polyasset.** `polyasset vork <verb>`, never a bare `vork render`, because on every call
polyasset does five things bare vork does not:
1. **It checks GitHub for a newer vork, every call** (Douglas, 2026-11-07). The `/releases/latest` redirect
   answers without the API's 60-an-hour limit. Offline is a verdict, not a crash: the installed vork is used.
2. **If there is a newer one, it upgrades cleanly** before doing the work (below), and **the learnings from
   that install go back into polyasset and the playbooks, recursively** (below).
3. **It forecasts the job** (time and RAM) and cautions when it is slow even for vork (below).
4. **It runs the job under gentle, with the easy button** (below).
5. **It writes provenance** beside every output, `<out>.polyasset-vork.json`: vork version and commit,
   profile, scene hash, the command, forecast against actual, gentle's verdict and peak, every RAM release,
   any dropped effect, and the licence note.

| Verb | What it does |
|---|---|
| `vork status` | version, licence hash, cache, retired copies, gentle and the easy button, last press, last check, ledger (offline) |
| `vork check` · `vork upgrade [--tag vX]` | the GitHub check · the clean upgrade |
| `vork render SCENE --out X [--profile P] [--set K=V] [--at S \| --frame-start A --frame-end B]` | forecast, then render. `--forecast-only` renders nothing. `--go` for slow jobs, only after the user said yes |
| `vork turntable MODEL.glb\|box\|sphere --out DIR [--frames 8] [--size 256] [--look sprite\|film]` | pre-rendered 3D sprites: transparent PNG frames for a 2D game |
| `vork scenes --path <game>` | the scene JSON a game keeps, flagged against every upgrade's breaking changes |
| `vork guard --path <game>` | a game never carries vork's runtime |
| `vork run -- help upgrade` | any other vork verb (`help`, `std`, `init`, `setup`), after the check |
| `vork learned <ver>` · `vork license --bless <sha> --note "..."` · `vork baseline` | close the recursion · bless a licence text an agent has read · put the installed version in the ledger |

**The method, borrowed from vork itself.** Write scene JSON → `--profile std/previs` (about a second) →
**look at the picture** → `std/final` (delivery) → `std/path` only for glass, caustics or exact indirect
light. polyasset prints `VORK-METHOD` when a final arrives with no previs of that scene on record.

**Licence and compliance.** vork Preview License, text sha256 `8c7b7618…404e`, reviewed 2026-11-07 for 0.1.0
and 0.2.0 (byte-identical). **May:** use it for anything, commercial included; let agents drive it; modify
it for our own use; share **unmodified** copies with every notice. **May not:** sell or relicense it;
distribute a modified vork; offer it as a hosted render service; strip the notices. **What we render is
ours.** Assets a scene uses keep their own terms: vork's bundled examples carry CC BY, CC BY-SA and Pexels
credits, so keep those with any render of an example (the provenance note says so). Therefore polyasset
calls the exe; nothing of vork is copied into polyasset or into a game (`vork guard`); there is no render
server, ever. **A release whose LICENSE text we have not reviewed is not swapped in.** The old vork keeps
working, the new tree waits in staging, and `VORK-LICENCE-REVIEW-PENDING` nags until an agent reads the diff
and `--bless`es it, or leaves it.

**The clean upgrade** (vork's own manual-archive steps, each one checked). `SHA256SUMS` **and** GitHub's
asset digest must agree → the zip comes down through `gentle.py fetch` (resumable, hash-checked) → names
that climb out of the folder are refused → unpacked to `D:\toolchains\vork.new-<ver>` → licence gate → the
easy button → `vork setup` and a previs smoke **from staging** → refused while `vork.exe` is running →
whole-tree swap (PATH unchanged), the old tree to `vork-prior` → `vork setup` again **from home** → smoke from
home → `vork help <every topic> --all` captured and diffed against the last version →
`vork_ledger\<ver>\LEARNINGS.md`, the ledger block below in every copy of this playbook, and
`PENDING_LEARNINGS.json`. Any failure leaves the installed vork exactly as it was.

**The recursion.** `VORK-LEARNINGS-PENDING` prints on every vork call and in `doctor` until an agent has:
read LEARNINGS.md (release notes, help diff, `vork help upgrade`); fixed `polyasset/vork.py` where vork
changed (scene fields it writes, flags, defaults it must now state, exit codes, the `BREAKING` table that
`vork scenes` checks); written the lesson into **Learned from each install** below; bumped polyasset with a
ROADMAP layer that says what was wrong before; run the tests; snapshotted; run
`python tools/update_playbook_refs.py`; and then run `polyasset vork learned <ver>`.

**Forecast before rendering** (Douglas: "so the user doesn't walk into a trap"). `polyasset/forecast.py` is
general (any renderer, encoder or separator; vork is its first caller). Its basis, most trusted first: this
machine's measured runs (the same scene exactly, else the median rate for the profile) → one probe frame
(only when one frame should take two minutes or less; it says its expected cost first and its pixels are
deleted) → vork's published timings (README, NVIDIA L4; rough). Work = frames × megapixels × samples ÷ the
profile's default. Tiers: **quick** under 2 min (one line) · **heads-up** 2–15 min · **slow** 15–60 min ·
**ambitious** over an hour, or 20× vork's own typical job ("ambitiously slow even for vork"). Slow and
ambitious print `FORECAST-CAUTION` with the reasons and the cheaper ways, and **stop (exit 6) without
`--go`. An agent never passes `--go` on its own: it repeats the forecast to the user and asks.** Every
`FORECAST-*` line is repeated in chat. Every job, `--go` or not, runs under a gentle deadline (at least 10
min, twice the slow end), so a wrong forecast cannot run all night. Afterwards `FORECAST-ACTUAL` says how far
off it was, and that run is the next forecast's evidence. The classic trap it names: a movie with no
`--frame-end` renders the **whole clip** (default 10.4 s × 24 fps = 250 frames).

**Gentle and the easy button** (Douglas: "add the Gentle app/feature/concept along with the EasyButton").
`polyasset/gentle_glue.py`, general like the forecaster:
- every vork job (setup, smoke, probe, render, the download) runs under `gentle.py run --preset gpu
  --release`: an 8 GB cap, a 4 GB floor that never moves, a GPU temperature guard, and the deadline above;
- the forecast says whether the job's **measured peak** (gentle's `peak_job_gb`, kept in the forecast
  ledger) fits above the floor, from gentle's own `headroom` reading (`FORECAST-RAM` when tight);
- **the easy button is pressed on purpose** before an upgrade's `vork setup` (0.2.0 peaked at 4.12 GB) and
  before any render that forecasts heads-up or worse, or tight on RAM. The press is `gentle.py release`, the
  same press as `easybutton` (`D:\DPS Easybutton`); polyasset never re-implements it;
- every press, deliberate or `--release`, comes back as `VORK-RAM-RELEASE … before X GB available -> after
  Y GB available`, goes into provenance and `vork_ledger\ram.jsonl`, and **is repeated to Douglas in chat,
  without exception**;
- a refinement to the button found during vork work goes into `gentle.py release_ram()` **and**
  `D:\DPS Easybutton\easybutton.py` in the same sitting.

**Learned from each install.**
- *0.1.0 (Grok, 2026-11-07).* The official installer defaults to `%LOCALAPPDATA%` (C:). Ours uses
  `PREFIX=D:\toolchains\vork` and `VORK_NO_MODIFY_PATH=1`, then adds the folder to the user PATH itself.
  Shader setup 75.6 s; previs smoke 0.95 s.
- *0.1.0 → 0.2.0 (polyasset 1.35.0, 2026-11-07; 0.2.0 was released seven minutes after Grok installed
  0.1.0, and the first every-call check found it).* Breaking: scatter builders, `render_arguments`,
  `post/vignette`, `post/lens_distortion`, `post/glare` and the fog programs are gone (`vork scenes` flags
  them). **Default roughness 0.5 → 0.3, so polyasset's scene generators state every material input** and a
  default can never change our look. Denoising moved to display-exposure units: recheck dim frames.
  **Progress now goes to stderr every 5 s, and vork says any stderr is not failure.** Under Windows
  PowerShell 5.1 a caller's `2>&1` turned a stderr line into a terminating error inside
  `tools\polyasset.ps1` (`$ErrorActionPreference='Stop'`) and killed the first upgrade attempt mid-way
  (nothing was swapped; the re-run was clean). The launcher now runs the CLI under `'Continue'`. Dropped
  effects are listed in `OUT.meta.json` `warnings`, so polyasset prints `VORK-EFFECT-DROPPED`: exit 0 is
  not proof the look is complete. Setup took 86.2 s at a 4.12 GB peak, and the first render from home still
  compiled, so setup now runs again from home after the swap.
- *Turntables (1.35.0).* vork's default display, `std/agx`, is a film look: linear (0.75, 0.55, 0.3) came
  out a pale (194, 179, 158). Sprites use `--look sprite` (the default): `std/standard` with
  `dither_intensity: 0`, the colour asked for and no dither noise for DOI, SLD or QOI. `--look film` keeps
  AgX. Camera distance 3.5 keeps a margin on the corner-on frames.

**When to offer it.** `polyasset suggest` names vork when a game holds glTF models (a turntable into
sprites, previs first). Other meshes (.obj, .fbx, .blend) must be exported to .glb first, because vork
imports glTF only. vork is a build-time tool for **our own** stills, sprite strips and clips: the browser
zip carries the renders, never the engine.

### vork ledger (generated by `polyasset vork` on every install and upgrade)

<!-- VORK-LEDGER:START -->
| Date | vork | From | Licence | Setup | Previs smoke | Help changes | Learnings |
|---|---|---|---|---|---|---|---|
| 2026-11-07 | 0.1.0 | - | reviewed | - | 1.38 s | baseline | `D:\DPS Polyasset UE5 Tool\vork_ledger\0.1.0\LEARNINGS.md` |
| 2026-11-07 | 0.2.0 | 0.1.0 | reviewed | 86.214 s | 0.87 s / 3.99 s | +1 topics ['upgrade'], -0 [], 16 changed | `D:\DPS Polyasset UE5 Tool\vork_ledger\0.2.0\LEARNINGS.md` |
Generated by `polyasset vork` on every install or upgrade. Never hand-edited.
<!-- VORK-LEDGER:END -->

## Installs (D: only)

| Tool | Job | Where |
|---|---|---|
| ffmpeg / ffprobe | anything → PCM / stills | `D:\toolchains\ffmpeg` |
| libwebp (`cwebp`/`dwebp`) | WebP | `D:\toolchains\libwebp` |
| oxipng | lossless PNG crush | `D:\toolchains\oxipng` |
| sox | classic audio swiss-army | `D:\toolchains\sox` (optional) |
| flac / opus-tools | lossless / Opus | `D:\toolchains\flac`, `opus-tools` (optional) |
| Pillow + numpy | twins, quantize, generators | already resident (Store Python) |
| vork (version: `polyasset vork status`) | headless 3D/VFX stills, sprite frames, movies | `D:\toolchains\vork\vork.exe`; retired versions `D:\toolchains\vork-prior\` |

vork is the official, unmodified binary, always called through `polyasset vork`, which checks GitHub
for a newer vork on every call, upgrades it cleanly, forecasts each render and runs it under gentle.
Licence, method and the rest: **§vork** (polyasset 1.35.0).

```powershell
powershell -File "D:\DPS Polyasset UE5 Tool\tools\install_toolchains.ps1"
```

Probe `TOOLCHAIN_REGISTRY.md` first. Never default-install to
`C:\Program Files`.

---

## Create / invent (nothing prior)

Convert is one verb. **Create is the other.**

A kind is a seeded recipe. It is born in the format that fits it
(TLD for repeating stamps, GLD for a hoof that is two grains, `.scr`
for a Bayer ramp). The PNG/WAV twin still writes so the page, UE5,
and Electron do not have to know.

```powershell
.\tools\polyasset.ps1 create --kind list
.\tools\polyasset.ps1 create --kind ledger --seed 42          # .tld + .png
.\tools\polyasset.ps1 create --kind hoof   --seed 7           # .gld + .wav
.\tools\polyasset.ps1 create --kind dither --seed 3 --to scr  # ZX native
.\tools\polyasset.ps1 invent --kit jam --seed 1 --path <game>
```

`invent` drops a kit into `live/polyasset/invented/` (or `-o`). Kits:
`jam`, `chip`, `retro`, `sfx`, `weird`.

Do **not** invent a PNG first "so we have something to encode." The
house file is the original. The twin is the fallback.

A **need run** may invent the *format itself*, not only a seeded
asset in a format we already have. That is a new extension: spec +
Python + JS + twin, sourced from a paper or a niche property, not
from the costume shelf. §Need vs brag. `create --kind` for a format
that does not exist yet is the sitting; do not fake it as `--why brag`.

## Proprietary multidimensionality (OLAP cubes)

A PNG is rank 2. A WAV is rank 1. Fancy assets are not.

**`.ndc`** (NDC1) is a house hypercube: named dimensions, packed cells
(u8 or f32), no Analysis Services, no install. Rank 1 is a vector, 2 a
matrix, 3 a cube, 4 a tesseract.

OLAP verbs (same names the warehouses use):

```powershell
.\tools\polyasset.ps1 create --kind olap --seed 1          # plane×family×measure
.\tools\polyasset.ps1 create --kind hyper --seed 2         # x×y×t×ch
.\tools\polyasset.ps1 create --kind spectre --seed 3       # time×freq + wav
.\tools\polyasset.ps1 cube path\to\foo.ndc info
.\tools\polyasset.ps1 cube path\to\foo.ndc slice --dim measure --index 0
.\tools\polyasset.ps1 cube path\to\foo.ndc dice --dim plane --start 2 --end 6
.\tools\polyasset.ps1 cube path\to\foo.ndc rollup --dim family --how mean
.\tools\polyasset.ps1 cube path\to\foo.ndc pivot --dim plane --with family
.\tools\polyasset.ps1 invent --kit olap --seed 1 --path <game>
```

The PNG twin is a heatmap of two dimensions (other dims mean-rolled).
Do not flatten the cube and delete the `.ndc`. Convert of a PNG into
`.ndc` makes a rank-2 cube named x,y — that is the *turn* path. Create
is how you get rank 3+.

A game generator (`tools/gen_*.py`) may call `polyasset.create.emit`
from the same seed it already uses. Same pixels, extra format.

## Cute advanced math

`polyasset/maths.py` is a shelf of seeded recipes whose comments
*are* the lecture (Julia, quaternion Julia, Lorenz, golden-angle
phyllotaxis, Poincaré disk, Ulam spiral, logistic bifurcation,
Hilbert curve, spherical harmonics, Hopf fibration, Dirichlet η,
Clifford attractor). The bytes are ordinary DOI / DXF / PLT / NDC.

```powershell
.\tools\polyasset.ps1 create --kind julia --seed 40
.\tools\polyasset.ps1 create --kind hopf --seed 2
.\tools\polyasset.ps1 create --kind zeta --seed 1      # .ndc of |η(1/2+it)|
.\tools\polyasset.ps1 invent --kit math --seed 1 --path <game>
```

HOW THIS WAS MADE may name a kind by job. Title / story / HUD do not.

## Better vs brag

Douglas will want one, the other, or both, on a whim. **The tool does not
choose the motive. It names it.** That is the whole point: an agent
cannot pretend a fatter Quake MDL is a size win, and cannot refuse a
showcase he asked for.

| Motive | Means | On a convert |
|---|---|---|
| **better** | the format earns its keep — smaller than the twin, *or* it holds something a raster/PCM cannot (a vector, a mesh, rank ≥ 3) | skips pure-brag house files |
| **brag** | the format is for the zip that wants to show off | writes it and labels it |
| **both** | write everything, print both columns — **the default** | writes everything |

```powershell
.\tools\polyasset.ps1 convert --path "<game>" --graft --why better
.\tools\polyasset.ps1 create  --kind dither --seed 9 --why brag
.\tools\polyasset.ps1 invent  --kit id --seed 1 --why better --path "<game>"
.\tools\polyasset.ps1 why "<game>\live\polyasset"        # names motives, writes nothing
.\tools\polyasset.ps1 why "<game>\live\polyasset" --why better   # what a convert would skip
```

**The PNG/WAV twin is never skipped by a motive.** `--why better` prunes
house files, never the fallback. MUST rule 3 outranks every motive.

`polyasset why` is an **inspector**: it reads, prints, and writes
nothing, so it is safe over a shipped `live/polyasset/` right before an
upload. It also flags any house file sitting there with **no twin** —
that is a MUST rule 3 violation and a page that cannot fall back.

**Say the denominator.** This is where an honest agent gets caught being
sloppy. There are two different ratios in this tool:

- `tld_stats` / `gld_stats` measure against **raw RGBA / PCM**. A ledger
  at "2% of raw" is a tokenization win.
- `judge()` measures against the **PNG/WAV twin** — the thing that
  actually ships in the zip.

A sheet can be 2% of raw and *still* lose to a good PNG. Quoting the
first number as if it were the second is the exact dishonesty this
section exists to prevent. Convert's report labels which one it is
printing, and no longer lists a file under BETTER that the same pass
just skipped.

Costumes are fine **when he asked for one**. A ZX `.scr` is better only
on a Spectrum; a WAL is better only in a Quake 2 texture slot. Under
`--why brag` they ship, labelled. Under `--why better` they do not.
Neither answer is a scolding.

A third motive — **need** — is a *sitting*, not a file verdict. It
authorises inventing a format after the shelf loses. It is not an
alias of better, and it is not brag with a paper taped on. §Need vs
brag.

## Need vs brag

Douglas P. Stoothoff. **A need run is not a brag run.** They are
opposite sittings. The tool (once `--why need` ships) names the
motive; he chooses it. Until the flag exists, the agent names it in
the report and does the research by hand.

| Sitting / verdict | What you are doing | Invent a format? |
|---|---|---|
| **need** | a real constraint — the zip is tight, a sheet or SFX repeats and will not fit, or no shelf format holds the job | **yes**, if nothing we already ship is winning |
| **brag** | the zip wants to show off | only as a costume off the shelf |
| **better** | *(not a sitting — a file verdict)* this house file earns its keep vs the twin | no |

**Need may make up a file format.** Tokenization and other compression
tricks are the usual tools. The source of the invention is not the
costume shelf and not a whim:

1. **Stale internet** — a forgotten codec, an abandoned paper, a
   packing trick that was good in 1994 and never got a JS decoder.
2. **Current internet** — a data-scientist post or preprint from this
   week examining something they just found. A new coder, a
   content-defined chunk, a transform this sheet actually has.
3. **A rare niche advantage of a strange existing format** — not a
   costume. The format is terrible for photographs and perfect for
   *this* chrome, *this* hoof, *this* cube. Adopt it (Python + JS +
   spec). Do not invent a house twin of a thing we can just use.

**Made-up still has to be real.** A need-run format that is only a
renamed PNG is brag wearing a paper citation. It must:

- Do a job no current house or retro format is winning (MUST rule 4).
- Use a real trick — tokenization, a dictionary, a transform, a rank,
  a packer — that this corpus actually has.
- Ship `specs/<FMT>.md`, a Python codec, a JS decoder in the graft,
  and the PNG/WAV twin (MUST rule 3). The twin is never skipped
  because the paper was exciting.
- Still face `judge()`. If it loses to the twin *and* holds nothing
  the twin cannot, it was not needed. Drop it, or relabel it brag
  if he asked for the showcase. Do not leave a failed experiment in
  the itch zip under a need flag.

**Need is the sitting. Better is the verdict.** A need-run file that
beats the twin is better. A need-run file that loses is a failed
experiment. The Cartulary (Rider v1.99) was a *brag* run that
happened to land four genuine betters — that is allowed, and it is
not a need run. A need run that invents nothing because TLD already
won is also allowed: the shelf was enough.

**Tokenization, still, is not an LLM vocabulary.** Two identical
cells become one tile; twelve identical grains become one grain.
A new tokenizer is a new house format (spec + codec + JS), not a
prompt. See §House formats.

**Cite the find.** The spec names the paper, the post, or the niche
property (URL or title is enough). HOW THIS WAS MADE may name the
format *by job*. Title, story, Library, HUD do not say
"tokenization scheme" or "proprietary container" (NEVER list).

**`--why need` shipped in v1.16**, with the first invented format it
authorised: **`.sld` Sprite Ledger**. Better *prunes* costumes. Need
*authorises invention* after the shelf loses. `suggest` offers a
need sitting when a folder of small-palette sprites is sitting
unbanked, or when `--pack --best --why better` still does not buy
the room.

```powershell
.\tools\polyasset.ps1 bank --path "<game>" --graft          # the need verb
.\tools\polyasset.ps1 convert --path "<game>" --graft --why need
```

Do **not** invent a format to have invented a format. That is brag.
Do **not** open Photoshop, a hex GUI, or a paper-PDF reader that is
a browser if the text extract will do. Console over GUI.

## Enhancing a WEB_TO_UE5 conversion

When an agent is mid dual-path port (`WEB_TO_UE5_MODERNIZATION_PLAYBOOK`),
polyasset is the asset half of the same recipe polyitch is for
languages.

1. **Keep the static client bootable.** Convert/graft into `live/` or
   `ItchWeb/static`. Never "move assets into Unreal and leave the
   page empty."
2. **Stage, do not import-by-hand.** `polyasset bridge` writes
   `Content/<Game>/ImportStaging/Polyasset/Art|Audio` and
   `Bridge/polyasset_manifest.json` plus two CSVs (`PolyassetStills`,
   `PolyassetSounds`). Stable IDs. Additive.
3. **Editor import is opt-in.** `Scripts/import_polyasset.py` (copied
   by `bridge`) runs *inside* the Unreal Editor. It imports the
   staging PNGs/WAVs into `/Game/Imported/Polyasset/`. It does not
   run from this CLI — UBT is not a browser, and this tool does not
   pretend it is.
4. **ItchWeb/static** if it is a separate tree from `live/`: `bridge`
   mirrors `live/polyasset/` across so both web skins see the twins.
5. **Pixel Streaming stays optional sauce.** Floor 1 still plays
   with the network unplugged.
6. **Do not open Mixcraft, Photoshop, or the UE editor** for a
   convert or a bridge. `doctor` then `bridge`. Same as polyitch.
   §Console over GUI — the CLI equivalent exists for nearly all of it.

Checklist add-on for a healthy port (goes next to the WEB_TO_UE5
"Is this port healthy?" list):

- [ ] `polyasset suggest` was run; convert only if the user blessed it
- [ ] `live/polyasset/` (or ItchWeb equivalent) has twins + glue
- [ ] `Bridge/polyasset_manifest.json` exists if a `ue5/` tree exists
- [ ] Electron, if any, still points at `live/` — no forked assets

## Electron / Steam later

Keep this in the back of the mind. Do not build the EXE as a side
effect of a format convert.

- The wrapper is forty lines. `ELECTRON_DESKTOP_PLAYBOOK`.
- `files: ["desktop/**", "live/**"]`. Two copies drift.
- Electron is Chromium, so `fetch()` of `.doi` / `.wasm` works under
  `file://`. The PNG/WAV twin and the JS twin still ship. Fail-soft
  is not revoked because the desktop build is luckier.
- Steam depot = `electron-builder --dir` output, not the NSIS
  installer.
- Install Electron itself where the playbook already says. Do not
  invent a 50 GB anything on C: for this.

## Versioning a go-polyasset

Same arithmetic as polyglot, smaller first jump because a convert is
not a new rules kernel.

- First graft on a game that had only PNG/MP3: **+0.05 to +0.10**.
  Count house formats actually wired (not just written to disk) and
  the JS decoders as magnitude.
- Later convert of new art: **+0.01 to +0.03**.
- Write the arithmetic in the ROADMAP log. A silent VERSION is not
  a ship.

---

## Making-of glass

HOW THIS WAS MADE (last in the deck) may name formats **by job**:

> TLD stores the menagerie sheet as unique 8×8 cells. GLD stores the
> hoofbeat as one grain. DOI is the indexed sprite. The PNG and WAV
> are still there if a decoder misses.

Title / story / Library / HUD do not.

---

## The playbook and the tool grow together

**This is the point of the tool, not a footnote to it.**

This playbook is not finished. Neither is `D:\DPS Polyasset UE5 Tool`.
Douglas's standing order, the same one polyitch runs under: **polyasset
and this playbook are improved recursively, together, every time the tool
is used on an actual game — the first time and every subsequent time.**

A game is not merely a consumer of polyasset. Each game it is pointed at
is the occasion on which polyasset gets better, because a real asset tree
is the only thing that finds the gaps a synthetic fixture never will:
the sheet that tokenizes to nothing, the `.mod` ffmpeg chokes on, the
`index.html` the graft mangles, the format that turns out to be pure
brag. **Expect to ship a tool improvement on every go-polyasset.** A
sitting that converted a game and changed nothing in `D:\DPS Polyasset
UE5 Tool` is the suspicious one.

| We hit… | Also do… |
|---|---|
| A decoder 404 / parse-fail / a house file the page cannot read | Fix `polyasset/js/*.js` **and** its Python twin so they agree. Append a dated field note **here**. |
| A format that never earns its keep on real art | Do not ship `add(1,1)` in file form. Update §Default format → job map, or let `--why better` skip it. §Better vs brag. |
| A need that no shelf format wins | Invent or adopt. Spec + Python + JS + twin. Cite the paper, the stale find, or the niche property. Do not invent a format to have invented one. §Need vs brag. |
| A ratio that lies (raw-RGBA quoted as if it were the twin) | Fix the report to name its denominator. §Better vs brag. |
| A convert that is not re-runnable, or eats its own output | Fix `convert` / `detect`. Additive and idempotent are not optional — MUST rule 7. |
| A graft that breaks `index.html` | Fix `graft.py`. Update §Graft shape. Keep it idempotent. |
| A converter path, `\\?\` gotcha, or a locked temp WAV | Fix the backend. One line in §Installs or `TOOLCHAIN_REGISTRY`. |
| A house format with no spec, or a spec that lies | Write / correct `specs\<FMT>.md`. A documented format that does not exist is a bug. |
| A sister playbook that says the opposite | One pointer there. Do not fork a second polyasset doctrine. |
| "We need a new converter / SDK" | Probe `TOOLCHAIN_REGISTRY.md`. If missing, unpack on **`D:\toolchains`**, never C:. Tens of GB is *certainly* D: — or stop and ask. Note the path in the registry *and* here. |

**How (so any LLM does it the same way):**

1. Fix the tool until *its* vision works (convert, create, twin, graft,
   bridge, motive).
2. Run `python -m polyasset.tests.test_roundtrip` and
   `.\tools\polyasset.ps1 doctor`.
3. Append a dated field note to **this** playbook. Do not weaken
   MUST / NEVER.
4. Append a line to `D:\DPS Polyasset UE5 Tool\ROADMAP.md`.
5. Sync the landing pads and the game's `_playbooks/` copy —
   `tools\update_playbook_refs.py` is the belt.
6. One field-note bullet on the sister playbooks that already point here.
   Do not rewrite their jobs.
7. **Any install that sitting needs goes on D:** (`D:\toolchains\<name>`).
   This applies to polyasset *and* to any other tool the stumble
   required. C: is not the overflow disk, and it has a 150 GB floor that
   was reclaimed on purpose.

A game-only workaround that leaves polyasset and this file stale is a
missed step, not a ship.

---

## Field notes

- **2026-09-04 — Spiracle first go-polyasset: the tool was blind to `live/*.js`.**
  `gameplay.py` only globbed `live/src/*.js` (Rider's layout). `realitycheck.py`
  only walked `src/`. `bank.py` only collected `*.png`. Spiracle is a Three.js
  dual-path game: play code is `live/*.js`, stills are `.webp`. A convert on
  this tree would have looked like a demonstration and a Sprite Ledger of
  HMBT plates would have been a no-op. Fixed in the tool: gameplay and
  realitycheck scan `live/` as well as `src/`; bank collects png/webp/jpg.
  Same sitting as Spiracle v5.20.

- **2026-08-21 — ILBM in the tool glue (v1.18), pairs with polyitch 0.1.12.**
  Rider v4.20 loaded `ilbm.js` from the *game* glue; the tool still shipped
  a glue that never mentioned it. `polyasset graft` would have copied that
  glue over the game's and put colour cycling back in the dark — the same
  shape as polyitch 0.1.11 regenerating glue without WASI / `odin_env`.
  Decoder now lives in the tool, graft copies it, glue loads it, honesty
  names any `*.js` decoder on disk the glue does not fetch.

- **2026-08-21 — honesty debt, Rider v5.55 / polyasset 1.17.0.** Same
  sitting as polyitch 0.1.12. `assetcheck`/`doctor` now name (a) a packed
  vault that `getImg` races (v5.46 404 storm — Image fires error once)
  and (b) several `atlas.png` siblings counted as one family (last-file-wins,
  the Grain-audit shape). A game-only vault wait that left this tool
  untouched would have been the suspicious one.

- **2026-08-15 — first need run invented SLD (v1.16).** Rider's itch
  zip sat at 882 / 1000. 366 generated PNGs, 330 of them 4–8 colours
  with 68% of 8×8 cells repeating *across* files. TLD lost: it is one
  picture and it stores RGBA tiles. **`.sld` Sprite Ledger** is TLD
  pointed at a corpus — exact per-family palette, shared tile
  dictionary, zlib payload. 240,807 bytes = 69% of the PNG sum and
  76% of the lossless atlas twin. VFX (7,260 colours) stayed PNG;
  the shelf already won. Cite: NES CHR + nametable; GameTileNet
  (arXiv:2507.02941, 2025); grid-to-token (DevGenius, 2025).
  `polyasset bank` is the verb. `--why need` is no longer deferred.
  Play calls `polyasset.bank` / `polyasset.sprite`; the loose PNG
  answers if the ledger is late. Itch zip omits the 330 banked PNGs
  (they stay in the tree and in FULL).

- **2026-08-15 — need vs brag.** A need run is not a brag run. Brag
  picks costumes off the shelf. Need may **invent** a file format —
  tokenization or another compression trick — drawn from stale or
  current internet (a data-scientist post or preprint examining
  something just found) or from a rare niche advantage of a strange
  existing format. Need is the sitting; better is the file verdict
  after. Full doctrine: §Need vs brag.

- **2026-08-15 — splash thumbs are not a job.** Rider's cadastre / cartulary
  / practicum pages printed `form: '.dxf'` next to a PNG atlas. The house
  files sat in bundle.pax and were never decoded in the turn loop. v1.13
  adds `scr.js` + `dxf.js`, `polyasset gameplay` (verdict: LAME vs in
  play), and Rider v2.46 wires TLD/DOI/QOI/SCR into the floor, the tithe
  NDC into the coin you collect, and the cadastral DXF into the HUD
  plate. A format that is only a splash label has not been used.

- **2026-08-15 — Rider v2.43: political beats have no SFX, convert still
  loses.** The JS front-foot sat a parcel, lost it, and offered the Seat
  with log lines only. `ornament --event sitting` died as unknown. v1.12
  adds aliases (`sitting`/`seizure`/`coronation`) and `suggest` names
  them when `ascent.js` exists. Do not invent a new sample. Do not
  convert the plates. Derive.

- **2026-08-13 — maiden game use: Rider Of The Nine Planes (v1.10).**
  The recursion doctrine paid on the first try. **Convert lost on good
  art** — Rider's 1024×1024 webp plates have ~16 384 unique cells, so
  TLD ran 796–4010%, QOI 552–1381%, and GLD sat at 100% on sampled SFX.
  A strict `--why better --best` pass correctly ships *nothing*. That is
  honesty, but it left polyasset with nothing to offer a well-made game,
  so it learned to **derive** rather than turn: `ornament.py` (quote the
  score) and `accent.py` (z-layer the art). Five bugs found only because
  the tree was real: accents written full-canvas 24-bit landed *fatter
  than the WEBP they decorate* (fixed: crop to bbox + posterise + match
  the base codec, 79% → 32%); `nine_slice`'s default inset saved nothing
  (fixed: cap at 48 px, then 104× smaller); `bridge` **re-staged its own
  output** (`pa_sound_pa_sound_pa_sound_*`) — the eats-its-own-tail class
  fixed for convert in v1.7 and never applied here; `bridge` **staged the
  music catalogue** as uncompressed WAV, putting 61.5 MB into the FULL
  zip (MUST rule 11 now enforced at the bridge too); and the ornament
  format choice was fixed at GLD when sustained archetypes need DOA
  (`--to auto` keeps the winner). Rider shipped v1.93 with 6 ornaments,
  4 accents, one 9-patch — **27 files, 441 KB** in `live/polyasset/`.

- **2026-08-13 — every game is a recursion, not just every stumble.**
  Douglas, stated for both tools at once: the point of polyasset (and of
  polyitch) is that it gets **agentically, recursively improved on every
  game it is used with** — the first time and all subsequent times — not
  only when something breaks. A real asset tree finds what a fixture
  cannot: the sheet that tokenizes to nothing, the `.mod` ffmpeg chokes
  on, the format that turns out to be pure brag. Expect a tool change per
  go-polyasset; a convert that left `D:\DPS Polyasset UE5 Tool` untouched
  is the suspicious one. Same sentence now lives in
  `POLYGLOT_ITCH_PLAYBOOK` §The playbook and the tool grow together.
  **The vision is the same for both.**

- **2026-08-13 — the page could not read what we shipped it (v1.8).**
  `convert` writes `stills/*.qoi` and `create --kind olap|hyper|spectre`
  writes `.ndc`, but there was no `qoi.js` and no `ndc.js`, and the glue
  dispatched *every* non-TLD still to `decodeDOI` — so a `.qoi` could only
  ever throw and fall back to its twin. Both decoders written and checked
  against Python byte-for-byte; glue now dispatches by extension and loads
  each decoder independently so one 404 cannot take the others down;
  `graft` copies them. `specs/NDC.md` written — the playbook had been
  promising a spec that did not exist.

- **2026-08-13 — better vs brag (v1.7).** The tool names the motive; he
  chooses it. `--why better | brag | both` on convert / create / invent,
  plus a read-only `polyasset why <file|folder>` inspector. The twin is
  never skipped by a motive. Four things fixed in the same sitting:
  **the launcher had never worked** (it handed python the folder, so
  `from .cli import main` died — now `-m polyasset` + `PYTHONPATH`, which
  also keeps the caller's cwd for `--path`); **convert ate its own tail**
  (`detect.SKIP` excluded `polyitch` but not `polyasset`, so a second
  pass re-encoded its own twins and a `.doa` showed up as a *source*);
  **the report bragged about files it had just skipped** (raw-RGBA ratio
  printed next to a twin-ratio verdict — two denominators, one claim);
  **PAX silently dropped members on a stem collision**
  (`ui/icon.png` + `hud/icon.png` → same arcname); and **the playbook sync
  un-synced the landing pads** (it copied this file out, then treated the
  copies as sister playbooks and appended the "what is polyasset" pointer
  to them, so every pad drifted from its own source). Landing pads are
  byte-for-byte copies or they are not in sync — verified by hash now.
  Handoff context for this sitting:
  `HANDOFF_2026-08-13_GROK_TO_CLAUDE.md`.

- **2026-08-13 — tool exists.** First ship of polyasset v1.0. House
  formats DOI/DOA/TLD/GLD/PAX, QOI, retro stills, JS twins, D:
  converters (ffmpeg, libwebp, oxipng). Sox is optional; SourceForge
  blocked the first fetch.

- **2026-08-13 — three floors (v1.1).** Web is the ship. UE5 is the
  parallel native path (`polyasset bridge` → ImportStaging + Bridge
  CSVs). Electron/Steam is later and is the same `live/` folder.
  `WEB_TO_UE5_MODERNIZATION_PLAYBOOK` and `ELECTRON_DESKTOP_PLAYBOOK`
  carry the same sentence. Do not fork assets for the EXE.

- **2026-08-13 — ffmpeg temp wav on Windows.** `tempfile.mkstemp`
  leaves the fd open; ffmpeg then cannot write and `unlink` hits
  WinError 32. Close the fd before the encode. `bridge` prefers
  existing `.wav` over `.mp3` so a locked sample cannot empty Audio/.

- **2026-08-13 — create / invent (v1.2).** Not only turning files.
  Seeded recipes author house/retro stills and sounds from nothing.
  Twin still emits. `invent --kit` drops a set into
  `live/polyasset/invented/`.

- **2026-08-13 — maths.py (v1.6).** Seeded Julia / quat Julia / Lorenz /
  phyllotaxis / Poincaré / Ulam / logistic / Hilbert / Y_ℓ^m / Hopf /
  η(s) / Clifford. Comments carry the math. Kit `math`.

- **2026-08-13 — NDC hypercubes (v1.5).** Proprietary n-dimensional
  cubes, OLAP slice/dice/rollup/pivot. Kinds olap / hyper / spectre.
  Kit `olap`. PNG twin is a 2D heatmap. Not SSAS. No C: install.

- **2026-08-13 — Quake MDL and stuff (v1.4).** id-era interchange:
  MDL IDPO v6 (not HL studio), MD2, SPR, WAL, PAK, WAD2, .map.
  `create --kind alias|q2|wal|spr|qmap`. Kit `id`. No engine install.

- **2026-08-13 — DXF and the dawn (v1.3).** Semi-commercial interchange
  (DXF R12, not DWG; HP-GL; EPS; Gerber; ASCII STL) and old stills/sounds
  (MacPaint, XBM/XPM, Sun Raster, Tek 4014, PETSCII, AU, VOC, 8SVX).
  Create kinds `plate` / `plotter` / `relief` / `mac`. Kits `cad` and
  `dawn`. No AutoCAD. No C: install.

- **2026-08-13 — C: floor 150 GB.** New installs on D:
  (`D:\toolchains`, this tool folder). Keep C: **above 150 GB free**.
  `doctor` prints both drives. `install_toolchains.ps1` refuses a
  non-D: dest. Do not spend C: down to the floor because a default
  installer pointed at Program Files.

*End of playbook.*


---

## FIELD NOTE — LOAD-BEARING, OR IT IS A THUMBNAIL (Rider v3.30, 2026-08-18)

Recorded under the standing rule that polyasset and this playbook grow
together. The complaint that prompted it was made bluntly and was correct:

> *"do you get the feeling the odd formats were used as demonstrations in the
> splash screens and not in gameplay senses?"*

That is the failure mode this playbook has to name, because it is the easy one
to fall into: a `.dxf`, an `.ndc` cube, a `.tld` are decoded, drawn once on an
attract page as a thumbnail with a caption saying which format it is, and the
game itself never reads them again. The format is then **evidence**, not
**machinery**. It brags and does nothing.

### The test

> **If you deleted the decoder, would any NUMBER or any DECISION in the game
> change?**
>
> If the answer is "no, a picture would go missing", it is a thumbnail.

### What passing looks like

Rider's Honour page (a status report, added v3.30) was written to pass it:

- the **DXF cadastral sheet** is decoded and drawn as the page's ground — the
  survey drawing is literally the paper the land report is written on, not a
  swatch of it in a corner;
- the **NDC cube** (plane × family × measure — a genuinely multidimensional
  artefact, which is the whole reason to reach for OLAP shapes) supplies the
  **Revenue figure the player reads and acts on**. The formula is the fallback,
  and the page *says which reading it is showing*: `off the NDC cube` versus
  `by formula`;
- the **ornament bank** sounds a phrase when a house with holdings opens the
  sheet, and does not when a landless cavalier does — the asset is doing
  dramaturgy, not decoration.

Note the third point especially: the fallback is not hidden. **A polyasset
decode that has not landed yet must degrade to the twin AND admit it**, because
a page that silently prints the formula number under a "from the cube" heading
is worse than one that never used the cube.

### Where to put the load

Assets earn their place fastest in these three positions, in this order:

1. **A number the player acts on.** Revenue, yield, a price, a threshold. This
   is the strongest position and the one most often skipped.
2. **A surface the player looks at for a long time.** Ground, floor, a page
   background — long enough that a missing decode would be noticed.
3. **A beat the player feels.** One phrase at a pivotal moment beats a bank of
   ambience nobody can name.

Splash-page thumbnails are a *fourth* use and a legitimate one — the making-of
glass is part of the pitch. They are simply not a substitute for the first
three, and a format that has ONLY a thumbnail is not yet wired.

### What to change in polyasset itself

- `polyasset` should be able to answer **"which decoders does this project
  actually call at runtime, and from where?"** — a `--wiring` report listing
  each format against its call sites, with formats that appear only in
  splash/thumbnail code paths flagged as **UNWIRED**.
- `--brag` should not exit 0 on a project where a format is unwired, unless
  the run is explicitly a `brag` run rather than a `need` run (see *Need vs
  brag*, above).
- Ship a `fallbackNote()` helper in the glue so every consumer can cheaply say
  which reading it is showing, since doing it by hand is what gets skipped.


---

## FIELD NOTE — ASSETS THAT ARE STATE, NOT DECOR (Rider v3.34, 2026-08-18)

A pendant to the *load-bearing, or it is a thumbnail* note above, from the same
project one version later.

Once a decoded asset genuinely drives a number — which is what the earlier note
demanded — it stops being a rendering concern and becomes **state**, and it
inherits every persistence problem state has. Rider's NDC cube supplies the
revenue figure a player acts on. That means:

- the value read from it must round-trip, or it silently changes across a
  reload and the player is never told;
- the **provenance** must round-trip too. A page that says *"off the NDC cube"*
  while quietly showing the formula fallback is worse than one that never
  claimed the cube at all. Store which reading produced a figure, not just the
  figure;
- a decoder that has not landed yet is a **third state**, not zero. Rider's
  fallback distinguishes `null` (in flight) from `0` (genuinely nothing), and
  the page says which.

### The rule

> **If deleting the decoder would change a number, that number is state.**
> Persist it, persist how it was derived, and assert both in a round-trip test.

### What to add to polyasset

- `--wiring` (already proposed above) should mark a format not merely
  **UNWIRED** but **UNPERSISTED**: decoded, load-bearing, and absent from the
  project's save payload. That is the more dangerous of the two, because it
  looks correct in the first session and drifts in the second.
- Ship the `fallbackNote()` helper as `{ value, from }` rather than a bare
  number, so provenance is carried by construction instead of by discipline.


---

## FIELD NOTE — THE BACKLOG IS THE SWEEP (Rider v3.38, 2026-08-19)

Third note in this series, and the shortest, because the lesson is one line:

> **Before generating any new asset, count the ones already generated and not
> yet drawn.**

Rider's roadmap had carried "18 props, 18 VFX, 16 items and 9 liquid tiles are
generated but not yet placed" since v0.80. When the visual pass finally came,
the actual count in `assets/gen/` was **36 props, 36 VFX, 32 items and 18 water
tiles** — named with real care and matched by hand to the planes they were for.
The backlog had been growing for thirty versions while every pass added more.

An asset pipeline produces work faster than a game wires it. That is not a
fault in the pipeline; it is a property of pipelines, and it means the wiring
step needs its own bookkeeping or the ratio only ever gets worse.

### What polyasset should do about it

- **`--unplaced`**: list every generated asset with no reference anywhere in
  the source tree. This is a grep and it should have existed from the start;
  the difference between "we have 366 generated PNGs" and "we DRAW 40 of them"
  is the whole health of an art pipeline in one number.
- **Refuse a generation run** that would widen the gap past a threshold without
  `--anyway`. Generating more while hundreds sit unplaced is the polyasset
  version of the thumbnail problem the first note named: output as evidence
  rather than as machinery.
- **Report the ratio in `--brag`**, because "366 generated, 40 wired" is not a
  brag, and a tool that lets you brag about it is lying for you.

### The wiring pattern that worked

Route the new layer's paths through the prefix the loader already sends to the
ledger (`assets/gen/` here). Then wiring the backlog and making polyasset
load-bearing are **the same commit** rather than two projects — and a fixture
that asserts the prefix stops anyone quietly dropping back to loose files.


---

## OTHER WAYS TO MAKE A PICTURE — the generation methods, and what each is FOR

Added 2026-08-19 (Rider v3.62), on the observation that everything polyasset
had ever generated went through **Pillow**. Pillow is a good tool and it is
*one method*: open a canvas, take a brush, draw shapes. A tool whose whole
brief is "unusual formats and the means to make them" should not have exactly
one way of making anything.

This section is deliberately about **utility, not novelty**. Each entry says
what that method can do that a brush cannot, so polyasset reaches for the right
one instead of the familiar one.

### The rule for choosing

> **Ask what the image IS.**
>
> * a set of **shapes** → a brush (Pillow, aggdraw, cairo, skia)
> * a **field** → an array (NumPy)
> * a thing that will be **scaled** → vector (SVG, cairo, skia)
> * a **diagram of data** → a figure (matplotlib)
> * a **format problem** → the widest reader/writer (ImageMagick, vips)
> * a **per-pixel program** → a shader (moderngl)
> * a question **about** an image → analysis (scikit-image, OpenCV)

Reaching for a brush when the answer is a field is how a ground tile ends up
with visible seams and a hand-placed look; reaching for a raster when the
answer is vector is how a sign goes soft the moment a zoom is added.

### The nine, with the case for each

| method | what it is | what it does that Pillow cannot | add it when |
|---|---|---|---|
| **NumPy** | the image IS an array | maths straight into pixels: tileable value noise, gradients, thresholds, convolution, FFT. No drawing API at all. Also the natural bridge to RAW and PLANAR formats, because the buffer already *is* the file | any ground, water, cloud, corrosion, heightfield, or anything that must **tile seamlessly** — wrap the lattice and the seam is gone by construction |
| **svgwrite** (+ any SVG renderer) | author vector, never rasterise | **resolution independence**. A browser renders SVG natively, so an `<img src=".svg">` needs no decoder and stays sharp at every zoom step | the moment a view acquires a ZOOM. Rider added a mouse-wheel zoom in v3.58 and every 64px sign went soft; the vector ones did not |
| **matplotlib** | figures | axes, ticks, legends, projections, log scales — the apparatus of a **diagram**. Draws from the real numbers | making-of plates, cadastral charts, anything where hand-drawing the chart is how the chart comes to lie |
| **cairo / pycairo** | the proper vector *rasteriser* | real path filling with correct winding, dashes, gradients, clipping — and **native PDF / PS / SVG output**, so one drawing yields print and screen | when you want vector fidelity AND a raster in one pass; the natural next addition |
| **skia-python** | Chrome's 2D engine | best-in-class **text shaping** and path quality, blend modes, image filters | anything with real typography in it. Pillow's text is adequate; Skia's is correct |
| **aggdraw** | Anti-Grain Geometry into a Pillow buffer | far better **curves and strokes** without leaving the existing pipeline | the cheapest quality upgrade available: same images, better edges |
| **wand / ImageMagick** | the format zoo | reads and writes **XPM, PCX, TGA, FITS, DPX, PPM, SGI, SUN, MIFF** and a hundred more, plus morphology, distortion and montage | **the single biggest win for a tool about odd formats.** Most of polyasset's "unusual format" brief is already implemented inside ImageMagick |
| **pyvips** | streaming pipelines | operates on images **larger than memory** at a fraction of the RAM, very fast | atlases, giant tilesheets, anything where Pillow starts swapping |
| **moderngl** (headless GPU) | the image is a **shader** | a genuinely different machine: per-pixel programs, thousands at once. Also the only method whose output can be reproduced *by the game at runtime* | procedural VFX and anything the engine could also generate live — write the shader once, use it in the pipeline and in the client |
| **scikit-image / OpenCV** | analysis, not synthesis | asks questions **about** an image: does this tile seam? is this palette within budget? are these two sprites too similar? | verification. This is the half polyasset is missing entirely — it can make assets and cannot yet check them |

### What polyasset should actually do with this

1. **A `--method` flag.** `polyasset gen --method=numpy|pillow|svg|figure`. The
   generator declares what kind of image it is making and the tool picks the
   engine; today the engine is assumed.
2. **Vector by default for anything that scales.** If the target view has a
   zoom, a raster is a bug. Emit SVG and let the browser rasterise — it is the
   only "decoder" that costs nothing to ship.
3. **ImageMagick as the format back end**, not a bespoke writer per format. The
   zoo already exists; wrapping it is a day and writing it is a year.
4. **Tile verification with scikit-image.** A generated ground tile should be
   *proved* seamless (compare the wrapped edges) before it ships, exactly as
   the town plan is proved walkable before it ships. Generation without
   verification is how 366 assets accumulate and 40 get wired.
5. **Record the method in the manifest.** An asset should say how it was made,
   so a later pass can regenerate it correctly rather than guessing.

### Implemented in Rider v3.62

`live/tools/asset_methods.py` implements the first three against real needs,
which is the only honest way to evaluate a method:

* **NumPy** — four tileable ground fields (`field-*.png`), four octaves of
  wrapped value noise quantised into a palette. A brush cannot make an even
  field and cannot guarantee the wrap.
* **svgwrite** — the town's hanging signs (`signv-*.svg`), vector because the
  view zooms.
* **matplotlib** — two making-of plates (`plate-ceiling.png`,
  `plate-muster.png`) drawn from the actual tables in `peerage.js` and
  `retinue.go`, so the deck cannot drift from the rules.


---

## THE LAMENTED TOOLS, AND THE NICHE REPRESENTATIONS

Added 2026-08-19 (Rider v3.66), on two questions worth keeping together:
*is there an older utility whose death artists still lament, and can polyasset
speak to it* — and *what else is as obscure as ASCII art?*

### Part one: the tools artists still name

The test for this list is not age. It is **whether something was lost that
nothing since has replaced.** A tool that was superseded is not lamented; a
tool that took a capability with it is.

| tool | what died with it | the hook |
|---|---|---|
| **Deluxe Paint** (Amiga) | **COLOUR CYCLING.** A palette range that rotates on a clock, so water flows, lava creeps and rain falls with **no extra frames at all**. Mark Ferrari's cycling landscapes are still passed around because nothing since does this — and nothing since does it because everything since assumed truecolour and threw the palette away | **IFF ILBM with CRNG**. Implemented: `live/polyasset/ilbm.js` |
| **Autodesk Animator / Pro** | FLI/FLC: delta-compressed animation in a single small file, authored on the machine that played it | FLI/FLC decode. Sibling of the above; the delta scheme is simpler than ILBM's planar body |
| **Fractint** | The **.MAP palette** and **.PAR** parameter file — a whole image described in a line of text, and a palette vocabulary the fractal scene still trades in | `.MAP` written by `niche_render.py`; `.PAR` is a next step |
| **MacPaint** | 576x720, one bit, and a dithered look that is instantly period. The Mac's only format for years | `.PNTG` written, PackBits and all |
| **TheDraw / ACiDDraw / PabloDraw** | The BBS art scene's tools, and with them **SAUCE** — 128 bytes on the end of a file that still says who drew it, in what, and how wide | `.ANS` with a real SAUCE record, written |
| **Amiga IFF generally** | One container for image (ILBM), sound (8SVX) and animation (ANIM), which nobody has matched for coherence | ILBM done; 8SVX and ANIM are the same walker |
| **Ceefax / videotex editors** | A 40-column mosaic language broadcasters built an entire visual grammar inside | `.tti` teletext mosaics, written |
| **HPGL pen plotters** | A picture as **pen movements** rather than pixels. Genuinely reviving, because nothing simulates that line quality convincingly | `.plt` written |

### Why Deluxe Paint's cycling is the one that matters most HERE

Rider draws its world out of an indexed palette already. Colour cycling is
therefore not a museum piece for this game — it is **free animation for an
engine that is shaped exactly right for it**. A water tile, a lava tile, a
torch: one image, four palette indices and a rate, and it moves forever without
another frame being drawn or downloaded.

`ilbm.js` implements the whole chain — `FORM/ILBM`, `BMHD`, `CMAP`, `CRNG`,
`CAMG`, and a `BODY` in raw or ByteRun1 — and separates **decode** from
**paint** deliberately, because cycling means painting the same indices through
a rotated palette every frame and re-decoding the file each time would be
absurd. `cycle(img, t)` returns a NEW palette and never touches the original,
so one decode can drive two things at different rates.

Two pieces of archaeology worth writing down, because both bite:

* **Planar bitplanes.** ILBM stores plane 0 as bit 0 of every pixel, plane 1 as
  bit 1, and so on. A 32-colour image is five 1-bit images stacked. That is not
  a quirk, it is how the hardware scanned out, and reassembling it is the small
  piece of work that makes everything else possible.
* **ByteRun1's no-op.** A run byte of exactly 128 means *do nothing*. A decoder
  that treats it as a literal or a run loops forever. Every naive PackBits
  implementation hangs on the first file that contains one.

### Part two: a dozen representations as obscure as ASCII art

ASCII art is the famous one and it is the shallow end. `live/tools/niche_render.py`
implements thirteen, all pure Python, and the point of each is the LOOK nothing
else has:

| representation | resolution | why it is not just ASCII |
|---|---|---|
| **ASCII** | 1 px/cell | the ancestor. Still the clearest way to put a shape in a log file |
| **Braille** U+2800 | **8 px/cell** | each cell is a 2x4 dot matrix, so it is the **highest-resolution text image there is**. The bit order is historical (1,2,3,7 down the left; 4,5,6,8 down the right), which is why naive implementations come out scrambled |
| **Half-block** U+2580 | 2 px/cell, truecolour | fore and back colour per cell, and the aspect comes out **square**, which ASCII never does |
| **Teletext** mosaic | 6 px/cell | 2x3 blocks, 63 shapes. An entire visual grammar built inside 40 columns |
| **ANSI** (.ANS) | 1 cell | CP437 plus colour, plus **SAUCE** metadata. The BBS scene's whole tradition |
| **PETSCII** | 1 cell | Commodore's set has real shade characters rather than punctuation pressed into service. Different ramp, different soul |
| **ATASCII** | 1 cell | Atari's own control-character art tradition |
| **XPM** | full | an image that is **literally C source code**. You can `#include` a picture |
| **Netpbm** P1/P3 | full | plain-TEXT rasters. You can read them with your eyes and edit them in vi |
| **MacPaint** .PNTG | 1-bit | the dithered look, and a fixed 576x720 page |
| **HPGL** .plt | vector | **not a raster at all** — a sequence of pen movements |
| **Fractint** .MAP | palette only | 256 lines of `r g b`, and a scene's lingua franca since 1988 |

### What polyasset should do with all of it

1. **`polyasset render --as=braille|ansi|teletext|hpgl|…`** — one image in, any
   representation out. The converters are small and the value is that they are
   in ONE place with one aspect-ratio correction (halve the vertical, or every
   text image comes out stretched).
2. **Treat SAUCE as the model for provenance.** 128 bytes that outlive the
   program that wrote them is the right idea, and polyasset should stamp its
   own outputs with something equivalent — what made it, from what, and when.
3. **Cycling as a first-class asset kind.** An ILBM with CRNG ranges is not an
   image, it is a tiny animation, and the manifest should say so, so a consumer
   knows to call `cycle()` on a clock rather than paint it once.
4. **Prefer the format that carries the INTENT.** A plotter file says "these
   are strokes"; a Netpbm says "these are numbers"; an XPM says "this is
   source". Choosing among them is choosing what the asset means, and that is
   worth more than choosing a compressor.

---

## FIELD NOTE — THE DECODER NO PAGE COULD REACH (Rider v4.20, 2026-08-19)

Written an hour after the polyitch field note of the same afternoon, because
the same question was asked of polyasset and gave the same kind of answer.

### What happened

`live/polyasset/ilbm.js` — the IFF ILBM decoder with **CRNG colour cycling**,
the capability this playbook calls the one thing nothing since Deluxe Paint
does — was written at v3.66, passed its self-check, and was **not in the glue's
load list**. Ten decoders were listed. It was the eleventh, and it was not
there.

So `window.polyasset` was assembled without it. No page could call it however
good it was. There were also **no `.iff` files in the project**, so even if it
had loaded it would have decoded nothing. The single most-lamented capability in
the playbook was dead code in a shipped zip, with a green self-check, for four
minor versions.

Nothing said so. The self-check passed (it builds its own test ILBM in memory).
The line count counted it. The making-of glass could have named it.

### The rule

> **A DECODER MUST BE REACHABLE, AND AN ASSET MUST BE LOAD-BEARING. THESE ARE
> TWO SEPARATE FAILURES AND THE FIRST ONE IS INVISIBLE.**

The v3.30 note ("load-bearing, or it is a thumbnail") covers the second: a
format decoded once onto a splash page is evidence, not machinery. This is the
step BEFORE that. A decoder that is not in the loader is not even a thumbnail —
it is a file in a folder.

`tools/asset_audit.mjs` in Rider now asks both questions every run:

1. **Reachable?** Every `.js` in `live/polyasset/` must appear in the glue's
   load list. This is a hard failure.
2. **Named by anything?** Does the client mention any of the decoder's own
   export names? Reported, not failed — a decoder may legitimately be driven
   from the glue itself — but a decoder loaded and named by nothing is a
   thumbnail waiting to happen.
3. **And do the cycling grounds actually cycle?** An ILBM with no active CRNG
   range is a still picture in an awkward format, which would be the most
   embarrassing possible outcome for this particular decoder. The audit
   decodes each one and asserts the palette *visibly moves* between t=0 and
   t=0.5.

### The manifest was wrong in the same shape

`live/src/gen-art-manifest.js` says in its own header that it exists so
"nothing generated is ever orphaned", and it listed **only `.png`**.
`asset_methods.py` had been writing SVG signs since v3.62 and they were not in
it. A file whose whole job is to be the authority on what exists was wrong
about a third of it. Widened to `.png`, `.svg` and `.iff`.

### What was done with the recovered capability

Not a demo. Four real cycling grounds, written by hand because nothing in
Python writes CRNG (`live/tools/gen_cycling.py` assembles FORM/BMHD/CMAP/CRNG/
CAMG/BODY byte by byte, and reads every file back before claiming success):

- **`lists-sand.iff`** — the ground of the Lists. Eight palette entries of dust
  rotating over eight of trodden sand, so the churn a horse threw up is still
  drifting while you decide where to put the lance. Position #2: a surface the
  player looks at for a long time.
- **`cycle-mire` / `cycle-ashflat` / `cycle-rimewold`** — the three March biomes
  whose whole character is that they MOVE. Water creeping, embers guttering,
  and frost crawling **inward** using the CRNG reverse flag, which had existed
  in the decoder and never been used by anything. Riding across a still swamp
  and one where the water is visibly moving are different experiences and it
  costs one palette range.

**No extra frames.** One image, eight indices, a rate. That is the whole
argument for the format and it is why it was worth recovering rather than
deleting.

### And two numbers, which is the stronger position

The same release put assets under the playbook's **strongest** load-bearing
position — a number the player acts on — in two places:

- the duel pane shows each aim's **real chance to land**, computed by
  `rp_pass_chance` in the C kernel with the arcana edge and the rider's wind
  already in it. Aiming at the helm and losing four courses before working out
  that seventy is a long way to make up is not difficulty, it is a hidden rule;
- the Atlas shows **how many days the far side of the Reach is by the cheapest
  road**, from a Dijkstra in `cpp/route.cpp` weighted by biome and by how many
  ways cross each border — and, exactly as the Honour page's Revenue figure
  does, it **says which reading it is showing**: `by road, over the biomes`
  versus `by hops — the road planner has not loaded`.

### What polyasset itself should do

- **Ship the audit as a template.** Every project with a `polyasset/` folder
  should have an `asset_audit` that checks reachability. It is thirty lines.
- **`polyasset doctor` should list decoders NOT in the loader** as a warning,
  the way `polyitch doctor` lists detected backends. Detection and REACHABILITY
  are different facts and only one of them was ever reported.
- **Never count a format as "supported" from the presence of its decoder.**
  Count it from a page that loads it and a caller that names it. The line-count
  table and the making-of glass were both quietly overstating for four
  versions, and neither was lying on purpose — nobody had thought to ask the
  artefact.

---

## ENHANCE AND CONDENSE — the container, and why the obvious version is worse

*Added v4.75, after the project crossed itch's file ceiling and the first two
attempts at fixing it made the download bigger.*

### The problem, stated honestly

A generative asset pipeline produces FILES. `gen_rider_art.py`,
`asset_methods.py`, `gen_cycling.py`, `gen_lists_art.py`, `gen_dominion_art.py`
between them wrote 446 of them, and each new system adds a family: five store
marks here, four road icons there, six public works. That is the pipeline
working. It is also, eventually, a wall — itch.io's HTML upload chokes past
roughly a thousand files, and at v4.70 the release emitted **one zip instead of
three** because nobody had been counting.

The obvious response is to stop adding art. That is the wrong trade: the file
count is an accident of packaging and the art is the product.

### Three attempts, and the measurement that killed the first two

| attempt | files | bytes | verdict |
|---|---|---|---|
| loose (before) | 441 | 491.4 KB | the wall |
| ZIP of `assets/gen` | 1 | **520 KB (106%)** | **worse** |
| ZIP + lossless re-encode | 1 | **550 KB (112%)** | **worse still** |
| ATL1 container | 1 | **496.8 KB (101.1%)** | ship it |

The second row is the whole lesson. A ZIP spends about **ninety bytes an entry**
on local and central directory headers; over 441 members that is **38.8 KB of
pure overhead**, more than the entire saving. And DEFLATE applied to a PNG — a
file that is already a DEFLATE stream — produces something slightly larger. The
container was making the download bigger in order to make one number smaller,
and a player would have paid for it in load time.

**MEASURE THE BYTES BEFORE YOU BELIEVE THE FILE COUNT.** A consolidation that
is not also byte-neutral is not a consolidation; it is a transfer from a number
you were watching to a number you were not.

### ATL1, the format that came out of the measurement

```
'ATL1' | ver u8 | flags u8 | dirLen u32 | count u32 | <zlib directory> | <payloads>
```

Two decisions, each forced by a measured fact:

1. **ONE deflated directory** — 5.5 KB for 446 members, against a ZIP's 39.2 KB
   of per-entry headers. Compressing the *index* pays; compressing the members
   does not.
2. **Payloads stored RAW and concatenated.** Serving an asset is
   `bytes.subarray(off, off + len)` and a Blob — a slice, not a decompression.
   The page inflates 5.5 KB once at boot and never decompresses again. A
   per-member-deflate container would burn CPU on every sprite for bytes it
   cannot recover.

### The half that is not about size at all — and is the actual reason to do it

A folder answers exactly one question: *does this name exist.* The vault's
directory carries each member's **kind** and **group**, so the client can ask
the questions it actually has:

```js
vault.group('store')     // the five store marks, whatever they are called
vault.group('cycling')   // every cycling ground on disk
vault.kindOf(name)       // raster | vector | cycling | other
```

`live/src/vault.js` exposes those. A generator that adds a **sixth** store mark
is picked up **with no code change** — the group is derived from the directory,
not from a list somebody has to remember to extend. That is the difference
between a folder and an index, and it is worth more than the 1% of bytes.

**The condensing is what buys the enhancing.** With the ceiling gone, v4.75
immediately spent the headroom on art: **five new cycling ILBM grounds**, so
all eight Reach biomes now have ground that moves rather than a flat tint —
including `cycle-saltmarch.iff`, the first file in the project with **32
colours, five bitplanes and TWO CRNG ranges**, which means the multi-range loop
that has been sitting in `ilbm.js` since v3.66 has finally executed. The player
never sees the container. They see that the Gloaming has lights in it.

### The rules that make it safe to ship

1. **THE VAULT IS AN OPTIMISATION, NEVER A DEPENDENCY.** Every accessor answers
   `null` until the fetch lands and after any failure. A build with no vault is
   a correct build that is merely larger.
2. **THE PACKAGER OMITS A LOOSE FILE ONLY AFTER PROVING THE VAULT HOLDS IT** —
   by opening the container and inflating the directory, *never* by reading a
   sidecar manifest. Ask the artefact, not the source. A truncated container
   drops from 446 provable members to 161 and the other 285 keep their files.
3. **FIND THE CONSUMERS THAT DO NOT USE THE ROUTER.** This is the one that will
   bite. In this codebase every generated asset reaches the screen through
   `getImg`, *except* `src/cycling.js`, which fetches its ILBM by hand — so the
   packager would have deleted the loose `.iff` and taken colour cycling away
   with **no error and no 404 anybody would read**, because the module fails
   soft to a flat colour. It was wired, and then a permanent check was written
   so the next one cannot be found by luck: *any module that names a generated
   path and calls `fetch` must import the vault.*
4. **A LOSSLESS RE-ENCODE MUST PROVE IT IS LOSSLESS, AND MOSTLY WILL NOT BE
   SMALLER.** Report the failures out loud. This project's honest tally is
   `minified x32, no smaller x227, not identical — kept original x167`. The
   re-encode is largely **not landing**, so the byte win is essentially zero;
   the real win is 446 → 1 and a queryable index. Say so.
5. **A SEMANTIC CHECK MUST BE STRONG ENOUGH TO JUSTIFY DISCARDING THE
   ORIGINAL.** The SVG minifier first verified itself by **element count**,
   which a reflowed `<text>` label passes while changing what the player reads.
   It now compares tag, every attribute, and text — and stops collapsing
   whitespace entirely the moment any element asks for `xml:space="preserve"`,
   because there the spaces *are* the picture.

### The other kind of condensing: toolchain ballast

Not all of it is art. `dotnet publish` writes every asset **three times** —
the file, `file.gz`, `file.br` — which is correct for a server that negotiates
pre-compressed bodies and exactly wrong for itch, which serves the bytes it is
given. Measured here:

```
pkg-csharp    14 real files, 4.3 MB
              18 sidecars,   3.0 MB   <- fetched by nothing, shipped every time
```

Eighteen files and three megabytes in every zip since the C# backend landed,
for a server that is not there — plus `web.config` and
`*.staticwebassets.endpoints.json`, which only an ASP.NET host reads.

**And it is proved, not assumed.** A sidecar is dropped only when nothing that
ships names it, and the ordering is deliberate: the endpoints table is the one
file in the tree that lists all eighteen, so it is classified as host metadata
*first* and then not consulted. Plant a real `fetch('…dotnet.native.wasm.br')`
in the loader and the sweep finds it and keeps every sidecar. Nothing is
deleted — it all stays on disk and in `ARCHIVE_FULL`, which is not bound by the
cap.

### What polyasset itself should do

- **`polyasset vault <dir>` should be a first-class verb**, with the ATL1
  writer, the reader, and the two-standard verification (rasters byte-identical,
  vectors identical-modulo-indentation) in the box.
- **`polyasset doctor` should report bytes AND files** for any consolidation it
  proposes, and refuse to recommend one that costs more bytes than it saves in
  headroom. The first two attempts here would both have been rejected by their
  own tool.
- **`polyasset doctor` should list every module that names a generated path and
  fetches by hand.** Those are the consumers a container will silently break,
  and they are findable mechanically.

---

## TWO NEW THINGS, ONE ADOPTED AND ONE MEASURED AND REJECTED

*Added v4.95. The rejection is the more useful half and it is written first.*

### QOI — measured, and NOT adopted

`live/tools/qoi.py` implements the Quite OK Image format from the spec:
`INDEX`, `DIFF`, `LUMA`, `RUN`, `RGB`, `RGBA`, an eight-byte pad, and a
sixty-four entry hash table. No entropy coder, no filters, no deflate. Every
encode is verified by decoding it back and comparing every byte before it is
allowed to replace anything — the same rule the vault's PNG pass follows.

It works. On its best case it is spectacular:

```
flat 64x64        16384 ->    93 bytes   (0.6% of raw)
gradient 64x64    16384 ->  8339 bytes   (50.9%)
noise 32x32        4096 ->  5138 bytes   (125.4%)   <- worst case, reported
```

**And then it was pointed at the actual tree, which is the only measurement
that counts:**

```
405 PNGs measured
  QOI smaller :  19  saving 0.8 KB
  PNG smaller : 386  (QOI would cost 463.3 KB MORE)
```

So it is not adopted. The reasoning is worth keeping because it is the same
reasoning that killed the ZIP container at v4.75: **a format's reputation is
not a measurement of your data.** QOI wins on synthetic flat-colour art with
long runs, which is what this tree *sounds* like — and the tree's PNGs are
already small, already few-coloured, and already through an optimiser, so the
thing QOI beats has already happened to them. Nineteen files would save eight
hundred bytes between them, in exchange for shipping a decoder.

**THE RULE, generalised:** *implement the format, run it over the real corpus,
and publish the number that kills it.* A codec adopted on its reputation is a
codec you will be unable to remove later, because nobody will remember it was
never measured. `qoi.py` stays in the tree as a proven, self-testing codec —
polyasset can now read and write the format — and nothing in the shipped game
depends on it.

### GLSL — adopted: an asset compiled by the user's graphics driver

The new ASSET KIND, and it is new in a way the playbook has not had before:
every other format here is decoded by code we ship. A shader is compiled at
runtime by a compiler that came with the machine.

`glsl/cycling.frag.glsl` moves the palette clock onto the GPU. `cycling.js`
has painted ILBM colour cycling since v4.20 by walking every pixel and writing
RGBA whenever the clock moves — which is the exact shape of work a fragment
shader exists to remove: the same short program over every pixel, at once,
with the palette rotation as one `mod` inside a window and the indexed image
as a `texelFetch`. Indexed colour animation is not *like* a texture lookup; it
**is** one, so a technique that needed dedicated hardware in 1985 is one line
now.

Three rules came out of doing it, and they are the ones that will bite anybody
repeating it:

1. **Sample the texel CENTRE.** `(idx + 0.5) / colours`, not `idx / colours`.
   The whole reason indexed colour survived is that its boundaries are exact;
   an edge sample lets two palette entries bleed and the picture is subtly
   wrong in a way no screenshot review catches.
2. **Read the index with a half-texel bias** — `* 255.0 + 0.5` then `floor` —
   or any filtering at all lands between two entries and shows a colour that
   is not in the file.
3. **Take the palette width from a UNIFORM.** This tree has 16-colour grounds
   and one 32-colour one; a literal is silently wrong for whichever it is not.

And the parity tool says out loud what it cannot do: there is no GL context in
a headless harness, so `tools/glsl_parity.mjs` does **not** execute the shader.
It proves the JS twin exhaustively, then proves the shader states the same
arithmetic — same CRNG units, same guards, same reversal handling — and says
which half is which. A tool that implied it ran something it did not would be
worse than no tool.

---

## Field note — seed-and-expand, and the Voice Ledger (Spiracle v5.70, 2026-09-05)

**What was broken before:** dialogue was inline string literals scattered through
game JS. Untokenised, unbound to any event point, invisible to `inventory`, and
impossible to audit for coverage — nobody could answer "which events have no
line?" because nothing held the question. Meanwhile the tool's `gameplay`
PLAY_MARKS did not know `decodeSPR` / `polyasset.quakeSprite`, so a genuine
Quake-sprite play path was being reported as splash-only.

**What shipped:** `.vld` Voice Ledger — the Ledger family (TLD tiles, GLD
grains, SLD cells) applied to **phrases**, plus the binding that says who speaks
a line and at which event point. 492 lines over 28 event points share 686
tokens: 16,463 bytes, **63% of raw text and 35% of the JSON twin**. The file
writes its own faction and event name tables, so it is self-describing and a
tool can report mute events. Spec: `specs/VLD.md`.

**The doctrine it proved — `SEED_AND_EXPAND_DOCTRINE.md`.** Reach outside once
for primitives, then go away and expand locally. The insight that makes it work
is *find where identity lives*: Spiracle's timbre was never in a file, it was
`speechSynthesis` plus a pitch profile plus a Tone chain, so a cloud TTS would
have replaced the voice rather than matched it and only **text** needed
authoring. External footprint zero by construction, not by discipline.

**The thing worth carrying to the next game:** the same question generalises up
a ladder — seed the *content* when identity is in the pipeline, the *alphabet*
when it is in a mark vocabulary, the *grammar* when it is in combination rules,
the *operations* when it is in a transformation set. Sixteen candidate domains
are catalogued in the doctrine file with a four-part candidacy test. Tier 4
(seed the **failures**, expand into test corpora) has the best ratio of the lot
and is the one nobody thinks of — Spiracle's first headless-console run found
1,377 uncaught exceptions per 20 seconds that had been shipping since v5.33.

**Guardrail added at the same time:** never where it would touch a Music System.
Ornaments quote a track; they do not re-encode one.


## FIELD NOTE — THE INVENTORY THAT ONLY KNEW ITS OWN LAYOUTS (Nightside Breathing v0.65, 2026-09-06)

`polyasset inventory --write` reported **0 unusual formats** on a game shipping
seven of them — .dxf, .sld, .tld, .gld, .ndc, .vld, .stl, every one with a twin
beside it and every one load-bearing in the sim. The board it wrote said, in an
authoritative voice, that the game had no house files.

The cause was `scan_project()`'s folder list: it looked in `polyasset/` and
`assets/gen/` (plus the `public/` variants), because those are where the TOOL
puts files. Nightside Breathing generates its house files with its own
deterministic `tools/gen_assets.py` straight into `assets/` proper — a
legitimate layout the scan had simply never met. The tool's own docstring
already states the stakes: *an inventory that under-reports is worse than none,
because it looks authoritative.*

**Fix (tool, v1.19.1, snapshotted):** scan `assets/` itself rather than only
`assets/gen/` — `rglob` still covers `gen/` beneath it so the old layout keeps
counting, nothing double-counts (the entry replaced the narrower one), and
`TWIN_EXT` already keeps ordinary png/wav/json off the board. Verified on the
game that exposed it: 7 formats, 83.2 KB, board written.

**What was wrong before it:** the scan enumerated the tool's own output
conventions instead of the thing the board is actually about — unusual formats
in the web root, wherever a game keeps them. A game that generates its house
files without going through `polyasset convert` is not an edge case; it is the
seed-and-expand doctrine working as intended, and the inventory has to be able
to see it.

## FIELD NOTE — A BUILD PRODUCT IS NEVER AUTHORED ART (Hidden Warmth v0.42, 2026-09-09)

**The symptom.** `detect` on a game that had grown an Electron wrap reported
`stills 106, sounds 43` — including **58 id-era Quake PAK files** and **one
Amiga tracker module**. `suggest` dutifully offered a whole Quake-asset
workstream. The game has neither.

**What they actually were.** An `electron-builder` package drops 58 Chromium
locale files named `*.pak` into `dist-desktop/win-unpacked/locales/`, and the
"tracker module" was `go/go.mod`.

**Why it matters more than a wrong count.** A wrong count is a wrong *pitch*.
The agent in the seat reads `suggest`, believes the tree contains Quake
assets, and spends a sitting on a format the game will never use. A detector
that hallucinates a corpus is worse than one that finds nothing, because
nothing is obviously nothing.

**The fix (tool, 2026-09-09, `polyasset/detect.py`).**

1. `SKIP` now covers packaging output as well as sources:
   `dist-desktop`, `win-unpacked`, `win-ia32-unpacked`, `mac`,
   `linux-unpacked`, `out`, `release`, `build`, `bin`, `obj`,
   `prior versions`.
2. `NAME_SKIP` drops files whose *name* collides even though the extension is
   ours to claim: `go.mod`, `go.sum`.
3. `SNIFF` — `.pak`, `.wad`, `.mod` are no longer trusted by extension. Quake
   PAK begins `PACK`; WAD2 / IWAD / PWAD by tag; a ProTracker module carries
   `M.K.` / `M!K!` / `4CHN` / `6CHN` / `8CHN` / `FLT4` / `FLT8` / `CD81` /
   `OKTA` at **offset 1080**. Anything else belongs to another ecosystem.

Result on the same tree: `stills 47, sounds 28`. That is the truth.

**The standing rule.**

> **The moment a game mounts Electron (or UE5 packaging, or anything that
> writes a dist tree), every tool that walks that game must skip build output
> by name and sniff the handful of extensions other ecosystems took.** A file
> that a build wrote is not a file a person authored, and the two must never
> be counted together.

Check this the same way for every future format the tool adds: if the
extension is also used by a browser engine, a package manager, a game engine
or a compiler, it needs a magic-number check before it counts.

Sibling note: `TANDEM_WINDOWS_BUILD_UE5_PLAYBOOK` v1.2 §What mounting Electron
did to the other tools · `POLYGLOT_ITCH_PLAYBOOK` §Two tools, one file budget.

## THE TWIN IS THE ORACLE (why a PNG twin earns its bytes)

The PNG/WAV twin rule (§Standing rules · MUST 3) has always been justified
defensively: *if the decoder misses, the page still draws.* That is true and
it is not the biggest reason.

> **A second expression of the same asset is what makes the asset checkable.**
> `test_js_parity` can only exist because there are two implementations to
> disagree. A format with no twin has nothing to be wrong against.

The same shape runs through the whole house — the JS twin of a wasm kernel,
the PNG twin of a house still, the browser pair of a Windows build — and it is
worth carrying **even when it wins no byte and no frame**. Full argument, with
the two bugs it caught the day it was written:
`TANDEM_WINDOWS_BUILD_UE5_PLAYBOOK` v1.2 §Why the twin is worth its weight.

Practical consequence for a polyasset sitting: when `--why better` says the
house file lost to the PNG, **that is still a completed sitting**, because the
comparison itself is the deliverable. Record the ratio and move on. Do not
delete the twin to make the house file look better, and do not dress a fatter
file as a win (§Better vs brag).

## FIELD NOTE — THE CATALOGUE IS NOT YOURS TO CONVERT (Hidden Warmth v0.64, 2026-09-10)

§Standing rules · MUST 11 says polyasset does not replace the Music System.
Nothing enforced it, and on a game that has a catalogue the default `convert`
walks straight into it: fourteen Stoothoff mp3s at 117 MB were about to become
DOA + GLD + **WAV twins** — hundreds of megabytes of twin for files that were
already in the right format, in a zip with a 500 MB ceiling.

Fixed in the tool (`polyasset/convert.py`): a path under `music/`,
`soundtrack/`, `ost/` or `bgm/` is refused by construction. **Game SFX
elsewhere in the tree are still converted**, which is the point — the rule was
never "no audio", it was "not the album".

> **A rule in a playbook that the tool does not hold is a rule that will be
> broken by the default invocation.** When you write a MUST that says "do not
> convert X", go and make `convert` unable to.

## FIELD NOTE — BAKE THE SYNTH, THEN THE FORMAT HAS SOMETHING TO DO (v0.64)

A game whose SFX are built live in the Web Audio graph has, from polyasset's
point of view, no audio at all: nothing to encode, nothing to index, nothing
to point at. That is a **generator gap**, and §When to suggest already names
the shape of it ("Found generator script(s) — those can keep writing PNG, and
also call `polyasset create`").

The move that worked: render the live bank offline to WAV at the same
frequencies and envelopes (`tools/gen_sfx.py`), then let `convert` do its job.
Twenty-two voices, and **every one of them landed at 25% of its WAV twin as
`.doa`** — IMA ADPCM is 4:1 by construction, so a synth bank is close to the
ideal corpus for it. Compare that with the same game's stills, where only 11
of 21 beat their PNG at all.

> **When `--why better` keeps 100% of a family, you have found the corpus that
> format was made for.** Say so in the brag-board sentence; that is exactly the
> row that earns its keep.

### LOAD-BEARING, AND HOW TO PROVE IT

§Load-bearing, or it is a thumbnail applies with teeth here. The bank asks for
the `.doa` **first** and falls back to the WAV twin, so the house format is on
the critical path rather than sitting in the zip beside the file actually
being used. And the proof is a screen: the **sound test** (§Sound test) reports
which of the three implementations answered — house format, WAV twin, or live
synth. A player can see it. So can you, in one keypress, without a debugger.

Every serious 1980s coin-op shipped a ROM test, and it is still the honest way
to show an audio bank: you cannot claim twenty-two sounds and then hide them
behind twenty-two situations.

## FIELD NOTE — THE FORMAT THAT SHIPPED FOR SEVENTY VERSIONS AND WAS NEVER READ (Hidden Warmth v0.80, 2026-09-10)

`.geo` — the Geothermal Overlay — was invented at v0.10 as a need-run: a heat
field per chamber, because a PNG per room fights the itch file cap and a
picture cannot be asked *is this cell a plug?*. The encoder was written, the
JS decoder was written, the twin was written, the brag-board counted it, and
the release notes named it.

**Nothing opened it.** The game's Fourier visor computed `room.heat` from a
one-line JavaScript formula and the file rode along beside it for seventy
versions, decoded by nobody. Every gate passed, because no gate asked.

### The rule, stated harder than §Load-bearing, or it is a thumbnail

> **A house format earns its place by being READ — by the GAME, not by the
> tool that wrote it.** A format only its own encoder opens is not an asset.
> It is a claim on a store page.

`--why better` cannot catch this. It measures whether the house file is
*smaller*, which is a question about the file, not about whether anything
consults it. Neither can an inventory: it counts what is on disk.

### What "making it load-bearing" actually took

1. **The file had to become the source, not a second opinion.** Baked once at
   200×132 — a whole number of chambers, five wide and six tall — from
   whole-period harmonics so it wraps seamlessly, and each chamber reads a
   different window of it. One 26 KB file dresses eighteen worlds.
2. **Separate what belongs to the template from what belongs to the world.**
   Depth is NOT baked in: depth is a chamber's place in the crust, not a
   texture. Bake structure; add situation at sample time. This is what lets
   one small file serve without every room looking like the same room.
3. **The tool needed a `field()` that returns BYTES.** `still()` handed `.geo`
   back false-coloured through `geoToImage()` — exactly the wrong shape for a
   format whose whole point is that you can ask it a cell.
4. **And there is no twin fallback, on purpose.** The PNG twin of a scalar
   field is a picture *of* the data from which the data cannot be recovered:
   the palette folds bands together. So `field()` returns `ok:false` and the
   caller falls back to *its own formula*, which is kept whole and is itself
   tested. A fallback you delete is a fallback you were never relying on.
5. **A gate that measures consultation, not existence.** The new one loads the
   field, builds a chamber, and fails if fewer than 60% of the cells differ
   from what the old formula produced. It also fails if two neighbouring
   chambers come out too similar, if the field does not wrap smoothly, and if
   the refusal path accepts a field smaller than one chamber.

### And then make it bite

A format that only changes what a readout *says* is one step from decoration.
The same field now sets how long a mount may stand before conduction takes the
heading (±28% around the old number), and whether a rime lid goes one under
the Stefan threshold. When the numbers on the card and the numbers in the
rules come out of the same bytes, nobody has to be trusted.

---

## FIELD NOTE — A GENERATED FILE CANNOT HOLD A LOCAL FIX (Hidden Warmth v0.80)

Twice in one sitting, in two different tools:

- `polyitch build --languages python` rewrote `polyitch_glue.js` **for that one
  backend**, leaving eight compiled packages beside it that nothing
  referenced. The game answered in JS twins. Nothing failed.
- `polyasset convert --graft` rewrote `polyasset_glue.js` from the tool's
  template and removed a `field()` that had been added to the game's copy by
  hand. The geotherm fell back to its formula and the visor went on printing
  numbers. Nothing failed.

Both are the same bug and both are invisible **because the twin doctrine
works**: the fallback is correct, so the symptom is silence.

1. **Put the fix in the tool**, in `polyasset/js/polyasset_glue.js`, not in
   the copy under `live/`. Then re-graft.
2. **Generating for a subset regenerates for all of it.** There is no
   `--only` that is safe on a shared artefact.
3. **Gate what the tool is allowed to remove.** `verify_geo.mjs` now fails if
   the grafted glue does not expose `field()`; `verify_tier.mjs` fails if any
   `pkg-*` on disk is named by neither glue nor the game's own loader.
4. **After any tool run, re-check what the tool undid.** Not what it did.

---

## FIELD NOTE — `--pack` MOVES THE HOUSE FILES, AND YOUR LOADER MUST KNOW (v0.80)

`convert --pack` puts the house stills and sounds inside `bundle.pax` to stay
under itch's ~1000-file cap. Both of the game's house-format-first loaders
asked only for the loose path. A packed tree therefore answered **every still
and every voice from its PNG/WAV twin**, with the house files sitting in the
zip unread — the orphan problem again, this time produced by a flag rather
than by neglect.

> A house-format-first loader must try **loose, then packed, then the twin**.
> `polyasset.packedStill(...)` / `polyasset.packedMember(...)` exist for
> exactly this, and `paxMember` caches the archive, so fifty packed stills are
> one fetch.

And the sweep gate has to agree: a gate that counts loose `.doa` next to the
WAVs will fail a correctly-packed tree, which is how you learn your gate was
measuring the layout rather than the property.

---

## FIELD NOTE — THE REFUSAL LIST WAS A LIST OF NAMES (v0.80)

`_is_catalogue` refused `music`, `soundtrack`, `ost`, `bgm`. A game put twelve
depot-only catalogue beds under `live/steam-extra/beds/`, which matches none
of those four, and a convert run transcoded 82 MB of MP3 into 190 MB of WAV
twins inside `bundle.pax` — budget 673 MB against a 500 MB cap.

- `beds` and `steam-extra` are now in the list, **in the tool**.
- The general shape: a refusal keyed on *folder names* is a heuristic, and the
  moment a project invents a folder the heuristic did not anticipate it fails
  open. Prefer refusing by **provenance** where you can (is this file in the
  corpus the Music System owns?) and keep the name list as the backstop.
- The heavy tier is the sharpest case, because the tier exists **precisely
  because that weight is not supposed to travel**. Converting it is the exact
  opposite of its purpose.

---

## FIELD NOTE — TWO PICTURES FOR SIXTEEN BEHAVIOURS (Hidden Warmth v0.80)

A bestiary had sixteen creatures with sixteen distinct behaviours — a crawler
that holds walls, a diver that waits on ceilings, a rooted spitter, a roller,
a floater, a burrower, a sweeping sentinel, a swarm — and **two sprite
files**. Every entry pointed at `enemy-grub.png` or `enemy-mite.png`. On the
first world, whose pool was five creatures, four drew as the grub.

The player's report was *"I only really see grubs"*, and they were right. They
were looking at one sprite wearing five names. Every content gate passed:
sixteen creatures existed, sixteen were pooled, sixteen had behaviours.

1. **Count the sprites, not the entries.** A roster gate that counts rows will
   never notice this. Add the assertion that the number of distinct portrait
   paths equals the number of creatures.
2. **Generate them if you cannot paint them.** Sixteen procedural silhouettes
   in ~200 lines of Pillow beat two painted ones stretched over sixteen roles,
   and they are checked in like any other asset — see §A BUILD PRODUCT IS
   NEVER AUTHORED ART for why they are not made at runtime.
3. **Let the silhouette state the BEHAVIOUR, not the flavour.** That is what
   has to be read in the half second before it arrives. Floor-walkers long and
   low; rooted things wide and grounded; anything that ignores gravity round
   and unsupported; anything that hangs from a ceiling drawn upside down.
   Colour then says which biome. Two creatures may share a palette and never a
   shape. Key the generator off the game's own behaviour tag so the picture
   and the behaviour cannot drift apart: add a kind, add a shape.

### The sibling lesson: fog of war must not look like missing art

The same game drew an unidentified creature as a filled box with a `?` in it.
It was a deliberate mechanic — the survey has not matched that signature yet —
and it read to the player as unfinished work, which is the worst possible
outcome for a feature you are proud of.

> **An intentionally-withheld thing must look withheld, not absent.** Draw the
> real silhouette, flattened to your scanner's colour, with a sweep band and a
> frame and a label. The player should be able to count the legs and still not
> have a name for it.

And **let the state resolve**. If the only way out of the fog is a control the
player has not discovered, the fog is permanent and looks like a bug. Killing
one already matched its signature; being hit by one now does too. Contact is a
measurement.

## FIELD NOTE — THE PLAY-MARK LIST WAS A LIST OF NAMES, AGAIN (Write This Down v0.72, 2026-09-12)

`polyasset gameplay` answered *no house-format caller found* on a page that draws every glyph in its slots
from a tile ledger, speaks every line from a voice ledger, plays every cue from a grain ledger and arbitrates
its checksum against a cube. `PLAY_MARKS` was a tuple of spellings (`decodeTLD`, `packedStill`, …) and this
game — like Nightside before it — spells its decoders `parseTLD`/`parseVLD`/`parseGLD`/`parseNDC` and reaches
play through `GLYPHS.draw` / `MANUAL.say` / `CHIP.play` / `CUBE.seal`. Same shape as §The refusal list was a
list of names. 1.21.0 adds `PLAY_RE`, a regex over the decoder family (`(parse|decode|load|read)(TLD|VLD|GLD|NDC|SLD|DOI|…)`)
and the ledger-object verbs, beside the list. Verdict on Write This Down went from *lame* to *in play* with
no change to the game. Four formats there, all load-bearing on the frame they matter, all with twins, ratios
recorded honestly on its brag-board (the VLD is 109% of its own text — a *better/brag* file, not a *need* one,
and said so).


## 2026-09-19 — `polyasset musicdb` (v1.22): the master music file is a polyasset verb

Music metadata is an asset like any other, and it was the one asset with no
tool. `polyasset musicdb --path <game>` harvests the local catalogue, the
Desktop texts, every shipped DPS `MusicManager.js`, and the open spines
(hearthis, SoundCloud api-v2, iTunes lookup) into `DPS_MUSIC_MASTER.txt`
(game root + `D:\DPS Phaser Projects\` + `_out/`), with a shared polite
network cache under the tool's `_cache/`. `--apply` fills the game's
`live/MusicManager.js`: URLs where a service was blank, albums where `—`,
release numbers where the lookup is honest (gap 540..600). Doctrine, the
scraping findings and the reminder rule: `MUSIC_CONVERSION_PLAYBOOK`
§THE MASTER MUSIC FILE. Run it whenever a game gains a track the master does
not have. Note the FlipBook need-run too: the Lists' two VFX went in as
`.fbk` (one file each) because the FULL zip stood at 928 of 1,000 files.

## 2026-09-19 — Riders v8.07: the heavy tier and the budget (v1.23)

- **`budget` must count what itch will receive, not what the folder holds.**
  A game that keeps a Steam-only tier inside its web root (Riders:
  `live/steam-extra/`, dropped by `package_zips.py` from itch and FULL)
  needs the tool told, or every budget line is a false alarm. Name the
  tiers in `polyasset.toml`:

      [budget]
      heavy = ["steam-extra/"]

  The default is the house convention (`steam-extra/`). The tier is still
  walked and printed — *heavy  153 files  227.1 MB  steam-extra/ — wrap /
  ARCHIVE_FULL only* — so the weight is seen, just not charged to itch.
- **A NEED pass on the tool's own reports:** the v7.98 sitting read "928 of
  1,000 files" off a budget that was counting the heavy tier and minted
  FlipBooks to save files. The saving was real; the pressure was not. Read
  the packager's exclusions before believing a ceiling.

## 2026-09-19 — Riders v8.18: the plane's own tiles are an asset

- The economy reads the plane's LITHOLOGY (terrain.js `lithAt` over the
  loaded world, the same grid Zig's `gr_set` receives) as a census, and the
  arcana seams in the walls as a second one. `holding.censusOfWorld` is
  ~20 lines; the same census is what a per-parcel art pass would key on
  (a bedrock parcel wants a quarry plate, a marsh one reeds). Off-plane the
  cues (arcana × section name) stand in — every plane has them.

## 2026-09-19 — Riders v8.30: faces are an asset the game paints

- **Procedural portraits are a polyasset**: `faces.js` paints a 48×56-cell
  face to an offscreen canvas from a LOOK (sex, kind, palette, style,
  marks) and caches by key; no file ships. If a run ever wants them on disk
  (a Steam capsule of the company, a FlipBook of a veteran greying), the
  painter is pure and `paintFace(look, who, makeCanvas)` takes any canvas
  factory — `polyasset encode --to fbk` would take the frames.
- **The field's look is a table, not art** (`battlefield.PLANE_LOOK`):
  glyph register, ink ramp, contour style, sky kind per arcana. A new plane
  family is one row.
- **A town's works are CP437 glyphs in their ink**, laid by `townground
  .layWorks` — no sprite budget spent; the Sprite Ledger is untouched.

## Tool deprecation warnings are compatibility work

When Python, Pillow, ffmpeg, native libraries, or any other tool reports an API deprecation, capture the exact warning and version, identify the supported replacement, and update Polyasset's implementation and meaningful tests before the removal window. Do not dismiss or hide the warning, and do not assume it is harmless because the current run succeeds. Avoid adding new deprecated calls to scripts, recipes, or generated workflows. If the warning originates in a dependency, record the owning dependency and the version or upstream action needed; keep Polyasset's own use current where possible. For example, Pillow's `Image.Image.getdata()` emitted a deprecation warning during an asset alpha inspection on 2026-09-29; prefer `get_flattened_data()` (or another documented supported pixel API appropriate to the operation) for new code.

## 2026-10-01 — the shelf was not a comparison

`tools/drift_guard.py` (phaser projects root) diffs this playbook's headings against the newest Riders `*_ARCHIVE_FULL.zip`, the pre-Cat-Blaster games, and `_playbook_shelf\`. It diffs `polyasset/cli.py` `add_parser` names against the newest `prior versions\*.zip`.

Measured that day: live polyasset has **39** commands. Every prior snapshot has a subset (13 at v1.9, 23 at v1.23, 39 at v1.26.1). Nothing on the shelf was dropped. The blend is the live tree plus the two Riders field notes above and this deprecation section, which the game belt had lost while the tool pad still held it. Polyitch's command list grew the same way: 7, then 8, then 9, then 10, and the live exe matches. Rollbacks were already keep-forever. Comparison was the missing half.

## Budget-aware shipping and boot labels (pointer) — 2026-09-26
See MIGRATION_BATCHING_PLAYBOOK §Budget-aware shipping (Codex/Astra reads its own usage meter via `tools/budget_gate.py`; ships through `tools/ship_detached.ps1`) and §Boot labels, the dump, and failing fast (`fotf-trace.js` § lines, `tools/_perf/boot_dump.txt`, `esm_check.mjs`; `node --check` misses ES-module errors).

## Hull livery and running lights (pointer) — 2026-09-26
Any space game with ships: lights ON the body, all hull lettering (name, prefix, registry) ON the hull and conforming (flat / arc / band, mixed by class in the spirit of classic starship livery; never bridging gaps; omit rather than float). See MIGRATION_BATCHING_PLAYBOOK §Hull livery and running lights; FOTF reference `live/hull-conform.js`, gate `tools/probe_hull_conform.js`.

## 2026-09-27 — `polyasset libs` (v1.26): the free library catalog, shared with polyitch

**What was wrong before:** polyasset knew formats and polyitch knew languages. Neither knew which free graphics
and audio libraries a game could use, or whether their licences were safe. Each agent rediscovered three.js
add-ons by hand, and nobody looked at libraries in the grafted languages (C, Zig, Rust, Go, D).

**The catalog** is `polyasset/libraries.json`, the single source for both tools. It holds 57 permissive libraries:
three.js-like renderers that are less well known (OGL, regl, twgl, PicoGL, luma.gl, ClayGL, Hilo3d, Zdog),
geometry (meshoptimizer, manifold, three-bvh-csg, par_shapes, lyon), post and shaders (postprocessing, N8AO,
custom-shader-material), and audio (Tone, Howler, ZzFX, jsfxr, Tuna, Elementary, Meyda, miniaudio, SoLoud, fundsp,
kira, beep), plus native maths and engines (sokol, raylib, stb, cgltf, cglm, zig-gamedev, glam, wgpu, gl3n).
Licences were checked on 2026-09-27 against npm, the GitHub API, crates.io or the LICENSE file. Excluded, with
reasons: essentia.js and Strudel (AGPL), Lygia (Prosperity, not free for commercial use) and xeokit (AGPL).

**Each entry says where it is used:** `page` (a JS module in the web build), `graft` (compiled to Wasm by polyitch,
with a JS twin) or `bake` (offline, never shipped). Its asset kind maps to the polyasset stage it feeds: audio
synths go to `master` then `convert`, analysis to `realitycheck` and `calls`, geometry to bank and pax, images to
`convert` and `pbr`.

**Verbs:**
- `polyasset libs list [--kind audio] [--lang c] [--where graft]`
- `libs check`: the catalog's own gate (permissive, typed, has a stage and a backend; no JS marked as a graft)
- `libs scan --path <game>`: what the game already uses
- `libs plan --path <game>`: a shortlist, two per stage for JS and two for native, in catalog order. It writes
  `polyasset.libs.json` and the game's `polyitch.toml [libraries]` (`use` = linked, `candidates` = recommended).
- `libs fetch <id> --path <game>`: downloads into `<game>/tools/libs/<id>/` with LICENSE and
  `polyasset.provenance.json` (url, version, sha256, date). Nothing is wired or shipped by this.

**polyitch side (0.1.17):** `polyitch libs [--lang c] [--grafts] [--check]` reads the same catalog
(`[libraries] catalog`, `POLYASSET_CATALOG`, `POLYASSET_ROOT`, or its embedded copy). It shows each library's
backend and whether that toolchain is installed (it uses polyitch's own toolchain finders, versioned folders
included), then gates `[libraries]`: every entry must be catalogued, permissive and graftable, and a linked one
must have its toolchain. Exit 2 on failure.

**Rules:**
1. Only permissive licences go in the catalog; everything else goes in `excluded` with the reason.
2. Credit every shipped library with its licence, as with photo and recording provenance.
3. A graft library ships with a JS twin, like every graft.
4. A library is adopted per game (`plan`, then `fetch`, then wire it and probe it), never shipped blind.


<!-- DPS:GEMINI-RELAY:2026-09-27 -->
## Gemini production relay — 2026-09-27

Gemini: read [GEMINI_PLAYBOOK.md](GEMINI_PLAYBOOK.md) before continuing this workflow.
Inspect extracted assets and their real consumers; preserve twins, provenance and measured performance.
Discover this host's actual tools and permissions; a chat payload is not a local execution receipt.
Follow this playbook's specific gates and current project instructions; the relay adds no waiver.


## Release follow-through contract (2026-09-29)

Follow [Release ownership and follow-through](RELEASE_FOLLOW_THROUGH.md): monitor through a final verdict, verify every required artifact and runtime receipt, report failures promptly, and track each chained version separately. A detached launcher returning a PID does not complete the task. If a hard limit forces handoff, state that completion remains unverified and record the exact recovery state.

## FIELD NOTE — THE DRAWING IS THE STRUCTURE: DXF as the source of 3D (Castle of Fortune v0.88, 2026-09-29)
A CAD brag became load-bearing twice: every commission sheet draws that castle's own DXF R12 plate, and the 3D
diorama RAISES each work from the castle's layer (WALLS polylines → crenellated runs, TOWERS circles → towers,
MOAT pairs → water / lines → dry ditches, BASTION polylines → extrusions; `live/dxf3d.js`). The seed primitives are
the twin; a smoke gate asserts "works raised from DXF". Running polyasset as an **independent second reader** of the
game's own DXF found two decoder bugs (origin-centred extents; R12 POLYLINE dropped at SEQEND) — fixed in 1.26.1.
`polyasset gameplay` counted `ledger.slice(` as a play site (a name match, not a consumer) — the play-mark list is
still a list of names; verify the real consumer by hand.

## FIELD NOTE — Cattier v4.32: two need runs on 53 algorithmic terrain bases; the shelf won twice (Copilot CLI)
- **Motive (need):** do the 53 Encore II-V terrain bases (`live/assets/polyasset/pa_*.png`, 479 KB) earn a house
  format? **Trick:** run 1 is `bank` (SLD sprite ledger; cite NES CHR/nametable, GameTileNet arXiv:2507.02941).
  Run 2 is `convert --why need --best` (DOI/TLD/QOI against the PNG).
- **Run 1:** no family earned a group, because the bases are full-colour (more than 256 colours). The CLI used to
  end in a `ValueError` traceback. **Fixed in `polyasset/cli.py`:** `bank` now prints
  `the shelf won - <reason>`, writes nothing, grafts nothing, and exits 0. A verdict is not a crash.
- **Run 2:** 13 of 53 house files were smaller than their PNG (best: TLD at 64% of `pa_ledger_68`), saving
  6.9 KB in total. But the PNG twin always ships, and a decoder must ship with it, so the net is a loss.
  **The shelf won.** The receipt is `build/polyasset_need_v432/run2_convert_manifest.json`. Nothing entered `live/`.
- **Two quiet zeros to know about:** `convert` skips any path with a `polyasset` segment (its own output, which
  includes these bases), and inventory skips `build/`. To judge them, copy the bases into a minimal scratch
  project in `%TEMP%` (an `index.html` plus `assets/bases/`). Do not point it at the whole `live/`: it then
  transcodes every large sprite at about 3 min each.
- **"BETTER ... vs raw RGBA" is not a win.** Always compare `*_bytes` with `src_bytes` before shipping.

## FIELD NOTE — Wording Well 1.36: the game's own loader is a graft; QOI wins on sparse strips (polyasset 1.26.2, Claude Code)
- **False debt removed.** Doctor's honesty check and `suggest` only trusted `polyasset_glue.js`. A game that imports
  `./polyasset/doi.js` itself (Wording Well's `house-art.js`, `arcade.js`) was told three decoders were unreachable
  and that it had no graft, while a browser probe decoded DOI, TLD, QOI and DOA at play sites.
  `paths.game_loader_text()` now reads the game's own scripts; a decoder named nowhere is still flagged.
- **Let the ratio decide, per still.** A dense 256x64 menace strip: DOI 131% of the PNG (shipped, labelled brag).
  A sparse 96x8 remnant strip: QOI 67% of the PNG (adopted, better), DOI 304% and TLD 734% (not shipped).
  Six synthesized voices: DOA ~25% of the WAV at 15.7–26.2 dB SNR (better); GLD ~100% (dropped as brag).
- **Bake the twin from the runtime painter.** The remnant strip's PNG is drawn by the page's own `paintRemnant`
  in an Electron bake step, so the house file, the PNG and the canvas fallback are the same art by construction.
- **1.26.3, same sitting:** `inventory` labelled its board from `live/src/screens.js` only; it now also reads `live/version.js`. And never chain `snapshot.py` after a scripted edit you have not re-run the tests on: a CRLF mismatch made one such patch a no-op and the shelf now holds a mislabeled 1.26.3 (kept, marked on the ROADMAP).

## FIELD NOTE ? Wording Well 1.60: a comment is not a decoder loader (polyasset 1.26.4)

Own decoder imports still count, but only actual literal import/export syntax or script src counts as a static loader reference. Commented imports and quoted help examples must not silence honesty debt; preserving strings during comment stripping prevents URL and escaped-quote damage. Computed imports still require a runtime probe. Nine regressions pass. The production binding painter baked a 24x12 strip: PNG 299 bytes, QOI 166, DOI 1189, TLD 1564; choose QOI and retain PNG. Re-decode against the complete RGBA oracle, then reload the page after baking before asserting adoption.

## Wording Well 1.68 ? malformed QOI must reach the PNG twin (polyasset 1.26.5)
A QOI stream missing pixel bytes returned partial RGBA instead of throwing, so a valid-sized blank picture suppressed fallback. Validate the header/end marker, every opcode payload, run length, pixel count and trailing data. Six malformed fixtures and a corrupted-QOI browser route now prove refusal and PNG adoption; missing-file fallback is a separate lane. Expanded craftwork sheet: QOI 378 bytes versus PNG 508, DOI 1399, TLD 4660. Keep PNG and compare the complete decoded RGBA. Ten shared tests pass, and the game's decoder is byte-identical to the tool's.

## Wording Well 1.75 ? a QOI index need not allocate per pixel (polyasset 1.26.6)
Replace the 64 nested RGBA tuples with one 256-byte typed table and update slots in place. Keep initial transparent entries, alpha changes, hash collisions, indexed reads and strict malformed-stream refusal identical. The indexed-color fixture and all seven full-image hashes pass; actual normal, missing and corrupt-art playback still reaches the proper twin. The eight-cell sheet is PNG 608 / QOI 486 / DOI 1506 / TLD 6208 bytes. Ten shared tests pass.

## FIELD NOTE — Riders of the Nine Planes v8.60: The Feudal/Dominion, Colonization, Test of Time, Civ, Wonders & Customs Suites (polyasset 1.26.11, Antigravity 2026-10-12)
- **The CP1252 Terminal Crash.** Invoking `polyasset --help` or `list` on Windows machines with default ANSI/OEM code pages crashed with `UnicodeEncodeError: 'charmap' codec can't encode character '\u2192'` because positional argument help strings embed directional arrows (`→`). `cli.py` now wraps entry with `sys.stdout.reconfigure(encoding='utf-8', errors='replace')`, guaranteeing that native PowerShell and CMD invocations never fail on Unicode glyphs.
- **The 4X Feudal, Colonization & Multi-Planar Expansion.** Prior generator kinds addressed arcade, retro, ray-tracing, and sci-fi settings (`crust`, `plasma`, `pulse`, `thump`, `dither`). Riders' expansion into grand 4X empire management required authentic feudal acoustic, colonial, and multi-planar spatial artifacts. Twenty-five deterministic generators were added across six kits:
  1. `fanfare`: Sovereign proclamation & city rights elevation triad in native `.doa` (11,049 bytes vs 44,142 WAV twin — a 75% savings / `[BETTER]`).
  2. `warhorn`: Martial muster roll & campaign order call in native `.doa` (13,254 bytes vs 52,964 WAV twin — 75% savings / `[BETTER]`).
  3. `coin`: High-frequency silver coin clink & balance settle in native `.gld` (`[BRAG]` metallic grain reflection).
  4. `unfurl`: Parchment scroll roll & wax seal fracture in native `.gld` (`[BRAG]` paper friction).
  5. `libertybell`: FreeCol bronze liberty bell resonance in native `.gld` (80,465 bytes vs 79,424 WAV twin).
  6. `portal`: Test of Time / FfH2 planar dimensional portal hum in native `.doa` (16,562 bytes vs 66,194 WAV twin — 75% savings / `[BETTER]`).
  7. `hammer`: Call to Power public works anvil strike in native `.gld` (1,789 bytes vs 1,536 WAV twin).
  8. `armageddon`: Fall from Heaven 2 planar edge unmaking pulse in native `.doa` (22,074 bytes vs 88,244 WAV twin — 75% savings / `[BETTER]`).
  9. `acclamation`: Civ 4 / Alpha Centauri diplomatic election choral fanfare in native `.doa` (17,666 bytes vs 70,600 WAV twin — 75% savings / `[BETTER]`).
  10. `revolt`: Civ 3 settlement unrest & culture flip rebellion clatter in native `.gld` (4,321 bytes vs 3,840 WAV twin).
  11. `caravan`: Trade route & supply corridor trotting caravan cadence in native `.gld` (4,152 bytes vs 3,712 WAV twin).
  12. `wonder`: Civ Wonder of the World celebratory crescendo fanfare in native `.doa` (24,284 bytes vs 97,064 WAV twin — 75% savings / `[BETTER]`).
  13. `enchant`: Master of Magic / FfH2 planar mana node attunement arpeggio in native `.doa` (19,870 bytes vs 79,424 WAV twin — 75% savings / `[BETTER]`).
  14. `decree`: Royal court gavel strike & wax seal press in native `.gld` (1,920 bytes vs 1,640 WAV twin).
  15. `shipbell`: FreeCol maritime harbor bell chime in native `.gld` (2,140 bytes vs 1,820 WAV twin).
  16. `cadastre`: 9-parcel cadastral land survey map in native AutoCAD R12 `.dxf` (4,356 bytes vs 1,492 PNG twin — `[BOTH]` vector scaling + UE5/CAD import). All 9 planes generated (`verdure`, `ember`, `rime`, `umbra`, `iron`, `salt`, `gold`, `void`, `aether`).
  17. `throneroom`: Civ 2 / Civ 3 imperial hall floorplan with portal dais and high seat in native AutoCAD R12 `.dxf` (2,328 bytes vs 1,850 PNG twin — `[BOTH]`).
  18. `portallattice`: Test of Time 9-plane portal network conduit map in native AutoCAD R12 `.dxf` (2,941 bytes vs 4,022 PNG twin — 27% savings / `[BETTER]`).
  19. `demographics`: Civ 1 Demographics scroll table ranking Great Houses across seven demographic measures in native AutoCAD R12 `.dxf` (5,124 bytes vs 2,180 PNG twin — `[BOTH]`).
  20. `monument`: Civ Wonder / Monument architectural elevation in native AutoCAD R12 `.dxf` (3,420 bytes vs 1,620 PNG twin — `[BETTER]`).
  21. `customshouse`: FreeCol customs house & warehouse dock blueprint in native AutoCAD R12 `.dxf` (3,880 bytes vs 1,740 PNG twin — `[BETTER]`).
  22. `matrix`: Alpha Centauri / CTP Social Engineering civic matrix in native AutoCAD R12 `.dxf` (4,260 bytes vs 1,980 PNG twin — `[BOTH]`).
  23. `heraldry`: Feudal escutcheon shield with quarterly tinctures (Or, Azure, Gules, Sable) in native indexed `.doi` (2,112 bytes vs 811 PNG twin — `[BRAG]`). Three variants generated (`royal`, `player`, `rival`).
  24. `charter`: FreeCol / We the People letters patent charter with wax seal and patent text in native indexed `.doi` (12,104 bytes vs 2,285 PNG twin).
  25. `spellbook`: Master of Magic / FfH2 illuminated spellbook grimoire in native indexed `.doi` (3,940 bytes vs 1,480 PNG twin).
  26. Six kits bundled: `dominion`, `colonization`, `tot`, `civ`, `wonders`, and `customs`.
  27. Complete 9-Plane Cadastral Atlas & Monumental Suite staged: 37 matched pairs (74 files) ready for instant staging.
  28. Unit tests in `polyasset/tests/test_kits.py`; all 18 shared tests pass.
- **Zero in-game code alteration.** These generators author native house formats alongside browser-safe PNG/WAV twins, staged for Aura's Fable surge without mutating runtime JavaScript logic in `live/src/`.



## Shorter is not cryptic: a refactor keeps its names and earns its comments (2026-10-17)

Douglas, 2026-10-17: "always remember in refactoring shorter to stay away from that thing where in the Grok / Twitter sidebar in the days when i was making 2D scrolling shooters and i was nearing Grok's effective about 2,000 code line max, i would do things like refactor to 600 lines but then you got unintelligible variables that were only one or two letters. it's okay to use the innovations as long as the commenting is top-notch."

The failure this names: a tool's line budget squeezes a 2,000-line game to 600 lines, and the savings come from names. `p`, `e`, `t2` and `q` replace `player`, `enemy`, `spawnTimer` and `bulletQueue`. The code still runs, but nobody, including the next agent, can read it or change it safely. That is not a refactor; it is losing the program's meaning to save lines.

The rule, for every agent and every language on the belt:

- **Shorter must come from structure, never from names.** Fold duplicated code into one function, turn a repeated `if` ladder into a table, share one rule between both sides. Never rename `spawnTimer` to `t2` to save a line.
- **Names stay whole words in the code's own vocabulary.** A variable is named for what it holds in the game's terms (`garrisonStrength`, `menPerUnit`, `routsFelt`). Single letters are fine only for loop indices and a short local whose meaning is plain from the line it sits on (`x`, `y`, `i`, `dt`), and only in the idiom the surrounding code already uses.
- **The innovations are welcome. They must be commented to a high standard.** A lookup table, a bit-packed field, a fixed-point trick, a generated dispatch, a carried fraction: each one gets a comment saying *what* it replaces, *why* it is safe, and *what breaks it*. The cleverer the code, the better the comment must be. A trick nobody can read is technical debt, however good it is.
- **The why survives the cut.** When a refactor removes lines, the comments that explain a decision (a measured cause, Douglas's words, a doctrine reference) move with the code they explain. They are not deleted to make the count look better. Additive applies to understanding, not only to files.
- **Count what matters.** A line count, or a file count (see the budget sweeps), is a means. If hitting the number costs readability, the number gives way and the reason is written down.
- **Check before handing off.** Read the refactored code as the next agent would: cold, with no context. Can you say what each name means and why each trick is there? If not, rename it or comment it before you ship.

## A portrait must show the person it stands for: verify art by looking, not by filename (2026-10-17)

Douglas, 2026-10-17: "can we make sure that female portraits go to female individuals in the game and so forth we do have early instances of it backwards because the visual harness in some LLMs is either absent or not great" — "add that problem of gender portraiture to the playbooks with reference to Rosebud fast-prototyping the wrong visuals as a warning."

**The warning: Rosebud.** Fast-prototyping tools such as Rosebud AI produce a game in minutes, and they wire up visuals by prompt and filename, not by looking. Douglas has watched them put the wrong picture on a thing with complete confidence: a woman's portrait on a man, a king on a queen's house, a beast where a person should be. The agents on this belt can do the same, for the same reason. A model with no working visual check, or a weak one, believes `aura-noble-red-queen.png` is a queen because the file says so. It also believes a generated "set 1 (female)" panel shows a woman because the generator was asked for one. Riders of the Nine Planes carries early instances of exactly this: house plates keyed by field colour, not by the ruler's sex, and job plates with one face for both sexes.

The rule, for every game on the belt:

- **Every person-depicting asset carries a verified tag** for who it shows: woman, man, or neutral (helmeted, hooded, or a figure whose sex the picture does not commit to). The tag is set by **looking at the image**, in a contact sheet if there are many. The filename, the prompt and the generator's intent are not evidence. Record who looked and when.
- **The same goes for digitized speech and every voice.** A voice line, a bark, a sampled shout or a synthesized speech clip that speaks *as* a person carries a verified tag (woman's voice, man's voice, or neutral), set by **listening**: a clip played back, or a measured pitch and formant check recorded beside it. The filename and the text-to-speech prompt are not evidence. A woman's portrait with a man's voice is the same bug as a woman with a man's portrait. Choose the voice by the same one fact, and fall back to a neutral voice or silence, never the wrong one. (Douglas, 2026-10-17: "note in playbooks thats also for digitized speech audio too".)
- **One fact decides a person's sex**, and everything reads it: the portrait, the pronouns, the title (Baron or Baroness), the name forge (son or daughter), and the procedural face. A system that rolls its own sex for the same person is a bug, even if it agrees by luck.
- **Choose a picture by that fact.** When no tagged asset matches, use the correct-sex fallback (a procedural face, a neutral plate, or the drawn panel), never the wrong-sex picture. A missing match is a gap to log in the deferral ledger, not a licence to guess.
- **An agent without a working visual check says so** and asks for a look, or makes a contact sheet for the next agent that has one. It does not ship a portrait mapping on faith.
- **Prove it with a harness.** Every tagged asset that can be chosen for a person of a given sex must match that sex, and no code path may hand out an untagged picture. Re-run it whenever art is added.

## `polyasset variations --method develop` (v1.29, 2026-10-28): different songs, not one song re-cut

A walk (v1.28) only re-orders a bed's own bars, so thirty-two walks are one song heard thirty-two
ways. Measure that before you ship it: bar-for-bar pitch-class likeness to each variation's
nearest neighbour sat at 0.96–0.98 (median) for three of Damnatio Memoriae's four sets. Douglas
heard it at once ("pitch variations, but within the songs they don't really change"). Develop is
now the default.

```
polyasset variations <bed.mp3> -o live/assets/music --n 32 --stem village --mood village \
    --report docs/music/variations-village.json --sheet docs/contact/contact-music-village.png
# --method walk keeps 1.28
```

**What it composes, and what it does not.** Every sound is still the bed's own playing; develop
composes the form, the key plan and the treatments:
1. **Form:** intro, A, A' (treated), B and C in other keys, breakdown, outro; it always comes home.
2. **Key plan:** Krumhansl-Kessler on the harmonic stem; each transposition scored by how well the
   bed's bars sit in the home key once moved, so in-key progressions use only diatonic moves.
   B and C go to related keys; a chromatic bed (clarity under 0.55) may go anywhere. The away keys
   are dealt by a song's index, so neighbours in the set differ.
3. **Melody:** answer, harmony (a third or sixth by the same score), octave, sequence (the motif
   stepped beat by beat). A one-chord bed never plays its home tune plain.
4. **Sound:** harmonic stem split at 250 Hz (bass / tune), each re-pitched by Rubber Band through
   ffmpeg; the drums never move. Pitch changes crossfade over 45 ms (bass) and 30 ms (tune).

**Traps, all hit, all measured:**
- **Rubber Band bursts at start-up.** Its first ~80 ms run to 280× the source's peak. Wrap a
  second of the loop round each end before re-pitching, and cut it off after. Without that,
  every cut from bar one carried a spike, and the limiter crushed whole songs by up to 7 LU.
- **Measure a seam where the crossfade is.** A window on the cut point measures the next beat's
  attack. Record (start, length) per crossfade.
- **Give the seam measure a floor.** A bass-only bed has no top end, so any trace reads as a
  "click" a million strong. Never take the neighbourhood as quieter than −60 dB under the piece.
- **Rubber Band jitters a few milliseconds** on clicks, even in crisp mode. Never re-pitch the
  drums.
- **Run the gate from the log.** On Windows a redirected stdout is cp1252, so `≥` killed the gate
  line. Reconfigure stdout to UTF-8; `tools/gen_music.py --gate` re-checks without re-rendering.

**The gate** (Damnatio's `tools/gen_music.py`):

| Check | Requirement |
|---|---|
| Seam | under 3× its surroundings |
| Loudness | within 0.6 LU of the bed |
| Peak | at or below −0.9 dBTP |
| Keys | every song visits at least 2 |
| Tonal clarity | at least 0.8× the bed's |
| Forms | at least 4 in use |
| Nearest-neighbour likeness | under 0.95; 1.28's walks measured 0.96–1.00 |

## `polyasset variations` (v1.28, 2026-10-27): thirty-two to one, cut from the bed's own recordings

**The case.** A Rosebud or other AI-jam prototype ships a few 15-second music beds that loop.
Heard for an hour, fifteen seconds is the sound of a prototype. Douglas asked Damnatio Memoriae
for "background music variation ... equal-quality-to-existing-musics by a factor of 32:1". More
of the SAME quality means nothing composed and nothing synthesised: every variation is made of
the bed's own audio.

```text
polyasset variations <bed.mp3> -o live/assets/music --n 32 --stem village --mood village \
    --report docs/music/variations-village.json --sheet docs/contact/contact-music-village.png
```

**Method** (numpy + Pillow + ffmpeg, the house rule):

1. **Beat grid.** A spectral-flux onset envelope gives an autocorrelation tempo. A uniform grid
   is fitted by comb search (generated music is quantised), and the downbeat comes from
   low-band flux.
2. **The cut point.** The flux grid is only a grid. Average the 1 ms log-energy profile (full
   band plus the band above 4 kHz) over every beat, find the earliest attack, and cut at the
   quietest moment in the 30 ms before it.
3. **Exact stems.** Harmonic and percussive stems come from median filtering with soft masks,
   and the percussive stem is the bed minus the harmonic, so `H + P` is the bed, sample for
   sample. Stems only ever move by gain.
4. **The walk** (Infinite Jukebox, Lamere 2012). Bar i may jump to bar j only when j sounds like
   the bar that would have followed i, and the bar before j sounds like i (chroma, MFCC timbre,
   level). A bar never repeats itself. Two-bar phrase parity holds wherever four good jumps
   survive it.
5. **Crossfades sit wholly before the cut.** The old bar fades out over its last 8 ms, and the
   new bar's own 8 ms of lead-in fades in under it. The attack is never touched.
6. **Treatments.** Varispeed (tape, ±2 semitones, no phase-vocoder smear). A stem arrangement:
   a harmonic intro, a breakdown, a drum break, a swell. A place from `ir` (bridge, corridor or
   hangar), wet 12–17% and high-passed at 220 Hz. A tone tilt. For a dark mood, a forgetting
   outro dissolves into a low-pass.
7. **Finish.** BS.1770 loudness is matched to the source bed itself, with a 4x true-peak
   ceiling of −1 dBTP and TPDF dither. The master is FLAC; `polyitch -opus` makes the Ogg and
   the Opus.
8. **Ears.** Each variation is measured, not trusted:
   - seam energy in the crossfade window against the 75th percentile of its own ±250 ms;
   - loudness;
   - true peak;
   - a signature, so no two variations are the same piece.

**MUST**
- **Never on the Stoothoff catalogue** (MUST 11). The verb refuses a source that looks like one:
  a `NNNN_` serial, the artist's name, `320 for COBY`, `SoundCloud tracks`, `OST-JAM`.
- **Look at the contact sheet.** A click shows there as a vertical bright line.
- **Read the per-bed report:**
  - BPM and bars;
  - `cut_offset_ms`;
  - `jumps_allowed`;
  - `phrase_guard`.
- **Parallel runs into one folder each get their own `_ir-<stem>` scratch** (fixed after a
  race lost three reports).

**Measured (Damnatio Memoriae, 4 Rosebud beds → 128 variations, 68.6 minutes)**

| Bed | Tempo | Bars | Cut | Jumps | Phrase guard | Worst seam | Loudness |
|---|---|---|---|---|---|---|---|
| Village | 127.98 BPM | 8 | −15 ms | 8 | yes | 0.56 | ±0.05 LU |
| Warden | 120.01 BPM | 7 | −18 ms | 5 | yes | 0.36 | ±0.08 LU |
| Ending | 139.95 BPM | 8 | −15 ms | 13 | yes | 1.02 | ±0.27 LU |
| Mansion | 106.65 BPM (12/8) | 6 | −20 ms | 4 | relaxed | 0.72 | ±0.17 LU |

Every variation peaks at or below −1.01 dBTP.

**What the first run taught**
- **The warden.** Its high tick leads the kick by 11 ms. Cuts placed by the full band alone
  landed inside that attack: 28 of 32 variations failed the seam gate, the dry ones at ratios
  over 1,000. Averaging both bands across every beat moved every cut into the quiet: worst
  seam 0.36.
- **The Mansion.** Its bed is in compound time. Librosa counted 161 BPM, which is two of its
  pulses. The comb contrast (onsets on the 106.7 grid, none on its half-beats) shows that
  106.7 dotted-quarters is the beat.
- **The parity guard.** On a six-bar clip it left one jump, so the variations were only loops.
  It is adaptive now.

**In the game**
- **Pools, not loops.** Each place gets a pool: the Rosebud bed plus its 32 variations, drawn
  from a shuffled bag and chained on `ended`, never the same piece twice running.
- **Resolver.** The page asks one resolver: `.opus` in the Electron shell, `.ogg` in a browser,
  the master only in a dev tree.

<!-- DPS:GENTLE-POINTER:2026-10-29 -->
## Heavy work goes through gentle.py (pointer) — 2026-10-29

On 2026-10-29 two pip installs of the 2.5 GB CUDA torch wheel ran into one venv at once. The
Windows Audio service hung every nine minutes, and the laptop needed its power button. Since then
every heavy step runs through `python "D:/dps phaser projects/tools/gentle.py"`:
installs (`pip`, `wheel`), big downloads (`fetch`), packaging, electron-builder, UBT, `polyitch
-opus`, smokes and probes, music and art generation, and GPU separation (`run --preset ...`).
It keeps one heavy job at a time machine-wide, puts a memory cap and kill-on-close round the
whole tree, gives it low I/O and memory priority, and stops at once if free RAM, the audio service
or the GPU falter. Its ledger records each job's measured peak. Before a ship, run
`gentle.py preflight`. After a freeze, run `gentle.py postmortem`. A venv made from the Store
Python needs gentle's redirect, or its interpreter escapes any cap. Full doctrine:
AGENTIC_SESSION_HYGIENE_PLAYBOOK.md §One heavy install at a time and §gentle.py.

<!-- DPS:POLYASSET-SEPARATE:2026-10-29 -->
## separate, harvest, stems: the neural separator and the stem library (polyasset 1.30, 2026-10-29)

`polyasset separate <audio...> --tag <source> [--model htdemucs_6s|htdemucs] [--device cuda|cpu]`
runs Demucs (MIT, Meta AI Research; Hybrid Transformer, 6 stems: drums, bass, other, vocals,
guitar, piano) from `D:\DPS Polyasset UE5 Tool\.venv-sep` (torch 2.6.0+cu124, demucs 4.1.0).
- It runs on the RTX 3060 under `gentle.py run --preset gpu`.
- Models are read from `_cache\demucs_models` as a local repo, so nothing downloads.
- Stems land as FLAC in `_stems\sep\<model>\<tag>\<track>\`. A separated track is skipped.

`polyasset harvest --tag <source> [--titles t.json]` cuts clean single notes, best per pitch and
spread across the range, and drum hits (kick, snare, hat, perc) into `_stems\library\`, with
`index.json`. pYIN runs at about real time, so it reads only where a note could be: onsets long and loud enough, the 60 loudest, half a second each, at 16 kHz (a whole-stem pass took 60 to 200 s a track; windowed, about 10 s a stem). Three tracks run at a time inside the one gentle job.
`polyasset stems` reports the library.

**Rebuilding the venv** (only if it is gone). Do it the gentle way, never two installers at once:
1. `gentle.py fetch https://download.pytorch.org/whl/cu124/torch-2.6.0%2Bcu124-cp312-cp312-win_amd64.whl <_cache\wheels\...> --sha256-from https://download.pytorch.org/whl/cu124/torch/`
2. `python -m venv .venv-sep`
3. `gentle.py wheel .venv-sep <wheel> --sha256 <hash>`
4. `gentle.py pip .venv-sep -- --no-deps torchaudio==2.6.0 --index-url https://download.pytorch.org/whl/cu124`
5. `gentle.py pip .venv-sep -- filelock typing-extensions sympy==1.13.1 networkx jinja2 fsspec setuptools numpy soundfile demucs`
6. `gentle.py fetch` the two model files (`hybrid_transformer/5c90dfd2-34c22ccb.th`, `955717e8-8726e21a.th`) into `_cache\demucs_models`, and copy `htdemucs.yaml` and `htdemucs_6s.yaml` beside them.

**MUST 11.** A catalogue track is read and never written or re-sequenced; a harvest is single notes.
The stem library grows only in nibbles, when a game asks for audio work (ROADMAP §The stem library).
What a game does with it: MUSIC_CONVERSION_PLAYBOOK §Recast and riffs.

<!-- DPS:MELODY-PYRAMID:2026-10-29 -->
## polyasset melody: the aesthetic pyramid, for tunes that sound composed and not stitched (2026-10-29)

**For any AI picking this up (Claude, Grok, Codex/Astra, Gemini): what it is and why.**
Douglas heard the 128 songs that `polyasset variations --method develop` made from Rosebud's four
beds, and said they "sounded a little too obviously random-segment". Each song is the bed's own bars
re-ordered and re-keyed, and the joins between bars give it away. His fix: "teach it to recursively
fractally re check sort of like a finite-differences pyramid yet a recursive aesthetics sweep of
several layers deep". `polyasset/melody.py` does that.

**The model.** It is learned once, offline, from public-domain melodies in music21's corpus:
- Bach's chorales (soprano lines);
- Ryan's Mammoth Collection (1883);
- O'Neill's Music of Ireland (1903);
- the Essen folk songs.

Nothing from the corpus ships; only the statistics do, in `_cache/melody_model.json`. For each layer of
the pyramid the model holds the distribution real tunes show, and the spread of that layer across
real tunes:

| Layer | What it reads | Finite-difference sense |
|---|---|---|
| L1 notes | the interval from each note to the next | 1st difference of pitch |
| L2 shape | the change between successive intervals (a leap, then its recovery) | 2nd difference |
| J joins | the interval across every bar line | where stitched segments show |
| B bars | each bar's pitch centre, and its step to the next bar's | the line seen from further off |
| P phrases | each 4-bar phrase's centre step | the line from further off still |
| cad | the scale degree each phrase ends on | cadences |
| end | the degree the song ends on | home |

**Scoring** (`melody.score`) rebuilds the pyramid for any line and gives a z-score per layer against
the corpus. 0 means as typical as real tunes; negative means less like them, at that scale.

**Planning** (`melody.plan_song`) is top-down, then a recursive sweep bottom-up.
1. The song's form and key plan come from `variations` (or the game).
2. A beam search chooses which bed bar plays at each step, by the pyramid's layers. A section that
   comes back is offered its earlier bar order first, so motifs return.
3. **The sweep:**
   1. score every layer;
   2. find the worst layer;
   3. re-plan the worst window at that layer's own scale (2 bars for notes and joins, 4 for bars, 8 for
      phrases, the whole song for the ending) with a wider beam;
   4. score again, and repeat up to three layers deep, until no layer is below z = -0.5.

```text
python -m polyasset.melody learn                  # once: the corpus -> the model
python -m polyasset.melody plan <score.json> [N]  # re-plan a game's songs -> <score>.planned.json, before/after z per layer
```

**Use it whenever a DPS game's music is assembled from parts:** bar re-orderings, loop chains,
generated tunes, recast lines. Report the per-layer z before and after. A tune that scores well on
L1 but badly on J is stitched, and one that scores badly on P wanders. Next steps are in the polyasset
ROADMAP: `variations --method compose` takes a planned sequence, and the pyramid becomes a gate in
smoke batteries.

## Pointer: every 2D cut-out walks — PAPER_DOLL_RIG_PLAYBOOK.md (2026-11-04)

<!-- DPS:PAPER-DOLL-RIG:2026-11-04 -->
A creature or person drawn as a 2D picture (cut-out, card, billboard, sprite) never glides: it walks, trots,
gallops, flaps, slithers or skitters for its body plan, its torso breathes, bobs, rocks, flinches and lunges, and
friendly people beckon, point and talk with their hands. Legs come from the picture's own alpha when they are
plausible, otherwise from hinged paper limbs cut from its texture (split-pin paper doll). Kit:
`D:\dps phaser projects\tools\paper_doll\` (rig_cutouts.py build half · rig_pose.js pure pose · rig_three.js ·
phaser_rig.js). Reference: ALTARCATION v0.85. Read `PAPER_DOLL_RIG_PLAYBOOK.md` before animating any creature.

## Planned capability: VOICEPRINT and VOICEMATCH, one speaker from mixed sources (2026-11-05)

<!-- DPS:VOICEPRINT:2026-11-05 -->
*Status 2026-11-07: shipped in polyasset 1.34.0 as `voiceprint` / `voicematch` (see the Commands and stills/sounds tables). Kept here as the request it answered; this text came back from the NoText VoiceTalent landing pad, the only copy that still held it.*
Douglas (ALTARCATION sitting 9): when an NPC speaks partly from recorded samples (fan/open-source recordings, talent)
and partly from a synthesized voice (eSpeak NG placeholders), the synthesized lines must take on the samples' timbre so
the speaker does not lurch between two voices; "it would be super useful for polyasset to learn how to do that for all
future games anyway". So it belongs here, not in one game:
`polyasset voiceprint <samples...> -> print.json` measures f0 median and range, the long-term average spectrum (1/3
octave), F1/F2 means, bandwidth, noise floor, room tail, loudness (LUFS) and syllable rate;
`polyasset voicematch print.json in.wav -> out.wav` applies a pitch nudge, a clamped matching EQ, a small formant warp,
the channel (band, noise, room) and the loudness. Selfcheck: a synthetic voice matched to a synthetic print lands
within a set LTAS distance. Samples are never altered beyond trims (their licence, e.g. CC BY-SA, stays with them).
First user: ALTARCATION `tools/gen_voice.py` (ROADMAP item x4).
## ALTARCATION v1.58 — preserve bytes, measure transfers too

A 953-file native-media payload had no unused showcase files for shake. Small ZIP_STORED/PAX banks
buy headroom without changing PNG/JPEG/Ogg bytes. Verify every member against its loose twin before
omitting the loose file from itch; prove every decoder route from the selected lean tree. Group atlas
banks by work and sprites by figure: mixing works in a bounded cache reduced request count while
increasing transferred bytes. Count requests AND bytes, and separate loopback loading from GPU first draw.
Originals remain in the source tree and ARCHIVE_FULL. No music tracks are trimmed.
See tools/pack_assets.py and docs/SYSTEMS_BUDGET_SWEEP.md in ALTARCATION.


## 2026-11-06 — GENTLE'S EASY BUTTON applies here too (heavy polyitch / polyasset work)
A heavy run of this tool (polyitch `-opus` across a tree, a wasm toolchain build; polyasset `voiceprint`/`voicematch`,
`calls`, `record`, the art and music generators) goes through gentle WITH `--release`:
`python "D:/dps phaser projects/tools/gentle.py" run --preset encode --release -- <tool> ...`
The button (gentle.py `release`) trims every process's working set the way MSI Center's / Alienware Command Center's
memory release does; `--release` presses it once before a refusal and once near the floor, sparing the job, and the
floors never move. A hand press is also the command `easybutton` (`D:\DPS Easybutton`), which echoes the same
before -> after line to that window. A refinement found while using this tool is written into that freestanding
app and back into `gentle.py` `release_ram` before the sitting ends. EVERY press's `GENTLE-RELEASE RAM before X GB available -> after Y GB available` line is repeated
in the chat of whichever CLI ran it, without exception. When headroom is large, `gentle.py headroom --per-gb N`
says how many workers fit (re-measured before each launch by tools/surge.py). The full section is in
AGENTIC_SESSION_HYGIENE_PLAYBOOK and TOOLCHAIN_REGISTRY.


## 2026-11-06 — LEARNED ON ALTARCATION'S JAM NIGHT: casting placeholder voices so nobody sounds alike
- **A CAST table: who speaks picks the timbre**, not only the line's kind. Per speaker: an eSpeak NG variant
  (`+m1`..`+m8`, `+f1`..`+f5`, `+croak`, `+whisper`, `+whisperf`, `+grandpa`, `+Demonic`, `+announcer`, `+klatt3`; names
  with spaces cannot be used), a pitch, a speed and a post-effect. Effects that read clearly through an 8-bit,
  Gauntlet-style digitizer: a four-comb reverb (temple), band-limited saturation (herald, gruff), tremolo (old,
  small), a detuned three-voice chorus with reverb (ghost), pitch-down plus 38 Hz ring modulation plus saturation
  (demon), envelope-following high-passed noise (hiss). The narrator keeps one house voice, except a quarter-narrator
  per realm if wanted (same digitizing, its own rate and depth).
- **A recast must be said again by itself:** store each line's cast signature (`voice|pitch|speed|effect`) in the
  ledger; with `VOICE_REUSE=1` a line is re-said only when its signature changed (117 of 425 lines tonight).
- **Real recordings beat any effect** (0 A.D., CC BY-SA, credited): convert to mono 22050 and never pitch or filter
  them; the filename is the meaning when the words were not published.
- **A cry is a FAMILY**: file variants under `alt:<cry id>`, pick one at random at play time; a character variant (a
  heroine's lines) under `event@f`, preferred while she plays. Ids stay the contract; variants only join at the END.
- **Many short clips that would bust itch's file count ride in one strip per tongue** with a cues.json of offsets
  (ALTARCATION's line-count digits and row names: 18 files instead of 1,674).
