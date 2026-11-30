# Agentic Session Hygiene Playbook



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

## THE REALITY CHECK (see POLYASSET_PLAYBOOK §The reality check)

Any project with more than one setting — several eras, several planes, a hub and
theatres — must declare where and when each prop, backdrop and character belongs,
**with a sentence saying why**, and must enforce it in two lanes: one over the
rule table, one over the live built artefact.

This is specifically an LLM-assisted failure mode: a model adding a new prop is
working on the thing in front of it and has no way to notice that a file three
directories away now contradicts it. Anjin Bay shipped eighty versions with its
1946 opening standing in 1600 Japan. Keep the broken scene as a fixture forever.

`polyasset realitycheck --path <game>` scaffolds it.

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

## Windows sandbox launcher field note

When a sibling DPS tool reports `ENOENT` for `C:\Program Files\Git\bin\bash.exe`, treat it as a missing execution-host path, not a user permission failure. Preserve the project working directory and use the tool's supported package/module or compiled-binary entry point. For Polyasset, set `PYTHONUTF8=1`, set `PYTHONPATH` to `D:\DPS Polyasset UE5 Tool`, and invoke `python -X utf8 -m polyasset`; do not execute `polyasset\__main__.py` directly because its relative imports require package context. For Polyitch, inspect the existing Rust release/debug target and use its documented PowerShell launcher. Record whether a command reached the tool before classifying the result as a tool defect.
 — head off freezes *before* they happen

---

## ⛔ THE QUIET-HARNESS RULE — a browser harness never reaches the speakers

**Field incident, Anjin Bay, 2026-08-26 to 2026-08-29.** Three days of
`npm run smoke` runs left **386 orphaned Chrome processes** alive on the
developer's machine. Every one of them held a live `AudioContext` from the
game's opening, and they went on playing the game's sound effects — Nakamura's
instrument tone, the VN cursor blips, the shrine bell — out of the speakers, for
days, with no window on screen to show where the noise was coming from. The
owner asked three separate times, across two agents, for it to stop.

**The rule has two halves, and both are mandatory.**

### 1. Audio is verified, never heard

A harness is welcome to prove that audio *decodes* — that is a real assertion
and this project has caught real bugs with it (`polyasset.sound()` returns an
envelope, not an `AudioBuffer`; a fail-soft `catch` hid the misuse until a
browser test asserted the decode). Prove it in the process. **Never on the
user's output device.** Launch every headless browser with both:

```
--mute-audio            # silences the device
--disable-audio-output  # stops Chrome opening the output device at all
```

Neither flag touches `decodeAudioData`, `AudioContext`, or
`OfflineAudioContext`, so every decode assertion still holds. There is no
trade-off here to think about — take both flags, every time.

### 2. Kill the TREE, on every exit path

This is the half that actually caused the incident, and it is a Windows trap
that reads as correct code:

```js
chrome = spawn(chromePath, [...]);      // ...
try { chrome.kill(); } catch {}         // ← WRONG. Kills the launcher only.
```

Chrome's renderers, GPU process, utility processes and crashpad handler are
**separate processes in their own tree**. `child.kill()` signals the one process
Node spawned. The renderers — the ones holding the AudioContext — survive it,
detached and invisible. Every run adds another eight.

```js
function killTree(child) {
  if (!child?.pid) return;
  try {
    if (process.platform === 'win32') spawnSync('taskkill', ['/F', '/T', '/PID', String(child.pid)], { stdio: 'ignore' });
    else process.kill(-child.pid, 'SIGKILL');   // needs detached:true at spawn
  } catch {}
  try { child.kill('SIGKILL'); } catch {}
}
```

Call it from `finally`, **and** from `SIGINT` / `SIGTERM` / `SIGHUP`, **and**
from `uncaughtException`. An interrupted run is the most likely run to orphan,
because it is the one that skipped the cleanup.

**The PID tree is not enough on Windows, and this is the part that bites.**
`chrome.exe` is a *launcher*: it re-execs the real browser process and then
exits. By teardown time the PID Node spawned frequently has no children left to
walk down from, so even a correct `taskkill /F /T /PID` finds nothing while the
actual browser — renderers, GPU process, crashpad handler — runs on as an orphan
with no parent. Measured on this project: killing the tree alone still left one
nine-process browser behind after every run. **Kill by SIGNATURE as well**, using
the unique `--user-data-dir` stamp the harness set, and call that sweep from
teardown as well as from startup. Verified result afterwards: zero processes and
zero temp profile directories between runs.

### 3. Sweep at startup, not only at shutdown

Shutdown cleanup cannot fix a run that was killed with `-9`. So every harness
sweeps its own leavings **before** it starts, keyed on a signature only it uses
(this project stamps `--user-data-dir=…/anjin-smoke-*`, which is unique enough
to kill on without ever touching the user's real browser):

```js
function sweepOrphans() { /* kill by command-line signature; rm the temp profiles */ }
```

### 4. The general form of the rule

**A test harness may use the machine. It may not be perceptible on the machine.**
No sound, no windows that steal focus, no processes outliving the run, no temp
directories left in `%TEMP%`. If a developer can tell a harness ran by any
sense other than reading its output, the harness is misbuilt. Check for orphans
after adding any harness that spawns a browser, a player, or an engine:

```powershell
Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" |
  Where-Object { $_.CommandLine -like '*<your-harness-signature>*' } | Measure-Object
```

The answer between runs must be zero.

## ⛔ THE KEEP-FOREVER RULE — never delete a shipped build

**Every version ever packaged stays on disk, side by side, forever.**

Do not delete, overwrite, prune, "tidy up", "clean up", or otherwise remove a
prior version's artifacts. This covers:

- `*-itch.zip` and `*_FULL.zip` for every version ever built
- frozen reference trees (`Reference/WebSource/`, the original export folder)
- per-version `BATCH_NOTE_v*.md`
- `_playbooks/` copies carried inside a project

**Packaging is ADDITIVE.** A new version writes a NEW filename beside the old
ones. A packaging script should *refuse to overwrite* an existing zip without an
explicit `--force`, and should print the builds already on disk every run so the
history stays visible.

**Never do this:**

```bash
rm -f mygame-v*.zip && python tools/package_zips.py    # ← NO
```

`rm` from git-bash on Windows **hard-deletes and bypasses the Recycle Bin**.
There is no undo.

**Why this rule exists (2026-08-11, Riders of the Nine Planes):** an agent ran
`rm -f rider-of-the-nine-planes-v0_*.zip` before each repackage as routine
hygiene. It destroyed the shipped v0.75, v0.80 and v0.84 builds. They were
unrecoverable — not in the Recycle Bin, and not rebuildable because the source
tree had already advanced three versions past them. Douglas: *"never ever do
that again."*

If disk space is genuinely a problem, **that is a conversation, not a cleanup.**
New tool / compiler / SDK installs go on **D:** (`D:\toolchains`). C: was
reclaimed on purpose — do not spend that space because a default installer
points at `C:\Program Files`. **Keep C: above 150 GB free.** Probe
(`Get-PSDrive C` or `polyasset doctor`) before any install. **Obviously
do not drop a brand-new ~50 GB tree on C:**. That upsets the balance we
just achieved, and it upsets the user.

This is the packaging half of the project-wide **additive philosophy**: the same
reason agents do not delete modules, data tables, mechanics or assets applies to
the builds those things shipped in.

### Sister tools — suggest them; do not run them unasked

Two packagers live on D:. They do not replace each other.

| Tool | When to **offer** it | Do not |
|---|---|---|
| **polyitch** `D:\DPS Polyglot UE5 Tool` | User said "go polyglot" / extra languages; or a JS feature wave just landed on an already-polyglot game. | Replace `live/`. Touch ABI. Invent compilers on C:. |
| **polyasset** `D:\DPS Polyasset UE5 Tool` | User said "unusual formats" / "tokenize" / **"from nothing" / "invent"**; or `suggest` printed triggers (repeating tiles, unused `.mod`/`.chr`, empty asset tree, generator about to dump PNG-only). Convert *turns* a file. `create`/`invent` *authors* one. | Convert Cola-Coffee's 30k PNGs. Replace the Music System. Delete the PNG/WAV twin. Require a prior PNG "so we can encode." |

```powershell
.\tools\polyasset.ps1 suggest --path "<game>"
```

If it prints triggers, **tell the user** in one paragraph (what would change,
what stays identical, VERSION arithmetic) and wait. Doctrine:
`POLYASSET_PLAYBOOK` §When to suggest · `POLYGLOT_ITCH_PLAYBOOK` §The peristaltic loop.

---


**Portfolio law for every DPS game: past jams being beefed, remasters on the
belt, brand-new titles, dual-path ports, music conversions, UE grafts — all of
them.**

How every AI style (Grok Build, Claude Code, Cursor, Codex, chat agents) stays
alive on Douglas's Windows box while shipping dual-path game work.

© 2026 Douglas P. Stoothoff · **Philosophy: additive only.**

**Forging incident (case study only):** Glacier Aid Call (Micro Jam 062),
2026-08-05 — one afternoon of Grok Build froze PowerShell / the agent shell
**at least seven times** in ~four hours. The game kept advancing; the *process*
kept dying. This playbook is the process fix.

**Scope is not Glacier.** Anything learned here applies to:

| Work | Examples |
|---|---|
| **Beefing past DPS games** | Post-jam polish on old Phaser/Three titles, restoring FULL, bumping versions |
| **Remasters / migration belt** | `MIGRATION_BATCHING` loop, kernel promotion, UBT L3 |
| **Future new games** | Micro jams, full titles, anything that packages itch+FULL on this machine |
| **Conversions** | Music System install, Electron desktop wrap, multi-engine grafts |
| **Any agentic day** on this host that shells out to Python / PowerShell / zip / UBT |

If the work uses a **local shell** and ships a **zip**, this playbook applies —
whether the game is from 2024 or next year.

**Landing pads — keep in sync:**
`D:\DPS Phaser Projects\AGENTIC_SESSION_HYGIENE_PLAYBOOK.md`
`D:\DPS Unreal Engine Projects\AGENTIC_SESSION_HYGIENE_PLAYBOOK.md`
Game copies: `<game>/_playbooks/AGENTIC_SESSION_HYGIENE_PLAYBOOK.md`

Related: `MIGRATION_BATCHING_PLAYBOOK` · `WEB_TO_UE5_MODERNIZATION_PLAYBOOK`
· `REMASTERING_PLAYBOOK` · `MULTI_ENGINE_REMASTER_PLAYBOOK`
· `NATIVE_WASM_3D_PLAYBOOK` · `MUSIC_CONVERSION_PLAYBOOK`
· `ELECTRON_DESKTOP_PLAYBOOK`
· `POLYGLOT_ITCH_PLAYBOOK` (polyitch — extra languages in the itch HTML zip)
· `POLYASSET_PLAYBOOK` (polyasset — extra file formats in the itch HTML zip)

**Audience:** **all AI styles.** Chat-only and agentic. Freezes hit the
**local shell / host process**, not one brand of model.

---

## Vite and web-build hygiene

When a JavaScript web game uses Vite, run the production build from the console and inspect its output instead of opening a heavy editor or browser session unnecessarily. Keep `node_modules/`, Vite caches, and generated build artifacts out of lean packages; preserve the source and package lock for reproducibility, and keep any new large tooling on D: according to the toolchain registry.

---

## The one sentence

> **Head off freezes by pacing the host like a scarce resource: small ship
> batches, package alone, short sessions — PowerShell "crashes" on this box are
> almost always RAM + zip + log bloat, not a mystery game bug.**

If you are about to run `package_zips.py` / `ship_*.ps1` *and* three greps
*and* a geo/UBT rebuild *and* keep a 2 000-message session open: **stop.**
That is how the day dies — on Glacier *or* on any other DPS folder.

---

## Head freezes off *before* incident (primary section)

Do not wait for "PowerShell crashed again." Run this as **default operating
mode** on every past-game beef and every future title.

### Session start (every game, every AI)

```text
[ ] Which game folder? Highest dual zips on disk (itch + FULL same version)
[ ] live (or web root) VERSION / stamp agrees with those zips — or note gap
[ ] Rough free RAM: if under ~8 GB free on a 32 GB box → HIGH RISK day
[ ] Plan: at most 1–2 feature units before the next package
[ ] Session budget: if last session was a freeze recovery with 1000+ msgs,
    open a FRESH session — do not stack recovery on recovery
[ ] Read this playbook if you have not today (or after any freeze)
```

### Before any heavy shell (gate)

| About to run… | Gate |
|---|---|
| Dual zip package (`package_zips.py`, `ship_*.ps1`, electron-builder, large Compress) | **Alone.** No parallel rebuilds, multi-file greps of huge trees, second package, UBT, or geo. Packager **auto-refreshes** ROADMAP `## Code-lines inventory` (grand total + language breakdown) for the ship VERSION — do not skip without cause (`--skip-loc` emergency only). |
| UBT / Unreal editor compile | Alone or after package finishes — not concurrent with dual zip. |
| Full music folder copy + package | Music first; package alone after; expect large RAM peak. |
| Geo / 3DEP / OSM rebuild | Alone; package in a later step or session. |
| **Extend an already-built track** (add Blvd, spur, last-mile, etc.) | **Stub + suture only.** Never re-run full `build_track` / 3DEP on the long finished segment. See `tools/geo/extend_track_suture.py` and GEODATA § track extensions. |
| "While we wait" extra tools during background package | **Forbidden.** Waiting is the job. |

### Cadence that prevents freezes

1. **Implement → verify lightly → package once → handoff line in ROADMAP.**
2. Prefer **one ship every meaningful cluster of work**, not every micro-fix.
3. Prefer **new session** after a successful ship if the conversation is long,
   rather than "keep going until the host dies."
4. Prefer **disk truth** (zips + VERSION files) over replaying transcripts.
5. Prefer **path-scoped tools** (grep/read with limits) over dumping whole
   trees into the agent log.

### Early-warning signs (stop and replan — do not push)

| Sign | Meaning | Action |
|---|---|---|
| Free RAM in single-digit GB | Host already stressed | Defer package or clear other apps; no parallel heavy work |
| Session message count in the thousands | Mega-session forming | Finish current unit, ship or handoff, **new session** |
| Session `updates.jsonl` / rewind multi‑MB | Log bloat = RAM pressure | New session before next package |
| Package backgrounded by timeout | Zip is still eating RAM | **Only** wait on that task |
| Second freeze the same afternoon | Recovery loop is the disease | One-page postmortem, lean resume rules, stop transcript archaeology |
| VERSION bumped but no dual zips yet | Mid-ship cliff | Finish ship alone before new features |

### What "beefing a past game" must still do

Same rules as a new game:

- Ship **itch + FULL** at the new version (`MIGRATION_BATCHING` standing order).
- Do **not** "quick Compress-Archive" to save time — backslash 404s **and** RAM.
- Do **not** open five old version zips into context to "compare everything."
- Do **not** run the full harness battery *and then* package if package already
  runs harnesses (double peak).
- If restoring FULL for a high itch-only version: **one restore package alone**,
  then ledger — not restore + three other games in one breath.

### What future new games inherit automatically

When scaffolding a new DPS project, **carry this playbook into `_playbooks/`**
(Rung 0 of migration batching). The first day of a jam is when agents are most
tempted to package every hour — that is exactly when freezes cascade.

---

## Why this is a conversion / remaster / *portfolio* playbook

Anything on the dual-path belt hits the same heavy local machinery:

| Heavy work | Typical cost on this machine |
|---|---|
| `python tools/package_zips.py` / `ship_*.ps1` | Harness battery + **two** large DEFLATE zips; full-file reads into memory common |
| `tools/build_wasm.ps1` / kernel rebuild | Lighter, but often stacked on package |
| UBT / UE editor compile | High RAM; never concurrent with dual zip |
| Geo rebuilds, asset gen, music folder copies | CPU + caches + I/O |
| Session logs under `~/.grok/sessions/...` (or equivalent) | Multi‑MB per long session |

Agents that "just keep going" without pacing this machinery freeze the shell
mid-ship — leaving **live/** at a new VERSION with **no zips**, or wasm/kernel
**stale**. That is worse than going slower. **True for every folder under
`D:\DPS Phaser Projects` and dual-path Unreal remasters.**

---

## Field census — Glacier Aid Call, 2026-08-05 (forging case study)

*This is how we know. It is not a limit on where the rules apply.*

Sessions under that project path, in order. **Msgs** = tool/chat load;
**Updates / Rewind** = on-disk session bloat (MB).

| Session | ~Time | Msgs | Updates MB | Rewind MB | Died while… |
|---|---|---|---|---|---|
| `019fd306` | 10:45–11:32 | 1566 | 9.1 | 7.1 | Long roadmap / early recovery chain |
| `019fd328` | 11:21–11:58 | 1217 | 5.5 | 7.1 | **Freeze recovery #1** |
| `019fd33f` | 11:47–13:07 | 1941 | 18.1 | — | Mission / dispatcher work after freeze |
| `019fd37b` | 12:51–14:26 | 2788 | 11.6 | **23.7** | **Freeze recovery #3** — worst rewind bloat |
| `019fd3c5` | 14:12–14:29 | 840 | 3.7 | — | Packaging **v5.41** wait (backgrounded) |
| `019fd3d5` | 14:30–15:19 | 1571 | 7.9 | — | Skyline / I‑5 / package churn (**close crash #1**) |
| `019fd3fe` | 15:15–15:20 | 245 | 1.6 | — | Finishing **5.53** after 5.52 ship (**close crash #2**) |
| `019fd404` | 15:21+ | — | — | — | Postmortem + lean resume |

**User-facing language:** "PowerShell froze / crashed again."  
**Measured host state at resume:** ~**5.6–5.7 GB free RAM of ~32 GB**; that
project had **300+** historical zips totaling **~100+ GB** (disk free was fine
on D:; **RAM and process pressure** were not).

### Pattern, not coincidence (generalises to every game)

1. Freeze recovery sessions themselves grew **huge** (thousands of messages).
2. Freezes clustered around **packaging** (harness + dual zip) while other tools
   still fired.
3. After a freeze, the next agent re-scanned the whole day — more logs, more
   RAM, **higher chance of the next freeze**.
4. Close pair: package N, immediately bump N+1, crash mid-finish → live claimed
   N+1, **zips stopped at N**, wasm/kernel could lag.

---

## Root causes (ranked) — same on any DPS project

### 1. Host memory exhaustion (primary)

- Free physical RAM in the single-digit GB range while agents hold large
  contexts and Python DEFLATEs hundreds of MB of music + data twice.
- Packagers that `f.read()` whole files into `writestr` are correct for
  forward-slash hygiene and **hostile** to a full 32 GB workstation.

### 2. Mega-sessions

- Freeze-recovery can create **tens of MB** of rewind/log alone.
- Long sessions accumulate tool output, greps of giant JSON, full zip verify
  dumps — all mirrored into session storage.

### 3. Concurrent heavy work

- Packaging (background) **plus** parallel greps / rebuilds / second package /
  UBT.
- Shell default timeouts background long jobs; the agent then **starts more
  work** while the zip still chews RAM.

### 4. Version / ship desync after crash (secondary damage)

- VERSION / ROADMAP bumped, **zips never written**.
- Kernel / twin bumped, **wasm not rebuilt** until later.
- Next agent must treat **disk zips + VERSION agreement** as truth, not chat.

### 5. Not the usual suspects (rule them out quickly)

- Disk free space may be fine while RAM is not.
- Harnesses green ≠ host alive.
- PowerShell 5.x `Join-Path` multi-child quirks **fail** commands; they are not
  freezes — still avoid them.

---

## Standing rules — every AI style, every DPS game, every session

### A. Pace the ship

1. **1–2 feature units → one package.** Not ten micro-versions in an hour.
2. **One package process at a time.** No parallel rebuild + package + second
   package.
3. While packaging / UBT / electron-builder is running: **do not** start other
   heavy shell work. Wait on that task only.
4. Prefer **background + long wait on the single heavy task** over stacking
   more tool calls into the same host.

### B. Session length

5. Prefer **short sessions** with a written handoff (`ROADMAP.md` / session log
   + dual zips) over all-day freeze-recovery epics.
6. After a freeze: **do not re-litigate the whole day.** Read latest ship entry
   + highest dual zips + VERSION. Resume from **that**.
7. If session tools report multi‑MB rewind/updates or message counts in the
   thousands: **open a new session** for the next ship. Context is not free RAM.

### C. Package / harness hygiene

8. Run the **project's** packager — **never** bare `Compress-Archive` for itch
   (backslash entries; see WEB_TO_UE5 playbook).
9. If the packager already runs harnesses: **do not** re-run the full battery
   immediately before package unless you need a faster fail.
10. After any version bump: rebuild wasm/kernel artifacts **if that game uses
    them and the version gate requires it**, **before** package.

### D. Shell habits on this Windows box

11. **Python via PowerShell**, not git-bash (Store-Python silent exit-127 in
    bash). Set `PYTHONUTF8=1` when needed.
12. Avoid **PowerShell 5.x `Join-Path` with three+ segments** — nest
    `Join-Path` or use string paths.
13. Avoid unquoted `Select-String` patterns that contain `|` — shell eats pipes.
14. Do not `Get-Content` entire multi‑MB JSON/logs into the agent transcript.
15. Do not chain package with unrelated heavy work in one line if that hides
    progress or extends peak memory.

### E. RAM awareness

16. Free physical RAM **under ~8 GB** on a 32 GB machine → packaging is
    **high risk**: no parallel heavy work; ship one zip pair alone.
17. Hundreds of historical version zips are fine **on disk**; do not list or
    load them wholesale into the agent every turn.

### F. After any freeze / crash (any game)

18. **Postmortem in one page max**, then work.
19. Reconcile: highest dual zips ↔ VERSION ↔ kernel/twin/wasm if present.
    Repair gaps **before** new features.
20. ROADMAP / ledger entries only for what **actually shipped** (VERIFY OK).
    Never claim ship from chat alone.

---

## Recovery checklist (any DPS game — copy into the new session)

```text
[ ] Highest *-itch.zip and matching *_FULL.zip (or project naming) on disk
[ ] Web/live VERSION or export-metadata stamp
[ ] Kernel / wasm / twin version agreement if this game has them
[ ] ROADMAP or session log top entry matches that ship (or "code only, not zipped")
[ ] Free RAM rough check before next package
[ ] Next work: ONE concern → implement → ONE package alone → stop or new session
```

---

## What not to do

| Anti-pattern | Why it kills the day |
|---|---|
| Freeze recovery by replaying every transcript | Rebuilds mega-session; next freeze |
| Package every 0.01 bump all afternoon | Peak RAM again and again |
| Parallel package + rebuild + "grepping all zips" | Host thrash |
| Bump VERSION and crash before package | Player-visible desync |
| Bare `Compress-Archive` for itch | backslash 404s **and** still uses RAM |
| Blame the harness for a silent shell death | Harness green ≠ host alive |
| "This is only a small beef of an old game" | Same host, same zip physics |
| Stack three games on the belt in one mega-session | Freezes do not respect folder boundaries |

---

## Pointers into other playbooks

- **Ship both itch + FULL** — `MIGRATION_BATCHING_PLAYBOOK` (standing order).
  Hygiene does **not** excuse itch-only; it says **ship both, alone, less often**.
- **Forward-slash zip / packager** — `WEB_TO_UE5_MODERNIZATION_PLAYBOOK`.
- **Deep remaster ladder** — `REMASTERING_PLAYBOOK` (kernel, export, two zips).
- **Multi-engine grafts** — `MULTI_ENGINE_REMASTER_PLAYBOOK` (same host limits
  when packaging any graft).
- **Kernel version gate / wasm** — `NATIVE_WASM_3D_PLAYBOOK`.
- **Music conversion bulk** — `MUSIC_CONVERSION_PLAYBOOK` (mp3 mass → package alone).
- **Electron** — `ELECTRON_DESKTOP_PLAYBOOK` (do not stack with dual zip).
- **Agentic UBT** — same class of rule: local work runs locally, not stacked
  carelessly (`MIGRATION_BATCHING` Rung 5).

---

## Sibling law: pace the SHIP, but also pace the DIAGNOSIS

This playbook keeps the host alive. It has nothing to say about the other way a
day dies: **a fault that takes a whole session to locate.**

2026-08-06 (Glacier Aid Call v6.56–6.58) spent most of a session isolating one
NaN. The host never froze once — the hygiene rules worked. What went wrong was
the *order of investigation*: the cheapest and most informative probe was built
last, and an uncontrolled A/B produced a confident wrong answer that had to be
retracted. That is the same shape of waste as a freeze and it is now covered by
its own file.

> **`FAST_FAULT_ISOLATION_PLAYBOOK.md` — instrument before you theorise; never
> compare two builds that were not driven identically; bisect the zip corpus,
> not your memory.**

The two interlock in one place worth stating: **a browser probe and a dual zip
must not run together.** Chrome plus a 350 MB DEFLATE is exactly the parallel
heavy work §A forbids. Run `tools/probe_browser.mjs` **before** packaging,
alone, as part of the verify step — never during it.

---

## Field notes

- **2026-08-05 (Glacier Aid Call, v5.53–5.55) — freeze chain → this playbook.**
  Seven+ Grok sessions in one afternoon; freezes at package waits and mid
  version-bump. Lean resume shipped by: one package at a time, short feature
  batches, wasm rebuild only when version changed, no parallel heavy jobs
  during zip. Free RAM remained ~5.7 GB — **pacing** was the difference, not
  magically more memory.

- **2026-08-05 — portfolio scope stated explicitly.** User: learnings must
  extend to **any beefing of past DPS games or any future ones**, and must
  teach how to **head freezes off before incident**. This revision promotes
  prevention and portfolio scope above the case study.

- **Generalisation:** On a shared Windows workstation used for agentic game
  production, **the agent is a peer process**, not a free oracle. Treat RAM and
  session size as first-class resources the same way you treat disk and git —
  for **every** folder on the belt.

---

*Append a dated field note when another freeze teaches something new. Do not
rewrite history. Keep landing pads in sync when this file changes.*

- **2026-08-12 — polyitch (extra languages, still a browser zip).**
  UE5 does not export HTML5. To impress jam runners with Rust / Zig / Go /
  AssemblyScript / Python / clang kernels *without* replacing the JS client,
  use `D:\DPS Polyglot UE5 Tool\polyitch` (`tools\polyitch.ps1`). Doctrine
  and graft rules: `POLYGLOT_ITCH_PLAYBOOK.md` on both landing pads.

- **2026-08-12 — go-polyglot standing rules (Rider of the Nine Planes).**
  polyitch builds are small except C# browser Wasm (megabytes). Still don't
  zip the universe. If glue takes the page down, fix the tool — do not
  delete a language to "save RAM". Doctrine: `POLYGLOT_ITCH_PLAYBOOK`
  §Standing rules.

- **2026-08-12 — itch HTML zip just works (every go-polyglot).**
  Douglas: after a polyglot graft the usual itch HTML zip must still
  Play in a browser. Glue fetches Wasm via `import.meta.url` (page-
  relative `pkg-clang/…` 404s on itch). Version = `0.01 × magnitude`,
  same title-screen spot as before the graft. Ship itch **and** FULL,
  keep-forever. Doctrine: `POLYGLOT_ITCH_PLAYBOOK` §Itch HTML zip just works.

- **2026-08-12 — playbook and tool grow together (every polyitch stumble).**
  Douglas: each time polyitch hits a problem, fix the *tool* and append
  a dated field note to `POLYGLOT_ITCH_PLAYBOOK` in the same sitting.
  Sync landing pads. Do not leave a game-only workaround. Doctrine:
  `POLYGLOT_ITCH_PLAYBOOK` §The playbook and the tool grow together.

- **2026-08-12 — installs stay on D: (C: was reclaimed).**
  Douglas: C: space was restored on purpose. When tweaking polyitch *or
  any other needed tool*, new compilers / workloads / SDKs unpack under
  `D:\toolchains`. Probe `TOOLCHAIN_REGISTRY.md` first. Do not spend
  reclaimed C: on a default winget / emsdk / VS install.

- **2026-08-12 — obviously no brand-new ~50 GB on C:.**
  Douglas: C: was reclaimed on purpose. Do not install a new UE / emsdk /
  VS / wasm-tools / any ~50 GB tree onto C:. That upsets the balance we
  just achieved and it upsets the user. Large = `D:\toolchains` or ask.

- **2026-08-12 — line-count block, every DPS game.**
  Douglas: the per-language table + grand total at the top of the main
  MD (`ROADMAP.md`) is house convention, not one title. Same markers,
  same spot. A go-polyglot adds a row for every extra language.
  `tools/linecount.py` owns the block. Doctrine:
  `POLYGLOT_ITCH_PLAYBOOK` §Line count.

- **2026-08-12 — first go-polyglot version jump is large.**
  Douglas: still `0.01 × magnitude`, but a first polyglot is
  +0.08–0.15 (cross-cutting / foundational), not a UE5-only or
  one-language +0.01. Modestly impressive. Later polyglot polish
  can be small. Doctrine: `POLYGLOT_ITCH_PLAYBOOK` §Versioning a go-polyglot.

- **2026-08-12 — first go-polyglot jump: do it and say so.**
  Douglas: first polyglot is +0.08–0.15, modestly impressive. Also
  *write* the arithmetic in the ROADMAP log and name the increment.
  A silent VERSION change is not a ship. Doctrine:
  `POLYGLOT_ITCH_PLAYBOOK` §Versioning a go-polyglot.

- **2026-08-12 — three zip designations, third only when needed.**
  `-itch.zip` = lean HTML playable. `_FULL.zip` = source-included HTML
  (≤ ~1000). `_ARCHIVE_FULL.zip` = in-excess dumps, not Kind=HTML.
  If FULL already holds the complete tree, ship two zips. Doctrine:
  `POLYGLOT_ITCH_PLAYBOOK` §Itch HTML zip just works.

- **2026-08-12 — peristaltic loop (JS front-foot, then a sweep).**
  Douglas: after a game is polyglot, new features still land in JS first
  — casual chat, agent writing in tandem. Then a fresh sweep looks for
  targets of opportunity; those distillates go in the flashy languages
  on the new version. JS twins stay. Doctrine:
  `POLYGLOT_ITCH_PLAYBOOK` §The peristaltic loop.

- **2026-08-12 — we talk in JS because the frame is a web game.**
  Douglas: JS is the chat / front-foot language *because* the shipping
  frame is a browser zip. Exception: the jam says no web game, it has
  to be an EXE — then the front-foot is the native trunk. Do not invent
  a JS client to keep the loop. Doctrine:
  `POLYGLOT_ITCH_PLAYBOOK` §The peristaltic loop.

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


## 2026-09-16 — OpenAI/Codex adaptive approval requests
Douglas asks agents to fractionate ambitious tool requests after approval-review timeouts, then dynamically adjust operation size from measured responsiveness. Follow OPENAI_ADAPTIVE_REQUESTS_PLAYBOOK.md beside this file: shrink on delays/timeouts, cautiously grow after several quick successes, distinguish execution time from review/transport overhead, preserve all authorization boundaries and release gates. Checkpoint verified work and pending checks; do not attribute a delay to OpenAI servers or the internet without evidence.

## CROSS-AGENT RELAY — taking over from another AI mid-ship (Glacier Aid Call v7.72, 2026-09-17)

**Field incident.** Astra (OpenAI Codex CLI) spent 18 hours driving the pathing
repair from 7.07 to 7.72, built the 63% Windows wrap, wrote the closeout script,
and the session ended with that script unrun. Claude Code was told *"take over
right as it was mid-ship"*. The takeover delivered all four artifacts in ~40
minutes without a single game-source change, because of three things the
predecessor had done and two things the successor did. Write them down so every
relay on this box goes the same way — Grok → Freebuff → Claude → Codex → Aura,
in any order.

### The additive law applies to AIs, not only to platforms

Douglas, mid-relay: *"remember my additive and not subtractive philosophy
especially when grafting … between different AIs."* A takeover is a graft onto
the predecessor's tree. **Nothing the predecessor authored is pruned, renamed,
simplified, or re-derived** — its tools are run as written, its manifest shape
is kept, its checkpoints are extended below, never rewritten. A successor that
"cleans up" the predecessor's scripts before running them has forked the
release. Disagree in a dated note; do not delete.

### What made the relay cheap (do these while YOU are the predecessor)

1. **Checkpoint into the game's ROADMAP, not into chat.** Astra appended a
   dated `###` block after every material step with: facts, uncertainties,
   exact file paths, what is NOT done, and the next executable step. The last
   block was the entire resume point. Chat compaction cannot eat a ROADMAP.
2. **Leave the closeout as a SCRIPT, named for what it finishes, in `_out/`.**
   `_out/finish_release_v7_72.py` and `_out/verify_release_v7_72.py` were the
   handoff. A prepared-but-unrun script is worth more than a paragraph: it
   states the gate order, the asserts, the report paths, and it cannot be
   misremembered. Convention: `_out/finish_<thing>_v<ver>.py`, stop-on-fail,
   one `_out/<step>.txt` log per step. The successor's first grep is for it.
3. **Freeze the source and SAY it is frozen.** "Source 7.72 frozen for 63%
   packaging" in the checkpoint told the successor it may package without a
   fresh 31-suite run — reuse of a passed gate is legitimate only when the
   snapshot is declared unchanged, and the successor can verify that by mtime.

### What the successor must do (do these while YOU are the successor)

4. **Read from disk, in this order:** the predecessor's own history
   (`~/.codex/history.jsonl` = every user prompt, cheap; the rollout `.jsonl`
   only for the last hour — the approval-reviewer thread's `Planned action
   JSON` entries are the fastest way to see the final commands issued), then
   the ROADMAP's last checkpoint, then `_out/` for unrun scripts, then every
   playbook. Do **not** restack a 400 MB transcript into context; the
   checkpoint exists so you do not have to.
5. **The predecessor's written record outranks the user's recollection of it.**
   Douglas remembered "7.79"; Astra had written 7.72; Douglas then said *"go
   from what Astra had to say"*. Check, then follow the record.
6. **Re-verify the preconditions before running the closeout.** Files can move
   between the predecessor's last look and yours (here `build_desktop.ps1`
   regenerated `data_files.js`/`source_tally.js` after the source gate, and
   `package_zips.py` regenerates `data_files.js` again). The fix is cheap: run
   the payload-identity check (asar vs `live/`) **before** the closeout AND
   **after** the packager, so depot ≡ zips ≡ source is proved, not assumed.
7. **Run the closeout stepwise, opening each artefact** (STANDING RULE — READ
   THE ARTEFACT YOU JUST GENERATED). A single stop-on-fail script is the right
   *shape*, but it is not resumable after its copy step; driving the same
   commands one at a time costs nothing and keeps every log readable.
8. **Host preflight is still yours.** Free RAM, orphan-Chrome count by
   signature, no heavy process running — the predecessor's clean exit is not
   evidence the host is clean now.
9. **Record the relay itself** in the ROADMAP (who, from what breadcrumb, what
   was and was not changed) and in this playbook, and update your own memory
   notes with where the other agents' histories live.

### Ideas worth adopting next relay (not yet built)

- A `tools/handoff.py` that prints, in one screen: highest dual zips ↔
  VERSION ↔ kernel triad ↔ newest `dist-desktop/` ↔ newest ROADMAP `###`
  header ↔ any `_out/finish_*.py` never run (no matching `_out/<step>.txt`).
  That is the recovery checklist above, made mechanical.
- Every checkpoint block ends with a literal `NEXT COMMAND:` line so the
  successor can start by pasting, not by reasoning.
- Name the predecessor's approval/permission model in the checkpoint (Codex
  auto-review timeouts vs Claude Code permission modes) so the successor sizes
  its operations correctly from the first call — see
  `OPENAI_ADAPTIVE_REQUESTS_PLAYBOOK` for the Codex side.

Same-day companion: `TANDEM_WINDOWS_BUILD_UE5_PLAYBOOK` §Agent accents now
carries a Codex/Astra accent.

- **2026-09-17 (Glacier Aid Call v7.72) — the quiet-harness rule, applied to `tools/probe_browser.mjs`.**
  The probe passed `--mute-audio` only, used `chrome.kill()` (launcher-only on
  Windows) and never swept. Result found at the relay: 33 stale `gac_probe_*`
  profiles, 3.6 GB, in `%TEMP%` — no audible leak this time, but the same
  shape. Fixed additively: `--disable-audio-output`, `taskkill /T` tree kill,
  a startup+teardown sweep keyed on the `gac_probe_` `--user-data-dir`
  signature, profile removal, and SIGINT/SIGTERM/SIGHUP → bail. Verified: probe
  still PROBE OK, zero orphans, zero profiles. Any new headless harness on this
  box starts from that file, not from `spawn(...)` + `kill()`.


- **2026-09-17 (Glacier Aid Call 7.78 -> 7.84) — the relay in the other direction, and what a credit-out looks like.**
  Astra (Codex) resumed from Claude's HANDOFF block and ran out of credit at
  *extra-high* reasoning after ~25 tool calls of pure orientation (five
  minutes; no code changed). The takeover back cost nothing because the
  HANDOFF block carried a literal NEXT COMMAND list and the predecessor's
  own scripts existed (`_out/source-resume-v7_78.txt` proved step 1 done;
  the half-written `browser-network-v7_78-r2.txt` proved step 2 was cut).
  Rules that fall out: (1) **set the reasoning effort by phase** —
  orientation, packaging and probing at high/medium; extra-high only for
  fault isolation on a named bug. On a bought-credit day the effort setting
  is the runway. (2) A predecessor's *partial* log is evidence too: a probe
  log that stops mid-list tells you exactly which gate to re-run.
  (3) The successor's first act is to finish the interrupted NEXT COMMAND,
  not to start new work — the 7.78 network probe went green before a line of
  Whistler was authored.
- **2026-09-17 — the probe's soak mode is not a physics instrument.** In
  headless Chrome with software GL the game loop is frame-starved: the rig
  reads 100 km/h while `G.distance` advances ~1.5 m/s, on Baker as much as
  on Whistler. Anything about *how far / how fast / when* is measured with
  the source-level drive (real game.js + kernel twin, 60 Hz, lane-hold
  robot — `_out/repro_i5_northbound.mjs` is the template) or with the
  probe's fixed-step command modes (`--ramps-smoke`, `--network-smoke`).
  The soak is for "does the world stream without NaN or console errors",
  plus `--trace-roadway` / `--view-screenshot` for what is armed and drawn.

- **2026-09-17 22:15 — relay Claude -> Astra with a probe still running.** The junction tour (`_out/browser-network-v7_91.txt`) was mid-run at handoff. Rule for the successor: a probe log WITHOUT an `EXIT=` line is an interrupted gate, not a pass — re-run it; the probe sweeps orphan `gac_probe_` Chrome by signature at start, so no manual kill is needed. Two agents must never run Chrome probes at the same time (each sweeps the other's browser).

### 2026-09-17 late — relay in the OTHER direction (Astra -> Claude, Astra aborted mid-turn)

- **A predecessor's unanswered diagnostic is the successor's first job.** Astra wrote `tools/audit_corner_displacement.mjs`, ran it once (15-69 m endpoint translation) and was killed before saying what it meant. The number compared two runtime variants to each other -- neither is the truth. The successor's move was a THIRD measurement against the survey itself (`audit_corner_survey_fit.mjs`), which turned "something moved" into "right at 22 corners, wrong at 12, and here is the discriminator". Do not defend or revert on a relative number; add the absolute one.
- **Check the frame before trusting a residual.** The first survey-fit run gave 300 m residuals over 600 m -- the game's x axis is a mirror of compass geography (positive curvature = right turn while x grows). A residual that is larger than the feature is a frame error, not a finding.
- **Do not background a gate with a `&` subshell inside a tool call.** The tool's shell reaps it on exit; the log stopped at 34 of 45 lines and would have read as a partial pass. Use the harness's own background mode and a real timeout; the record is the file that ends with the verdict line AND `EXIT=`.
- **A gate the predecessor left "running" is verified by three things, not one:** the log's EXIT line, the JSON's ok/kernel/errors, and the process table (zero `gac_probe_` survivors). Astra was right to add "no EXIT line does not mean dead while the PID lives"; the converse also holds -- an EXIT line with a live PID means a different run.
- **Pin the mission, not just the stage.** `--stage baker_stjoe` without `--mission` rolled to whatcom_lakes and produced a screenshot of the wrong road; `--mission 0` was the Artist Point run. Mission indices shift with era/month.
- On bought-credit days with ~10 % of the window left: collect the running gate, close the predecessor's open question with one measurement, install the smallest additive guard it justifies, re-run the source gate, one real-browser look, then breadcrumbs. Do not start an 88 % feature you cannot gate before the window closes.

### 2026-09-18 -- the 88% sitting (Astra's weekly limit -> Claude), Glacier Aid Call 7.91 -> 7.99

- **A three-minute predecessor sitting still leaves one artefact; find it by mtime, not by transcript.** Astra had 04:21-04:24 before the weekly limit: one candidate file (`_out/world_surface_candidate.js`, "not installed until gates pass"). `ls -lt _out | head` found it before the Codex rollout did. Rule: the successor's first command is a timestamp sweep of `_out/`, `docs/diagnostics/`, `live/data/` and `live/js/` against the predecessor's last known minute.
- **Say the percentage in every update, in parentheses, starting with the first message.** Douglas asked twice this morning before the first figure appeared. The number is the user's progress bar; a paragraph without it reads as no progress.
- **The shell heredoc is not a file writer for long, quote-heavy blocks.** Two ROADMAP/graft heredocs (7-10 KB, apostrophes, `%(x)s`) were cut mid-line by the tool's shell with "unexpected EOF while looking for matching `'`" -- once silently truncating a graft script at line 142. Write such blocks with the file tool (or to `_out/<name>.md` and `cat >>`), never inline.
- **Background a gate with the harness's own background mode and a real timeout, never `&`** (yesterday's lesson, re-confirmed: the tour and the source gate both ran to completion that way today).
- **Inserting a mission shifts every later `--mission` index.** `skagit_valley_return` and `vip_transcanada`/`transcanada_return` moved the era-7 indices (harborview_return stayed 17 by luck of a seasonal gap; fraser_return 28, vip_transcanada 29). Re-derive by probing (`Final state` names the mission) before trusting a remembered index; `--mission-id` only works when the URL stage already IS the mission's stage.
- **A source-text harness guard is a contract, not a bug.** `harness_faults` requires the DIVIDED list to END with `'i5_north_peacearch'`; a new entry appended after it failed the gate. Insert before the guarded token; do not edit the guard.
- **When the closeout must wait for a long probe, spend the wait on instruments and breadcrumbs, not on runtime edits.** The at-grade crossing audit (`tools/audit_grade_crossings.mjs`) and this note were written while the 7.99 tour ran; the frozen tree stayed frozen.
- **Douglas's mid-turn messages are roadmap unless he says otherwise** (video frame cadence 2-5 s, Hannegan weapons on super-hard missions only, terrain never over pavement). Write them into the ROADMAP the same sitting, dated, and say where.

### 2026-09-18 -- the 100% push (Glacier Aid Call 7.99 -> 8.07), same sitting

- **Install the predecessor's candidate, do not rewrite it.** Astra's world-surface file went in as written (algorithm, names, comments credited) plus what a shipping runtime needs around it: a fixed-capacity buffer, numeric cache keys, window pruning, never-throw window clamping. The acceptance number was Astra's own audit (22/25 -> 0/25). The successor's job was engineering around the idea, not a second idea.
- **A renderer function that can throw is a frame fault waiting for a probe.** The first world-surface build faulted the whole frame when a probe positioned the rig past the end of a track. Any per-frame builder clamps its inputs and degrades (narrow the reach, draw nothing) instead of throwing.
- **Before "fixing" a menu arm, read the harness that guards it.** The "31 logical arms" looked like teleports in an inventory; `harness_road_choices` showed they are planner-routed intents over surveyed pavement, and the project's own guard ("all 97 original named road choices remain available") refused the retirement. The project encodes Douglas's additive law mechanically; a harness that blocks you is usually right.
- **A feeder's `dest` is a signpost; a host is an explicit list.** Adding a new corridor with `dest: 'VANCOUVER GENERAL'` is fine; adding it to the VGH host list made the hospital arrive on the Upper Levels. Read the comment above `stagesHostingCare` before touching either.
- **Every long bridge is missing from the old extracts.** Port Mann (ref "1"), Ironworkers (bridge=cantilever): both were absent from the 2026-08 fetches and both showed up as a component gap in the builder log. When a corridor build reports a weld or "route not connected" at a river, fetch the span by bbox from Overpass and add it to the extract; do not widen the router's weld distance.
- **Runtime profile clamps must exist BEFORE ramps are prepared against the host.** Adding `COARSE_DEM_GRADE` for 8 Avenue after its ramps were prepared opened six 0.05-0.8 m seams; the profile did not need the clamp (4.9 %), so the entry was removed. Order: build host -> declare clamps -> prepare connectors.
- **A coarse DEM carries the deck; a lidar DEM removes it.** Under a short span, CDEM's centreline IS the deck (no clearance to add); 3DEP's is the road beneath (add clearance). The discriminator is the dip below the abutments, not the data source's name.
- **Water is a placement mask, not just a drawing.** Towers, pads, houses and trees all sampled the ground and stood in the river; the same rows that draw the water now mask every placer. Any new placer must call `renderer.inWater(x, z)`.
- **Say what 100 % does and does not assert, in the checkpoint.** The ROADMAP block lists the claims (real pavement, surveyed interchanges, no road through a road, no fold, planner-routed intents) and the exclusions (flight, scenery, the unreachable Peace Arch kilometre, the Oak Street crest). A percentage without its exclusions is a promise nobody can check.

## 2026-09-18 -- a long gate must be resumable, and a dead gate must testify

A 25-minute headless-browser gate that keeps its progress only in scrollback
is a bet against the host: twice the low-memory guard took it at 130-170
arrivals and the only artefact was a log that stopped. The fix is not a
bigger machine, it is three habits:

1. **Checkpoint every unit of work the moment it lands**, keyed by content
   (from>to@node), with the measurements you would want at an inquest:
   error, time, heap, DOM nodes, run id. A restart skips done keys and
   re-seats itself with the system's own fixture, never a hand-rolled one.
2. **Chunk the process, not the work.** N units per process, then exit 0
   with a PARTIAL note; a tiny driver relaunches until the checkpoint says
   complete. A kill now costs one chunk. Processes that live four minutes
   hold less memory than ones that live thirty, so the kill also gets rarer.
3. **Record failures and continue.** One bad pair used to abort and hide
   three hundred good ones. Record it with what the console said, move on,
   and let the verdict at the end be over the whole tour and all runs.

Then write the forensics tool BEFORE you need it: kill map (where, how far
in, at what heap), growth slope per run (leak vs host), cost by destination,
failures by class. Feed it old scrollbacks through a converter so history
counts too. Tools: probe_browser.mjs --tour-checkpoint / --tour-chunk,
run_network_tour.py, tour_forensics.py, tour_log_to_checkpoint.py.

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

