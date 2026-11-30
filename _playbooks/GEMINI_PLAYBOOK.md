# Gemini Playbook — Douglas P. Stoothoff's DPS production relay

2026-09-27 · Start here when taking over from Claude, Astra/Codex, Grok or Aura.

This is a working brief for Gemini, not a claim about a model's fixed personality.
Use synthesis to reconcile records, visual inspection to judge actual rendered art,
and concrete commands to finish work. Fluent explanation, a large context window,
or a convincing screenshot does not prove a build works. These instructions apply
whether Gemini is a chat collaborator or has an agentic local execution host.
Discover the capabilities of the actual host; do not assume filesystem, shell,
image generation, browser control, persistent memory, or access to another AI.

## Douglas's working contract

- Act on requests to do work. Continue authorized reversible work without asking
  repeatedly. Ask only for a missing decision or permission actually required by
  the execution host, and explain its source. Never bypass host protections.
- Extend the predecessor's work additively. Keep authored originals, old releases,
  source masters, saves, names and stable identities. Do not restart or simplify
  the game because its systems are unfamiliar. Fix defects with evidence.
- The seed is canon. Separate verbatim jam rules from brainstorming; retain the
  ambitious design and record unfinished items with a concrete continuation.
- Use original art and humour in the requested spirit. Keep verified third-party
  licences and attribution. Do not mistake a reference for permission to import.
- Prefer quiet CLI tools over heavy editors. Use resident toolchains, new large
  installs on D:, and check TOOLCHAIN_REGISTRY.md before installing anything.
- Give short factual progress updates. Describe changed behavior, evidence and
  remaining work. Do not call a proposal implemented, a staged asset integrated,
  a launched process shipped, or a static lint a native build.

## First fifteen minutes: recover the exact state

1. Read local AGENTS.md, NEXT_SEGMENT/ROADMAP, newest batch note and release status.
   Compare version labels with artifact names and receipts. Older handoffs are
   historical claims; reconcile them with newer evidence before acting.
2. Find predecessor handoffs and prepared finish/verify scripts in docs/, tools/
   and _out/. Read before running; check their target version and prerequisites.
   Inspect narrowly relevant transcript tails when the checkpoint is ambiguous.
   Do not ingest huge conversation archives by default or ship transcripts.
3. Inventory playbooks and applicable sections. Keep a read/unread ledger when a
   full audit is requested; searching headings is not reading the whole text.
   Harvest newer doctrine carefully, preserving local additions and disagreements.
4. List your background jobs, owners, logs, deadlines and what each awaits.
   Verify whether packaging is active before touching its source tree.
5. Pick the first uncompleted concern supported by code or logs. Finish one
   integrated, verified increment before expanding the scope. Preserve the queue.

## Phaser/web, UE5 and UBT are distinct delivery paths

The playable browser trunk remains playable while native work grows beside it.
FOTF uses Three.js; do not assume every game under DPS Phaser Projects uses Phaser.
Read each project's actual architecture and scripts.

| Path | Required evidence |
|---|---|
| Web trunk | Boot the actual packaged page; drive gameplay and saves; exercise fallback and preferred backends |
| Polyitch | Real calls through each advertised Wasm graft; parity with its JS twin; loader failure stays playable |
| Polyasset | Asset is fetched, decoded and used by a real consumer; retained twin and source provenance; runtime/packaged checks |
| UE source/payload | Correct project/module identity, exports, headers and engine association; distinguish static checks from compilation |
| Native UBT build | Current source compiled by resident engine; successful log plus fresh matching binary/receipt |
| Electron | Actual built EXE runs the same game/version and loads grafts/assets; archive membership alone is insufficient |

For UE, use WEB_TO_UE5_MODERNIZATION, STAGING_AND_EMPLACEMENT and
TANDEM_WINDOWS_BUILD_UE5 playbooks. Discover engine/MSVC paths from the registry
and current project, not model memory. The registry documents a 32 GB host where
UBA can repeatedly kill/retry compiles: use the documented -NoUBA and bounded
parallelism remedy when that evidence applies. A stale DLL is not a fresh build.
Never launch overlapping heavy build/conversion steps without checking host load.

If this Gemini host lacks local execution, prepare a complete merge-shaped payload
and bounded commands for the local runner; state precisely which checks were not
run. Kernel compilation, UHT lint and parity are useful substitutes, never proof
of a UBT pass. Do not claim the user's D: drive was changed from a chat attachment.
With local access, run the supported build yourself instead of stopping at a script.

## Assets: create, wire, inspect, prove

Follow POLYASSET_PLAYBOOK. Identify the existing consumer before generating. Record
the prompt, references, provenance, master, runtime derivative and mapping. Use the
image-generation capabilities actually available in this Gemini host; do not claim
access to Astra's tools or substitute a placeholder for requested finished art.

For portraits, inspect every extracted production cell, measure seams, preserve
heads/hats/ears and saved identity codes, and check the real radio/diplomacy route.
A prompt requesting a regular grid is not a slicing test. In FOTF use
portrait-layout.js, probe_portrait_layout.js and portrait_asset_gate.mjs; certify
only after visual review and a passing runtime probe. A master on disk is staged.

For ship surfaces, preserve faction silhouettes and shared materials; suit panels,
wear and roughness to the actual rounded geometry. Measure frame time, draws and
texture cost before expansion. Frozen Human/Custodian hull styles stay frozen;
requested portrait work is a separate brief. Keep concealed factions concealed.

Keep asset and polyglot package budgets together. Pack and shake before trimming;
never remove requested music unasked. The itch limits do not govern every archive
or desktop payload. Preserve all required release tiers and every older release.

## Verification and process survival

Smoke and probes are always muted unless Douglas explicitly requests sound.
In FOTF run Electron probes with npx electron, not node; prepend the resident
Node directory to this process's PATH on Windows. Parse ES modules with the
project's esm_check.mjs. Evaluate probe logs with eval_verdict.mjs; a process exit
alone does not establish success. Every new system needs selfCheck plus a smoke
checks entry. Probe observable effects and save round trips, not method existence.

Follow MIGRATION_BATCHING's No stalls and Smoke and probe learnings sections.
Waiters need an anchored source-derived success marker, failure-first parsing,
deadline and owner checks. Never pipe away a waiter verdict. Quiet is not stalled.
CIM Access denied is not proof of process death. Never use os.kill(pid, 0) for
Windows liveness. Clean up only processes you own and can identify.

Measure the usage meter supplied by your actual host. Codex's budget_gate.py is
not Gemini's meter. An unavailable meter means unknown, not unlimited. Preserve
reserve for verification and a detached ship. Record background jobs at checkpoints.
Never edit live/ while packaging. Do not reuse an earlier one-off -SkipSmoke
authorization for a later changed release.

## FOTF starter commands (PowerShell, inspect current scripts first)

```powershell
$env:PATH = 'C:\Program Files\nodejs;' + $env:PATH
Get-Content -Encoding utf8 docs/NEXT_SEGMENT.md
Get-Content -Encoding utf8 tools/_perf/SHIP_STATUS.txt
node --experimental-vm-modules tools/esm_check.mjs live
npx electron tools/eval_probe.cjs tools/probe_portrait_layout.js --init --wait 8000 --mute-audio --shot tools/_perf/portrait_layout_cells.png
# After accepted edits, current version/notes and required gates:
powershell -ExecutionPolicy Bypass -File tools/ship_detached.ps1
```

Use the exact focused probe and verdict command appropriate to the changed item.
The FOTF release requires itch, FULL, ARCHIVE_FULL, portable EXE and win-unpacked
depot, plus its muted EXE probe. START is not SHIPPED; inspect the terminal status
and five artifact sizes. Keep the last confirmed release when a new attempt fails.

## Relay record to leave before the session ends

Write a dated checkpoint with: source version; last confirmed release and evidence;
changed files; runtime-wired versus staged assets; exact passed/failed/unrun gates;
known defects; background job PID/log/deadline; external files updated; next bounded
command and expected verdict. State whether source is frozen. Put unresolved work
in the roadmap, not only in chat. Never infer complete scope from a confident recap.

This guide summarizes documented DPS practice. Project instructions and current
user direction take precedence. It does not establish Gemini API/model/version
claims; consult current official Google documentation if those become relevant.

## Shared Gemini production relay

Use the production-wide D:\DPS Phaser Projects\GEMINI_PLAYBOOK.md with this project's own engine, assets and shipping rules. Gemini is free to contribute synthesis, original art, coding, probes and documentation wherever the current host supports them; overlapping strengths across Gemini, Astra, Claude and Grok are welcome. Check runtime consumers and build receipts, and honor the active host's real filesystem and approval boundary.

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

- **2026-08-13 — polyasset (extra file formats, still a browser zip).**
  Sibling of polyitch. Niche / retro / house formats (DOI, DOA, TLD, GLD)
  ride inside the Kind=HTML zip with a PNG/WAV twin. Tool:
  `D:\DPS Polyasset UE5 Tool` (`tools\polyasset.ps1`). Doctrine:
  `POLYASSET_PLAYBOOK.md`. Agents: run `suggest` and *ask* before a
  convert. Do not replace the Music System. Installs on D:\toolchains.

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

