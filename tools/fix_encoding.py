#!/usr/bin/env python3
"""fix_encoding.py - undo cp1252 mojibake and strip BOMs, properly this time.

THE HISTORY, because it took four attempts and the failures are instructive:

  v1  stored the mojibake patterns as literal mojibake. Sweeping its own source
      "repaired" the table into identity mappings. The tool became a silent
      no-op and went on reporting success.
  v2  added a comment claiming the patterns were escapes. They were not. It ate
      itself again on the next run. A comment is not a mechanism.
  v3  excluded itself from the sweep. That saved the file but not its siblings:
      a second repair script written the same way was eaten instead.
  v4  this one. No lookup table at all.

THE ACTUAL ALGORITHM. Mojibake here is always the same accident: UTF-8 bytes
read as cp1252. That operation is exactly invertible —

    text.encode('cp1252').decode('utf-8')

— and it can be applied REPEATEDLY, which is what fixes the doubly-encoded
forms that lookup tables kept missing. Loop until the round trip stops
succeeding, and every depth of mangling unwinds with no patterns to maintain
and nothing for the tool to destroy in itself.

THE REAL FIX, though, is upstream: **do not edit source with PowerShell's
Set-Content.** It re-encodes through the system codepage and adds a BOM every
single time. Use Python or the editor. This script is the mop, not the plumbing.

    python tools/fix_encoding.py
"""
import io
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIVE = os.path.join(ROOT, "live")
TOOLS = os.path.join(ROOT, "tools")

EXTS = (".js", ".mjs", ".html", ".css", ".md", ".json",
        ".py", ".c", ".h", ".ps1")

TARGETS = [
    (LIVE, ("assets", "vendor")),
    (TOOLS, ("third_party", "cache", "_out", "data", "__pycache__")),
]

# Characters that legitimately appear and would survive a spurious round trip.
# If unmangling produces one of these the result is genuine; if it produces
# control characters or replacement marks, the round trip was a false positive.
def _plausible(s):
    return "�" not in s and not any(
        ord(c) < 9 or (13 < ord(c) < 32) for c in s)


def unmangle(text, max_rounds=4):
    """Undo N rounds of utf-8-read-as-cp1252. Returns (text, rounds)."""
    rounds = 0
    for _ in range(max_rounds):
        try:
            candidate = text.encode("cp1252").decode("utf-8")
        except (UnicodeEncodeError, UnicodeDecodeError):
            break
        if candidate == text or not _plausible(candidate):
            break
        text = candidate
        rounds += 1
    return text, rounds


def main():
    changed = []
    for base, skip in TARGETS:
        if not os.path.isdir(base):
            continue
        for root, dirs, files in os.walk(base):
            dirs[:] = [d for d in dirs if d not in skip]
            for fn in files:
                if not fn.endswith(EXTS):
                    continue
                p = os.path.join(root, fn)
                with open(p, "rb") as f:
                    raw = f.read()
                had_bom = raw.startswith(b"\xef\xbb\xbf")
                text = raw.decode("utf-8-sig", errors="replace")
                fixed, rounds = unmangle(text)
                if rounds or had_bom:
                    with io.open(p, "w", encoding="utf-8", newline="") as f:
                        f.write(fixed)
                    why = []
                    if rounds:
                        why.append(f"mojibake x{rounds}")
                    if had_bom:
                        why.append("BOM")
                    changed.append(
                        f"{os.path.relpath(p, ROOT)} ({', '.join(why)})")
    if changed:
        print("repaired:")
        for c in changed:
            print("  " + c)
    else:
        print("nothing to repair")
    return 0


if __name__ == "__main__":
    sys.exit(main())
