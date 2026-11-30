#!/usr/bin/env python3
"""adapt_music.py — bring the Stoothoff Music System across to Glacier Aid Call.

Per MUSIC_CONVERSION_PLAYBOOK the reliable path is to take a converted game's
MusicManager.js -- which already carries VERIFIED per-service streaming URLs --
and adapt it, rather than hand-typing or guessing URLs. Psionic Xybots is the
most recent conversion, so its DB is the donor.

What changes here:
  * the global object name and the phase bridge     -> GlacierMusic / GLACIER_AID_CALL
  * the title track                                 -> Sempiternal Skid Canticle
    (Douglas's pick; it came out of the Weekly Note Composing Jam 16 "Grand
     Prix" set, which is about as on-theme as a title cut can be)
  * the header/theme comment

What does NOT change: the 30 gameplay entries and their verified URLs. Curating
those down to a driving-specific set from OST-JAM is a later pass -- see
ROADMAP. Swapping URLs blind would be exactly the fabrication the playbook
warns about.
"""
import os
import re
import shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DONOR = os.path.join(
    os.path.dirname(os.path.dirname(ROOT)),
    "DPS Phaser Projects", "Mini Jam 216 Psionic Xybots 2026-07-30",
    "live", "js", "MusicManager.js")
DEST = os.path.join(ROOT, "live", "js", "MusicManager.js")

TITLE = {
    "title": "Sempiternal Skid Canticle",
    "album": "Weekly Note Composing Jam 16 - Grand Prix",
}


def main():
    if not os.path.isfile(DONOR):
        raise SystemExit(f"donor not found: {DONOR}")
    with open(DONOR, "r", encoding="utf-8") as f:
        src = f.read()

    # global object + bridge
    src = re.sub(r"\bPsionicXybotsMusic\b", "GlacierMusic", src)
    src = re.sub(r"\bXybotsMusic\b", "GlacierMusic", src)
    src = re.sub(r"\bPSIONIC_XYBOTS\b", "GLACIER_AID_CALL", src)
    src = re.sub(r"window\.PX\b", "window.GLACIER_AID_CALL", src)

    # the title cut
    def fix_title(m):
        body = m.group(0)
        body = re.sub(r"title:\s*'[^']*'", "title: '%s'" % TITLE["title"], body, count=1)
        body = re.sub(r'title:\s*"[^"]*"', 'title: "%s"' % TITLE["title"], body, count=1)
        body = re.sub(r"album:\s*'[^']*'", "album: '%s'" % TITLE["album"], body, count=1)
        body = re.sub(r'album:\s*"[^"]*"', 'album: "%s"' % TITLE["album"], body, count=1)
        return body

    src = re.sub(r"title\s*:\s*\{.*?\}(?=\s*,\s*\n\s*hiscore)", fix_title, src,
                 count=1, flags=re.S)

    header = (
        "/* MusicManager.js - the Stoothoff streaming catalogue, Glacier Aid Call.\n"
        " *\n"
        " * (c) 2026 Douglas P. Stoothoff. All music is Douglas's own instrumental\n"
        " * catalogue; nothing here is another artist's work.\n"
        " *\n"
        " * Title cut: \"Sempiternal Skid Canticle\" (Weekly Note Composing Jam 16,\n"
        " * Grand Prix). Adapted from the Psionic Xybots conversion so the\n"
        " * per-service URLs stay the verified ones -- see MUSIC_CONVERSION_PLAYBOOK.\n"
        " *\n"
        " * Phase bridge: window.GLACIER_AID_CALL.getState() ->\n"
        " * SPLASH | PLAYING | GAMEOVER | PAUSED\n"
        " */\n"
    )
    src = re.sub(r"\A/\*.*?\*/\s*", header, src, count=1, flags=re.S)
    if not src.startswith("/* MusicManager.js"):
        src = header + src

    with open(DEST, "w", encoding="utf-8") as f:
        f.write(src)
    print(f"wrote {DEST} ({len(src)} bytes)")
    print("  global   -> GlacierMusic")
    print("  bridge   -> GLACIER_AID_CALL.getState()")
    print(f"  title    -> {TITLE['title']}")


if __name__ == "__main__":
    main()
