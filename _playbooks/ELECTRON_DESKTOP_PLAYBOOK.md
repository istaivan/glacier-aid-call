# Electron Desktop Playbook — itch HTML → Steam-shaped desktop build

**Any DPS web game becomes a signed desktop app without changing the game.**

© 2026 Douglas P. Stoothoff · **Philosophy: additive only.**
The web build stays the guaranteed deliverable; the desktop build sits beside
it, exactly as the dual-path law requires.

**Landing pads — keep in sync:**
`D:\DPS Phaser Projects\ELECTRON_DESKTOP_PLAYBOOK.md`
`D:\DPS Unreal Engine Projects\ELECTRON_DESKTOP_PLAYBOOK.md`

Related: `ELECTRON_CAPSTONE_FROM_JS_PLAYBOOK` (extant Phaser JS → Steam
Electron; **use that** when walking an old title onto a depot)
· `WEB_TO_UE5_MODERNIZATION_PLAYBOOK` · `NATIVE_WASM_3D_PLAYBOOK`
· `MULTI_ENGINE_REMASTER_PLAYBOOK` · `SPLASH_AND_CREDITS_PLAYBOOK`
· `AGENTIC_SESSION_HYGIENE_PLAYBOOK` (do not stack electron-builder with dual
  zip packaging on a RAM-tight host — same freeze class)
· `POLYGLOT_ITCH_PLAYBOOK` (polyitch — extra languages in the itch HTML zip)
· `POLYASSET_PLAYBOOK` (polyasset — extra file formats in the itch HTML zip)
· `STEAM_PROFESSIONALISM_UPSCALE_PLAYBOOK` (Steam wrap may blossom; itch zip stays lean)
· `CONFORMING_TO_VALVE_PLAYBOOK` (depot is `win-unpacked/`, not the portable)

---

## The one sentence

> **Point Electron at the SAME `live/` folder itch already hosts, add a
> forty-line main process, and `electron-builder` produces the Windows, macOS
> and Linux artifacts Steam wants — with zero changes to the game.**

If the port needs the game modified, the port is wrong.

This is **floor 3** of the house architecture. Floor 1 is the itch HTML
zip. Floor 2 is the UE5 project Douglas already makes, fed from the
same authored source. Floor 3 is later, and it is not a third art
pipeline. Doctrine: `POLYASSET_PLAYBOOK` §The three floors ·
`WEB_TO_UE5_MODERNIZATION_PLAYBOOK`.

### Polyasset + Electron

`live/polyasset/` (house formats + PNG/WAV twins + JS glue) is already
inside the folder Electron loads. Do **not**:

- copy `live/polyasset/` into `desktop/`
- run a second convert "for Steam"
- strip house formats from the EXE "to save space" without asking
  (KEEP-FOREVER / additive)

Electron is Chromium, so `fetch()` of `.doi` / `.doa` / `.wasm` works
under `file://`. The PNG/WAV twin still ships. Fail-soft is not
revoked because the desktop build is luckier.

`polyasset bridge` writes `docs/POLYASSET_ELECTRON.md` (or
`desktop/POLYASSET_ELECTRON.md` if that folder already exists) as a
reminder. It does not create `desktop/` for you. Build the wrapper
when the user says Steam / EXE, from this playbook, not as a side
effect of a format convert.

---

## Installed toolchain

```powershell
mkdir C:\Users\<you>\dev\electron-dps
cd C:\Users\<you>\dev\electron-dps
npm init -y
npm install --save-dev electron electron-builder
```

Verified 2026-08-01: **electron 43.2.0**, **electron-builder 26.15.3**.

Keep one shared install and copy the two files below per game, or install
per-project — either works. The shared install is faster; a per-project
`devDependency` is what a Steam build server will want.

---

## The two files

### `desktop/main.js`

```js
const { app, BrowserWindow, Menu } = require('electron');
const path = require('path');

// the game folder is the one itch already hosts, untouched
const LIVE = path.join(__dirname, '..', 'live');

function createWindow () {
  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    backgroundColor: '#05070d',
    autoHideMenuBar: true,
    webPreferences: {
      // the game is local and trusted; it needs no Node and must not have it
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false   // a racer must not be throttled unfocused
    }
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(LIVE, 'index.html'));

  // F11 fullscreen, F12 devtools — what everyone expects
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') win.setFullScreen(!win.isFullScreen());
    if (input.key === 'F12') win.webContents.toggleDevTools();
  });
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
```

### `package.json` (build section)

```json
{
  "name": "glacier-aid-call",
  "version": "0.78.0",
  "main": "desktop/main.js",
  "scripts": {
    "start": "electron .",
    "dist": "electron-builder"
  },
  "build": {
    "appId": "com.stoothoff.glacieraidcall",
    "productName": "Glacier Aid Call",
    "files": ["desktop/**", "live/**"],
    "win": { "target": ["nsis", "zip"] },
    "mac": { "target": ["dmg", "zip"], "category": "public.app-category.games" },
    "linux": { "target": ["AppImage", "tar.gz"], "category": "Game" }
  }
}
```

`npm start` runs it. `npm run dist` produces the installers.

---

## Why this is nearly free for DPS games

Every rule the itch ship already follows is exactly what Electron needs:

| itch rule | Why Electron benefits |
|---|---|
| No CDN — vendor Three.js, fonts, everything | Electron has no network guarantee either. Already solved. |
| Relative, forward-slash, case-stable paths | `file://` is stricter than a web server. Already solved. |
| `index.html` boots with no server | Electron loads a file URL. Already solved. |
| WASM fetched relative | Works under `file://` in Electron because it is Chromium, not a bare browser. **This is a genuine upgrade over itch** — the JS twin fallback stops being needed. |
| localStorage high scores | Persists per-app automatically. |

**The one real gotcha:** a bare browser opening `file://index.html` cannot
`fetch()` the `.wasm`, which is why the DPS kernel pattern always ships a JS
twin. Electron *can*, so the desktop build runs the compiled kernel always.
Verify with the kernel's source readout on the boot screen — it should say
WASM, not TWIN.

---

## Steam

**Full rule:** `CONFORMING_TO_VALVE_PLAYBOOK` (Hidden Warmth v0.11).

1. **Depot = the unpacked build**, not the installer. `electron-builder`'s
   `--dir` / `npm run dist:steam` output (`win-unpacked/`) is what you upload.
   The portable exe is the jam/itch download only.
2. **Saves are files** under `%APPDATA%\<Product>\saves` so Steam Auto-Cloud
   can sync them. `localStorage` is the web fallback, not a Cloud path.
3. **Do not ship `steam_appid.txt` = 480** (SpaceWar). No Steamworks SDK
   until a real AppID exists. Overlay still usually works; achievements wait.
4. **Controller:** Standard Gamepad must reach every verb; glyphs follow
   last input. Upload `steam/input/actions.vdf` as the default config.
5. **Capsules:** title + art only. Library hero has no words.
   https://partner.steamgames.com/doc/store/assets/rules
6. **Size:** Electron is ~180 MB before your assets. **Itch Kind=HTML
   ceilings (1,000 files / 500 MB / 200 MB per file) do not apply to
   the Steam depot.** SteamPipe has no those caps; Valve's advice is
   pack-file size and not 100k tiny files. Keep `-itch.zip` lean;
   let the Electron payload grow. Full split:
   `ELECTRON_CAPSTONE_FROM_JS_PLAYBOOK` §Itch ceilings fall away.
7. **Credits** stay the short dry splash. Do not write a second Steam essay
   on glass. (`SPLASH_AND_CREDITS_PLAYBOOK`)
8. **Crash-safe Windows** (Hidden Warmth v0.21): boot bar on first paint,
   taskbar progress, atomic fsync + `.bak` saves, flush on quit, SAVED
   heartbeat on the HUD. Web may keep a lighter overlay. Same `live/`
   tree; branch on `window.hwDesktop`. Full rule below.
9. **Valve-conformity** (store review, trailer, ≥5 gameplay shots, AI
   survey, Coming Soon, Machine Verified) is not this playbook. It is
   `CONFORMING_TO_VALVE_PLAYBOOK` v1.2. Electron wraps `live/`; Valve
   accepts the wrap only if that playbook's sequence is followed.

---

## Crash-safe Windows / Steam / Electron

A web tab can sit on `localStorage` and a spinner. A Windows exe that
paints black for ten seconds looks like a hung process — Steam/Deck
reviewers and paying players treat that as a crash. **Emphasis is on
the desktop path.** The game stays one `live/` folder.

1. **Boot progress on first paint.** `#boot-overlay` in `index.html` is
   in the HTML before the module loads. `window.hwBoot.set(pct, msg)`
   drives the bar. Electron `show: false` until `ready-to-show`. Desktop
   also drives the Windows taskbar: `win.setProgressBar` via
   `hwDesktop.progress`.
2. **Atomic disk saves.** Write `.tmp`, `fsync`, rotate the previous
   file to `.bak`, rename. Load tries main then `.bak`. Path remains
   `%APPDATA%\<Product>\saves` so Steam Auto-Cloud still works.
3. **Flush on quit.** `before-quit` sends `hw-flush`; the renderer
   persists the run and acks `hw-flushed`. Timeout 1.5s so a hung
   renderer cannot trap the process.
4. **Heartbeat on glass.** HUD shows `SAVED` / `saved Ns ago` on
   desktop so a later crash does not look like the last descent vanished.
   Persist on drop, room enter, wake, pause, every 6s, and when the
   window hides.
5. **Web stays light.** Same overlay, no taskbar, `localStorage` is
   the fallback. Do not fork the game.

---

## Anti-patterns

1. **Copying `live/` into `desktop/`.** Point at the one folder. Two copies
   drift, and the drift is always discovered at ship time. Same rule for
   `live/polyasset/` — do not fork the twins.
2. **`nodeIntegration: true`.** The game does not need Node, and enabling it
   turns any injected string into arbitrary code. Keep the sandbox.
3. **Letting Chromium throttle the background.** `backgroundThrottling: false`
   or an unfocused racer runs at 1 fps and the physics clamps eat it.
4. **Shipping the installer as the Steam depot.** Steam installs; your NSIS
   should not.
5. **Forking the game for desktop.** If a feature needs to differ, branch on a
   runtime flag inside the one codebase.
6. **Silent boot on Windows.** A black window for seconds *is* a crash as
   far as the player is concerned. First paint must be a progress bar.

---

## Checklist

- [ ] `npm start` boots the game from `live/` unmodified
- [ ] Kernel readout says **WASM** (not TWIN) — the `file://` upgrade works
- [ ] F11 fullscreen, window is 16:9 and resizable
- [ ] `npm run dist` produces win/mac/linux artifacts
- [ ] The itch HTML zip still ships and still verifies — **additive**
- [ ] Credits page identical across both paths
- [ ] Boot overlay visible on first paint; Windows taskbar progress on desktop
- [ ] Saves are atomic (`.tmp` + fsync + `.bak`); HUD shows last-saved
- [ ] Quit flushes the run before the process dies

---

## Field notes

- **2026-08-01 (Glacier Aid Call):** Installed electron 43.2.0 and
  electron-builder 26.15.3. The port genuinely required nothing from the game —
  every constraint the itch ship already met (vendored deps, relative paths, no
  server) is precisely what Electron wants. The one meaningful difference is
  that `fetch()` on a local `.wasm` works, so the desktop build runs compiled C
  where the bare-browser build may fall back to the twin.
- **2026-09-09 (Hidden Warmth v0.21):** Windows/Steam/Electron gets crash-safe
  emphasis the web path does not need as badly. Boot bar on first paint,
  taskbar `setProgressBar`, atomic fsync + `.bak`, quit flush, SAVED
  heartbeat. Same `live/` tree; `window.hwDesktop` is the branch. A black
  window is a crash as far as a Windows player is concerned.
- **2026-09-09:** Valve-conformity (review sequence, trailer, gameplay
  shots, AI survey, Machine Verified) lives in
  `CONFORMING_TO_VALVE_PLAYBOOK` v1.2. This playbook wraps `live/`;
  that one is what Valve accepts.
- **2026-09-09 (Hidden Warmth v0.26–v0.30 — facts the 40-line template
  does not contain).** Copying `desktop/main.js` from this playbook's
  original sample will ship a **wrong** Windows build for any cabinet
  with a music HUD or named files. The live Hidden Warmth wrap is the
  reference, not the sample:
  - Window **1280×800** (`minHeight` 540), not 720 — `#music-hud` is 44px.
  - `preload.js` + `contextIsolation` + `sandbox` + `hwDesktop` IPC.
    Save/load/flush/progress are **Promises**. Flip UI `state` before
    `await` or the next key is lost.
  - Filename sanitiser `[^a-z0-9._-]` → `_`. Named journeys:
    `journeys.json` + `journey-<safe>.json` beside `run.json`. Collision
    and a fourth slot are refused. `run.json` is crash insurance, not
    title-J continue.
  - Single-instance lock. `show: false` until `ready-to-show`. F12 only
    when `!app.isPackaged`. F11 fullscreen stays.
  - HUD buttons `tabindex="-1"`. Capture-phase Space on menus. Music
    `getState()` returns `PAUSED` during pause-elevate naming or the
    bed restarts.
  - **Music-weight:** ~125 MB itch zip. `npm run dist` is a RAM event.
    After v0.26 the portable / `win-unpacked/` **lag** `live/` on
    purpose. Dual zips are the ship. Rebuild the wrap in a **named**
    sitting, alone, and KEEP-FOREVER copy the exe beside old ones.
  - PowerShell: no `python -c` f-strings, no `&&`. Temp script or `;`.
  - Agent accents (Freebuff writes the plan and misses the file;
    Claude Code ships itch-only and stacks dist+zip): 
    `TANDEM_WINDOWS_BUILD_UE5_PLAYBOOK` v1.1 §Agent accents.
- **2026-09-09 (Music System vs the exe):** The catalogue player must
  spawn as the **only** music graph in Electron. Web JS needs a click
  and often runs a synth bed under HTMLAudio. The exe: autoplay-policy
  before ready; unpack mp3 from asar; skip `startBed` when
  `WarmthMusic` exists; `openExternal` for service links (no second
  Chromium audio); Media Session; halt on quit. Capstone
  `ELECTRON_CAPSTONE_FROM_JS_PLAYBOOK` §Music System. Hidden Warmth
  v0.31.

---

*Append a dated field note when you improve the process. Do not rewrite
history.*

---

## Reference photographs → 3D geometry

If you are handed a folder of reference JPEGs, read
**`JPEG_TO_3D_PLAYBOOK.md`** before modelling anything from them.

Three things in it save the most time:

1. **Claude can read images directly.** Do not build a relay or a
   describe-it-to-me workaround; hand over the JPEG.
2. **Look at the picture before modelling, not after.** A verbal description
   produced a "backward 4" utility pole that was wrong in three ways at once;
   one glance at the photograph found all three.
3. **Capture observations as PARAMETERS of an existing builder**, never as a
   baked mesh. One photograph upgraded ten pole designs that way.

And write the harness assertion in the same sitting as the fix — on this
project that immediately caught four further defects in code written minutes
earlier.

- **2026-08-12 — polyitch (extra languages, still a browser zip).**
  UE5 does not export HTML5. To impress jam runners with Rust / Zig / Go /
  AssemblyScript / Python / clang kernels *without* replacing the JS client,
  use `D:\DPS Polyglot UE5 Tool\polyitch` (`tools\polyitch.ps1`). Doctrine
  and graft rules: `POLYGLOT_ITCH_PLAYBOOK.md` on both landing pads.

- **2026-08-12 — go-polyglot standing rules (Rider of the Nine Planes).**
  Douglas: every "go polyglot" / "fully showcase the languages" ask is
  additive. Each language does a real job (not a decorative add). JS twin
  for every export. Do not break an existing kernel ABI. If polyitch
  breaks the page, fix the tool. HOW THIS WAS MADE (last in the deck) may
  name languages by job; title/story stay in-fiction. Full doctrine:
  `POLYGLOT_ITCH_PLAYBOOK.md` §Standing rules.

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

- **2026-08-12 — FULL zip is not the itch HTML upload.**
  Douglas: itch HTML playables choke past ~1000 files. After a
  go-polyglot the FULL zip often exceeds that. Upload only `-itch.zip`
  as Kind=HTML. FULL is the archive. Doctrine:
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

## FIELD NOTE — THE WRAP IS A PHOTOGRAPH (Hidden Warmth v0.38–v0.42, 2026-09-09)

**Build it last, and prove it.** `electron-builder` exiting 0 means a wrap was
produced, not that it contains the change you just made. A stale wrap has the
same name, the same icon and nearly the same byte count as a current one.

After every `npm run dist`, grep the packaged asar before copying anything:

```
python tools/verify_exe.py 0.38 beasts.js edgeOpen ROSTER "Career bank"
```

It reads `dist-desktop/win-unpacked/resources/app.asar` for
`export const VERSION = '<v>'` plus a marker or two from the sitting's actual
work, and asserts the portable and the KEEP-FOREVER copy both exist. Run it
**before** the copy — an exe that is wrong is easier to not-copy than to
un-copy.

**The wrap is downstream of the other tools.** Anything that edits
`live/index.html` — notably `polyitch build --graft` — changes what the exe
contains. Sequence a mixed sitting as **polyitch → polyasset → zips → dist**,
each alone, so the photograph is taken after the subject has stopped moving.

**And the wrap is upstream of them, too.** Once `dist-desktop/` exists, any
tool that walks the game tree will see it. polyasset's `detect` counted the
wrap's 58 Chromium `*.pak` locale files as id-era Quake PAKs until the tool
was taught to skip packaging output and sniff the extension. If you add a
tool to this pipeline, give it that skip list on day one.
`POLYASSET_PLAYBOOK` §A build product is never authored art.

**A browser pair is not optional overhead.** The exe cannot be imported,
diffed, or stepped through headlessly. The paired `live/` can: Hidden Warmth's
navigation bug — the rider could not physically cross a chamber mouth, through
nine shipped versions — was found by importing `live/src/game.js` into Node
against a stub canvas, and confirmed as pre-existing by unzipping the last
shipped itch build and running the same trace. Neither move exists in an
Electron-only project. `TANDEM_WINDOWS_BUILD_UE5_PLAYBOOK` v1.2 §The paired
web testbed · §Why the twin is worth its weight.

## 2026-09-19 -- two Electron lessons from Faithful or Fickle 12.20

* **Never let a disk wait land on the main thread.** `ipcMain.handle` callers
  that do `openSync/writeSync/fsyncSync/renameSync` are fine at one write
  per event and catastrophic in a burst; the main process is also the
  window's compositor host on Windows, so a blocked main thread is a frozen
  frame in the renderer. Use `fs.promises` with a per-file chain
  (open -> writeFile -> sync -> close -> rm .bak -> rename -> rename) and
  coalesce on the renderer side (trailing debounce per key, skip unchanged,
  flush on `pagehide` and on the host's flush request, then acknowledge so
  quit is immediate).
* **`protocol.handle` + `net.fetch(file:)` reads asar-packed files through
  JavaScript.** Loose files are zero-copy in the network service; packed
  ones are pumped by the main process. Anything re-fetched during play must
  be either cached in the page or `asarUnpack`ed -- and a per-frame
  `createPattern`/canvas allocation is the kind of thing that hides a
  re-fetch pattern behind a raster cost.


## 2026-09-19 — Riders v7.80: soak from SOURCE before you build the exe

- `perf_soak.mjs --exe <any electron.exe> --app <project dir>` runs the
  unpackaged tree under another project's Electron binary (Glacier's
  `node_modules/electron/dist/electron.exe`). Forty seconds: mean frame,
  long-frame count, heap sawtooth, persistence writes, a screenshot, and a
  `Runtime.evaluate` of `window.__steamExtra` to prove the heavy tier
  manifest really loaded (planes 27 / mounts 74 / beasts 12 / beds 26) and
  that `planeBackdropImg().src` is the plate. Do this BEFORE `electron-builder`,
  which is a RAM event and takes minutes; a bad manifest is a ten-second fix
  from source.
- **Absence is a normal answer, so test presence explicitly.** A heavy tier
  that fails to load looks exactly like the lean build. The probe must ask
  for the count, not for "no errors".

- **2026-09-22 — the fourth zip.** Every Windows EXE build also writes
  `<slug>-vX_YY-win-unpacked.zip` (root folder `win-unpacked/`) to the game
  root: the Steam depot, ready for a clean upload. Full rule:
  `CONFORMING_TO_VALVE_PLAYBOOK` §The fourth zip.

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
Verify the actual packaged EXE, its version and runtime asset/backend loading; retain every required artifact tier.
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

