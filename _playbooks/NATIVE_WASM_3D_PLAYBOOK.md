# Native C/C++ → WebAssembly 3D Playbook

**How to ship compiled C/C++ 3D games in a browser, as an itch HTML zip.**

© 2026 Douglas P. Stoothoff · **Philosophy: additive only.**
Forged on **Glacier Aid Call** (Micro Jam 062), where the ask was "UE5-class 3D
in the browser, in compiled C/C++, that itch will swallow."

**Landing pads — keep in sync:**
`D:\DPS Phaser Projects\NATIVE_WASM_3D_PLAYBOOK.md`
`D:\DPS Unreal Engine Projects\NATIVE_WASM_3D_PLAYBOOK.md`

Related: `WEB_TO_UE5_MODERNIZATION_PLAYBOOK` · `MULTI_ENGINE_REMASTER_PLAYBOOK`
· `ELECTRON_DESKTOP_PLAYBOOK` · `SPLASH_AND_CREDITS_PLAYBOOK`
· `AGENTIC_SESSION_HYGIENE_PLAYBOOK` (package/wasm on a RAM-tight host)
· `POLYGLOT_ITCH_PLAYBOOK` (polyitch — extra languages in the itch HTML zip)
· `POLYASSET_PLAYBOOK` (polyasset — extra file formats in the itch HTML zip)

---

## Vite web trunk boundary

For JavaScript browser clients, Vite may own development and production bundling before this Wasm lane. Build the static web trunk first, then load Wasm additively through fail-soft glue; never make the Vite dev server, a static Wasm import, or a missing optional module a boot requirement. Use relative URLs and `new URL(path, import.meta.url)` so the production tree works inside an itch HTML ZIP.

---

## The one sentence

> **Unreal cannot ship a browser build, so compile your own C/C++ renderer with
> Emscripten against WebGL2 through sokol_gfx, keep the game's arithmetic in a
> shared `.c` kernel that BOTH the web build and UE5 compile natively, and ship
> the result as an ordinary HTML zip.**

**Polyglot:** this playbook owns the *rules kernel* and honest UE-on-web 3D.
Extra languages (Rust / Zig / Go / AS / Python / C#) ride *beside* that
kernel via `POLYGLOT_ITCH_PLAYBOOK`. Do not fold them into the sokol/emcc
path. Do not change a shipping kernel ABI to make room for them.

---

## Read this first: the UE5-on-web question, answered honestly

Every few months this comes back as "can we get UE running in the browser."
The answer, checked 2026-08:

| Claim | Reality |
|---|---|
| UE5 has an HTML5 export | **No.** It does not exist and never did. |
| UE4 had one | **Yes, up to 4.23.** At **4.24** Epic migrated HTML5 *out* of the engine into a community-maintained Platform Extension. |
| The community extension still works | **Partly.** `UnrealEngineHTML5/*` and the livelier `speculativecoder/unrealengine-html5-es3` fork support **UE 4.27.2 (WebGL2/ES3)** and **4.24.3 (WebGL1/ES2)**. **Neither is UE5.** |
| Can we just grab the obsolete UBT? | UBT is not the obstacle. The obstacle is that you must **build the Unreal Editor itself from source** — Epic GitHub access, Visual Studio, CMake, a pinned Emscripten, tens of gigabytes and hours of build — and you land on UE4, not UE5. |
| Pixel Streaming? | Not a build. It is a video feed from a live GPU host. A jam page cannot depend on one. |

**So the honest conclusion:** if the requirement is *compiled C/C++ doing real
3D, in a browser, from a zip*, Unreal is the wrong tool and this playbook is
the right one. If the requirement is *UE's renderer specifically*, that is a
desktop build, and it belongs in the FULL zip beside the web ship (volume one's
dual-path law, unchanged).

**Do not open a conversation with "UE can't do web."** Establish the goal, then
offer this route, which delivers the actual ambition.

---

## The toolchain

One machine-wide install, exactly like the LLVM entry in `TOOLCHAIN_REGISTRY.md`.

### Emscripten SDK

```powershell
git clone --depth 1 https://github.com/emscripten-core/emsdk.git D:\toolchains\emsdk
cd D:\toolchains\emsdk
.\emsdk.ps1 install latest
.\emsdk.ps1 activate latest
```

~700 MB download; it brings its own node and python so it never fights the
Windows Store python alias. **Resident copy is `D:\toolchains\emsdk`.**
`C:\Users\<you>\dev\emsdk` is gone — do not clone it back onto C:.

**Gotcha that will cost you twenty minutes:** on Windows the entry point is
**`emcc.exe`**, not `emcc.bat`. And `.emscripten` uses `$CFGDIR`, so a script
that shells out must set the environment itself:

```powershell
$env:EMSDK       = $Emsdk
$env:EM_CONFIG   = "$Emsdk\.emscripten"
$env:EMSDK_PYTHON = "$Emsdk\python\<ver>\python.exe"
$env:EMSDK_NODE   = "$Emsdk\node\<ver>\bin\node.exe"
```

Verify with a hello-world before building anything real. `emcc hello.c -o
hello.js && node hello.js` must print.

### The header stack — "beefing up clang"

All single-header, all vendored into `tools/native/third_party/`, all
public-domain-or-permissive. This is the obscure-but-excellent set:

| Header | Licence | What it buys |
|---|---|---|
| **`sokol_gfx.h`** | zlib | The whole renderer. One API over WebGL2/GLES3/D3D11/Metal. The reason no JavaScript sits between the game and the GPU. |
| **`sokol_app.h`** | zlib | Window, canvas, main loop, keyboard, mouse, touch — identical on web and desktop. |
| `sokol_glue.h` | zlib | Wires app↔gfx |
| `sokol_log.h` | zlib | Logging both targets understand |
| `sokol_time.h` | zlib | Monotonic timing |
| `sokol_audio.h` | zlib | Callback audio, no dependencies |
| **`HandmadeMath.h`** | public domain | Vec/mat maths without dragging in a maths library |
| **`par_shapes.h`** | MIT | Procedural meshes — spheres, tubes, subdivision. Exactly right for generated worlds. |
| `stb_image.h` | public domain | Image loading |

**Why sokol over the alternatives:** raylib is friendlier but opinionated;
bgfx is more capable but needs a shader compiler in the build. sokol is a
header, has a WebGL2 backend that just works, and its shader story can start as
raw GLSL strings and grow into `sokol-shdc` later. For a jam, sokol wins.

---

## The build

```powershell
emcc aidgl.c -o live/native/aidgl.html -O2 -std=c11 `
  -sUSE_WEBGL2=1 -sFULL_ES3=1 -sMIN_WEBGL_VERSION=2 -sMAX_WEBGL_VERSION=2 `
  -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=134217728 `
  -sEXIT_RUNTIME=0 -sASSERTIONS=0 `
  --embed-file data/track.bin@track.bin `
  --shell-file shell.html -lGL
```

Measured on Glacier Aid Call: **480 KB wasm + 130 KB JS glue**, with 399 KB of
real terrain data embedded. That is smaller than most engines' loading screen.

Notes worth keeping:
- `-sFULL_ES3` + `MIN/MAX_WEBGL_VERSION=2` pins WebGL2. Without the MIN, a
  browser can hand you a WebGL1 context and the ES3 shaders fail at runtime,
  not at build.
- `--embed-file` bakes data into the binary so the page is self-contained.
  Use `--preload-file` instead once assets get large, and accept the `.data`
  sidecar in the zip.
- `-sEXIT_RUNTIME=0` — a `sokol_app` game never returns from main.
- `--shell-file` is how you keep the DPS look; the template needs
  `{{{ SCRIPT }}}` and a `Module` object with a `canvas`.

---

## The architecture that makes this worth doing

**The shared kernel is the whole point.** One `.c` file holds every number the
game is judged on, and it is compiled — never ported — into every target:

```
tools/wasm/<game>_kernel.c
      ├── clang --target=wasm32 -nostdlib   → the JS client's WASM
      ├── #include'd by the native renderer → compiled into aidgl.wasm
      ├── added to the UE5 module           → compiled by MSVC
      └── gcc -DSELFTEST                    → the parity battery
```

On Glacier Aid Call that file owns the handling model, the patient-stability
model, per-era gearboxes, traffic AI and the scoring. Four targets, one truth,
and a battery that proves it.

**Draw the same world both ways.** If a JS client and a native renderer both
exist, they must share the geometry rules — spline form, subdivision, colour
banding. Glacier Aid Call's Catmull-Rom centreline and its
heading-from-geometry rule are implemented identically in `render3d.js` and
`aidgl.c`, with a comment in each pointing at the other. Two renderers that
disagree about where the road is will burn a week.

---

## Anti-patterns

1. **Opening with "Unreal can't do web."** True, useless, and it converts a
   solvable ask into a refusal. Establish the goal first.
2. **Chasing the UE4 HTML5 fork for a jam.** It is a real thing and it is a
   multi-day engine build that lands you on UE4.
3. **`emcc.bat`.** It is `emcc.exe` on Windows.
4. **Forgetting `MIN_WEBGL_VERSION=2`.** Silent WebGL1 context, runtime shader
   failure, an afternoon gone.
5. **Letting the native renderer fork the game's numbers.** The kernel is the
   only place arithmetic lives.
6. **Allocating per vertex.** A fresh struct per vertex in a rebuild loop is
   tens of thousands of allocations a second. Write into reusable scratch.
   (Glacier Aid Call's 5-second stutter was exactly this, on the JS side.)
7. **Shipping without a validate step.** `WebAssembly.validate(fs.readFileSync
   (...))` in node catches a broken link before itch does.

---

## Checklist: is this build healthy?

- [ ] `emcc --version` prints, and hello-world runs under node
- [ ] `WebAssembly.validate()` returns true on the output
- [ ] The kernel's parity battery is green under gcc
- [ ] The page boots with no network beyond its own files
- [ ] `index.html` (or the shell) at zip root, forward-slash entries only
- [ ] Case audit clean — itch serves from Linux
- [ ] The JS client still ships; the native build is **additive**, never a
      replacement (dual-path law)
- [ ] Playbook field note appended if anything here changed

---

## Field notes

- **2026-08-05 (Glacier Aid Call) — packaging freezes the agent host.**
  `package_zips.py` (harness battery + two ~350 MB DEFLATE archives, full-file
  reads) plus mega freeze-recovery sessions repeatedly killed PowerShell /
  Grok on a box with ~5–6 GB free RAM. **Rules for wasm dual-path days:**
  rebuild wasm only when `AC_VERSION` changes; run **one** package alone; do
  not parallel heavy geo/tools during zip; after a crash reconcile VERSION /
  twin / UE kernel / wasm mtime / dual zips before more features. Full census
  and standing rules: `AGENTIC_SESSION_HYGIENE_PLAYBOOK.md`.

- **2026-08-01 (Glacier Aid Call, v0.78):** Established the whole route in one
  session. Emscripten 6.0.5, sokol_gfx on WebGL2, 480 KB wasm. Confirmed the
  UE5/HTML5 position against current sources rather than memory — the community
  fork is real but UE4-only, which is the fact that decides this whole
  question. The shared `aid_kernel.c` compiled into the native renderer with a
  single `#include`, which is the moment the four-target architecture stopped
  being a diagram and started being true.

- **2026-08-04 (Glacier Aid Call, v2.75) — the four-target claim was false and
  nothing checked it.** The UE5 module cannot reach outside its own directory,
  so it carries its own copy of `aid_kernel.c`, and the first line of
  `ACKernel.h` says that copy is "BYTE-FOR-BYTE the file that clang compiles to
  WebAssembly." It had drifted **eighteen kilobytes and fifteen versions**
  behind — and the packager printed *"UE5 payload complete — the same
  aid_kernel.c compiles on all four targets"* on every release for three days
  while it was untrue.

  This is the diagram-versus-reality failure the architecture section above is
  supposed to prevent, and the reason it happened is instructive: **the claim
  was in a comment and the sync was in a habit.** Two fixes, and take both:
  `build_wasm.ps1` now COPIES the kernel into the UE payload as part of
  building it, and `package_zips.py` COMPARES the two files byte for byte and
  **blocks delivery** if they differ. A sync that only happens when somebody
  remembers to run a script is not a guarantee; it is the same promise that
  just failed, restated.

  **Generalisation for any multi-target kernel:** if a file must exist in two
  places, one of them is a build product. Generate it, and verify it at the
  gate. Never maintain it.

- **2026-08-04 — a `#define` is a promise about the future you cannot keep.**
  `AC_ROAD_HALF 4.6f` was correct for a mountain two-lane and became a lie the
  day the freeway arrived: the sim hemmed the player into the middle lanes of
  six with gravel drag, because the only thing that knew how wide the road was
  had been compiled in. The fix is not a bigger constant, it is to make the
  cross-section **state the caller sets** — and to have the module that *lays
  out the lanes* be the one that sets it, because it is the only place that
  knows. Default preserved, so every existing target behaves identically until
  told otherwise.

  Same shape, same session: `#define AC_VERSION`, which had already caused the
  boot screen to read v0.50 on a v1.12 build for a dozen releases.

- **2026-08-04 — ONE position per entity, across the sim/render boundary.**
  The kernel's traffic model is written for a two-lane road and places opposing
  cars 2.4 m away. When the divided highways arrived the renderer was taught to
  draw them across the median — correctly — and the comment beside that code
  said *"nothing about the collision model changes: the kernel still owns the
  lateral it gave these cars."*

  That sentence was the bug. The player was shunted by cars thirty metres away
  that they could not see, on every freeway, for many versions. **Whenever a
  renderer "corrects" a simulated position for display, it has forked the
  entity.** Either the sim learns the new geometry, or — much cheaper — the
  renderer's decision is written BACK through a setter (`ac_traffic_set_lat`)
  so there is exactly one position and the drawn thing is the collided thing.

  Corollary, and it reaches every engine: **nothing collidable may be
  invisible.** The same game had a second, quieter version of this fault where
  a car culled from drawing for falling off the end of the polyline stayed in
  the collision pool.

- **2026-08-06 — THE SAME COMPARISON BUG, A SECOND TIME, AND NOW IT HAS ITS
  OWN PLAYBOOK.** `Beams.prototype.box` in `bridges.js` rejected degenerate
  members with `if (L < 1e-4) return;`. `NaN < 1e-4` is **false**, so one
  non-finite coordinate went straight through the guard and wrote 36 NaN
  vertices into the shared accumulator — which poisoned the bounding sphere of
  the WHOLE bridge, failed every frustum test against it, and printed
  `computeBoundingSphere(): Computed radius is NaN` once per frame for the
  rest of the session.

  This is the field note directly below restated in a different file: **a
  guard written with `<` or `>` does not reject NaN, it admits it.** That it
  has now cost two separate multi-hour incidents in one project is the reason
  it is no longer only an anecdote — see `FAST_FAULT_ISOLATION_PLAYBOOK` §4 for
  the checklist and the grep, and §1 for the birth-tag instrument that located
  it in one run after four wrong theories had been reasoned out by hand.

  Two rules for any multi-target geometry code, and take both:
  **validate at the boundary, not at the crash site** — every function writing
  into a shared vertex buffer `isFinite()`s its arguments and refuses rather
  than writing; and **count the refusals** (`Beams.rejected`) so a future
  defect is visible instead of silent.

- **2026-08-04 — the undefined field that killed five systems silently.**
  `Track` stored its station count as `n`; five call sites read `count`.
  `undefined - 2` is `NaN`, every comparison against `NaN` is false, and so a
  `while (i <= NaN)` loop simply never ran. That one word disabled **every
  bridge in the game**, the camera sightline crane, the camera ground clamp,
  the wild-verge elevation banding and the weather's elevation input — for
  months, with no exception, no console output, and a frame-fault fence right
  there that never fired because nothing ever faulted.

  **In JS, a missing property is not an error, it is a slow leak of NaN into
  every guard written with `<` or `>`.** Two defences, both cheap: publish both
  names when a field is read under two spellings, and have the harness assert
  the FIELD as well as the feature — this project's bridge harness had happily
  passed for months by checking that a line of source existed inside a loop
  that never executed.

### The UE5 conversion, as actually run on 2026-08-04

Verified end to end this session, so the numbers are real rather than
remembered:

```
Engine     UE 5.8
Toolchain  Visual Studio 14.50.35737 (MSVC 14.50.35717), Windows 10 SDK 10.0.22621
Build      Engine\Build\BatchFiles\Build.bat <Target> Win64 Development -Project=<abs .uproject>
Targets    GlacierAidCallEditor  -> UnrealEditor-GlacierAidCall.dll   ~60 s
           GlacierAidCall        -> GlacierAidCall.exe                ~64 s
```

Both targets compiled `aid_kernel.c` **as C** with no changes, alongside
`ACRunSubsystem.cpp` and the UHT-generated `Module.GlacierAidCall.gen.cpp`.
That is the four-target claim actually demonstrated rather than asserted.

**Two traps worth writing down:**

1. **Path length.** The first attempt failed with `OtherCompilationError` and a
   wall of long paths. UBT's intermediate paths are deep and Windows will fail
   them silently-ish. Build from a SHORT root (`C:\Users\<you>\gac_ue\...`),
   never from a temp directory with a long session-id in it.
2. **`Remove-Item` on a short root.** `C:\gac_ue` is refused as a protected
   system path by some shells. Put the build root under the user profile.

**Checklist for the UE side of a shared-kernel game:**

- [ ] `Private/<game>_kernel.c` is byte-identical to the wasm source, and
      something enforces it
- [ ] `Public/<game>Kernel.h` declares **every** exported function — this
      session found the header missing the whole flight model, both weather
      functions, the rally and the frailty setter
- [ ] `extern "C"` around the block, or the link fails on mangled names
- [ ] `.generated.h` is the LAST include in any header with a `UENUM`/`USTRUCT`
- [ ] The static UHT lint runs clean before you spend a minute on a real build
- [ ] Anything the renderer decides about an entity's position is written back
      into the kernel, not kept privately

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

- **2026-08-12 — emsdk left C:.** The machine-wide Emscripten install is
  `D:\toolchains\emsdk` (`EMSDK` / `EM_CONFIG`). Zig, Go, TinyGo, Binaryen,
  and WABT live under `D:\toolchains` too. Rust/rustup and LLVM stay on C:
  (rustup rejects a copied toolchain; every `build_wasm.ps1` hardcodes
  `C:\Program Files\LLVM`). See `TOOLCHAIN_REGISTRY.md`. Do not `winget
  upgrade` Zig/Go/TinyGo or they will try to land on C: again.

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
Drive every advertised graft and compare its results with the JS twin; fallback success does not prove the graft loaded.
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

