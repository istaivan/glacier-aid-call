#!/usr/bin/env python3
"""fix_encoding.py — undo cp1252 mojibake in the live JS.

PowerShell's Set-Content re-encoded a UTF-8 source through the system ANSI
codepage, turning every em dash and interpunct into mojibake. Rather than hand
-repair, decode the damage and re-write as UTF-8 without a BOM.

Also normalises the whole live/ tree so nothing else is carrying a stray BOM
into the itch zip.
"""
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIVE = os.path.join(ROOT, "live")

# what cp1252-through-utf8 damage looks like coming back
FIXES = [
    ("â€”", "—"),   # em dash
    ("â€™", "’"),   # right single quote
    ("â€", "“"),
    ("â€", "”"),
    ("Â·", "·"),          # middle dot
    ("Â©", "©"),          # copyright
    ("â†’", "→"),    # arrow
]


def main():
    changed = []
    for root, dirs, files in os.walk(LIVE):
        dirs[:] = [d for d in dirs if d not in ("assets", "vendor")]
        for fn in files:
            if not fn.endswith((".js", ".html", ".css", ".md", ".json")):
                continue
            p = os.path.join(root, fn)
            with open(p, "rb") as f:
                raw = f.read()
            had_bom = raw.startswith(b"\xef\xbb\xbf")
            text = raw.decode("utf-8-sig", errors="replace")
            before = text
            for bad, good in FIXES:
                text = text.replace(bad, good)
            if text != before or had_bom:
                with open(p, "w", encoding="utf-8", newline="") as f:
                    f.write(text)
                rel = os.path.relpath(p, ROOT)
                why = []
                if text != before:
                    why.append("mojibake")
                if had_bom:
                    why.append("BOM")
                changed.append(f"{rel} ({', '.join(why)})")
    if changed:
        print("repaired:")
        for c in changed:
            print("  " + c)
    else:
        print("nothing to repair")
    return 0


if __name__ == "__main__":
    sys.exit(main())
