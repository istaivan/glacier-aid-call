# ADDITIVE IDENTITY PLAYBOOK

**Never let a naming distinction become a code path.**

Douglas P. Stoothoff · written during Glacier Aid Call v4.60 · 2026-08-05

Related (process, not identity): when long agent sessions freeze the Windows
host mid-ship, that is **not** an additive-identity bug — see
`AGENTIC_SESSION_HYGIENE_PLAYBOOK.md`.

---

Related extra: · `POLYASSET_PLAYBOOK` (polyasset — extra file formats in the itch HTML zip)

Related extra: · `POLYGLOT_ITCH_PLAYBOOK` (polyitch — extra languages in the itch HTML zip)

## Why this exists

Douglas, after watching a fetch fail on two county roads:

> *"why is there still-around any such distinction as number and no-number
> (prefixed with SR) routes. either you all have them SR or you don't but you
> shouldn't be caught on that you should instead fold their resources into a
> unified system rather than be caught on semantics where it would hold up
> major functions of the app."*

And then, correctly generalising it: *"in fact fix all other parallel semantic
issues like that."*

He is describing a specific, recurring, expensive class of bug — and it is
worth naming, because once you can name it you start seeing it everywhere.

---

## The bug

**A data table demands a field that not every member of the set actually has.**

The route table was a fixed tuple:

```python
ROUTES = { "sr542": (ref_regex, name_regex, bbox) }
```

Every route *must* supply a `ref`. But a county road has no state route number.
So the only way to add South Pass Road was to invent one:

```python
"southpass": (r"NO-SUCH-REF", "South Pass Rd|South Pass Road", bbox)
```

**That sentinel is the bug.** Not a typo, not an oversight — a lie told to a
schema that would not accept the truth. And it did not stay local: the sentinel
flowed downstream into an Overpass relation regex, produced a query the server
rejected outright, and returned **HTTP 400 three times across two endpoints with
no cache file written and no explanation in the log.**

The visible symptom was "the fetch silently does nothing." The actual cause was
a semantic distinction that should never have existed.

---

## Why it is expensive out of proportion to its size

1. **The failure surfaces far from the cause.** A bad value invented in a table
   fails inside a third-party API's parser. Nothing in the traceback mentions
   the table.
2. **Sentinels are invisible to review.** `NO-SUCH-REF` looks deliberate. It
   *was* deliberate. It reads as competence.
3. **It blocks unrelated work.** Two roads could not be fetched, so two stages
   could not be built, so six stages stayed on borrowed geometry — held up by a
   naming convention.
4. **It multiplies.** Once one sentinel exists, the next special case gets
   another, and soon there are branches reading `if kind == ...`.

---

## The fix: make identity additive

**A thing is the UNION of whatever identifiers it happens to have. Declare what
is true; declare nothing else.**

```python
ROUTES = {
    "sr542":     {"ref": "WA 542", "name": "Mount Baker Highway", "bbox": ...},
    "sr547":     {"ref": "WA 547", "rel": 3254748,                "bbox": ...},
    "southpass": {"name": "South Pass Rd|South Pass Road",        "bbox": ...},
}
```

One required key. Everything else optional. The query builder emits **one
clause per identifier present** and no branch anywhere asks what *kind* of
route it is looking at — because there are no kinds.

### The four properties that make it work

1. **No mandatory field that any member could lack.** If some members would
   need a fake value, the field is not mandatory.
2. **Absent and empty mean the same thing.** Normalise once, at the boundary,
   so no consumer has to test both.
3. **Clauses add; they do not switch.** A member with three identifiers uses
   three. Adding a fourth kind of identifier later is one more clause, not a
   new code path.
4. **Fail loudly on genuine emptiness.** A route declaring *no* identifiers is
   a real error and should say so — that is different from declaring only one.

### And keep the old shape working

```python
def route_spec(entry):
    if isinstance(entry, dict):
        spec = dict(entry)
    else:
        spec = {"ref": entry[0], "name": entry[1], "bbox": entry[2]}
        if len(entry) > 3:
            spec["rel"] = entry[3]
    for k in ("ref", "name", "rel"):
        if not spec.get(k):
            spec.pop(k, None)
    return spec
```

**One function understands the shapes so nothing downstream has to.** Legacy
entries keep working; nothing that already worked had to be rewritten to get
the benefit. That matters — a refactor that forces a rewrite of everything does
not get done.

---

## How to spot it before it costs you

Ask these of any table:

- **Does any row contain a value that means "not applicable"?** `NO-SUCH-REF`,
  `-1`, `""`, `0`, `"none"`, `"N/A"`. Each is a schema failure wearing a value.
- **Is there a field every row must fill but only some rows genuinely have?**
- **Does any consumer branch on "what kind is this"** when it could instead ask
  "does this have an X?"
- **Would adding a new member require inventing something untrue?** If yes, the
  schema is too narrow — widen it before adding the member.

---

## The same bug in other costumes

Once named, it is recognisable elsewhere in this project:

- **`mp` vs `frac` for placing things.** Some stages have a real milepost
  scale; borrowed ones do not, so places carry *either* `mp` or `f`. Consumers
  test both. Handled — but the honest form is one resolver that takes whatever
  is declared.
- **`fork` vs `forks`.** A stage could once have exactly one fork. Adding a
  second meant a new key, and every consumer now handles both. The additive
  answer was a list from the start.
- **`left`/`right` on a fork.** A junction's *side* was stored as though it
  were a property of the road, but it depends on travel direction — the same
  junction is on your left going out and your right coming back. Fixed by
  declaring the compass direction the turn goes and computing the side.
- **`mpSpan`.** Exists only to stretch a borrowed track's milepost onto a real
  extent. It is honest and documented, but it is a field that exists *because*
  of a stand-in, and it should disappear as the borrows do.

---

## The rule, in one line

> **If adding a legitimate member to your set requires inventing a value that
> is not true, stop and widen the schema. The sentinel will cost you more than
> the refactor.**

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


- **2026-09-17 (Glacier Aid Call v7.78) — declare the offset; never widen the
  guard.** Two Sunset ramps had carried hard-coded 16 m / 23 m seam exceptions
  because the shipped I-5 tracks follow one carriageway. Generalised as a
  per-end DECLARED `carriagewayAdaptation` (kind `dividedCarriageway`, <= 25 m,
  honoured only where the terminal way is one-way pavement and the measured
  delta matches the declaration within 5 cm), and a `structureApproach` no-dig
  slope limiter whose lift is reported per row. The 2 m seam guard, 9 % grade
  guard and 25 m freeway radius guard are unchanged. A signal with two turns is
  modelled as identical-pavement twin rows (same chain, different `joinDir`),
  not as a second ramp through a side street.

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

