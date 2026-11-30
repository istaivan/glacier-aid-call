#!/usr/bin/env python3
"""Package itch, FULL, and ARCHIVE_FULL, forward-slash entries only.

GLACIER AID CALL — every version delivery produces BOTH:
  glacier-aid-call-vX_YY-itch.zip   playable HTML, index.html at zip root
  glacier-aid-call-vX_YY_FULL.zip   playable root + intact development tree
  glacier-aid-call-vX_YY_ARCHIVE_FULL.zip   source references and cached inputs too

PowerShell's Compress-Archive can emit backslash entry names, which makes the
itch CDN 404 every asset on Linux. This writes entries by hand with '/' and
verifies zero backslashes before it will call the delivery good.

LOW-RAM / EQUAL QUALITY (see _playbooks/LOW_RAM_SHIP_PLAYBOOK.md):
  Never f.read() whole files into writestr — ZipFile.write streams chunks
  through DEFLATE level 6 (same quality as before, lower peak RSS). One zip
  at a time; gc.collect() between phases. Optional flags for split ships.
"""
import argparse
import gc
import os
import re
import subprocess
import sys
import zipfile

# Windows' redirected console can default to cp1252; the release logs and
# inherited Python inventory process contain Unicode punctuation.
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
os.environ['PYTHONIOENCODING'] = 'utf-8'

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIVE = os.path.join(ROOT, "live")
FALLBACK_VERSION = "0.50"

# DEFLATE level 6 = Python default = equal quality to the old writestr path.
# Do NOT drop to 1 to "save RAM" — that is a product quality cut.
COMPRESS_LEVEL = 6
# Free process working set every N files while streaming.
GC_EVERY = 25

# UE5 sources Douglas reads offline from the FULL zip. Missing markers are a
# loud warning rather than a hard failure while the dual path is still being
# built out — see ROADMAP.md.
UE_MARKERS = (
    "ue5/GlacierAidCall.uproject",
    "ue5/Source/GlacierAidCall.Target.cs",
    "ue5/Source/GlacierAidCallEditor.Target.cs",
    "ue5/Source/GlacierAidCall/GlacierAidCall.Build.cs",
    "ue5/Source/GlacierAidCall/GlacierAidCall.h",
    "ue5/Source/GlacierAidCall/GlacierAidCall.cpp",
    "ue5/Source/GlacierAidCall/Public/ACKernel.h",
    "ue5/Source/GlacierAidCall/Public/ACRunSubsystem.h",
    "ue5/Source/GlacierAidCall/Private/ACRunSubsystem.cpp",
    "ue5/Source/GlacierAidCall/Private/aid_kernel.c",
    "ue5/Content/GlacierAidCall/Bridge/track_baker_stjoe.json",
)
REQUIRED = (
    "live/js/main.js",
    "live/aid_kernel.wasm",
    "live/data/track_baker_stjoe.json",
    "ROADMAP.md",
)


def read_version():
    main = os.path.join(LIVE, "js", "main.js")
    if os.path.isfile(main):
        with open(main, "r", encoding="utf-8", errors="replace") as f:
            m = re.search(r"var VERSION\s*=\s*['\"]([^'\"]+)['\"]", f.read())
            if m:
                return m.group(1)
    return FALLBACK_VERSION


def refresh_loc_inventory():
    """Rewrite ROADMAP.md code-lines inventory for this VERSION (Douglas law).

    Same place every ship: grand total + language breakdown under
    '## Code-lines inventory'. Failing this is non-fatal for packaging but
    is printed loud — the FULL zip should carry a current count.
    """
    script = os.path.join(ROOT, "tools", "_loc_inventory.py")
    if not os.path.isfile(script):
        print("  WARN: tools/_loc_inventory.py missing — ROADMAP LOC not refreshed")
        return False
    print("Code-lines inventory (every version bump → ROADMAP.md):")
    r = subprocess.run(
        [sys.executable, script, "--quiet"],
        cwd=ROOT,
        timeout=180,
    )
    if r.returncode != 0:
        print("  WARN: LOC inventory refresh failed (exit %d)" % r.returncode)
        return False
    return True


def add(zf, abspath, arc, counter=None):
    """Stream one on-disk file into the zip.

    Equal DEFLATE quality to writestr(f.read()); peak RAM is O(chunk) not
    O(file). See LOW_RAM_SHIP_PLAYBOOK.
    """
    arc = arc.replace("\\", "/")
    # ZipFile.write streams from disk; compresslevel kept at COMPRESS_LEVEL.
    try:
        zf.write(abspath, arcname=arc,
                 compress_type=zipfile.ZIP_DEFLATED,
                 compresslevel=COMPRESS_LEVEL)
    except TypeError:
        # Python < 3.7 has no compresslevel kwarg — still streams.
        zf.write(abspath, arcname=arc, compress_type=zipfile.ZIP_DEFLATED)
    if counter is not None:
        counter[0] += 1
        if counter[0] % GC_EVERY == 0:
            gc.collect()


SKIP_DIRS = {".git", "node_modules", "__pycache__", "Intermediate", "Saved",
             "Binaries", ".vs", "DerivedDataCache", "_out", "cache",
             "chrome-prof", "dist-desktop", ".agents", ".codex", ".builder-cache"}
SKIP_NAMES = {".ds_store", "thumbs.db"}


def walk(base, prefix, zf, skip_ext=(), counter=None):
    n = 0
    if counter is None:
        counter = [0]
    for root, dirs, files in os.walk(base):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        # Stable order — easier to debug; no parallel fan-out (would raise peak).
        files = sorted(files)
        dirs.sort()
        for fn in files:
            if fn.lower() in SKIP_NAMES:
                continue
            if os.path.splitext(fn)[1].lower() in skip_ext:
                continue
            ap = os.path.join(root, fn)
            rel = os.path.relpath(ap, base)
            add(zf, ap, (prefix + rel) if prefix else rel, counter)
            n += 1
    return n


def package_itch(ver):
    out = package_path(ver, 'itch') + '.partial'
    counter = [0]
    # allowZip64: large music trees without holding them all at once
    with zipfile.ZipFile(out, "x", compression=zipfile.ZIP_DEFLATED,
                         allowZip64=True) as z:
        n = walk(LIVE, "", z, counter=counter)
    gc.collect()
    return out, n


def package_full(ver):
    out = package_path(ver, 'full') + '.partial'
    skip = {".zip", ".pdb", ".exp", ".mp4", ".exe", ".partial"}
    counter = [0]
    with zipfile.ZipFile(out, "x", compression=zipfile.ZIP_DEFLATED,
                         allowZip64=True) as z:
        n = walk(LIVE, "live/", z, skip, counter)
        for d in ("docs", "tools", "ue5", "Reference", "_playbooks", "desktop"):
            base = os.path.join(ROOT, d)
            if os.path.isdir(base):
                n += walk(base, d + "/", z, skip, counter)
        for fn in sorted(os.listdir(ROOT)):
            ap = os.path.join(ROOT, fn)
            if os.path.isfile(ap) and (fn.endswith((".md", ".txt")) or fn in ("package.json", "package-lock.json")):
                add(z, ap, fn, counter)
                n += 1
        z.writestr('index.html', FULL_LAUNCHER)
        n += 1
    gc.collect()
    return out, n


# Keep live/ intact so every build tool and authored source path still works.
# This root entry serves the identical game without duplicating 470 MB of music.
FULL_LAUNCHER = '''<!doctype html><html lang="en"><meta charset="utf-8">
<title>Glacier Aid Call</title><script>
location.replace('live/index.html' + location.search + location.hash);
</script><a href="live/index.html">Play Glacier Aid Call</a></html>'''


def package_path(ver, kind):
    suffix = {'itch': '-itch', 'full': '_FULL', 'archive': '_ARCHIVE_FULL'}[kind]
    return os.path.join(ROOT, f"glacier-aid-call-v{ver.replace('.', '_')}{suffix}.zip")


def package_archive(ver):
    out = package_path(ver, 'archive') + '.partial'
    counter = [0]
    # Source caches and reference photos belong here. Previous shipped ZIPs,
    # desktop depots and extracted historical builds remain KEEP-FOREVER on disk.
    excluded_dirs = SKIP_DIRS - {'cache'}
    excluded_ext = {'.zip', '.exe', '.pdb', '.exp', '.partial', '.pyc'}
    with zipfile.ZipFile(out, 'x', compression=zipfile.ZIP_DEFLATED, allowZip64=True) as z:
        for current, dirs, files in os.walk(ROOT):
            dirs[:] = sorted(d for d in dirs if d not in excluded_dirs and
                             not d.startswith('glacier-aid-call-v') and not d.startswith('SteamDepot-v'))
            for name in sorted(files):
                if name.lower() in SKIP_NAMES or os.path.splitext(name)[1].lower() in excluded_ext:
                    continue
                absolute = os.path.join(current, name)
                relative = os.path.relpath(absolute, ROOT).replace('\\', '/')
                if relative == 'index.html':
                    raise RuntimeError('Root index would collide with archive launcher')
                add(z, absolute, relative, counter)
        z.writestr('index.html', FULL_LAUNCHER)
    return out, counter[0] + 1


REF_RE = re.compile(
    r"""(?:src|href)\s*=\s*['"]([^'"#?]+)['"]"""
    r"""|fetch\(\s*['"]([^'"#?]+)['"]"""
    r"""|url\(\s*['"]?([^'")?#]+)""", re.I)


def case_audit(names):
    """Windows is case-insensitive; itch serves from Linux, which is not.

    Two failure modes, both of which 404 every asset in exactly the way that
    looks like the zip is broken:
      1. two entries differing only by case
      2. a reference in HTML/CSS/JS whose case does not match the file on disk

    Checked here rather than discovered after upload.
    """
    problems = []

    lower = {}
    for n in names:
        lower.setdefault(n.lower(), []).append(n)
    for k, v in lower.items():
        if len(v) > 1:
            problems.append(f"entries differ only by case: {', '.join(sorted(v))}")

    exact = set(names)
    ci = {n.lower(): n for n in names}
    scan = [n for n in names
            if n.lower().endswith((".html", ".css", ".js"))]
    for n in scan:
        p = os.path.join(LIVE, n)
        if not os.path.isfile(p):
            continue
        try:
            with open(p, "r", encoding="utf-8", errors="replace") as f:
                body = f.read()
        except OSError:
            continue
        base = os.path.dirname(n)
        for m in REF_RE.finditer(body):
            ref = m.group(1) or m.group(2) or m.group(3)
            if not ref or ref.startswith(("http:", "https:", "data:", "//", "#")):
                continue
            target = os.path.normpath(os.path.join(base, ref)).replace("\\", "/")
            if target in exact:
                continue
            hit = ci.get(target.lower())
            if hit:
                problems.append(f"{n}: refers to '{ref}' but the file is '{hit}'")
            # a miss with no case-insensitive hit is a genuinely absent file,
            # which the browser test catches; not this check's business
    return problems


def verify(path, ver, full, archive=False):
    with zipfile.ZipFile(path) as z:
        names = set(z.namelist())
        bs = sum(1 for n in names if "\\" in n)
        mb = os.path.getsize(path) / (1024 * 1024)
        print(f"  {os.path.basename(path)}: {len(names)} entries, "
              f"{mb:.1f} MB, backslash={bs}")
        ok = bs == 0 and len(names) == len(z.namelist()) and 'index.html' in names
        # The ~1000-file ceiling is itch's HTML-upload limit (2026-08-12
        # doctrine: "upload only -itch.zip as Kind=HTML; FULL is the
        # archive"). It fails the itch zip only; FULL is warned, never
        # failed -- its diagnostics record grows with every sitting
        # (2026-09-18: 1018 files, 255 of them docs/diagnostics).
        if not archive and not full and len(names) > 1000:
            print('    ERROR: itch HTML ZIP exceeds 1000 files')
            ok = False
        elif full and not archive and len(names) > 1000:
            print(f'    note: FULL carries {len(names)} files; it is the local archive, not the itch HTML upload')
        broken = z.testzip()
        if broken:
            print('    ERROR: CRC failure:', broken)
            ok = False
        if not full:
            ok = ok and "index.html" in names
            print(f"    index@root={'index.html' in names}")
            print(f"    wasm={'aid_kernel.wasm' in names}")
            print(f"    three={'vendor/three.min.js' in names}")
            print(f"    font={'assets/fonts/PressStart2P-latin.woff2' in names}")
            print(f"    music={sum(1 for n in names if n.startswith('assets/music/'))}")
            print(f"    data={sum(1 for n in names if n.startswith('data/'))}")
            probs = case_audit(sorted(names))
            if probs:
                print("    ERROR case problems (itch serves from Linux):")
                for p in probs:
                    print(f"      - {p}")
                ok = False
            else:
                print("    case audit=clean")
            js = "js/main.js"
            if js in names:
                m = re.search(r"var VERSION\s*=\s*['\"]([^'\"]+)['\"]",
                              z.read(js).decode("utf-8", "replace"))
                got = m.group(1) if m else "?"
                print(f"    VERSION={got}")
                if got != ver:
                    print(f"    ERROR: VERSION mismatch, want {ver}")
                    ok = False
        else:
            miss_req = [m for m in REQUIRED if m not in names]
            if miss_req:
                print("    ERROR missing required:")
                for m in miss_req:
                    print(f"      - {m}")
                ok = False
            for required in ('desktop/main.cjs', 'desktop/preload.cjs', 'package.json'):
                if required not in names:
                    print('    ERROR missing desktop source:', required)
                    ok = False
            ue = [n for n in names
                  if n.startswith("ue5/") and n.endswith((".h", ".cpp", ".cs", ".c"))]
            print(f"    ue5 source files={len(ue)}")
            miss_ue = [m for m in UE_MARKERS if m not in names]
            if miss_ue:
                print("    ERROR: UE5 dual-path payload incomplete:")
                for m in miss_ue:
                    print(f"      - {m}")
                print("    Douglas reads the UE sources from the FULL zip.")
                ok = False
            else:
                print("    UE5 payload complete — the same aid_kernel.c "
                      "compiles on all four targets")
        print("    " + ("VERIFY OK" if ok else "VERIFY FAILED"))
        return ok


def version_agreement(ver):
    """The game version, the C kernel and the JS twin must all say the same
    thing.

    AC_VERSION sat at 50 while the game reached 1.12, and because the boot
    screen prints the KERNEL's number it displayed "v0.50" on a v1.12 build for
    a dozen releases. Nobody noticed because nothing compared them."""
    want = int(round(float(ver) * 100))
    ok = True

    kc = os.path.join(ROOT, "tools", "wasm", "aid_kernel.c")
    if os.path.isfile(kc):
        with open(kc, "r", encoding="utf-8", errors="replace") as f:
            m = re.search(r"#define\s+AC_VERSION\s+(\d+)", f.read())
        got = int(m.group(1)) if m else -1
        print(f"  aid_kernel.c AC_VERSION = {got} (want {want})")
        if got != want:
            print("    ERROR: kernel version does not match the game version")
            ok = False

    kj = os.path.join(ROOT, "live", "js", "kernel.js")
    if os.path.isfile(kj):
        with open(kj, "r", encoding="utf-8", errors="replace") as f:
            m = re.search(r"ac_version:\s*function\s*\(\)\s*\{\s*return\s+(\d+)", f.read())
        got = int(m.group(1)) if m else -1
        print(f"  kernel.js twin ac_version = {got} (want {want})")
        if got != want:
            print("    ERROR: JS twin version does not match the game version")
            ok = False

    # ---- ONE KERNEL, FOUR TARGETS ------------------------------------------
    #
    # "Private/aid_kernel.c is BYTE-FOR-BYTE the file that clang compiles to
    # WebAssembly" is the first sentence of ACKernel.h and the entire argument
    # for the dual path. It stopped being true on 2026-08-01 and this script
    # went on printing "the same aid_kernel.c compiles on all four targets" on
    # every release for three days, because nothing compared the two files --
    # which is precisely the fault this whole function exists to prevent, in
    # another costume.
    #
    # build_wasm.ps1 now copies the file. This checks that it did, and REFUSES
    # TO SHIP if it did not, because a sync that depends on somebody
    # remembering to run a script is not a guarantee.
    ku = os.path.join(ROOT, "ue5", "Source", "GlacierAidCall", "Private",
                      "aid_kernel.c")
    if os.path.isfile(kc) and os.path.isfile(ku):
        with open(kc, "rb") as f:
            a = f.read()
        with open(ku, "rb") as f:
            b = f.read()
        same = (a == b)
        print(f"  UE5 kernel is byte-identical = {same} "
              f"({len(a)} vs {len(b)} bytes)")
        if not same:
            print("    ERROR: the UE5 copy of aid_kernel.c has drifted from "
                  "tools/wasm/aid_kernel.c. Run tools/build_wasm.ps1, which "
                  "syncs it. The dual path's whole claim is that these are "
                  "the same file.")
            ok = False
    return ok


def smoke():
    """Call the wasm the way the game does, before packaging it.

    node --check cannot see a missing wasm export; that is what shipped the
    v0.50 dispatch crash. This gate is not optional.

    Each harness is a *separate* Node process with a bounded old-space heap
    so the OS can reclaim between runs (LOW_RAM_SHIP_PLAYBOOK)."""
    import subprocess
    ok = True
    # 1536 MB ceiling: enough for track-heavy harnesses, not a blank cheque.
    node = ["node", "--max-old-space-size=1536"]
    for name in ("smoke_kernel.mjs", "harness.mjs", "harness_scenes.mjs",
                 "harness_render.mjs", "harness_parity.mjs",
                 "harness_missions.mjs", "harness_poles.mjs",
                 "harness_land.mjs", "harness_placement.mjs", "harness_text.mjs",
                 "harness_faults.mjs", "harness_signs.mjs",
                 "harness_wildlife.mjs", "harness_compass.mjs",
                 "harness_control.mjs", "harness_stage_transition.mjs",
                 "harness_route_logic.mjs", "harness_junction_entries.mjs",
                 "harness_redispatch.mjs", "harness_flight.mjs", "harness_itineraries.mjs",
                 "harness_care_geography.mjs", "harness_road_choices.mjs", "harness_roundabout_routes.mjs", "harness_route_intent.mjs",
                 "harness_physical_routes.mjs", "harness_highway_profiles.mjs", "harness_assets.mjs", "harness_attract.mjs",
                 "harness_desktop.cjs"):
        h = os.path.join(ROOT, "tools", name)
        if not os.path.isfile(h):
            print(f"  ERROR: tools/{name} missing, required layer is unchecked")
            ok = False
            continue
        r = subprocess.run(node + [h], capture_output=True, text=True,
                           encoding='utf-8', errors='replace', timeout=180)
        tail = [ln for ln in r.stdout.strip().splitlines() if ln.strip()]
        summary = next((ln for ln in reversed(tail) if "PASS" in ln or "SMOKE" in ln),
                       tail[-1] if tail else "(no output)")
        print(f"  {name:22s} {summary.strip()}")
        if r.returncode != 0:
            ok = False
            for ln in tail[-14:]:
                print("      " + ln)
            for ln in r.stderr.strip().splitlines()[-14:]:
                print("      " + ln)
        # Drop stdout buffers; let the OS reclaim Node's heap before the next.
        del r, tail
        gc.collect()
    # Connector authoring lives in Python; it guards the surveyed input path
    # against one-way reversals and invented bridges before a road can ship.
    py_harness = os.path.join(ROOT, 'tools', 'harness_directed_roads.py')
    r = subprocess.run([sys.executable, py_harness], capture_output=True, text=True,
                       encoding='utf-8', errors='replace', timeout=180)
    count = re.search(r'Ran (\d+) tests?', r.stderr)
    good = r.returncode == 0 and count is not None and int(count.group(1)) > 0
    print('  harness_directed_roads.py ' + ('PASS ' + count.group(1) + ' authoring cases' if good else 'FAIL'))
    if not good:
        ok = False
        print((r.stdout + r.stderr)[-4000:])
    return ok


def free_ram_gb():
    """Best-effort free physical RAM in GB (Windows via ctypes; else None)."""
    try:
        import ctypes
        class M(ctypes.Structure):
            _fields_ = [
                ("dwLength", ctypes.c_ulong),
                ("dwMemoryLoad", ctypes.c_ulong),
                ("ullTotalPhys", ctypes.c_ulonglong),
                ("ullAvailPhys", ctypes.c_ulonglong),
                ("ullTotalPageFile", ctypes.c_ulonglong),
                ("ullAvailPageFile", ctypes.c_ulonglong),
                ("ullTotalVirtual", ctypes.c_ulonglong),
                ("ullAvailVirtual", ctypes.c_ulonglong),
                ("sullAvailExtendedVirtual", ctypes.c_ulonglong),
            ]
        m = M()
        m.dwLength = ctypes.sizeof(M)
        if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m)):
            return m.ullAvailPhys / (1024 ** 3)
    except Exception:
        pass
    return None


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Three-ZIP ship (streaming, low peak RAM)")
    kind = ap.add_mutually_exclusive_group()
    kind.add_argument("--itch-only", action="store_true",
                    help="Only build the itch zip (split ship under tight RAM)")
    kind.add_argument("--full-only", action="store_true",
                    help="Only build the FULL zip")
    kind.add_argument("--archive-only", action="store_true",
                    help="Only build ARCHIVE_FULL, including source references")
    ap.add_argument("--check-only", action="store_true",
                    help="Run the source/version gates without packaging")
    ap.add_argument("--skip-harness", action="store_true",
                    help="Skip harness gate (only after a green run this session)")
    ap.add_argument("--skip-version-check", action="store_true",
                    help="Skip triad check (emergency only)")
    ap.add_argument("--skip-loc", action="store_true",
                    help="Skip ROADMAP code-lines inventory refresh (emergency only)")
    args = ap.parse_args()

    ver = read_version()
    ram = free_ram_gb()
    print(f"Packaging Glacier Aid Call v{ver} "
          f"({'itch only' if args.itch_only else 'FULL only' if args.full_only else 'ARCHIVE_FULL only' if args.archive_only else 'itch + FULL + ARCHIVE_FULL'})")
    print(f"  stream DEFLATE level={COMPRESS_LEVEL}  "
          f"(equal quality, lower peak — LOW_RAM_SHIP_PLAYBOOK)")
    if ram is not None:
        print(f"  free RAM ≈ {ram:.2f} GB")
        if ram < 4.0:
            print("  NOTE: free RAM < 4 GB — streaming packager active; "
                  "close browsers if this still OOMs")

    subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'data_inventory.py')], check=True)
    # Douglas: every version bump refreshes grand total + language breakdown
    # in the fixed ROADMAP inventory section (same place every ship).
    if not args.skip_loc:
        refresh_loc_inventory()
    else:
        print("Code-lines inventory: SKIPPED (--skip-loc)")

    if not args.skip_version_check:
        print("Version agreement:")
        if not version_agreement(ver):
            print("DELIVERY BLOCKED: version numbers disagree")
            sys.exit(1)
    if not args.skip_harness:
        print("Harnesses:")
        if not smoke():
            print("DELIVERY BLOCKED: a harness is failing")
            sys.exit(1)
    else:
        print("Harnesses: SKIPPED (--skip-harness)")

    if args.check_only:
        print('SOURCE CHECKS OK; browser and executable probes are separate required gates')
        sys.exit(0)

    gc.collect()
    selected = ['itch'] if args.itch_only else ['full'] if args.full_only else ['archive'] if args.archive_only else ['itch', 'full', 'archive']
    for item in selected:
        for target in [package_path(ver, item), package_path(ver, item) + '.partial']:
            if os.path.exists(target):
                raise SystemExit('KEEP-FOREVER: refusing to overwrite ' + target)
    builders = {'itch': package_itch, 'full': package_full, 'archive': package_archive}
    for item in selected:
        temporary, count = builders[item](ver)
        print(f'{item.upper()}: {count} files')
        if not verify(temporary, ver, item != 'itch', item == 'archive'):
            raise SystemExit('DELIVERY INCOMPLETE: unverified .partial retained')
        os.rename(temporary, package_path(ver, item))
        gc.collect()
    print(f"DELIVERY OK: {', '.join(selected)} for v{ver}")
    # The harness battery proves the DATA. It never opens a browser, so the
    # whole renderer-side class of fault (v6.57's NaN bounding sphere, which
    # printed once per frame and passed fourteen green harnesses) is invisible
    # to it. probe_browser.mjs closes that in ~90 s.
    #
    # Deliberately a REMINDER and not a gate: Chrome plus a 350 MB DEFLATE is
    # exactly the parallel heavy work AGENTIC_SESSION_HYGIENE forbids. Run it
    # BEFORE packaging, alone. See FAST_FAULT_ISOLATION_PLAYBOOK.
    print("  reminder: node tools/probe_browser.mjs   "
          "(real browser + console gate — run it ALONE, before packaging)")
