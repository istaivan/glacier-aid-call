# LOW-RAM SHIP PLAYBOOK — equal quality, smaller peak

**Applies to:** every DPS dual-zip ship, WASM kernel builds, and any future
jam game that packages hundreds of MB on a machine that is also running the
agent, Chrome, and PowerShell.

**Goal:** sneak under a tight free-RAM ceiling **without** lowering the quality
of the bits that ship (same DEFLATE, same `-O3` kernel, same harness gates).

This is not “compress worse so it fits.” That is a different (worse) tactic.
This is **serialize and stream** so peak resident set never holds the whole
payload at once.

---

Related extra: · `POLYASSET_PLAYBOOK` (polyasset — extra file formats in the itch HTML zip)

Related extra: · `POLYGLOT_ITCH_PLAYBOOK` (polyitch — extra languages in the itch HTML zip)

## The one sentence

> **Stream one file at a time through the compressor, free the process between
> phases, and never `read()` a whole asset into a Python bytes object.**

Quality stays the same because DEFLATE level and compiler optimization do not
change. Only the **order and lifetime** of buffers change. Time goes up;
peak RAM goes down.

---

## Why the naive packager OOMs

`package_zips.py` used to do:

```python
with open(path, "rb") as f:
    zf.writestr(info, f.read())   # entire MP3 / track JSON in RAM
```

Then immediately build the FULL zip while the OS still holds the itch zip
page cache. Large music + track JSON × DEFLATE working set × two zips in one
Python process is what collides with “Chrome just ate 8 GB.”

Harnesses that load every `track_*.json` into Node are a second spike — run
them **one subprocess after another**, never in parallel, and never in the
same process as the zip.

---

## The equal-quality tactics (do all of these)

### 1. Stream into the zip (always)

Use `ZipFile.write(abspath, arcname)` (or `shutil.copyfileobj` into a
`ZipExtFile`) so zlib only sees **chunks**. Same `ZIP_DEFLATED`, same default
compress level (6). Output is bit-compatible in spirit with full-buffer
DEFLATE; sizes match within noise.

**Do not** lower compresslevel to “save RAM.” Level 1 is faster and slightly
smaller peak but **not** equal quality. Keep level **6** (Python default).

### 2. One zip at a time, GC between

1. Build itch zip → close file handle → `gc.collect()`
2. Build FULL zip → close → `gc.collect()`
3. Verify (read entry names only; avoid `z.read()` of every file)

Never hold two open `ZipFile` writers.

### 3. Harnesses as separate short-lived Node processes

Already correct if you `subprocess.run` each harness and discard stdout after
the summary line. **Never** `import` harness modules into the packager
process. Between harnesses, optional `gc.collect()` in Python is free.

If Node itself OOMs on track-heavy harnesses:

```text
node --max-old-space-size=1536 tools/harness_land.mjs
```

Cap the old-space heap so the OS can reclaim between runs. Quality of the
*game* is unchanged; only the test runner’s heap ceiling moves.

### 4. WASM: same `-O3`, single translation unit, no parallel LTO

`build_wasm.ps1` already compiles one freestanding file. Keep:

- `-O3` (equal quality)
- single `aid_kernel.c` (no unity-build explosion of parallel frontends)
- no `-flto` unless you have ≥16 GB free (LTO doubles peak)

**Slower equal-quality option if clang still spikes:** `-O2` is *almost*
equal for this kernel; prefer streaming the zip first. Only drop to `-O2`
if measured OOM on the C compile itself.

### 5. Close Chrome / heavy browsers before ship

Not a code change — still the highest leverage free-RAM move. Document in
the ship checklist: agent + packager + browser is the failure mode.

### 6. Skip cold caches from the FULL zip

`SKIP_DIRS` already drops `cache/`, `node_modules`, `__pycache__`. Keep it
that way. Rebuilding geo caches is for the repo, not the itch payload.

### 7. Prefer `write` over `writestr` for every on-disk file

| API | Peak RAM | Quality |
|---|---|---|
| `writestr(zi, open().read())` | O(file size) | DEFLATE-6 |
| `write(path, arcname)` | O(chunk) ~64 KB | DEFLATE-6 |

Always the second.

### 8. Optional: ship itch first, FULL later

If free RAM is still under ~4 GB after streaming:

```text
python tools/package_zips.py --itch-only
# reboot / free RAM
python tools/package_zips.py --full-only --skip-harness
```

Harness already passed once; FULL is just more paths. Document when you
skip so you do not make a habit of untested FULLs.

---

## What is NOT the tactic

| Fake win | Why refuse it |
|---|---|
| compresslevel=1 | Smaller peak, **worse** zip density — not equal quality |
| Dropping music / half the tracks | Product quality drop |
| Skipping harnesses permanently | Ships broken games |
| `Compress-Archive` | Backslash entries 404 on itch Linux CDN |
| Parallel zip of itch + FULL | Doubles peak |

---

## Checklist (every dual zip)

1. [ ] Free RAM ≥ ~6 GB preferred; ≥3 GB workable with this playbook  
2. [ ] Close Chrome / Electron if under 6 GB free  
3. [ ] `python tools/package_zips.py` (streaming packager)  
4. [ ] Confirm VERIFY OK both zips, `backslash=0`  
5. [ ] If OOM mid-zip: re-run; streaming packager should recover; if not, `--itch-only` then `--full-only`  
6. [ ] Do not lower compresslevel  

---

## Implementation home

- `tools/package_zips.py` — streaming `add()`, GC between phases, optional flags  
- This file — `_playbooks/LOW_RAM_SHIP_PLAYBOOK.md`  
- Copy into future jam repos under `_playbooks/` with the dual-zip law  

---

## One-line for agents

> When packaging OOMs: **stream files into the zip, one archive at a time, GC
> between phases — never lower compression or skip the product.**

## Field notes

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

- **2026-08-13 — polyasset (extra file formats, still a browser zip).**
  Sibling of polyitch. Niche / retro / house formats (DOI, DOA, TLD, GLD)
  ride inside the Kind=HTML zip with a PNG/WAV twin. Tool:
  `D:\DPS Polyasset UE5 Tool` (`tools\polyasset.ps1`). Doctrine:
  `POLYASSET_PLAYBOOK.md`. Agents: run `suggest` and *ask* before a
  convert. Do not replace the Music System. Installs on D:\toolchains.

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

