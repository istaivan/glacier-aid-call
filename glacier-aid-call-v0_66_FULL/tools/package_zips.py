#!/usr/bin/env python3
"""Package the lean itch zip and the FULL dev zip, forward-slash entries only.

GLACIER AID CALL — every version delivery produces BOTH:
  glacier-aid-call-vX_YY-itch.zip   playable HTML, index.html at zip root
  glacier-aid-call-vX_YY_FULL.zip   live/ + docs/ + tools/ + ue5/ sources

PowerShell's Compress-Archive can emit backslash entry names, which makes the
itch CDN 404 every asset on Linux. This writes entries by hand with '/' and
verifies zero backslashes before it will call the delivery good.
"""
import os
import re
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIVE = os.path.join(ROOT, "live")
FALLBACK_VERSION = "0.50"

# UE5 sources Douglas reads offline from the FULL zip. Missing markers are a
# loud warning rather than a hard failure while the dual path is still being
# built out — see ROADMAP.md.
UE_MARKERS = (
    "ue5/GlacierAidCall.uproject",
    "ue5/Source/GlacierAidCall/GlacierAidCall.Build.cs",
    "ue5/Source/GlacierAidCall/Private/aid_kernel.c",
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


def add(zf, abspath, arc):
    arc = arc.replace("\\", "/")
    zi = zipfile.ZipInfo(arc)
    zi.compress_type = zipfile.ZIP_DEFLATED
    zi.external_attr = 0o644 << 16
    with open(abspath, "rb") as f:
        zf.writestr(zi, f.read())


SKIP_DIRS = {".git", "node_modules", "__pycache__", "Intermediate", "Saved",
             "Binaries", ".vs", "DerivedDataCache", "_out", "cache",
             "chrome-prof"}
SKIP_NAMES = {".ds_store", "thumbs.db"}


def walk(base, prefix, zf, skip_ext=()):
    n = 0
    for root, dirs, files in os.walk(base):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for fn in files:
            if fn.lower() in SKIP_NAMES:
                continue
            if os.path.splitext(fn)[1].lower() in skip_ext:
                continue
            ap = os.path.join(root, fn)
            rel = os.path.relpath(ap, base)
            add(zf, ap, (prefix + rel) if prefix else rel)
            n += 1
    return n


def package_itch(ver):
    out = os.path.join(ROOT, f"glacier-aid-call-v{ver.replace('.', '_')}-itch.zip")
    with zipfile.ZipFile(out, "w") as z:
        n = walk(LIVE, "", z)
    return out, n


def package_full(ver):
    out = os.path.join(ROOT, f"glacier-aid-call-v{ver.replace('.', '_')}_FULL.zip")
    skip = {".zip", ".pdb", ".exp", ".mp4"}
    with zipfile.ZipFile(out, "w") as z:
        n = walk(LIVE, "live/", z, skip)
        for d in ("docs", "tools", "ue5", "Reference", "_playbooks"):
            base = os.path.join(ROOT, d)
            if os.path.isdir(base):
                n += walk(base, d + "/", z, skip)
        for fn in os.listdir(ROOT):
            ap = os.path.join(ROOT, fn)
            if os.path.isfile(ap) and (fn.endswith(".md") or fn.endswith(".txt")):
                add(z, ap, fn)
                n += 1
    return out, n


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


def verify(path, ver, full):
    with zipfile.ZipFile(path) as z:
        names = set(z.namelist())
        bs = sum(1 for n in names if "\\" in n)
        mb = os.path.getsize(path) / (1024 * 1024)
        print(f"  {os.path.basename(path)}: {len(names)} entries, "
              f"{mb:.1f} MB, backslash={bs}")
        ok = bs == 0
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
            ue = [n for n in names
                  if n.startswith("ue5/") and n.endswith((".h", ".cpp", ".cs", ".c"))]
            print(f"    ue5 source files={len(ue)}")
            miss_ue = [m for m in UE_MARKERS if m not in names]
            if miss_ue:
                print("    WARNING: UE5 dual-path payload not in this build yet:")
                for m in miss_ue:
                    print(f"      - {m}")
                print("    (tracked in ROADMAP.md; itch ship is unaffected)")
        print("    " + ("VERIFY OK" if ok else "VERIFY FAILED"))
        return ok


def smoke():
    """Call the wasm the way the game does, before packaging it.

    node --check cannot see a missing wasm export; that is what shipped the
    v0.50 dispatch crash. This gate is not optional."""
    import subprocess
    ok = True
    for name in ("smoke_kernel.mjs", "harness.mjs", "harness_scenes.mjs"):
        h = os.path.join(ROOT, "tools", name)
        if not os.path.isfile(h):
            print(f"  WARNING: tools/{name} missing, that layer is unchecked")
            continue
        r = subprocess.run(["node", h], capture_output=True, text=True)
        tail = [ln for ln in r.stdout.strip().splitlines() if ln.strip()]
        summary = next((ln for ln in reversed(tail) if "PASS" in ln or "SMOKE" in ln),
                       tail[-1] if tail else "(no output)")
        print(f"  {name:22s} {summary.strip()}")
        if r.returncode != 0:
            ok = False
            for ln in tail[-14:]:
                print("      " + ln)
    return ok


if __name__ == "__main__":
    ver = read_version()
    print(f"Packaging Glacier Aid Call v{ver} (itch + FULL)")
    print("Harnesses:")
    if not smoke():
        print("DELIVERY BLOCKED: a harness is failing")
        sys.exit(1)
    itch, ni = package_itch(ver)
    print(f"ITCH {os.path.basename(itch)}: {ni} files")
    full, nf = package_full(ver)
    print(f"FULL {os.path.basename(full)}: {nf} files")
    a = verify(itch, ver, False)
    b = verify(full, ver, True)
    if not (a and b):
        print("DELIVERY INCOMPLETE")
        sys.exit(1)
    print(f"DELIVERY OK: both zips for v{ver}")
