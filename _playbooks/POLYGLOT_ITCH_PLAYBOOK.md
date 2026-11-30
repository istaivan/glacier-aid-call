# Polyglot Itch Playbook — extra languages in a browser zip

**v1.2 · 2026-08-12 · born from the rustitch / hybriditch / polyitch sidebar
thread (`D:\DPS Polyglot UE5 Tool\EMSCRIPTEN FOR RUST BUT NOT REALLY.txt`);
standing rules refined on Rider of the Nine Planes; peristaltic loop
enshrined the same day (JS because the frame is a web game; EXE-only
jams are the exception).**

© 2026 Douglas P. Stoothoff · **Philosophy: additive only. The itch zip is
still a web browser game.**

**Landing pads — keep in sync:**
`D:\DPS Phaser Projects\POLYGLOT_ITCH_PLAYBOOK.md`
`D:\DPS Unreal Engine Projects\POLYGLOT_ITCH_PLAYBOOK.md`
`D:\DPS Polyglot UE5 Tool\POLYGLOT_ITCH_PLAYBOOK.md`
Game copies: `<game>/_playbooks/POLYGLOT_ITCH_PLAYBOOK.md`

Related: `WEB_TO_UE5_MODERNIZATION_PLAYBOOK` · `REMASTERING_PLAYBOOK` ·
`MULTI_ENGINE_REMASTER_PLAYBOOK` · `NATIVE_WASM_3D_PLAYBOOK` ·
`TOOLCHAIN_REGISTRY.md` · `SPLASH_AND_CREDITS_PLAYBOOK` ·
`AGENTIC_SESSION_HYGIENE_PLAYBOOK`
· `POLYASSET_PLAYBOOK` (polyasset — extra file formats in the itch HTML zip)

Tool: `D:\DPS Polyglot UE5 Tool\polyitch` · launcher `tools\polyitch.ps1`

**Agents (Claude Code, Grok Build, Aura, Codex, Cursor, any other game LLM):**
read **§Standing rules**, **§The peristaltic loop**, and **§The "go polyglot"
toggle** before you write a line of extra-language code. Do not invent a
new architecture.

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

## 🔭 WATCH FOR BREAKTHROUGHS IN OBNOXIOUSLY HARD LANGUAGES

**Standing instruction, 2026-08-13.** Malbolge is the flagship, but the rule is
about the whole CLASS: **languages that are obnoxiously hard on purpose.**

Every time polyitch touches one — and periodically even when it does not — **go
and look for what has happened since**, rather than relying on what the
assisting model happens to remember. **Not just now: in future, as a habit.**

**Why this rule exists, stated plainly:** an LLM's knowledge has a cutoff, and
Malbolge is a field where a single person's project can move the whole state of
the art overnight. The gap between "what the model recalls" and "what is true
this month" is exactly where a breakthrough hides. **Assume the internet knows
something you do not.**

### What to actually look for

- **A new assembler or compiler.** The single highest-value development. Anyone
  publishing a better "higher-level language → valid Malbolge" path moves us
  several rungs up the ladder at once.
- **A new general technique** for gaining control of the machine — successors
  to the published cryptanalysis.
- **Anything running non-trivially in Malbolge.** A LISP interpreter was the
  bar as of this writing; if that bar has moved, our ladder should move with it.
- **Malbolge variants** (Unshackled and its descendants) where a technique
  transfers back to base Malbolge.
- **AI-assisted results specifically.** As of 2026-08-13 there is no evidence
  language models write Malbolge usefully — it is adversarial to exactly what
  they are good at. **If that has changed, it changes this whole section**, and
  it is the first thing to check.

### How to use what you find

1. **Attribute it.** Name the person and the artefact in the header of whatever
   we build, and in the game's splash page. This project uses other people's
   solved problems and says so.
2. **Verify the licence per artefact**, never by assuming the culture is
   permissive. Where it cannot be established, **implement from the published
   DESCRIPTION rather than copying the code**, and record that choice.
3. **Re-date the roadmap's confidence table.** Every attribution there carries
   a confidence mark; a check that confirms or corrects one is real work and
   should be recorded as such.
4. **Move the ladder.** If a rung became easy, take it. If a new rung appeared
   above the top of the ladder, add it.

### WHEN YOU FIND ONE: BRING IT AS A SURPRISE

**This is the point of the whole rule.** A breakthrough found is not a chore to
log — it is **a present to hand the user**:

> *"Someone cracked X since we last looked. We can add it to polyitch now."*

Say it that way, unprompted, the moment it is true. The watch exists so that a
capability arrives as **good news with a plan attached**, not as a research
task the user has to commission. Lead with what it unlocks, name who did the
work, and say what it would take — a weekend, a rung, a whole ladder.

**And if the answer is that nothing has changed, say that too, briefly.** A
watch that only ever reports good news is a watch nobody can trust the silence
of.

### THE WATCHLIST — the class, not just the flagship

These are the languages where somebody else's breakthrough is worth the most to
us, because in each the difficulty IS the point. Ranked by what a breakthrough
would buy this project:

| Language | Why it is obnoxious | What a breakthrough would unlock |
|---|---|---|
| **Malbolge** | self-encrypting, address-dependent semantics, designed to be unprogrammable | everything on the ladder above |
| **Malbolge Unshackled** | the unbounded variant — properly Turing-complete and therefore properly worse | real computation, not just output |
| **Piet** | programs ARE bitmap images; control flow is colour transitions | **perfect fit for the VISUAL RULE — a Piet program is already a picture.** Arguably the single best candidate in this table for this project |
| **Hexagony** | hexagonal grid, six memory edges, wrapping execution | genuinely novel visualisation |
| **Unlambda** | pure combinators, no variables, call/cc | a functional brag beside Grain's |
| **Fractran** | a program is a list of fractions; execution is multiplication | tiny programs, enormous behaviour — a beautiful splash |
| **INTERCAL** | `COME FROM`, and a compiler that rejects code for being insufficiently polite | comedy, and it is genuinely period-appropriate for a game about a Guild |
| **Whitespace** | only spaces, tabs, newlines are significant | a source listing that appears blank is its own joke |
| **Befunge / Brainfuck** | *not* on this list — both are well-solved and easy to target | — |

**Piet deserves special notice**, because it satisfies the visual rule *by
construction*: a Piet program is a PNG, so shipping one means shipping an image
that is simultaneously art and executable. If any language in this table is
picked up before Malbolge is finished, it should probably be that one.

**The same instinct applies to every ordinary language in the tool** —
toolchains move, targets change, and a flag that was required last year may be
gone. But the hard languages are where it matters most, because their
difficulty is the entire product, and therefore where somebody else's solved
problem is worth the most to us.

## 👁 THE VISUAL RULE — A GRAFT MUST BE SEEN TO COUNT

**Doctrine, 2026-08-13, prompted by Malbolge.**

> **A grafted language that does its work somewhere invisible has not earned
> its place.** If a player cannot SEE the thing the language did, the graft is
> indistinguishable from no graft — and, worse, indistinguishable from a claim
> that was never true.

This began as a rule about Malbolge specifically: it must not end up as an
obscure corner of a database or a checksum nobody looks at. But it generalises,
and it should:

- **Malbolge** — must drive something ON SCREEN. The best candidate is the
  self-modifying memory visualiser, because Malbolge encrypts each instruction
  after executing it and therefore **visibly eats itself as it runs** — an
  artefact no other language in this tool can produce.
- **Every other graft** — should be traceable to something the player can point
  at. Rust's Assay Office prints certificates; Odin's Chancery has a column in
  the standings; D's Roll of Arms draws the banners; Grain's Code decides
  whether a deed broke a stricture and says so in the log.

**The test to apply before adding a language:** *what will a player SEE that
they would not have seen otherwise?* If the honest answer is "nothing, but the
numbers are computed more elegantly", the graft is not wrong — but it is not
finished either, and the roadmap should carry the visible half as an open item
rather than quietly calling it done.

**This is the same instinct as the citation gate**, applied one layer out. The
gate asks *can you name the trick?* The visual rule asks *can you point at the
result?* A language that passes the first and fails the second is a language
whose contribution nobody will ever believe.

## ⚖ THE TWO GATEKEEPERS — ask both questions at once, always

**Doctrine, 2026-08-13.** Nim was blocked by Windows Defender. The right
response was not "work around Defender" and it was also not "shelve Nim" — it
was to notice that **Defender is only the first of two gatekeepers**, and that
we had been about to discover the second one later, painfully, after the work
was already done.

> **THE STANDING QUESTION.** Whenever a candidate language is questionable to
> Defender, immediately ask: **does itch.io dislike it for the same reasons?**
> Assess both gates BEFORE adopting the language — never piecemeal, never one
> and then the other.

They are not unrelated hurdles that happen to both apply. They are **the same
underlying property of the artifact**, read by two different scanners:

| The property | Defender reads it as | itch.io / the browser reads it as |
|---|---|---|
| unsigned bundled compiler binaries | PUA in the toolchain archive | a flagged file inside the uploaded zip |
| a runtime shape malware adopted | generic heuristic detection | the same engines run on upload scanning |
| a self-extracting or packed payload | packer heuristic | refused or quarantined on download |
| an executable that writes executables | dropper behaviour | SmartScreen warning on the player's machine |

**The asymmetry that usually saves us, and must be confirmed rather than
assumed:** we ship **`.wasm`**, not a Windows PE. A `.wasm` is data executed by
the browser's sandbox — it is not scanned as a program, and the heuristics that
flag Nim- or Go-compiled *native* binaries do not apply to it. So a language
whose TOOLCHAIN Defender dislikes can still be perfectly safe to SHIP.

That distinction is the whole reason this checklist exists: **a toolchain
problem is not a shipping problem, and they must be judged separately.**
Rejecting a language because its installer tripped an AV is as wrong as
adopting one without checking what lands in the player's download.

### THE CHECKLIST — run all five before adopting any language

1. **Toolchain gate.** Does the compiler install without tripping Defender?
   If not: is there a *source bootstrap* (the honest fix), or does it need a
   scoped exclusion (**the user's decision, never the agent's**)?
2. **Artifact gate.** What actually lands in `-itch.zip`? If it is only
   `.wasm` + `.js`, the AV question is very likely moot — **confirm it, do not
   assume it.**
3. **The FULL and ARCHIVE_FULL zips.** These carry *source and compiler dumps*.
   If the language's build litters `.exe`, `.dll`, `.pdb` or packed
   intermediates into the tree, **those ride along into an upload** and are
   exactly what an upload scanner objects to. Check what the build leaves
   behind, and exclude it from the zip if it is not needed.
4. **The player's download path.** A browser download that trips SmartScreen is
   a player who never plays. This applies to `_FULL.zip` and
   `_ARCHIVE_FULL.zip` as much as to the playable build.
5. **The honest fallback.** If a gate genuinely cannot be cleared without
   weakening a security control, **the language does not get adopted this
   round** — it gets a roadmap entry saying precisely which gate stopped it and
   what would clear it. That is a result, not a failure.

**Never:** disable real-time protection, add a blanket exclusion, or source a
toolchain from an unofficial mirror because the official one was flagged. A
mirror that a scanner likes better is a worse supply chain, not a better one.

**Applied to the current candidates:** Odin cleared both gates on 2026-08-13
(clean install, and it emits nothing but `.wasm`). Nim is stopped at gate 1
only — its wasm output would almost certainly clear gates 2–4, which is why it
stays a live candidate rather than a rejected one. **D (LDC) and Grain are the
recommended next pair precisely because they are expected to clear gate 1
without anyone having to make a security decision.**

## Launcher field note — Windows sandbox invocation

The documented `tools\polyitch.ps1` launcher is authoritative: it prepares the Rust/toolchain PATH and runs the compiled release/debug executable. Do not infer that a missing Bash working-directory launcher is a permission denial. `ENOENT` means the configured host executable was not found. Probe the existing `polyitch\target\release` or `target\debug` binary, or invoke Cargo from the repository root only when a build is explicitly authorized; never rebuild or modify the sibling tool merely to test access.

Polyasset’s analogous Python workaround is package-based (`PYTHONPATH` plus `python -X utf8 -m polyasset`), not direct execution of `__main__.py`. Keep this distinction in field notes so a sandbox path issue does not become a false tool failure.

## Vite web trunk (shared DPS default)

For new or greenfield browser games, use Vite as the local development and production-build layer around the existing JavaScript client. Vite is a build tool, not a replacement for Three.js, Phaser, the static itch shell, or polyitch: keep `index.html` as the browser entry, use relative asset paths, and emit a self-contained `dist/` tree before grafting extra-language modules. `npm run build` is the production proof; `npm run dev` is for local iteration only. Keep the JS client and JS twins authoritative and fail-soft if a polyitch module is absent.

Minimal project contract:

```text
package.json: vite + the existing web runtime
index.html: root entry
src/: authored web client
public/: copied static assets when needed
vite.config.*: only when a project needs explicit base/worker settings
dist/: generated ship tree; never hand-edit
```

Use `base: './'` when the built page must work from an itch HTML zip or a filesystem-relative staging directory. Do not assume a Vite dev-server URL exists on itch. Run polyitch against the authored project, then package the built `dist/` output with `index.html` at archive root and forward-slash entries. Keep `node_modules/`, caches, and compiler outputs out of lean playable zips.

**Vite and polyitch boundary:** Vite bundles the web trunk; polyitch grafts optional Wasm/language modules beside that trunk. Do not let Vite statically import every optional backend, because one missing module can parse-fail the page. Use dynamic imports and `new URL(relativePath, import.meta.url)` for generated Wasm assets.

---

## The one sentence

> **UE5 does not ship a browser build. The itch zip is JavaScript. Extra
> languages (Rust, Zig, Go, AssemblyScript, Python, clang kernels, C via
> emcc) compile to Wasm and ride *inside that same zip* so jam runners see
> more than C / C++ / C# — without ever pretending Unreal exported HTML5.**
>
> **We talk and write features in JS because the frame is a web game.**
> That is the default for this house. The exception is a jam that says
> **no web game — it has to be an EXE.** Then the front-foot is the
> native trunk, not JS. See §The peristaltic loop.

The EXE exception is *jam-time* (must ship a native binary). The
*long-term* Electron / Steam wrapper is different: it is floor 3, it
points at the same `live/` folder, and it is not a reason to abandon
the web ship. UE5 stays the parallel native path Douglas already
makes. Asset bytes for all three floors are `POLYASSET_PLAYBOOK`
§The three floors. Language bytes stay this playbook.

---

## Standing rules for every "go polyglot" (all future DPS games)

Douglas P. Stoothoff. These are **common to every** "go polyglot" /
"fully showcase the languages" / "polyitch this game" ask. They outrank
convenience. They do not outrank an explicit user deletion order.

### MUST

1. **Additive only.** Add modules, pages, jobs, files. Do not delete the JS
   client, a shipped zip, a kernel ABI, or a working path to make room.
2. **The playable page stays the game.** `live/` or `ItchWeb/` still boots
   offline. Superficial loop, controls, and harness behaviour stay the same.
   New work is *on top*.
3. **Each language does a real job.** Not a decorative `add(1, 1)`. Map the
   language to what it is good at *and* to the game's remaining vision
   (ROADMAP / playbooks / AGENTS). A 20-line Zig `add` is only the fallback
   when doctor finds **no** extra-language sources.
4. **JS twin for every export.** `live/src/polyglot.js` (or this game's
   equivalent) answers if Wasm is late, missing, or throws. The game must
   play identically either way. Same doctrine as the kernel twin in
   `NATIVE_WASM_3D` / `REMASTERING`.
5. **Do not break an existing kernel ABI.** New integers go in a **new**
   `tools/wasm/*_poly_kernel.c` (or similar). Leave `*_kernel.c` and its
   harness alone unless the user asked to change the rules.
6. **If polyitch stumbles, fix the tool *and* this playbook.** Every
   present or future problem using polyitch is a recursive improvement
   of *both*: the CLI/glue/backends *and* this document (and a one-line
   pointer in the sister playbooks). Do not patch only the game and
   walk away. Do not "simplify" by deleting a language or replacing
   `live/`. See §The playbook and the tool grow together.
7. **`doctor` first, then `build --graft`.** Show the summary box. Do not
   open Mixcraft, Unity, or the UE editor for this. **Console over GUI,
   always** — see §Console over GUI.
8. **KEEP-FOREVER.** New zip beside the last one. Never `rm` a prior
   `*-itch.zip` / `*_FULL.zip` / `*_ARCHIVE_FULL.zip`.
9. **The HTML zips just work as Kind=HTML.** `index.html` at the archive
   root, forward slashes. A player clicks Play in a browser. Every extra
   language is fail-soft; the JS client is the game even if a `.wasm` 404s.
   Glue-relative fetches (below) are what make the languages *actually*
   load on itch, not only locally.
   Three designations, third only when it must exist:
   `-itch.zip` = lean playable, source-denuded.
   `_FULL.zip` = same playable + authored source, **≤ ~1000 files**, Kind=HTML.
   `_ARCHIVE_FULL.zip` = the **full blossoming** of the tree (playable +
   source + dumps). **Not bound by the ~1000-file cap.** Not Kind=HTML.
   Emit it only when that complete tree has more files than FULL *and*
   would exceed the cap. If FULL already *is* the blossoming, do not
   bother with the third designation.
10. **Version the way this house always does.** Increment =
    `0.01 × magnitude` of the change set. Put the new number in the
    **same title-screen spot** the pre-polyglot build used (usually
    `VERSION` in `screens.js` / the attract title, drawn as `v{VERSION}`).
    Do not invent a second version on a polyglot badge. Then ship the
    itch zip and the `_FULL` zip from that same `VERSION`, plus
    `_ARCHIVE_FULL` only when FULL cannot hold the complete tree.
    **A first go-polyglot is an abrupt, modestly impressive jump** — not
    a +0.01 "we added a .wasm" bump. Count every extra language and the
    graft as real magnitude (cross-cutting / foundational: typically
    **+0.08 to +0.15**). Single-language or UE5-only work stays on the
    small end of the same scale. Later polyglot polish can be ordinary
    0.01 × items. **Do it and say so:** write the arithmetic in the
    ROADMAP interaction log (`+0.10 = 0.01 × 10`, and that it is a
    go-polyglot increment). Do not only change `VERSION`. See
    §Versioning a go-polyglot.
11. **New installs live on D:.** C: was emptied on purpose. When tweaking
    polyitch — or installing *any* other tool this work needs — unpack
    under `D:\toolchains\<name>` (or `D:\DPS Polyglot UE5 Tool` for the
    packager itself). Probe `TOOLCHAIN_REGISTRY.md` first. Do not
    `winget install` a SDK onto C:. Rustup/LLVM already on C: stay
    there (they reject a copy); everything *new* is D:.
    **Keep C: above 150 GB free.** Measure first. A small default
    install on `C:\Program Files` still counts.
    **Obviously do not put a brand-new ~50 GB anything on C:** (a second
    UE, a full emsdk, a VS workload, a wasm-tools dump). That undoes the
    space we just got back and it upsets the user. If it is large, it
    is D: or it is a conversation. Never a silent C: install.
12. **Line-count block on every DPS game.** Not just this one. The main
    living MD (`ROADMAP.md`, or the game's equivalent) carries a
    per-language table **at the top**, in the same spot, between
    `<!-- LINECOUNT:START -->` and `<!-- LINECOUNT:END -->`. Every
    language that is actually in the tree is a row — including every
    extra language a go-polyglot added (Rust, Zig, Go, AS, C, C++, C#,
    Python, …). Hand-written total, then generated / docs / data, then
    **GRAND TOTAL**. Regenerate every version (`tools/linecount.py` or
    the game's copy). Do not hand-edit the block. Do not move it. See
    §Line count (every DPS game).
13. **Peristaltic after the graft.** The frame is a **web game**, so we
    talk and write new features in **JS first** — casual chat, agent
    writing in tandem (Grok in the PowerShell app, Claude, Aura, whoever
    is in the seat). That JS is the front-foot. Then a **fresh sweep**
    looks for targets of opportunity, and those distillates are written
    in the flashy languages on the new version. JS twins stay. Do not
    halt a feature conversation to rewrite it in Zig first.
    **Exception:** the jam says **no web game, it has to be an EXE.**
    Then the front-foot is the native trunk (UE5 C++/C#, desktop
    build), not JS. See §The peristaltic loop.

### NEVER

- Replace `live/` or `ItchWeb/` with Bevy / Pixel Streaming / a new HTML shell
- Compile UE `Source/*.cpp` with emcc (that is UBT's job)
- Static-`import` every language's JS in one glue file (one missing file
  parse-fails the page — that is subtractive)
- Let one backend failure abort the other backends (except when it is the
  only backend)
- Put "compiled from Rust+Zig+Go" on the **title, story, Library, or HUD**
- Invent `C:\Users\…\dev\emsdk` — compilers are in `TOOLCHAIN_REGISTRY.md`
- Touch the original highest-version harness to "make polyglot work"
- Install a new compiler, workload, or SDK onto **C:** because it is
  "easier" or because C: now has free space. That space was reclaimed.
  Burden stays on **D:**.
- Drop a brand-new ~50 GB tree on C: (UE, emsdk, VS, wasm-tools, or
  "I'll just winget it"). That upsets the balance we just achieved
  and it upsets the user. Large = D: or ask.
- Invent a JS web client because "the playbook says talk in JS" when
  the jam **forbade web games** and required an EXE. The frame is
  what chooses the front-foot. See §The peristaltic loop.

### Fail-soft glue (tool vision — do not regress)

`polyitch_glue.js` MUST:

- load each module in its own `try/catch`
- use **dynamic** `import()` for rust / cpp / csharp / python JS
- load TinyGo `wasm_exec.js` as a **classic script**, not an ES import
- always set `window.polyitch` (empty `{ modules: {} }` on total failure)
- keep `console.log('[polyitch] loading modules:', [ ... ])` valid JS
  (an array, not a broken string)
- resolve raw `.wasm` fetches with `new URL(url, import.meta.url)` so an
  itch zip (`index.html` at the archive root) finds `polyitch/pkg-*/`.
  A page-relative `fetch('pkg-clang/…')` 404s on itch.

Python loader paths are relative to the loader file (`import.meta.url`),
not the page. C# `dotnet publish` gets **stripped** `\\?\` paths. C++
emcc passes `EXPORT_ALL=1`. Go builds from `go/` when `go/main.go` exists.
Rust also looks in `rust/target/`.

### Itch HTML zip just works (every future DPS game)

A "go polyglot" that cannot be uploaded as the usual itch HTML zip is not
done. This is independent of which languages you added.

| Check | Pass looks like |
|---|---|
| Kind | HTML. Player clicks Play. No download, no Pixel Streaming. |
| Layout | `index.html` at zip root. Paths lowercase, forward slashes. |
| Glue fetches | `new URL(url, import.meta.url)` so `polyitch/pkg-*/` resolves when the page is `/index.html`, not `/polyitch/`. |
| Fail-soft | One 404 / one failed `dotnet` / a missing Pyodide CDN cannot blank the canvas. |
| Version | Same title-screen coordinate as before the graft. `0.01 × magnitude`. First go-polyglot is a **large** bump (+0.08–0.15), not a timid +0.01. |
| Zips | `*-itch.zip` **and** `*_FULL.zip`, keep-forever. `*_ARCHIVE_FULL.zip` only when the complete tree exceeds ~1000 files. The project's `package_zips.py` (or equivalent) is the ship step, not `Compress-Archive`. |
| Itch upload | **`-itch.zip` and `_FULL.zip` are Kind=HTML.** Lean playable vs source-included presentation (≤ ~1000 files). **`_ARCHIVE_FULL.zip` is the full blossoming** — not Kind=HTML, **not bound by the 1000-file cap**. If FULL already *is* that blossoming (complete tree ≤ 1000), ship only the two HTML zips. |

`polyitch serve` is for checking Wasm MIME locally. Itch is the real host.

### Versioning a go-polyglot

Same formula as every other DPS bump: **`0.01 × magnitude`**. The
difference is what you count as magnitude.

| Kind of change | Typical increment | Sounds like |
|---|---|---|
| UE5-only or one-language tweak | +0.01 – +0.03 | a note |
| Isolated feature, still one trunk language | +0.02 – +0.05 | a step |
| **First go-polyglot** (several extra languages grafted, JS twins, itch zip still Plays) | **+0.08 – +0.15** | a real version — modestly impressive |
| Full showcase + remaining vision in the same sitting | toward the top of that band (Rider: 1.40 → **1.50**) | the zip changed character |
| Later polyglot polish (glue path, one more language, playbook note) | +0.01 – +0.03 | ordinary |
| **Peristaltic sweep** (JS feature already plays; distillates into extra langs) | +0.01 – +0.03 | ordinary, unless the distillates are large |

Do **not** under-count the first graft because "the JS client is still the
game." That is the point of additive work, not a reason to hide it in
+0.01. The title `v` should move enough that a jam runner notices. It
should not jump an era (+0.20+) unless the design really did.

**Say so, do not only do it.** The bump is incomplete until the living MD
states, in the same interaction:

- the new `VERSION`
- the arithmetic (`+0.10 = 0.01 × 10`)
- that this increment *is* the go-polyglot (first graft / full showcase)
- the line-count block refreshed in the same spot

A silent `VERSION = '1.50'` with no ROADMAP sentence is a missed step.

### Line count (every DPS game)

This is house convention, not a Rider-only flourish. **Every** future
DPS game — polyglot or not — keeps the same block, in the same spot, at
the start of its main living MD (`ROADMAP.md` after the title /
philosophy blurb, before the design canon). After a go-polyglot, every
extra language is a row. A zip without a fresh block is not shipped.

**Directly beneath it: the polyasset brag-board.** If the game has had a
go-polyasset, a second generated block sits immediately under
`<!-- LINECOUNT:END -->`, between `<!-- POLYASSET:START -->` and
`<!-- POLYASSET:END -->`. It lists the **unusual formats** in the zip by
extension (`.doa`, `.tld`, `.ndc`, …) with counts and a sentence on why
each was worth making, plus what polyasset **derived** rather than
converted, plus what was **dropped as brag**. Regenerated the same way
this block is — `polyasset inventory --path <game> --write`, never
hand-edited, never moved.

**Code first, then the formats.** The ordering is deliberate and the
ordering is the joke: the line count brags about what we wrote, and the
board underneath brags about what shape we wrote it into. Do not put the
board above the line count, and do not merge them. A game with no
polyasset pass simply has no second block — an empty one brags about
nothing. Full doctrine: `POLYASSET_PLAYBOOK` §The brag-board.

```
<!-- LINECOUNT:START -->
## Line count — vX.YY
| Language | Lines | Files | What it is |
| HAND-WRITTEN CODE | **N** | **F** | every language above |
| Generated / Documentation / Data | … | |
**GRAND TOTAL: …**
<!-- LINECOUNT:END -->
```

`tools/linecount.py` (copy from Rider, or the game's own) rewrites that
span. `package_zips.py` runs it last and refuses a stale block. Count
authored code; exclude `vendor/`, `_playbooks/`, generated `polyitch/`
outputs; do not double-count a kernel copied into `ue5/`. When you add
Zig/Go/Rust/AS/C#, add the extension to `LANGS` so the row appears.

This is the same rule `REMASTERING_PLAYBOOK` already states as a
delivery note. Going polyglot does not invent a new ledger — it fills
more rows.

### Two tools, one file budget

polyitch is not the only thing grafting into the runnable build.
**polyasset** grafts extra *file formats* into the same zip, and it is the
expensive one: a naive convert writes four files per still and three per
sound. A 200-still game is +800 files by itself.

The itch Kind=HTML ceilings polyitch already checks:

| Ceiling | Warn | Cap |
|---|---|---|
| File count | 800 | **~1000** |
| Total size | 400 MB | **500 MB** |
| Single file | — | 150 MB |

`_ARCHIVE_FULL.zip` is **not** Kind=HTML and may blossom past all of them.

**The shared ledger.** Both tools write a row into `.polybudget.json`
beside `index.html` — `{ "tools": { "polyitch": {...}, "polyasset": {...} } }`.
Writing your row never drops the other's. A missing or corrupt ledger is
ignored, never fatal: it is advisory, and neither tool owns the build.
`polyitch` writes its row and prints the combined headroom after every
package (`src/budget.rs`); `polyasset budget --path <game>` prints the
same view (`polyasset/budget.py`). Both sides have tests asserting they
can read what the other writes.

**Run polyitch first** when both are going to run. Languages are cheap
and the count is stable, so polyasset can then size its mode against real
headroom:

- **> 400 files spare** → polyasset can convert loose.
- **100–400 spare** → `polyasset convert --pack` or `--best`.
- **< 100 spare** → `--pack --best --why better`, and expect overflow to
  `polyasset_archive\` (project root, outside the web root) → ARCHIVE_FULL.

**Nag early on both ceilings**, not at the wall — 800 files and 400 MB
are the lines, and the message should say how much is left.

**The archive cannot hurt the other two zips** — `_ARCHIVE_FULL.zip` is
built from a different file set, so growing it adds nothing to
`-itch.zip` or `_FULL.zip`. Say so *only after checking* that the
overflow really is outside the shipped web root; if it is not, it is
counting against both caps and that is the thing to report instead.
polyitch verifies this before printing either message.

Full doctrine: `POLYASSET_PLAYBOOK` §Two tools, one file budget.

### Prior versions (and how to date a tool you find)

**The counterweight to recursive improvement.** §The playbook and the
tool grow together says polyitch changes on *every* game it touches. That
is the point — and it is exactly how you get *"these tools used to work
great, now there's a runaway worsening."* Eager self-improvement,
compounded over a dozen games, with nothing to diff against.

So the tools keep `prior versions\` the same way the games do.

```powershell
python "D:\DPS Polyglot UE5 Tool\tools\snapshot.py"  "why-i-froze-it"
python "D:\DPS Polyasset UE5 Tool\tools\snapshot.py" "why-i-froze-it"
```

- **Snapshot AFTER `cargo test` passes**, never before you start. The
  shelf is for *verified-good* states.
- **Never overwrite, never delete one to tidy up.** KEEP-FOREVER applies
  to the tool's own history, not only to a game's zips.
- Source only — `target\` is build output and is gigabytes.

**Paleontology.** `polyitch/CHANGELOG.md` is the stratigraphic column,
newest layer on top. Every entry must say what changed **and what was
wrong before it**; that second half is what lets an agent date a polyitch
it did not build. Diagnostics:

| If you observe… | You are at or after |
|---|---|
| A missing JS file parse-fails the whole loader | **before 0.1.1** |
| `window.polyitch` unset when Wasm dies | **before 0.1.1** |
| Limits checked with no idea polyasset also grafted | **before 0.1.2** |
| `src/budget.rs` present · `.polybudget.json` written | **0.1.2+** |
| `polyitch --version` | authoritative — trust it over the rows above |

**When you suspect a runaway:** find the nearest `prior versions\` zip,
unzip it *beside* the live tree (not over it), run `cargo test` against
both, diff the module the CHANGELOG blames for that layer, and write down
what regressed and how you spotted it. Do not "simplify" by deleting a
language, a backend, or a fail-soft path.

Polyasset keeps the identical discipline — `POLYASSET_PLAYBOOK`
§Prior versions, with its column in `ROADMAP.md` §1.

### Console over GUI

Douglas P. Stoothoff, for **both** polyitch and polyasset. The rule that
reads "do not open Mixcraft, Unity, or the UE editor" is not about those
three programs. It is the general rule:

> **If a job has a command-line version, run that.** Heavy desktop UIs
> eat RAM to open, are clunky and slow to drive, and push a lot of
> pixels through the agent for very little information. The CLI is
> sleek, quiet, low-bandwidth, scriptable, and it leaves a log.

This is a **host-health** rule as much as a taste one. See
`AGENTIC_SESSION_HYGIENE_PLAYBOOK` — free RAM in single digits is an
early-warning sign, and a GUI opened "just to check something" is the
cheapest thing to not do. Never wait on a Unity robocopy or a Mixcraft
hydrate to run a graft; polyitch does not need them.

| Instead of opening… | Run |
|---|---|
| Mixcraft / any DAW | `ffmpeg`, `sox` on `D:\toolchains` |
| Unity / Godot editor | the engine's own CLI / batch mode, or `MULTI_ENGINE_REMASTER_PLAYBOOK` |
| The Unreal Editor | UBT / commandlets, or `polyasset bridge` for asset staging |
| Photoshop / GIMP | `polyasset encode` / `decode`, Pillow, `cwebp`, `oxipng` |
| Visual Studio (to build one thing) | `clang` / `wasm-ld` / `cargo` from `D:\toolchains` |
| A zip GUI | the project's packager script — never a bare `Compress-Archive` for itch |
| A browser devtools session | a headless check that leaves a log |

**When a GUI is genuinely the only way** — a visual judgement call, a
one-off manual art pass, licensing with no CLI — say so plainly, do the
smallest possible thing, and close it. Do not leave it open across a
package or a build.

Identical doctrine: `POLYASSET_PLAYBOOK` §Console over GUI.

### The playbook and the tool grow together

**This is the point of the tool, not a footnote to it.**

This playbook is not finished. Neither is `D:\DPS Polyglot UE5 Tool`.
Douglas's standing order: **each time we stumble using polyitch — now
or on a future DPS game — improve both, in the same sitting.**

And not only on a stumble. **Every game polyitch is used on is one of
these recursive-improvement cycles — the first time and every subsequent
time.** A game is not merely a consumer of polyitch; each real game is
the occasion on which polyitch gets better, because a live rules kernel
and a real `index.html` are the only things that find the gaps a
synthetic fixture never will. **Expect to ship a tool improvement on
every go-polyglot.** A sitting that grafted a game and changed nothing in
`D:\DPS Polyglot UE5 Tool` is the suspicious one.

Its sibling `POLYASSET_PLAYBOOK` §The playbook and the tool grow together
carries the identical doctrine for asset formats. **The vision is the
same for both tools.**

| We hit… | Also do… |
|---|---|
| Glue 404 / parse-fail / one language killing the page | Fix `polyitch/src/glue.rs` (or the backend). Append a dated field note **here**. |
| A language compiled, packaged, and never asked (the twin answers) | Fix glue/backends **and** `doctor` honesty debt. Rider v5.55 / polyitch 0.1.12: WASI + `odin_env` in generated glue; adopt sibling Grain `.wasm` and committed `c/*.wasm`; a `.wasm` in `pkg-*` the glue never fetches is a named debt. Do not treat a green compile as a live graft. |
| A compiler flag, path, or `\\?\` gotcha | Fix the backend. Add one line to §Fail-soft glue or `TOOLCHAIN_REGISTRY`. |
| An itch zip that does not Play | Fix the packager/glue. Update §Itch HTML zip just works. |
| A language with no honest job | Do not ship `add(1,1)`. Update §Default language → job map if you found a better default. |
| A sister playbook that still says the opposite | One pointer there. Do not fork a second polyglot doctrine. |
| "We need a new compiler / workload / SDK" | Probe `TOOLCHAIN_REGISTRY.md`. If missing, unpack on **`D:\toolchains`**, never C:. If it is tens of GB, it is *certainly* D: — or you stop and ask. Then note the path in the registry *and* here. |

**How (so any LLM does it the same way):**

1. Fix the tool until *its* vision works (graft, fail-soft, Kind=HTML).
2. Append a dated field note to **this** playbook. Do not weaken MUST/NEVER.
3. Sync the three landing pads (`D:\DPS Polyglot UE5 Tool`,
   `D:\DPS Phaser Projects`, `D:\DPS Unreal Engine Projects`) and the
   game's `_playbooks/` copy. `tools\update_playbook_refs.py` is the belt.
4. One field-note bullet on the sister playbooks that already point here.
   Do not rewrite their jobs.
5. **Any install that sitting needs goes on D:** (`D:\toolchains\<name>`).
   This applies to polyitch *and* to any other tool the stumble required.
   C: is not the overflow disk. A brand-new ~50 GB install on C: is a
   failure of this step, not a judgement call.

A game-only workaround that leaves polyitch and this file stale is a
missed step, not a ship.

### Default language → job map

Use this unless the game's ROADMAP names a better fit. The job must be
something the **player can notice** (or a number the game already needed).

| Language | Detects | Default job |
|---|---|---|
| **clang** (existing `*_kernel.c`) | `tools/wasm/*_kernel.c` | Leave it. Rebuild only. Do not change ABI. |
| **clang** (new `*_poly_kernel.c`) | same glob | New integers: feeling, chances, ranks, contract values |
| **zig** | `zig/main.zig` | Hash, slots, feeling, "does this seed have an X" |
| **rust** | `Cargo.toml` (not polyitch's) | Deterministic geometry / name parts / affixes |
| **go** (TinyGo) | `go/main.go` | Sentences: death lines, inscriptions, dispatches |
| **as** | `assembly/index.ts` | HUD rows, formation, small typed math |
| **cpp** (emcc) | `cpp/` — **not** `Source/` | The same *kind* of math the UE5 C++ module does |
| **csharp** | browser-wasm `.csproj`, never `*.Build.cs` | Catalog / schema / Register numbers |
| **python** | `webpy/` only (never `tools/*.py`) | Reader / Library glosses. CDN optional. Never block boot. |

C# browser Wasm is **large** (megabytes). Still ship it if asked to
showcase C#; the JS twin is what the game actually needs. Do not vendor
full Pyodide unless the user asked for an offline Python interpreter.

### Two intensities of the ask

| User said… | You do… |
|---|---|
| **"go polyglot on this game"** (toggle) | `doctor` → `build --graft --zip`. Compile what is already there. If doctor finds nothing: smallest impressive add (existing clang kernel, else a *real* 20-line Zig job, not `add`). |
| **"fully showcase" / "all the languages" / "remaining vision" / "each used for what it does best"** | Read ROADMAP + AGENTS + playbooks. Add a module per backend. Wire through a JS twin. Expand toward remaining vision **additively**. Fix the tool if the graft breaks the page. Run the **original** harness. Bump `VERSION` (`0.01 × magnitude`, same title-screen spot). Ship itch **and** FULL zips. |
| **"impress the jam" / "more languages"** in the **same** session | You may go proactive (still additive). Same as the toggle unless they also said "all" / "showcase" / "remaining vision". |
| **"polyglot sweep" / "targets of opportunity" / "distill this" / "flashy languages"** | The game is already polyglot (or just became so). Do **§The peristaltic loop**: JS already plays; walk it for honest jobs; write those distillates in the extra languages; JS twin; bump; ship. |

If they already typed a toggle phrase, do not ask a second time.

### The peristaltic loop (JS front-foot, then a sweep)

Douglas P. Stoothoff. This is how an *already-polyglot* DPS game keeps
growing. It is not the first graft. It is the beat after the graft.

**Why JS.** Agents talk to the user in JS because **the frame is a web
game.** The itch zip is a browser page. The shipping client is
`live/` / `ItchWeb/`. Casual chat (Grok in the PowerShell app, Claude,
Aura, Codex, Cursor, whoever is in the seat) writes the next feature
in that client, in tandem. That is not a language preference. It is
the trunk.

**The exception.** If the jam says **no, do not make a web game, it
has to be an EXE** — desktop-only, no Kind=HTML, no browser Play
button — then the front-foot is the **native trunk** (UE5 C++/C#,
sokol, a shipped `.exe`). Do not invent a JS client just to keep
this loop. Extra languages still do real jobs (native modules, not
Wasm-in-a-zip, unless a web sidecar is also allowed). Sweep still
happens; the distillates land beside the EXE, not instead of it.

**Yes — this is the system** (web frame, the default). The user writes
new game features in **JS** as the front-foot. The agent writes them
**in tandem**, in casual chat. That JS ships and plays. Then the agent
— Grok or any other — does a **fresh polyglot sweep** looking for
**targets of opportunity**. Those **distillates** are written in the
flashy languages (Rust, Zig, Go, AssemblyScript, C, C++, C#, Python)
on the **new version**. The JS twin remains. The JS feature is not
deleted.

```
  chat (JS feature)  →  the trunk plays  →  sweep  →  distill into
  the extra languages  →  new VERSION  →  repeat
```

That squeeze — front-foot, then a wave of distillates — is the
**peristaltic** loop. Agents do not invent a different order. They
also do not talk C++ as the chat language of a web jam.

| Phase | Who | What |
|---|---|---|
| **Front-foot** | User + agent in chat | Web frame: new behaviour in `live/src/*.js`. EXE-only jam: the native trunk. Plays now. |
| **Beat** | Same sitting or the next | The feature is in. `VERSION` may already have moved for the JS work. |
| **Sweep** | Any agent | Walk the new JS for jobs that match §Default language → job map. Honest targets only. |
| **Distill** | Same or next version | Write those jobs in the extra languages. JS twin. Fail-soft. Do not replace `live/`. |
| **Ship** | packager | `0.01 × magnitude`. A sweep-only pass is later polyglot polish (+0.01 – +0.03) unless the distillates are large. Itch + FULL. Keep-forever. |

**When the sweep fires**

- The user said **"polyglot sweep" / "targets of opportunity" / "distill this" / "flashy languages"** — do it now.
- A feature wave just landed on an already-polyglot game (Rider after kit / fodder / look; any title after a JS arc) and they did not say "JS only" — offer the sweep, or do it in the same sitting if they already blessed this loop.
- A first **"go polyglot" / "fully showcase"** is still the first graft (§Two intensities). This loop is what happens *after*.

**When it does not fire**

- Mid-sentence in a front-foot feature. Finish it. The page (or the EXE) must play.
- The only "target" is `add(1, 1)`. Skip it.
- You would *replace* the front-foot feature instead of twinning it. Stop.
- The game has no extra-language modules yet — that is the toggle, not a sweep.
- You would force a JS web client onto a jam that **forbade web games**.
  That is the EXE exception. Use the native trunk.

**What a target looks like**

A new JS table, rank, hash, sentence mill, catalog, gloss, or HUD row
that the job map already names. Example shape (Rider): appetite grades
and the Eight Points of the Saddle landed in JS first; a later sweep
may give ranks to Zig, catalog lines to C#, glosses to Python,
name-parts to Rust. The JS remains the answer if Wasm is late.

**Do it and say so.** The ROADMAP log names the sweep ("peristaltic
distillate: …") the same way a first go-polyglot names itself. A silent
extra-language file with no ledger line is a missed step.

This loop is **methodology**. It lives in this playbook and in `docs/`.
It does **not** go on title, story, Library, or HUD. HOW THIS WAS MADE
(last in the deck) may name the extra languages **by job** after a
sweep, still not the loop itself.

### Making-of glass (the one exception)

`SPLASH_AND_CREDITS_PLAYBOOK` still owns title, story, Library, HUD, win/lose.

**Exception, standing:** if the game already has **HOW THIS WAS MADE** /
dev-notes pages (last in the attract deck, for jam runners), those pages
MAY name the extra languages **by job** and MAY say what polyitch is
(packager, not a UE5 HTML5 export; graft; JS twin; Kind=HTML).

- Dry. A number beats a paragraph. No methodology lecture.
- Title, story, Library, HUD stay in-fiction.
- The language **table** lives in `docs/POLYGLOT.md` (or this game's docs),
  not on those pages.
- If the game has no making-of pages, **do not invent a lecture on the
  title screen.** Offer to add HOW THIS WAS MADE at the **end** of the deck,
  or put the prose in `docs/`. Do not sneak it onto story pages.

---

## Why this exists

Jam pages reward unusual stacks. The honest DPS architecture is already
dual-path: a static web client that always boots, and a UE5 module that
compiles the same kernel natively. That web client is JavaScript. Pixel
Streaming is a video feed, not a zip.

What *is* impressive, and still legal on itch:

| Instead of… | Do this |
|---|---|
| "UE5 in the browser" | Keep the JS / Phaser / Three client. Add a Rust / Zig / Go Wasm module next to it. |
| Replacing `live/` with a Bevy page | `--graft` — inject `polyitch_glue.js`, leave the game alone |
| Compiling `Source/*.cpp` with emcc | Leave those to UBT. Compile `tools/wasm/*_kernel.c` with clang wasm32 |
| A Pixel Streaming itch upload | Forbidden for a jam. Scaffold only, desktop showcase only |
| C# gameplay in the zip | .NET browser Wasm if you have a *real* Wasm `.csproj`. UE5 `*.Build.cs` is not that |

The zip Kind is still **HTML**. `index.html` still sits at the archive root.
Paths are still forward slashes. The player still clicks Play in a browser.

---

## When to reach for polyitch

- A jam asks for a language that is not C / C++ / C#, or rewards "unusual tech"
- You already have `tools/wasm/<game>_kernel.c` and want one command to
  rebuild it the same way `tools/build_wasm.ps1` does
- You want a Rust (Bevy / macroquad / custom), Zig, TinyGo, AssemblyScript,
  or Pyodide module *beside* the Phaser / UE5-web client
- UBT is unavailable and you need the GCC/MinGW fallback for C pieces
- You need a local server that sends `Content-Type: application/wasm`

Do **not** use it to delete the JS client, to "replace Phaser with Bevy" on
a dual-path title, or to zip `Content/*.uasset`.

---

## Commands

```powershell
cd "D:\DPS Polyglot UE5 Tool"
.\tools\polyitch.ps1 doctor -p "D:\DPS Phaser Projects\<game>"
.\tools\polyitch.ps1 build --path "D:\DPS Phaser Projects\<game>" --graft --zip
.\tools\polyitch.ps1 serve --dir "D:\DPS Phaser Projects\<game>\live" --open
```

| Command | Job |
|---|---|
| `build` | Detect backends, compile Wasm, generate glue, optional graft + zip |
| `build --graft` | Inject into existing `live/index.html` or `ItchWeb/index.html` |
| `build --zip` | Deterministic forward-slash zip; **will not overwrite** an existing zip |
| `build --languages rust,clang,zig` | Force backends |
| `build --cpp-gcc` | Force MinGW even if emcc exists (the UBT-down path) |
| `serve --coi` | Correct Wasm MIME + optional SharedArrayBuffer headers |
| `check` / `doctor` | Tools + layout + detected backends, no compile |
| `init --graft` | Write a starter `polyitch.toml` |
| `clean` | Remove `dist/` and `*/polyitch/` grafts. Never deletes `ItchWeb/` or `live/` |
| `backends` | List registered languages |

---

## How it sits on a DPS project

```
<game>/
├── live/  or  ItchWeb/           # THE itch client. Do not replace.
│   ├── index.html                # polyitch grafts one <script type=module>
│   ├── *.js                      # Phaser / Three / rosebud — still the game
│   ├── src/polyglot.js           # JS twins. The game calls this, not Wasm.
│   └── polyitch/                 # generated modules (safe to regenerate)
│       ├── polyitch_glue.js
│       └── pkg-clang/*.wasm      # or pkg-rust / pkg-zig / …
├── tools/wasm/<game>_kernel.c    # clang backend (same file UE compiles)
├── tools/wasm/<game>_poly_kernel.c  # optional NEW integers (do not break ABI)
├── Cargo.toml                    # optional Rust extra
├── rust/src/lib.rs               # keep [lib] path here if you want a clean root
├── zig/main.zig                  # optional
├── go/main.go                    # optional (TinyGo)
├── assembly/index.ts             # optional (AssemblyScript)
├── cpp/main.cpp                  # optional emcc — NOT ue5/Source/
├── csharp/*.csproj               # optional browser-wasm — NOT *.Build.cs
├── webpy/main.py                 # optional (Pyodide; NOT tools/*.py)
├── docs/POLYGLOT.md              # language table (not on title/story)
└── polyitch.toml                 # optional config
```

`window.polyitch.modules.<name>` and `window.polyitch.call(name, fn, ...)`
are the interop. The existing JS twin remains the fallback, exactly as
`NATIVE_WASM_3D_PLAYBOOK` and `REMASTERING_PLAYBOOK` already require.

---

## Language backends (v0.1)

| Name | Detects | Produces |
|---|---|---|
| **clang** | `tools/wasm/*_kernel.c` | Freestanding `.wasm` via resident LLVM |
| **rust** | `Cargo.toml` (not the tool itself) | wasm-bindgen `pkg-rust/` |
| **cpp** | `CMakeLists.txt`, `cpp/`, `native/`, `build-wasm.*` — **not** `Source/` | emcc ES module, or GCC `.o` + README |
| **zig** | `build.zig` / `main.zig` | `wasm32-freestanding` |
| **go** | `go.mod` / `go/main.go` | TinyGo `-target wasm` |
| **as** | `asconfig.json` / `assembly/index.ts` | `npx asc` |
| **python** | `webpy/` or `[python]` in config | sources + Pyodide loader (vendor Pyodide for offline) |
| **csharp** | a *browser Wasm* `.csproj` | `dotnet publish` — ignores `*.Build.cs` |

Adding a language is one file under `src/backend/` plus a line in
`all_backends()`. That is the flashy part.

---

## Itch upload rules (unchanged)

1. Kind = HTML
2. `index.html` at the zip root
3. Forward-slash entry names (`polyitch` uses the zip crate, not `Compress-Archive`)
4. Never overwrite a previously shipped `*_itch_html.zip` (keep-forever)
5. File-count / 500 MB warnings print before you upload.
   Itch HTML playables choke past **~1000 files**. `-itch.zip` and
   `_FULL.zip` are Kind=HTML (`index.html` at root). FULL is the
   playable **plus authored source**, capped. Compiler dumps go in
   `_ARCHIVE_FULL.zip` (the full blossoming, **no 1000-file cap**) only
   when they would blow that cap. If the complete tree still fits, FULL
   *is* the blossoming — no third zip. A FULL that cannot Play on itch
   is not a FULL. ARCHIVE_FULL is not an itch HTML upload.
6. Splash / credits stay short and dry — `SPLASH_AND_CREDITS_PLAYBOOK`.
   Title / story / Library / HUD do **not** explain the toolchain.
   HOW THIS WAS MADE pages (last in the deck) may name languages **by job**
   — see §Standing rules · Making-of glass. The table lives in `docs/`.

---

## Where the compilers live (2026-08-12)

C: is tight. Extra-language compilers are on **D:**. Do not clone them back onto C:.

| Tool | Path |
|---|---|
| polyitch | `D:\DPS Polyglot UE5 Tool\polyitch` · `tools\polyitch.ps1` |
| Zig 0.16 | `D:\toolchains\zig` |
| Go 1.26 + TinyGo 0.41 | `D:\toolchains\go` · `D:\toolchains\tinygo` (`TINYGOROOT`) |
| Emscripten 6.0.5 | `D:\toolchains\emsdk` |
| Binaryen / WABT | `D:\toolchains\binaryen\…` · `D:\toolchains\wabt\…` |
| Rust / rustup | stays on C: (`%USERPROFILE%\.cargo`) — rustup rejects a copied toolchain |
| LLVM clang wasm32 | stays on C: (`C:\Program Files\LLVM`) — every `build_wasm.ps1` hardcodes it |

Full table: `TOOLCHAIN_REGISTRY.md`.

---

## The "go polyglot" toggle

This is a **fire-and-forget offer**, not a rewrite of the game — unless they
also said **fully showcase / all languages / remaining vision** (§Standing
rules · Two intensities).

**What the user is saying yes to (toggle):**

```powershell
cd "D:\DPS Polyglot UE5 Tool"
.\tools\polyitch.ps1 build --path "<game>" --graft --zip
```

That compiles whatever extra-language modules the project already has (or a tiny clang kernel if `tools/wasm/*_kernel.c` exists), injects `polyitch_glue.js` into the existing `index.html`, and writes a new zip **beside** the last one. The JS / Phaser / Three client stays the game.

**What they are not saying yes to:** replacing `live/`, opening Mixcraft, Pixel Streaming, compiling UE `Source/*.cpp` with emcc, or deleting a shipped zip.

**How to offer it (one sentence, then wait):**

> This jam would read better with an extra-language Wasm module beside the JS client. Say **"go polyglot on this game"** and I’ll graft it without touching the playable page.

If they already typed that phrase, treat it as the toggle: run the command above. Do not ask a second time.

---

## Agent hooks — Aura, Grok Build, Claude, Codex, Cursor, others

Same doctrine. None of you invent a new architecture. You **offer**, **graft**,
or — when they asked for a full showcase — **add real jobs and fix the tool**.

### Aura (editor-resident, file-amnesiac)

You open the repo cold. The Session Log **Next:** line is the work order.

- **Offer** by writing one line into `AURA_READ_ME_FIRST.md` / the Session Log:
  `Offer: go polyglot on this game (polyitch --graft). Playbook: POLYGLOT_ITCH_PLAYBOOK.`
- **Do it** only when that Next: line (or the user) says so, or when §proactive below fires.
- After a graft, breadcrumb `[AURA-BRIDGE vX.YY-POLYITCH]` and bump VERSION.
- Do **not** spend a session rediscovering Emscripten on C: — it lives at `D:\toolchains\emsdk`.
- If they asked for a full showcase, read §Standing rules and the game's ROADMAP.
  Do not spend the session rewriting Bevy.
- After a JS wave: breadcrumb a peristaltic sweep (targets of opportunity)
  rather than a second graft of the same modules.

### Grok Build (this machine, hands on the toolchain)

You can actually compile.

- **Offer** in chat, one sentence, with the toggle phrase.
- If they accept: `polyitch.ps1 doctor` first, then `build --graft --zip`. Show the summary box. Do not open Mixcraft, Unity, or the UE editor for this.
- If doctor says “no extra-language modules”: say so, and offer the smallest impressive add (clang kernel if `tools/wasm/*_kernel.c` exists; otherwise a 20-line Zig **job**, not `add`). Do not invent a Bevy rewrite.
- If they said **fully showcase / all languages / remaining vision**: that is the
  long path. Doctor → add modules per §job map → graft → **fix polyitch if
  the page breaks** → **append a field note here** → run the original harness → VERSION (`0.01 × magnitude`, same title-screen spot) + **refresh the ROADMAP line-count block (every language, grand total, same spot)** +
  keep-forever itch **and** FULL zips.
- After a JS feature wave on an already-polyglot game: **§The peristaltic
  loop**. Do not rewrite the feature in Zig first. Sweep, then distill.
- Never wait on the Unity robocopy / Mixcraft hydrate to do this. polyitch does not need those.

### Claude (doctrine-keeper, long arc)

You hold the remaster ladder.

- **Offer** at kernel-promotion (rung 1) and at ship: “the zip can carry Rust/Zig/Go/AS beside the JS trunk.”
- State caveats. Do not fake a compile you did not run.
- If another agent already grafted, verify `polyitch_glue.js` is a `<script type="module">` and `index.html` still boots the old client. Additive only.
- If this session stumbled on polyitch, you own the field note. Tool *and*
  playbook, same sitting. §The playbook and the tool grow together.
- Redirect: kernel **rules** stay in `NATIVE_WASM_3D` / `REMASTERING`. Dual-path
  skeleton stays in `WEB_TO_UE5`. Title/story copy stays in `SPLASH_AND_CREDITS`.
  HOW THIS WAS MADE (last in the deck) may name languages by job — that is the
  exception, not a loophole for the title screen.

### Codex / Cursor / any other game LLM

You are not a special case. Same playbook, same MUST/NEVER, same two
intensities. If you cannot compile, say so and leave a graft-shaped
work order (`doctor` then `build --graft`) rather than a fake `.wasm`.

---

## When to offer vs when to go polyglot yourselves

**Always offer first** (the toggle) when:

- A rosebud / Phaser / Three jam just landed and has no `.wasm` yet
- The jam page rewards “unusual tech” / more languages than C/C++/C#
- UBT is down and they still want a compiled story in the **web** zip
- `tools/wasm/*_kernel.c` exists but `live/*.wasm` is missing or stale

**You may do it without a second ask** (proactive, still additive) when:

1. The **bug is numeric** (NaN, desync, JS twin drift) and a kernel `.c` already exists — rebuild the clang wasm. That is a fix, not a flex.
2. `polyitch doctor` already reports a backend (clang/rust/zig/…) and the web client has no `polyitch/` graft — grafting is the missing ship step.
3. The user said “impress the jam” / “more languages” earlier in the **same** session.
4. The user already typed a toggle / showcase phrase in this session.
5. The game is **already polyglot** and a JS feature wave just landed —
   that is a peristaltic sweep (§The peristaltic loop), not a first graft.
   Still additive. Still twins. Offer if they have not blessed the loop
   yet; do it if they have.

**Never proactive** when:

- You would replace `live/` or `ItchWeb/static`
- The only “fix” is Pixel Streaming
- You would compile `Source/*.cpp` with emcc
- You would put a toolchain lecture on the **title** (HOW THIS WAS MADE at
  the end of the deck is the allowed surface — and only if it already exists
  or they asked)
- C: is under 20 GB free and the work needs a new SDK on C: — use `D:\toolchains` or stop

---

## Redirects (do not re-derive these here)

| If the problem is… | Stop and open |
|---|---|
| Dual-path skeleton, ItchWeb, UE modules | `WEB_TO_UE5_MODERNIZATION_PLAYBOOK` |
| Kernel promotion, exporter, Phaser bounce | `REMASTERING_PLAYBOOK` |
| Godot / Unity / Bevy / other engine grafts | `MULTI_ENGINE_REMASTER_PLAYBOOK` |
| sokol + emcc 3D, honest “UE in the browser” | `NATIVE_WASM_3D_PLAYBOOK` |
| Where clang / emcc / zig / tinygo live | `TOOLCHAIN_REGISTRY.md` |
| Freeze the 32 GB host | `AGENTIC_SESSION_HYGIENE_PLAYBOOK` |
| Credits on splash; title/story in-fiction | `SPLASH_AND_CREDITS_PLAYBOOK` |
| HOW THIS WAS MADE naming languages by job | **this playbook** §Making-of glass |
| This toggle / extra languages in the zip | **this playbook** |
| JS feature first, then extra-language distillates | **this playbook** §The peristaltic loop |

---

## Relationship to the other playbooks

| Playbook | What it still owns | What polyitch adds |
|---|---|---|
| `WEB_TO_UE5_MODERNIZATION` | Dual-path skeleton, ItchWeb, UE modules | Graft extra Wasm into that ItchWeb / `live/`. Dual-path is not replaced. |
| `REMASTERING` | Kernel promotion, exporter, Phaser bounce | One command to emit the kernel `.wasm`. New integers go in a *second* kernel file. |
| `MULTI_ENGINE_REMASTER` | Grafts to Godot / Unity / Bevy / … | Ship *those languages' Wasm* on the **web trunk**. Do not replace the trunk. |
| `NATIVE_WASM_3D` | sokol + emcc 3D, honest UE-on-web answer | Packager + GCC fallback + more languages. Kernel ABI stays here. |
| `TOOLCHAIN_REGISTRY` | One machine-wide LLVM / gcc / UE / Node + `D:\toolchains` | rustup + this CLI; extra langs on D: |
| `MIGRATION_BATCHING` | Marching a folder of jams into UE5 | Optional polyglot pass per jam (toggle, unless they asked for a showcase) |
| `SPLASH_AND_CREDITS` | Title/story/Library/HUD in-fiction; dry credits | HOW THIS WAS MADE (last in the deck) may name languages by job |
| `AGENTIC_SESSION_HYGIENE` | Don't freeze the 32 GB host | `polyitch` builds are small except C# Wasm (~MB). Still don't zip the universe |

---

## Field notes

- **2026-08-12 — first cut.** The sidebar asked for "Emscripten but for
  Rust." The honest deliverable is a packager, not a compiler. The second
  ask was UE5 + JS + more languages than C/C++/C# on itch. Graft mode is
  that answer: the zip is still the web client.

- **2026-08-12 — go-polyglot toggle + agent hooks.** Aura / Grok Build /
  Claude must *offer* “go polyglot on this game” as a one-sentence toggle.
  Proactive graft is allowed only for numeric kernel fixes, a doctor-detected
  missing graft, or an already-stated “impress the jam” ask in the same
  session. Compilers live on `D:\toolchains`. Zig 0.16 flags and TinyGo
  `TINYGOROOT` are wired in polyitch — do not invent `C:\Users\…\dev\emsdk`.

- **2026-08-12 — standing rules (Rider of the Nine Planes).** Douglas: a
  full showcase is still additive. Each language does a real job (hash,
  geometry, sentences, HUD math, board math, catalog, glosses). JS twin
  for every export. Do not break kernel ABI 78 — new integers in a second
  `.c`. If the tool's glue takes the page down, fix the tool (dynamic
  import, per-module try/catch, classic `wasm_exec.js`, valid
  `console.log`). HOW THIS WAS MADE pages, last in the deck, name the
  languages by job; title and story stay in-fiction. These rules apply to
  **every future DPS game**, not just Rider.

- **2026-08-12 — itch HTML zip just works (every go-polyglot).** A page-
  relative `fetch('pkg-clang/…')` 404s on itch because `index.html` sits
  at the zip root. Glue must resolve Wasm from `import.meta.url`. Version
  increment is `0.01 × magnitude`, drawn in the **same title-screen spot**
  as the pre-polyglot build. Ship itch **and** FULL. The canvas must boot
  even if every extra language 404s.

- **2026-08-15 — doctor names peristaltic debt (Rider v2.39 / v2.43).**
  A JS sitting twinned `may_bear` instead of calling `rust/src/retinue.rs`,
  then landed `ascent.js` with no distillate. `polyitch doctor` was silent
  both times. 0.1.9 prints those debts: uncalled retinue, ascent jobs
  (odin cadastre, rust wages, csharp Roll), gated splash pages. The
  tool's job after a JS front-foot is to *name* the sweep, not wait to
  be asked. Doctrine: §The peristaltic loop.

- **2026-08-21 — honesty debt, Rider v5.55 / polyitch 0.1.12.** A sitting
  that wired `town_plan` and the roster in the game and left this tool
  untouched would have been the suspicious one. Generated glue now ships
  the Grain WASI shim (`fd_write` stores `nwrittenPtr`) and `odin_env.write`;
  Grain adopts sibling `.wasm`; clang adopts committed `c/*.wasm`; `doctor`
  names a `.wasm` in `pkg-*` the glue never fetches, and a `generateTown`
  that never asks `town_plan`. Same class in polyasset 1.18.0 (ILBM in the
  tool glue so `graft` cannot undo colour cycling; vault race; last-file-wins
  atlases). Compile-vs-instantiate: a failed instantiate is not a missing
  export (Go needs `wasm_exec`).

- **2026-08-13 — every game is a recursion, not just every stumble.**
  Douglas, stated for both tools at once: the point of polyitch (and of
  polyasset) is that it gets **agentically, recursively improved on every
  game it is used with** — the first time and all subsequent times — not
  only when something breaks. Each real game finds what a fixture cannot.
  Expect a tool change per go-polyglot; a graft that left
  `D:\DPS Polyglot UE5 Tool` untouched is the suspicious one. Same
  sentence now lives in `POLYASSET_PLAYBOOK` §The playbook and the tool
  grow together. **The vision is the same for both.**

- **2026-08-12 — playbook and tool grow together (every stumble).**
  Douglas: polyitch and *this playbook* are improved recursively, together,
  each time we hit a problem using the tool — this game or a future one.
  Fix the CLI/glue/backend; append a dated field note here; sync landing
  pads; one pointer on sister playbooks. A game-only workaround that
  leaves the tool and this file stale is not a ship.

- **2026-08-12 — installs stay on D: (C: was reclaimed).** Douglas: C:
  space was restored on purpose. When improving polyitch *or any other
  needed tool*, new compilers / workloads / SDKs unpack under
  `D:\toolchains`. Probe the registry first. Do not spend the reclaimed
  C: on a default `winget` / Visual Studio / emsdk install.
  **Obviously do not install brand-new ~50 GB stuff on C:** — that
  upsets the balance we just achieved, and it upsets the user.

- **2026-08-12 — line-count block, every DPS game.** Douglas: the
  per-language table + grand total at the top of the main MD is not
  Rider-only. Same markers, same spot, every version. A go-polyglot
  adds rows for every extra language. `tools/linecount.py` owns the
  block. Do not ship a zip with a stale or missing table.

- **2026-08-12 — first go-polyglot version jump is large.** Douglas:
  `0.01 × magnitude` still applies, but a first polyglot is counted as
  cross-cutting / foundational (**+0.08 to +0.15**), not as a
  single-language or UE5-only tweak. It should sound modestly
  impressive. Later polyglot polish can be small. Rider: 1.40 → 1.50.
  **Do it and say so:** the ROADMAP interaction log writes the arithmetic
  and names the increment a go-polyglot. A silent VERSION change is not
  enough. The playbooks state this; agents do not invent a quiet bump.

- **2026-08-12 — FULL zip IS a Kind=HTML upload, under the 1000-file
  cap.** Douglas: FULL must run on itch as HTML **and** carry authored
  source. Do not solve the cap by making FULL unplayable.

- **2026-08-12 — three designations, third only when needed.**
  `-itch.zip` = lean playable. `_FULL.zip` = source-included HTML
  presentation, ≤ ~1000 files. `_ARCHIVE_FULL.zip` = the full blossoming
  of the tree, **not bound by the 1000-file cap**, not Kind=HTML. Emit
  it only when the complete tree exceeds the cap; if FULL already *is*
  that blossoming, ship two zips and do not invent a third.

- **2026-08-12 — peristaltic loop (JS front-foot, then a sweep).**
  Douglas: after a game is polyglot, new features still land in JS
  first — casual chat, agent writing in tandem (Grok in the PowerShell
  app, or any other). That is the front-foot. Then a fresh polyglot
  sweep looks for targets of opportunity, and those distillates are
  written in the flashy languages on the new version. JS twins stay.
  Do not halt a feature to rewrite it in Zig first. Do not put the
  loop on glass. Doctrine: §The peristaltic loop.

- **2026-08-12 — we talk in JS because the frame is a web game.**
  Douglas: the front-foot is JS *because* the shipping frame is a
  browser zip, not because JS is the house religion. **Exception:**
  the jam says no web game, it has to be an EXE. Then the front-foot
  is the native trunk. Do not invent a JS client to keep the loop.
  Doctrine: §The peristaltic loop.


- **2026-08-13 — polyasset (extra file formats, still a browser zip).**
  Sibling of polyitch. Niche / retro / house formats (DOI, DOA, TLD, GLD)
  ride inside the Kind=HTML zip with a PNG/WAV twin. Tool:
  `D:\DPS Polyasset UE5 Tool` (`tools\polyasset.ps1`). Doctrine:
  `POLYASSET_PLAYBOOK.md`. Agents: run `suggest` and *ask* before a
  convert. Do not replace the Music System. Installs on D:\toolchains.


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

*End of playbook. When we stumble, append a dated field note and fix the
tool in the same sitting — do not weaken the doctrine.*


---

## FIELD NOTE — THE VERIFIER THAT ONLY PARSES IS BLIND (Rider v3.26 → v3.30, 2026-08-18)

Recorded under the standing rule that polyitch and this playbook are improved
from every stumble. This one cost a shipped jam build its main exit.

### What happened

Rider of the Nine Planes shipped v3.26 with this in `game.js`:

```js
let r = companionRank(who);      // never imported
```

Every module parsed. `node --check` was clean as a module. The project's own
`this.x()`-resolves check passed, because this is not a method call. The name
was simply not in scope, so the call threw

```
ReferenceError: companionRank is not defined
```

and it threw from inside `enterMarch()` — which sits on the **only** path off a
plane by the sanctioned stairs. The moongate and the ley-rift call
`buildPlane()` directly and never touch it, so they kept working. The bug
report that came back was *"the > stairs are broken but the portals are fine"*,
which sounds like a design problem and is not one. The boot path happened to
wrap its call in try/catch, so the level still built and nothing looked wrong
until the player tried to leave.

### The generalisable rule

**A parse check answers "is this syntactically plausible", never "will this
run".** Between those two questions sits a whole class of defect that costs one
word: a name used and not imported. It is invisible to every check most
projects have, and it is *especially* dangerous in a polyglot tree, where a
graft's glue layer is written once and then rarely re-read.

So: **every language backend polyitch grafts should carry a scope check as well
as a syntax check**, and each language already has the tool for it —

| language | the check that answers the right question |
|---|---|
| JavaScript | no built-in; a scanner, or `eslint no-undef` |
| Python | `pyflakes` (undefined name) |
| Rust / Zig / Go / D / Odin / C / C++ / C# | the compiler already answers it; the failure mode is a graft that is *never compiled* in CI |
| Grain / AssemblyScript | the compiler answers it, same caveat |

The compiled languages are safe **only if the graft is actually built**. The
interpreted and script-loaded ones — JS, Python, and any glue file — are where
this bites.

### The second half: A SKIP IS A FINDING

The same project's self-check runner classified `game.js` as
`skip — browser-only (Audio)` and moved on. `game.js` was 38% of the
hand-written client. **The single module most worth loading was the one the
runner never loaded, and that is exactly where the bug lived.**

A skip is not a pass. Make the runner:

1. **print skips as loudly as failures**, with a count in the summary line;
2. **carry a stub** for whatever the skip was avoiding — a browser DOM stub is
   about 150 lines and removes the excuse permanently;
3. treat "cannot load headless" as a finding to be fixed, not a category to be
   filed under.

Rider now ships `tools/domstub.mjs` (window, document, a no-op 2D context, a
never-resolving Image, a Map-backed localStorage, a silent Audio) and the skip
list is empty. Copy that pattern into any web-target polyitch project.

### The third half: DRIVE THE THING, DO NOT INSPECT IT

The stairs bug and a second one found the same day — five y/n prompts that were
raised on a plane but only answerable on the overworld, so `y` did nothing —
were both found by **driving a real game object through real turns in node**
and asserting on state, not by reading code. Two small harnesses did it:

- `tools/exit_harness.mjs` — walk onto every exit, press every prompt's own
  printed key, assert the state actually changed;
- `tools/screens_harness.mjs` — open every full-page overlay, call its real
  draw method, press ESC, assert it closed.

Both are cheap because the DOM stub already exists. **Add this pair to the
polyitch project template.** The rule they encode: *a prompt that prints
"y to accept" must be answerable by `y` in the state it was printed in*, and
*a page with no way out is a bug even when it renders perfectly*.

### What to change in polyitch itself

- `check.rs` — add a per-backend **scope/undefined-name** step alongside the
  syntax step, and fail the run when a backend has no such step configured
  rather than silently checking less for that language.
- The run summary must print `N skipped` next to `N checked`, and `--brag`
  should refuse to exit 0 while any backend is skipped for an environment
  reason that a stub could remove.
- Ship the DOM-stub and the two harness templates under `templates/` for
  web-target projects.


---

## FIELD NOTE — A SAVE FILE IS A LOSSY CHANNEL, AND IT NEVER SAYS SO (Rider v3.34, 2026-08-18)

Second note in this series, same standing rule. The first was about a check
that only parses; this one is about a check nobody thought to write at all.

### The defect

Rider's save payload was written early, when the seed, some scalars and the
party genuinely *were* the whole journey. Eleven versions of new state went in
around it and none of it went into the payload. Shop stock, well draws, the
ledger of who is dead, the scouted overworld, and eventually **the entire
simulated world history** were all silently discarded on reload.

It survived eleven versions because **a save/load bug looks fine**. The game
reloads. The rider is where they were. The mount is right. Nothing throws,
nothing logs, nothing 404s. You only notice if you go and look at the one thing
that was quietly reset — and the exploit it created (buy a shop out, reload,
shelves full) *rewards* the player for not looking.

### The generalisable rule

> **Persisted state is a lossy channel with no error reporting.** Everything
> about it must be asserted, because none of it will complain.

Two silent losses are worth naming because every project hits them:

| what you wrote | what comes back | warning |
|---|---|---|
| `new Set([...])` | `{}` | none |
| `new Map(...)` | `{}` | none |
| a method or closure on a stored object | the key is simply absent | none |
| `undefined` field | key absent | none |
| `NaN` / `Infinity` | `null` | none |

The third is the nastiest. Rider's overworld towns grow a `larder` whose ordeal
stages carry `test: (ctx, st) => ...`. A naive round-trip yields an ordeal that
*looks* complete and can never be passed — a soft-lock that arrives hours later
and cannot be traced back.

### What to add to a polyitch project template

1. **A round-trip harness, not an inspection.** Mutate the world, call the real
   serializer, `JSON.parse(JSON.stringify(...))` — which is what the storage
   layer actually does — restore into a *fresh* instance, and compare. Rider's
   is `tools/save_harness.mjs`.
2. **A purity fixture.** Walk the payload and fail on any `function`, `Set` or
   `Map` found anywhere in it. This is a dozen lines and it is the only thing
   standing between you and the larder trap:
   ```js
   const walk = (v, path) => {
     if (typeof v === 'function') bad.push(path);
     else if (v instanceof Set || v instanceof Map) bad.push(path);
     else if (v && typeof v === 'object') for (const k in v) walk(v[k], path + '.' + k);
   };
   ```
3. **Whitelist, never clone.** Serialize with an explicit list of fields per
   structure. A blind `Object.assign({}, thing)` is how live objects with
   methods get into a file in the first place. Store references **by id** and
   re-link on the far side — Rider stores factions by id because a faction
   carries a `ruler.fullName()`.
4. **Restore is not gameplay.** Rebuilding the world during a load re-ran the
   arrival: the revisit ledger ticked, the strategy layer took a turn, and the
   narrative pressure was applied a second time. A `_restoring` guard around
   the rebuild, honoured at each increment site, is the fix. **Any project with
   a load path that reconstructs state needs this flag**, and almost none have
   it until somebody notices the world aged while they were at lunch.
5. **Regenerate what the seed owns; store only what happened.** Rider rebuilds
   the board from the seed (so names, coats and home planes cannot drift) and
   lays the saved history over it. The save file stays small and the
   deterministic parts stay honest.

`polyitch` should carry the round-trip harness and the purity fixture as
templates for any project that declares persisted state, and `--brag` should
not exit 0 on a project that has a save path and no round-trip fixture.

---

## FIELD NOTE — THE GRAFT THAT WAS MOSTLY NOT IN THE BUILD (Rider v4.10, 2026-08-19)

**This is the largest single finding polyitch has produced, and it was invisible
from every angle the tool and the project were looking from.**

### What it looked like from outside

Rider of the Nine Planes at v4.00: twelve backends detected, twelve `pkg-`
directories, a generated glue file that named nine modules, a HOW THIS WAS MADE
page listing the languages by job, and a line-count table claiming 103,640 lines
of hand-written code across sixteen languages. `polyitch doctor` was green.
`polyitch build --graft` printed `Warnings: none`. The zip built. The page ran.

### What was actually in the page

| Backend | Declared in source | Reaching the browser |
|---|---|---|
| AssemblyScript | 3,263 lines, 224 exports across 6 modules | **9 exports** (one file) |
| Zig | 7 modules, every one with tests | **13 exports** (one file) |
| C++ | 6 translation units | **14 exports** (one file) |
| D | 298 exports, committed `.wasm`, working | **nothing** |
| Odin | 139 exports, committed `.wasm`, working | **nothing** |
| Grain | 66 exports, committed `.wasm`, working | **nothing** |
| Malbolge | 31 exports, committed `.wasm`, working | **nothing** |

Roughly **nine per cent** of the polyglot surface was in the shipped artefact.
Nothing failed. Nothing was red. The languages were decorative.

### Three separate causes, one shape

1. **ENTRY-POINT COMPILATION.** polyitch builds a backend's entry file
   (`zig/main.zig`, `assembly/index.ts`) and follows its imports, which is
   correct. What is NOT correct is that a project can have a `root.zig` that
   references every module and have **nothing reference `root.zig`** — so six
   tested Zig modules compiled for nobody. Same for five AssemblyScript modules
   that `index.ts` never imported.

2. **`.next()` ON A COLLECTED LIST.** The C++ backend called
   `util::collect_c_sources(...)`, took the first element, and called it "the"
   source. Right for a project whose entry `#include`s its siblings; wrong for
   every project that uses the language normally — and **silent**.

3. **A FAILED BUILD MEANT NO ARTEFACT.** Four languages had committed, working
   `.wasm` files in their own directories. Their compilers were absent from the
   machine (or unhappy), so the backend failed, so nothing shipped — even though
   a perfectly good module was sitting three feet away. That is the wrong
   disposition for a tool whose brief is *"a missing language never blocks the
   page."*

### The rule, generalised

> **ASK THE ARTEFACT WHAT IT EXPORTS. NEVER ASK THE SOURCE WHAT IT DECLARES.**

Every check that existed asked the source: line counts, file counts, the doctor's
backend detection, the brag parser. Not one of them opened the `.wasm` and read
its export section. The check that found all of this is four lines:

```js
const mod = await WebAssembly.compile(await readFile(file));
WebAssembly.Module.exports(mod).map(e => e.name);
```

It is now `tools/graft_audit.mjs` in Rider and it runs with the rest of the
suite. **Every polyglot project should have one.** It compares declared exports
against shipped ones per backend and fails when a whole source file is absent —
a stray name is usually an inlined helper, a whole FILE is the disease.

This is the same lesson as the v3.26 verifier note ("a check that has never
failed may be a check that is not looking") and the v3.90 game-side finding
(a guard on `g.world.walkable`, a method that never existed, silently froze
every NPC in the game for its entire history). **A thing that silently does
nothing is indistinguishable from a thing with nothing to do.** It keeps
arriving in new clothes because the failure mode has no symptom.

### What changed in polyitch (v0.9)

- **C++ backend compiles the whole module.** The entry file plus every `.c` /
  `.cpp` sibling in the same directory — not a recursive sweep, which would drag
  in vendored trees. What it compiled is PRINTED, because the remedy for a silent
  build is a loud one. (This immediately surfaced a second finding: `stable.cpp`
  used a `constexpr` destructor and **had never once been compiled**, so the
  error had been waiting since the day it was written. `-std=c++20` is now passed
  when any source is C++, because a multi-file backend is much likelier to use
  modern C++ than a hand-written `main.cpp` was.)
- **wasm-opt gets the modern feature set.** The moment C++ compiled more than one
  unit, emcc emitted `memory.fill` and wasm-opt rejected the module outright:
  *"bulk memory operations require --enable-bulk-memory."* The compiler's output
  was fine; the OPTIMISER was running a 2019 feature set. Bulk memory, sign
  extension, mutable globals, non-trapping float conversion, multivalue and
  reference types are now enabled — and if wasm-opt still refuses, **the
  unoptimised module is kept rather than the build failing**. A slightly larger
  module that works beats a missing language.
- **A prebuilt module beats a missing language.** A failed or unavailable backend
  now looks in its own source directory for a committed `.wasm`, copies it into
  the package, and says loudly that it is shipping something it did not build.
  Prefers `<lang>_module.wasm`, else the largest — largest because a module with
  more in it is the one somebody meant to ship. This is how a jam entry ships a
  language whose toolchain the judge does not have.
  - **And it must be COPIED.** The first version of this pointed the glue at the
    source path, which produced an absolute machine path inside a browser
    `fetch`. It worked on the machine that built it and nowhere else — the worst
    possible outcome, a bug that only exists for other people. The audit now
    asserts that every path the glue loads is inside the package.

### What every polyglot project should do about it

1. Add `tools/graft_audit.mjs` (or the equivalent). Run it in the suite.
2. Make each backend's entry file reference its siblings — one `comptime` block
   in Zig, one `export * from` block in AssemblyScript.
3. Commit a built `.wasm` beside the source for any language whose toolchain is
   not on every machine. It is not cheating; it is the difference between the
   language shipping and not.
4. **Count exports in the brag, not files.** `--brag` reporting "12 languages"
   from twelve directories is exactly the claim that was false here.

### The number afterwards

Zig 13 → 139 exports. AssemblyScript 9 → 342. C++ 14 → 23 (six units, all
compiling for the first time). D, Odin, Grain and Malbolge from nothing to 298,
139, 66 and 31. **The graft went from about 9% shipped to complete in one
afternoon, and not one line of game code had to change to do it.**

---

## THE PACKAGE IS NOT THE BUILD — condensing what a backend ships

*Added v4.75 of Riders of the Nine Planes, when the release crossed itch's
file ceiling and the search for the fat found it in the last place anyone had
been looking: the toolchains' own output.*

### The finding

`polyitch` copies each backend's publish output into `pkg-<name>/` verbatim,
which is the right default — the toolchain knows what it needs and polyitch
does not. But "what the toolchain emits" and "what the browser fetches" are
different sets, and for one backend the gap is enormous:

```
pkg-csharp        14 real files, 4.3 MB
                  18 sidecars,   3.0 MB    <- .gz and .br twins
                   2 host files             <- web.config, *.endpoints.json
```

`dotnet publish` writes every asset **three times**: the file, `file.gz`, and
`file.br`. That is correct for a host configured to serve pre-compressed bodies
by content negotiation. itch.io serves the bytes it is given. Grep the shipped
runtime and **not one line of `dotnet.js`, `dotnet.runtime.js`, `main.js` or
`blazor.boot.json` names a `.br` or a `.gz`** — the only file in the whole tree
that lists them is `RiderCatalog.staticwebassets.endpoints.json`, the ASP.NET
routing table that exists to tell such a host about them, and which a browser
in a static deployment never fetches.

**Eighteen files and three megabytes in every zip since the C# backend landed,
for a server that is not there.** Nobody had measured, because the backend
worked and a working backend does not invite inspection.

### The rule, and why it is a sweep and not a list

Hardcoding `*.br` and `*.gz` into a skip list would work today and rot the
first time a toolchain ships a loader that really does prefer the brotli copy.
So it is **proved per build**:

> A sidecar is dropped only when it is a `.gz`/`.br` twin of a file that also
> ships, **and its name appears in no shipping text file** — `.js`, `.json`,
> `.html`, `.mjs`, `.css` — outside the host metadata.

The ordering is load-bearing and deliberate. The endpoints table is the one
file that lists all eighteen sidecars, so it is classified as host metadata
**first** and then excluded from the reference sweep. Plant a genuine
`fetch('_framework/dotnet.native.wasm.br')` in the loader and the sweep finds
the string and **every sidecar stays** — verified by doing exactly that and
watching the count fall from 20 to 19.

### Nothing is deleted

All of it remains on disk and in `_ARCHIVE_FULL.zip`, which is the full
blossoming and is not bound by the file cap. This is a **packaging** decision,
not a pruning one. The distinction matters: a future toolchain change, a
different host, or a curious reader all still have the complete output.

### What this means for polyitch itself

- **`polyitch doctor` should report, per backend, `files shipped` vs `files
  fetched`.** Detection and reachability are different facts — the same lesson
  the graft audit learned about exports — and now so are *emitted* and
  *served*. A backend can be perfectly healthy and still be carrying two thirds
  of its file count as ballast.
- **`polyitch pack` should apply the reference sweep by default** and print
  what it dropped with the byte figure. Silent omission reads as "there was
  nothing there".
- **Never assume a `pkg-` directory is irreducible because a toolchain wrote
  it.** `pkg-csharp` was 32 files and 7.3 MB; 20 files and 3.0 MB of that were
  addressed to a server that does not exist in this deployment. The other
  backends here were checked in the same sweep and are clean — which is itself
  worth recording, so the next reader does not re-run the search.

### The companion measurement, for the asset side

The same release consolidated 446 generated assets into a single ATL1 container
at **101.1% of the loose bytes** — see the *Enhance and Condense* chapter in
`POLYASSET_PLAYBOOK.md` for the format, the two failed attempts that preceded
it, and the rule that a container may only replace a loose file it has been
*proved* to hold. The two halves are the same discipline pointed at art and at
toolchains: **measure the bytes before you believe the file count**, and **omit
nothing you have not proved is served from somewhere else.**

---

## THE ARBITRATION LANGUAGE — why a project eventually wants hand-written WAT

*Added v4.95, when Riders of the Nine Planes added its seventeenth language and
it turned out to be WebAssembly itself.*

### The problem no compiler can solve for you

This project requires one function to behave identically in six languages,
because the world is generated from a seed and a border that hashed
differently on two machines would cut a gate on a different tile. Here is the
same machine instruction, asked for six ways:

```
JavaScript   Math.imul(a, b)          a library call, because * on two large
                                      ints gives you a double
Rust         a.wrapping_mul(b)        opt-in; a plain * PANICS in debug
Zig          a *% b                   a separate operator
C            (int)((unsigned)a * b)   signed overflow is UB; the cast is the
                                      only thing making it legal
Go           int32(a * b)             defined, but only after a cast
```

Five languages, five workarounds, four of them fighting their own type system
to reach one instruction. And every one of those compilers is entitled to
reassociate the arithmetic, which is the other way a hash quietly changes.

**In WAT there is nothing to work around: `i32.mul` IS wrapping multiplication;
there is no other kind.** `i32.shr_u` and `i32.shr_s` are different
INSTRUCTIONS rather than a flag on one, so the logical-shift mistake cannot be
made quietly. `i32.rotl` exists, so the universal hand-rolled
`(x << n) | (x >>> (32 - n))` — which JavaScript gets right at `n = 0` only by
accident and C calls undefined behaviour outright — never has to be written.

So the `.wat` is the **REFERENCE**, and the other five are checked against it.
458 bytes, assembled by `wat2wasm`, no compiler involved at any point.

### What this means for polyitch

- **`polyitch` now has a `wat` backend**, and it is the only one that runs an
  ASSEMBLER rather than a compiler. `wat2wasm` does not decide anything; the
  mapping to bytes is one-to-one, which is the entire point.
- **It passes no optimiser flag and must not.** Every other backend takes
  `-Oz` or `ReleaseSmall`; here an optimiser would be actively wrong, because
  the reason the file is WAT is that nothing may reassociate its arithmetic.
- **Detection is a `wat/` DIRECTORY, not a `*.wat` glob.** Most `.wat` files in
  the wild are `wasm2wat` output kept for reading, and recompiling those would
  launder an artefact back into a source. A hand-written module is a
  deliberate act, and deliberate acts get their own folder.
- **`doctor` should describe it as an ARBITRATION decision, not a performance
  one.** A WAT module is almost never faster than the C twin and is not trying
  to be. Reporting it beside the optimising backends without that sentence
  reads as though the user forgot to pick a real language.

### And the boundary polyitch should state rather than paper over

The same release added **GLSL**, and GLSL does **not** belong here. polyitch's
contract is *detect extra-language sources, compile each to Wasm, write one
glue file* — and a shader cannot become Wasm. Its compiler ships with the
user's graphics card and runs at page load.

The honest handling is to say so: GLSL is carried as an **asset** by polyasset,
not as a module by polyitch. Forcing a `ShaderBackend` into the
`LanguageBackend → WasmArtifact` shape would have produced a backend that
detects a language, emits nothing, and reports success — which is precisely the
*declares-but-does-not-ship* defect the graft audit exists to catch, committed
on purpose by the tool that catches it.

**A packager should refuse to host a language it cannot host, out loud.**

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
