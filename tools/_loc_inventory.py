# -*- coding: utf-8 -*-
"""LOC inventory by language — refresh ROADMAP.md section in place.

LAW (Douglas 2026-08-05): every version bump / dual-zip ship MUST rewrite
the "## Code-lines inventory" block at the top of ROADMAP.md (same place,
grand total + language breakdown). package_zips.py calls this automatically
before packaging so the FULL zip always carries a current count.

Standalone:  python tools/_loc_inventory.py
"""
from __future__ import annotations

import collections
import json
import os
import re
import sys
from datetime import date

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

SKIP_DIRS = {
    "node_modules", ".git", "__pycache__", ".cache", "cache",
    "Binaries", "Intermediate", "Saved", "DerivedDataCache",
    ".vs", ".idea", "DerivedData", "Build", "_ver_cmp_side", "dist-desktop",
    "_out", "chrome-prof",
}
EXT = {
    ".js": "JavaScript", ".mjs": "JavaScript", ".cjs": "JavaScript",
    ".c": "C", ".h": "C/C++ headers", ".cpp": "C++", ".hpp": "C/C++ headers",
    ".cs": "C#", ".py": "Python", ".ps1": "PowerShell",
    ".html": "HTML", ".htm": "HTML", ".css": "CSS",
    ".json": "JSON", ".md": "Markdown", ".txt": "Text",
    ".ini": "INI", ".uproject": "UE project",
    ".bat": "Batch", ".cmd": "Batch",
}
BIN = {
    ".png": "Images", ".jpg": "Images", ".jpeg": "Images", ".gif": "Images",
    ".webp": "Images", ".bmp": "Images",
    ".mp3": "Audio", ".ogg": "Audio", ".wav": "Audio", ".flac": "Audio",
    ".wasm": "WebAssembly", ".ttf": "Fonts", ".otf": "Fonts",
    ".woff": "Fonts", ".woff2": "Fonts",
}


def skipdir(n):
    if n.startswith('SteamDepot-v'):
        return True
    if n in SKIP_DIRS:
        return True
    if n.startswith(".") and n != ".grok":
        return True
    if n.startswith("glacier-aid-call-v") and n.endswith("_FULL"):
        return True
    if n.endswith("_files"):
        return True
    return False


def bucket(rel):
    r = rel.replace("\\", "/").lower()
    if "/vendor/" in r or "/third_party/" in r or r.endswith("three.min.js"):
        return "vendor"
    base = os.path.basename(r)
    if (base.startswith("grok") and base.endswith(".html")) or \
       "approximatelyjustbelowskiarea" in base:
        return "research_html"
    return "core"


def count_tree(root=ROOT):
    core, core_f = collections.Counter(), collections.Counter()
    vend, vend_f = collections.Counter(), collections.Counter()
    res, res_f = collections.Counter(), collections.Counter()
    allc, allf = collections.Counter(), collections.Counter()
    bins, binb = collections.Counter(), collections.Counter()

    for dp, dns, fns in os.walk(root):
        dns[:] = [d for d in dns if not skipdir(d)]
        for fn in fns:
            if fn.endswith((".zip", ".log")):
                continue
            path = os.path.join(dp, fn)
            rel = os.path.relpath(path, root)
            ext = os.path.splitext(fn)[1].lower()
            try:
                sz = os.path.getsize(path)
            except OSError:
                continue
            if ext in BIN:
                bins[BIN[ext]] += 1
                binb[BIN[ext]] += sz
                continue
            lang = EXT.get(ext)
            if not lang:
                continue
            try:
                with open(path, "rb") as f:
                    data = f.read()
                if b"\x00" in data[:8192]:
                    continue
                t = data.decode("utf-8", errors="replace")
                n = t.count("\n")
                if t and not t.endswith("\n"):
                    n += 1
            except Exception:
                continue
            b = bucket(rel)
            allc[lang] += n
            allf[lang] += 1
            if b == "core":
                core[lang] += n
                core_f[lang] += 1
            elif b == "vendor":
                vend[lang] += n
                vend_f[lang] += 1
            else:
                res[lang] += n
                res_f[lang] += 1

    return {
        "core": core, "core_f": core_f,
        "vend": vend, "vend_f": vend_f,
        "res": res, "res_f": res_f,
        "allc": allc, "allf": allf,
        "bins": bins, "binb": binb,
    }


def read_version(root=ROOT):
    main = os.path.join(root, "live", "js", "main.js")
    if os.path.isfile(main):
        with open(main, "r", encoding="utf-8", errors="replace") as f:
            m = re.search(r"var VERSION\s*=\s*['\"]([^'\"]+)", f.read())
            if m:
                return m.group(1)
    return "?"


def _table(counter, files, total):
    rows = []
    for lang, n in sorted(counter.items(), key=lambda x: -x[1]):
        pct = 100.0 * n / total if total else 0
        rows.append(
            "| %s | %d | %s | %.1f%% |"
            % (lang, files[lang], format(n, ","), pct)
        )
    rows.append(
        "| **TOTAL** | **%d** | **%s** | **100%%** |"
        % (sum(files.values()), format(total, ","))
    )
    return "\n".join(rows)


def render_section(stats, ver, when=None):
    when = when or date.today().isoformat()
    core, core_f = stats["core"], stats["core_f"]
    vend, vend_f = stats["vend"], stats["vend_f"]
    res, res_f = stats["res"], stats["res_f"]
    bins, binb = stats["bins"], stats["binb"]
    core_tot = sum(core.values())
    vend_tot = sum(vend.values())
    res_tot = sum(res.values())
    all_tot = sum(stats["allc"].values())

    md = []
    md.append("## Code-lines inventory")
    md.append("")
    md.append(
        "**Counted:** %s · live VERSION **%s** · physical lines "
        "(blanks + comments included)."
        % (when, ver)
    )
    md.append("")
    md.append(
        "**Auto-refresh:** rewritten on every dual-zip ship "
        "(`python tools/package_zips.py` → `tools/_loc_inventory.py`). "
        "Same place in ROADMAP every version bump — do not hand-edit."
    )
    md.append("")
    md.append("**Method:** walk project tree; count UTF-8 newlines per extension.")
    md.append(
        "**Excluded dirs:** `node_modules`, `.git`, `__pycache__`, "
        "`tools/geo/cache`, UE `Intermediate`/`Binaries`/`Saved`, "
        "`tools/_ver_cmp_side`, `_out`, `chrome-prof`, `dist-desktop`, "
        "`glacier-aid-call-v*_FULL` extract trees, "
        "browser `*_files` dumps, root `*.zip` / `*.log`."
    )
    md.append(
        "**Buckets:** *core* = first-party game/tools/docs/UE source · "
        "*vendor* = `vendor/` + `third_party/` + `three.min.js` · "
        "*research HTML* = root GROK/reference HTML dumps (not runtime)."
    )
    md.append("")
    md.append("### Core project source (the real ship)")
    md.append("")
    md.append("| Language | Files | Lines | Share |")
    md.append("|---|---:|---:|---:|")
    md.append(_table(core, core_f, core_tot))
    md.append("")
    md.append("### Vendor / third-party (headers + minified libs, not written here)")
    md.append("")
    md.append("| Language | Files | Lines | Share |")
    md.append("|---|---:|---:|---:|")
    md.append(_table(vend, vend_f, vend_tot) if vend_tot else "| — | 0 | 0 | — |")
    md.append("")
    md.append("### Research / reference HTML dumps (not the game)")
    md.append("")
    md.append("| Language | Files | Lines | Share |")
    md.append("|---|---:|---:|---:|")
    md.append(_table(res, res_f, res_tot) if res_tot else "| — | 0 | 0 | — |")
    md.append("")
    md.append("### All text sources combined")
    md.append("")
    md.append("| Bucket | Lines |")
    md.append("|---|---:|")
    md.append("| Core | %s |" % format(core_tot, ","))
    md.append("| Vendor / third-party | %s |" % format(vend_tot, ","))
    md.append("| Research HTML dumps | %s |" % format(res_tot, ","))
    md.append("| **Grand total text** | **%s** |" % format(all_tot, ","))
    md.append("")
    md.append("### Binary assets (files, not lines)")
    md.append("")
    md.append("| Kind | Files | Size |")
    md.append("|---|---:|---:|")
    for k, n in sorted(bins.items(), key=lambda x: -binb[x[0]]):
        md.append("| %s | %d | %.2f MB |" % (k, n, binb[k] / 1e6))
    md.append("")
    md.append(
        "Manual re-run: `python tools/_loc_inventory.py` "
        "(also writes `_loc_inventory.json`)."
    )
    md.append("")
    return "\n".join(md), {
        "version_at_count": ver,
        "core_total": core_tot,
        "vendor_total": vend_tot,
        "research_html_total": res_tot,
        "grand_total": all_tot,
        "core": [
            {"lang": l, "files": core_f[l], "lines": n}
            for l, n in sorted(core.items(), key=lambda x: -x[1])
        ],
        "vendor": [
            {"lang": l, "files": vend_f[l], "lines": n}
            for l, n in sorted(vend.items(), key=lambda x: -x[1])
        ],
        "binary": [
            {"kind": k, "files": n, "mb": round(binb[k] / 1e6, 2)}
            for k, n in sorted(bins.items(), key=lambda x: -binb[x[0]])
        ],
    }


def inject_roadmap(block, root=ROOT):
    """Replace or insert the inventory section at the fixed ROADMAP anchor."""
    path = os.path.join(root, "ROADMAP.md")
    text = open(path, encoding="utf-8", errors="replace").read()
    # Remove any existing inventory block (between header and next --- / version / build)
    text2, n = re.subn(
        r"\n## Code-lines inventory\n[\s\S]*?(?=\n---\n|\n### 2026-|\n## Build Log)",
        "\n",
        text,
        count=1,
    )
    text = text2
    marker = (
        "Philosophy: **additive only.** Nothing below gets removed to make room.\n\n---\n"
    )
    if marker in text:
        text = text.replace(marker, marker + "\n" + block + "\n---\n\n", 1)
    else:
        parts = text.split("---", 2)
        if len(parts) >= 3:
            text = (
                parts[0] + "---" + parts[1] + "---\n\n" + block + "\n---" + parts[2]
            )
        else:
            text = block + "\n" + text
    open(path, "w", encoding="utf-8", newline="\n").write(text)
    return path


def update_roadmap(root=ROOT, quiet=False):
    """Count + inject. Returns summary dict. Used by package_zips.py."""
    os.chdir(root)
    from source_tally import refresh
    refresh(__import__('pathlib').Path(root))
    ver = read_version(root)
    stats = count_tree(root)
    block, summary = render_section(stats, ver)
    inject_roadmap(block, root)
    json.dump(
        summary,
        open(os.path.join(root, "_loc_inventory.json"), "w", encoding="utf-8"),
        indent=2,
    )
    if not quiet:
        print(block)
        print(
            "OK core=%d vendor=%d research=%d grand=%d ver=%s"
            % (
                summary["core_total"],
                summary["vendor_total"],
                summary["research_html_total"],
                summary["grand_total"],
                ver,
            )
        )
    else:
        print(
            "LOC inventory -> ROADMAP.md  core=%s  grand=%s  v%s"
            % (
                format(summary["core_total"], ","),
                format(summary["grand_total"], ","),
                ver,
            )
        )
    return summary


def main():
    quiet = "--quiet" in sys.argv
    update_roadmap(quiet=quiet)


if __name__ == "__main__":
    main()
