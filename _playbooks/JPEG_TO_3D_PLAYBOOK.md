# JPEG → 3D PLAYBOOK

**Getting real geometry out of reference photographs, repeatably.**

Douglas P. Stoothoff · written during Glacier Aid Call v1.87 · 2026-08-01

---

Related extra: · `POLYASSET_PLAYBOOK` (polyasset — extra file formats in the itch HTML zip)

Related extra: · `POLYGLOT_ITCH_PLAYBOOK` (polyitch — extra languages in the itch HTML zip)

## Why this exists

Douglas asked me to "find a way to get around Claude's lack of visual cortex"
when handing over a folder of reference JPEGs.

**That premise is wrong, and correcting it is the first and most valuable
lesson in this playbook: I can read images directly.** No OCR pass, no
describe-it-to-me relay, no Grok intermediary. Hand me the JPEG and I look at
it. Everything below assumes that.

The second lesson is the expensive one. Before I looked at
`GROK12-01 numeral-4-pole-older-pole.jpg`, `poles.js` had spent three released
versions carrying a "backward 4" pole that **was not a 4**. I had built it from
a verbal description, and I had built it wrong in three separate ways at once.
One glance at the photograph found all three.

So: **look at the picture before modelling the thing, not after.**

---

## The method that worked

### 1. Get the silhouette from the photo, not from the prose

`GROK12 POWER POLE DESIGNS.txt` is a good research document — 55 kV Electron
line, braced crossarms, pin insulators, multi-skirt porcelain, ~6 ft phase
spacing, HPA/HPD armless rebuilds for raptor mitigation. All true, all useful.

None of it told me the diagonal runs to the **end of the crossarm**.

Prose describes *what a thing is*. A photograph describes *where its parts
are*. You need both, and when they disagree the photograph wins.

### 2. Name the silhouette as a letter or numeral, then check the strokes close

Douglas's own vocabulary — the "4" pole, the "]-" pole, the "E pointed into the
sky" — is not folksy shorthand. It is a precise topological description, and it
is testable.

A numeral 4 is three strokes that **enclose a triangle**. My version had:

```
    old (wrong)                 photographed (right)
                                        ins
       ins ins ins                       |
    ────┬─────────              ────────┬┴───────  ins
        │╲                          ╲   │
        │ ╲  ← stub, encloses        ╲  │  ← diagonal reaches the
        │     nothing                 ╲ │     arm's END: triangle closes
        │                              ╲│
```

If you can name the glyph, you can **assert** the glyph. That is what
`tools/harness_poles.mjs` now does: it finds the longest raked member and the
widest crossarm and checks the brace foot lands at the arm's outboard end and
the brace top rises above the arm. A stub fails. That test could not have been
written from the prose description.

### 3. Read the counts and the positions off the pixels

From the one photograph, in order of how much they changed the model:

| observed | what I had | what it became |
|---|---|---|
| diagonal meets the arm's **end**, rising above it | stub under the arm | triangle closes — it reads as a 4 |
| **two** phases on the arm, **third at the pole top** | three evenly spaced on one arm | flat-triangular spacing, which is also the documented 1903 Electron practice |
| a **second, lower crossarm** with 4 small units + a box | absent | distribution underbuild |
| insulators are **dark oxblood**, 3 flared skirts, glossy | pale flat porcelain / aqua glass | `skirtStack()` + Phong glaze |
| shaft is **silver-grey** with hard vertical grain and dark checks | flat chocolate brown | procedural woodgrain `CanvasTexture` |

Note the last two. I had the *colour family* wrong, not just the geometry — a
creosote pole is drawn brown by convention and this one is weathered grey. That
is a "vibe" error that no amount of reasoning from a text description corrects.

### 4. Turn what you see into parameters, not into a mesh

Do **not** try to reconstruct vertices from the photo. Reconstruct the
*parameters* of a builder function you already have:

- arm width, brace rise, phase count, phase positions
- skirt count, skirt flare ratio, stack height
- base colour, grain frequency, check count

`skirtStack(colour, key, skirts, scale)` came straight off the photograph and
now serves **every** insulator family in the game. One photograph upgraded ten
pole designs, because the observation was captured as a parameterised part
rather than as one baked model.

### 5. Generate texture procedurally from the photo's *statistics*

Do not crop and ship the JPEG as a texture — it carries the source's lighting,
perspective and copyright. Read off its statistics instead and regenerate:

```
ground colour        #8a8172   silver-grey with a warm cast
grain lines          ~150, half darker / half lighter, ±1.9 px wander
weather checks       ~5, full length, much darker, wider wander
circumferential      sun-bleached one side, damp the other → linear gradient
```

That is `woodTexture()` in `live/js/poles.js`. It is deterministic (seeded
LCG), it is ours, and it tiles.

### 6. Write the assertion while the photograph is still in front of you

The moment you have looked at the image is the moment you know what to assert.
Come back in two days and you will only remember the conclusion, not the
evidence. `harness_poles.mjs` was written in the same sitting as the fix and it
immediately caught **four further defects I had just introduced**:

- design 1's neutral bracket counted as a fourth "phase"
- design 2's buck-arm tap counted as phases four through six
- the short distribution pole landed its *arm*, not its *conductor tie*, on the
  tall poles' line — 24 cm out
- two of my own assertions were arithmetic nonsense

Four of those six findings were in code written minutes earlier. **A harness
written after the fact would have enshrined the bugs as expected behaviour.**

---

## The workflow, condensed

```
1. drop JPEGs in the project directory
2. ask Claude to LOOK at them (it can; do not build a workaround)
3. for each: name the silhouette as a glyph, list observed part counts
   and positions, note colour families
4. express observations as PARAMETERS of an existing builder
5. regenerate textures from statistics, never crop the source
6. write the harness assertions in the same sitting
7. run; expect the harness to find things — it will
```

---

## Feeding a folder of images: the naming convention that works

`GROK<set>-<index>.jpg` plus a same-named `.txt` that captions each index is a
genuinely good format and Douglas should keep using it. It gives:

- **grouping** — one set per subject area, so a set can be processed in one pass
- **a caption channel** — the `.txt` says what the image is *of* and what is
  generalised vs. specific, which is exactly the metadata a photo cannot carry
- **stable references** — "GROK12-01 is my super important 4-style older pole"
  is an unambiguous instruction months later

**Recommended addition**: put the intended milepost or place in the caption
line. Half the cost of this pass was working out *where each photograph
belongs* on the route. `GROK11-01 | George Massey Tunnel north portal | BC-99
| post-border` is instantly placeable; `GROK11-01` alone is not.

---

## What is NOT yet automated

Honesty about the boundary, because Douglas asked for a Cortex upgrade and this
pass delivered the **method**, not the **tool**:

- The observation step above is me looking at the image. It is not yet code.
- `DPS Cortex` still scrapes 2D sprites. The 3D vertex-building upgrade is
  specified in `ROADMAP.md` under *Cortex 3D* and is not built.
- The remaining ~38 GROK images have not been individually placed. Only
  `GROK12-01` has been fully mined, and it upgraded ten pole designs.

The method scales by repetition, not by magic. Each image is worth one pass.

---

## Cross-references

- `NATIVE_WASM_3D_PLAYBOOK.md` — how the same geometry reaches the compiled
  renderer
- `ELECTRON_DESKTOP_PLAYBOOK.md` — shipping it as a desktop title
- `tools/harness_poles.mjs` — the THREE stub, reusable for any other
  geometry-from-photo work; it is ~130 lines and composes transforms honestly

---

## Field note — 2026-08-04: the scale bug that reference photos cannot catch

**Glacier Aid Call v2.75.** Douglas: *"there are super huge simplified trees as
the only trees."*

Worth adding here because it is the exact failure this playbook's method is
supposed to prevent, and the method did not catch it — because the fault was
downstream of the modelling, in the PLACEMENT.

The tree geometry was authored at **unit height** with a crown radius written
as a small decimal:

```js
{ id: 'douglas_fir', h: [22, 38], r: 0.30, ... }   // r reads like 30 cm
```

`r` is not thirty centimetres. It is thirty per cent **of the tree's own
height**, because the cone it scales is unit-height. Placement then did:

```js
d.scale.set(h * (0.85 + r1 * 0.3), h, h * (0.85 + r2 * 0.3));
```

— the same height figure on all three axes. A 30 m Douglas fir was drawn 30 m
tall and, after the tier multiplier, **very nearly 25 m wide**. A real one
carries a crown about 6 m across. Every tree in the game was four times too
fat, which at road speed reads as a handful of green blobs rather than a
forest.

### The rules that come out of it

1. **A dimension in a table is in METRES or it is in nothing.** Never store a
   size as a fraction of another size on the same object. `crown: [2.6, 4.6]`
   with a comment saying "radius, metres" cannot be misread; `r: 0.30` can, and
   was, for months.

2. **Normalise authored geometry to unit height AND unit radius.** Then the
   instance transform is literally `scale(radiusM, heightM, radiusM)` and there
   is no way for a caller to get the proportions wrong. One helper,
   `normalise()`, applied to every model at build time.

3. **Sample the two dimensions INDEPENDENTLY.** A tree that happens to be tall
   for its species is not therefore fat. Correlate them a little if you like —
   ours does, at 0.85–1.15 — but never derive one from the other.

4. **Assert the RATIO in the harness, per form.** Crown diameter over height is
   a real, checkable property of a real tree, and the limit differs by kind:
   a conifer is under 0.6, an open-grown orchard apple genuinely exceeds 1.0,
   and a wind-flattened krummholz mat is wider than it is tall by definition.
   One threshold for all of them either lets the firs through or condemns the
   apple. **Ours caught eleven bad rows in our own new table on its first run,
   including two the author had just written.**

5. **The same bug wears other costumes.** The shrub layer had it too: foliage
   drawn as a cube of side `h * 0.55`, so a 1.7 m salmonberry was a metre-wide
   green box. And it is why the plants looked oversized in the first place —
   there was no grass at ground scale to measure them against. **Scale errors
   are usually reported as "that looks huge" and are usually really "there is
   nothing next to it."** Build the ground layer before you retune the props.

- **2026-08-13 — polyasset (extra file formats, still a browser zip).**
  Sibling of polyitch. Niche / retro / house formats (DOI, DOA, TLD, GLD)
  ride inside the Kind=HTML zip with a PNG/WAV twin. Tool:
  `D:\DPS Polyasset UE5 Tool` (`tools\polyasset.ps1`). Doctrine:
  `POLYASSET_PLAYBOOK.md`. Agents: run `suggest` and *ask* before a
  convert. Do not replace the Music System. Installs on D:\toolchains.

- **2026-08-13 — every game is a recursion; console over GUI.** Two
  standing rules Douglas states for **both** house tools (`polyitch`,
  `polyasset`):
  **(1)** They are **agentically, recursively improved on every game they
  are used with** — the first time and all subsequent times, not only
  when something breaks. A real game finds what a fixture cannot. Expect
  a tool change per go-polyglot / go-polyasset; a sitting that shipped a
  game and left the tool folder untouched is the suspicious one.
  **(2) Console over GUI, always.** "Do not open Mixcraft / Photoshop /
  Unity / the UE editor" generalises: if a job has a command-line
  version, run that. Heavy desktop UIs eat RAM, are slow to drive, and
  push pixels instead of information. The CLI is sleek, quiet,
  low-bandwidth, and it leaves a log. Host-health rule — see this
  playbook's own RAM guidance.
  Full text: `POLYASSET_PLAYBOOK` / `POLYGLOT_ITCH_PLAYBOOK`
  §The playbook and the tool grow together · §Console over GUI.

- **2026-08-13 — two tools, one file budget.** polyitch and polyasset
  graft into the **same** runnable itch build, which has two hard-ish
  ceilings: **~1000 files** (warn at 800) and **500 MB** (warn at 400).
  polyasset is the expensive one — a naive convert writes four files per
  still, so a 200-still game is +800 files by itself. Both tools now keep
  a shared, additive ledger at `.polybudget.json` beside `index.html` and
  report the **combined** headroom, nagging early on either ceiling.
  Room is bought with `polyasset convert --pack` (all house files ride
  inside one `bundle.pax`, read back via the browser's native
  `DecompressionStream` — N files become 1), `--best` (only the format
  that wins), `--why better`, and automatic twin reuse. The PNG/WAV twin
  is never packed away or skipped. **`_ARCHIVE_FULL.zip` is not
  Kind=HTML and may blossom — it cannot hurt the `-itch.zip` or the
  `_FULL.zip`, because it is built from a different file set** — but say
  that only after verifying the overflow really sits outside the web
  root; both tools check before offering the reassurance.
  Full doctrine: `POLYASSET_PLAYBOOK` / `POLYGLOT_ITCH_PLAYBOOK`
  §Two tools, one file budget.

- **2026-08-13 — prior versions of the tools, and dating one.** The
  counterweight to "improve the tool on every game": both `polyitch` and
  `polyasset` now keep `prior versions\` exactly the way the games do
  (`tools\snapshot.py` in each). Snapshot **after** the tests pass —
  the shelf holds verified-good states — never overwrite, never delete
  one to tidy up. Without this, enough eager self-improvement in a row
  gives you *"these tools used to work great, now there's a runaway
  worsening"* with nothing to diff against.
  **Paleontology:** `POLYASSET_PLAYBOOK` `ROADMAP.md` §1 and
  `polyitch/CHANGELOG.md` are stratigraphic columns, newest layer on top.
  Every entry must say what changed **and what was wrong before it** —
  that second half is the fossil that lets a future agent *date* a tool
  it did not build, from the behaviour it observes, and pick the right
  snapshot. A layer that says only "added X" has no fossils in it. The
  same habit is worth keeping in a game's ROADMAP.
  See §Prior versions (and how to date a tool you find) in both
  playbooks.

- **2026-08-13 — the polyasset brag-board, under the line count.** House
  convention for **every** DPS game, current and upcoming. If a game has
  had a go-polyasset, its **main `ROADMAP.md`** carries a second generated
  block **directly beneath the line-count totals** — right after
  `<!-- LINECOUNT:END -->`, between `<!-- POLYASSET:START -->` and
  `<!-- POLYASSET:END -->`. It lists the **unusual formats** actually in
  the zip, one row per extension with a leading dot (`.doa`, `.tld`,
  `.ndc`, `.dxf`, `.mdl`, …), file counts, bytes, and a sentence on **why
  each was worth making**; then what polyasset **derived rather than
  converted** (ornaments with the track and notes they quote, accents with
  coverage, 9-patches with the shrink factor), each with its honest ratio;
  then **what was dropped as brag**. Keep that last part — a board that
  only lists wins is an advertisement, one that shows what was thrown away
  is a record.
  Generated by `polyasset inventory --path <game> --write`, regenerated
  every version, **never hand-edited and never moved**, exactly like the
  line-count block above it. **Code first, then the formats** — that
  ordering is deliberate. A game that never ran polyasset gets no block at
  all rather than an empty one.
  Full doctrine: `POLYASSET_PLAYBOOK` §The brag-board ·
  `POLYGLOT_ITCH_PLAYBOOK` §Line count (every DPS game).

- **2026-08-13 — the compression menu, and making the advice outlive the
  chat.** When a build nears itch's ~1000-file / 500 MB Kind=HTML ceilings,
  room is bought **in this order**: `convert --pack` (every house file inside
  **one** `bundle.pax`, read back with the browser's native
  `DecompressionStream` — **N files become 1**, by far the biggest saving) ·
  `convert --best` (only the format that wins, ~3→1) · `--why better` (drop
  pure brag) · twin reuse (an already-shipping `.png` IS the twin — free) ·
  `--nineslice` (a UI frame at ~1% of its size) · `cycle` / `--mood`
  (animation with no new frames; a new creature from a remap) ·
  `polyasset_archive\` (outside the web root, ships in the uncapped
  `_ARCHIVE_FULL.zip`).
  **And the advice gets written down, not said.** A recommendation that lives
  only in a chat log is already lost, so `polyasset budget --path <game>
  --write` splices the ceilings and that menu into the game's **main
  `ROADMAP.md`**, between `<!-- POLYBUDGET:START/END -->`, directly under the
  brag-board — regenerated, never hand-edited. **Standing rule: any pass that
  pushes a game past 800 files or 400 MB ends with `budget --write`**, so the
  next person to open the ROADMAP gets the reminder whether or not anyone
  remembered to give it.
  Full doctrine: `POLYASSET_PLAYBOOK` §Buying room (the compression menu).

- **2026-08-15 — need vs brag.** A need run is not a brag run. Brag
  picks costumes off the shelf. Need may **invent** a file format —
  tokenization or another compression trick — drawn from stale or
  current internet (a data-scientist post or preprint examining
  something just found) or from a rare niche advantage of a strange
  existing format. Need is the sitting; better is the file verdict
  after. `--why need` is the next tool sitting (v1.16); until it
  ships, the agent researches by hand, writes spec + Python + JS +
  twin, and names the motive. Do not invent a format to have invented
  one. Full doctrine: `POLYASSET_PLAYBOOK` §Need vs brag.

## Budget-aware shipping and boot labels (pointer) — 2026-09-26
See MIGRATION_BATCHING_PLAYBOOK §Budget-aware shipping (Codex/Astra reads its own usage meter via `tools/budget_gate.py`; ships through `tools/ship_detached.ps1`) and §Boot labels, the dump, and failing fast (`fotf-trace.js` § lines, `tools/_perf/boot_dump.txt`, `esm_check.mjs`; `node --check` misses ES-module errors).

## Closer to real (pointer) — 2026-09-26
See POLYASSET_PLAYBOOK §Closer to real: stills AND sounds (polyasset v1.24): `photo`/`record` for license-clean real photographs and recordings with provenance, `pbr` maps, a path-traced bake + `finish`, `master`/`radio`, `ir`/`raytrace` impulse responses (ray-traced through your own geometry), and `calls` for real animal-call voices. Offer them unprompted when the triggers there fit.

## Itch tree-shaking before media trimming (pointer) — 2026-09-26
When an itch zip nears its ceiling, run `polyasset shake` first (POLYASSET_PLAYBOOK §Asset tree-shaking): it ships only the assets the game's code can load, sets the rest aside for FULL, ARCHIVE_FULL and the EXE (nothing is deleted; the itch zip carries `itch-shake.json`), and is proven by booting the extracted itch build. FOTF v26.51: 489.8 MB to 398.6 MB with every music track kept. Never drop music unasked.

## Hull livery and running lights (pointer) — 2026-09-26
Any space game with ships: lights ON the body, all hull lettering (name, prefix, registry) ON the hull and conforming (flat / arc / band, mixed by class in the spirit of classic starship livery; never bridging gaps; omit rather than float). See MIGRATION_BATCHING_PLAYBOOK §Hull livery and running lights; FOTF reference `live/hull-conform.js`, gate `tools/probe_hull_conform.js`.


<!-- DPS:GEMINI-RELAY:2026-09-27 -->
## Gemini production relay — 2026-09-27

Gemini: read [GEMINI_PLAYBOOK.md](GEMINI_PLAYBOOK.md) before continuing this workflow.
Recover the latest evidenced checkpoint, preserve local additions, and finish a verified increment with an executable handoff.
Discover this host's actual tools and permissions; a chat payload is not a local execution receipt.
Follow this playbook's specific gates and current project instructions; the relay adds no waiver.

- **2026-11-07 — vork is on D: (headless 3D/VFX, called through polyasset).** The official, unmodified
  vork renderer (Nullframe, Inc.; source-available, free during its research preview, commercial use and
  agents allowed) lives at `D:\toolchains\vork` (on PATH; retired versions in
  `D:\toolchains\vork-prior`). Call it **through polyasset**, never bare:
  `polyasset vork render | turntable | scenes | guard | status`. Every call checks GitHub for a newer vork
  and upgrades it cleanly (hash-checked, licence-gated, smoke-tested, the old tree kept), and the learnings
  from that install come back into polyasset and the playbooks. Every render is **forecast first** (time
  and RAM; a slow or "ambitiously slow even for vork" job stops for `--go`, which only the user gives) and
  runs under **gentle with the easy button** (every before -> after RAM line is repeated in chat). Use it
  for our own stills, pre-rendered sprite turntables and clips: previs, look, then final. Never ship vork
  inside a game, never run it as a render service; what we render is ours, assets keep their own terms.
  Full doctrine: `POLYASSET_PLAYBOOK` §vork · `TOOLCHAIN_REGISTRY` (vork row).

