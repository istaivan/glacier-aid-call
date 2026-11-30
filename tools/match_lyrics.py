#!/usr/bin/env python3
"""match_lyrics.py -- resolve WHICH local sheet belongs to which track.

    python tools/match_lyrics.py              # all DB tracks with no sheet yet
    python tools/match_lyrics.py bgm30 bgm41  # just these

THE PROBLEM THIS SOLVES
-----------------------
build_lyrics.py matches on the ALL-CAPS title line. Plenty of sheets in
MysticAdventure Texts have no such line, or carry a working title that never
became the release title, so a real sheet sits unlinked to a real track.

DOUGLAS'S TRICK, IMPLEMENTED
----------------------------
Read the track's Bandcamp page PARTIALLY and pattern-match back into the local
texts to establish identity.

THE PAGE IS AN INDEX, NOT A SOURCE. What is taken from it is never kept and
never ships: the fetched block is reduced immediately to a FINGERPRINT -- a
set of rare word tokens plus a hash -- and the fingerprint is what is compared.
Nothing fetched is written to disk, printed, or copied into lyrics.json. The
text that ships is always the LOCAL file; Bandcamp only tells us which local
file to use.

That distinction is the whole design and must survive future edits:
  * fetched text  -> tokens -> similarity score -> discarded
  * local file    -> the sheet build_lyrics.py will read
  * output        -> a mapping (track id -> filename) and a confidence

Also reports, as a side effect worth having, WHICH tracks carry a non-empty
lyric block at all -- i.e. which are genuinely vocal, which is the `vocal`
flag the DB has been under-setting.
"""
import hashlib
import json
import os
import re
import sys
import urllib.error
import urllib.request
import unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEXTS = os.path.join(os.path.expanduser("~"), "OneDrive", "Desktop",
                     "MysticAdventure Texts")
MM = os.path.join(ROOT, "live", "js", "MusicManager.js")
LYR = os.path.join(ROOT, "live", "assets", "music", "lyrics.json")
BASE = "https://dougstoothoff.bandcamp.com/track/"
UA = {"User-Agent": "Mozilla/5.0 (glacier-aid-call lyric accession)"}

STOP = set("""a an and are as at be been but by can did do for from had has have
he her his i if in is it its me my no not of on or our out she so than that the
their them then there they this to too up us was we were what when who will with
you your""".split())


def slug(title):
    """Bandcamp's own slug rules, which are not 'replace non-alnum'.

    Three traps, all found by the first run returning 'no page':
      * an APOSTROPHE is DELETED, not hyphenated -- "The Fool's Jest" is
        `the-fools-jest`, whereas a naive pass gives `the-fool-s-jest`
      * diacritics FOLD to ASCII -- Gomboc, not G-mb-c
      * a PARENTHETICAL is not part of the slug, and a CJK gloss leaves
        nothing behind at all
    """
    s = title
    s = re.sub(r"\([^)]*\)", " ", s)          # drop glosses / parentheticals
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if not unicodedata.combining(c))
    s = s.replace("ø", "o").replace("Ø", "O").replace("ð", "d")
    s = s.replace("đ", "d").replace("ł", "l").replace("ŭ", "u")
    s = s.lower().replace("&", "and")
    s = s.replace("'", "").replace("’", "")   # deleted, NOT hyphenated
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return s.strip("-")


def db_tracks():
    src = open(MM, encoding="utf-8").read()
    out = []
    for m in re.finditer(r"'([a-z0-9]+)':\s*\{[^}]*?title:\s*'((?:[^'\\]|\\.)*)'",
                         src):
        out.append((m.group(1), m.group(2).replace("\\'", "'")))
    return out


def fingerprint(text):
    """Rare-token set + hash. This is ALL that survives a fetch."""
    words = re.findall(r"[a-z']{3,}", text.lower())
    toks = {w for w in words if w not in STOP}
    h = hashlib.sha1(" ".join(sorted(toks)).encode("utf-8")).hexdigest()[:12]
    return toks, h


def bandcamp_block(title):
    """-> fingerprint of the page's lyric block, or None. Text is not returned."""
    url = BASE + slug(title)
    try:
        req = urllib.request.Request(url, headers=UA)
        with urllib.request.urlopen(req, timeout=20) as r:
            html = r.read().decode("utf-8", "replace")
    except (urllib.error.HTTPError, urllib.error.URLError, OSError):
        return None, url, "no page"
    m = re.search(r'<div[^>]+class="lyricsText[^"]*"[^>]*>(.*?)</div>',
                  html, re.S)
    if not m:
        m = re.search(r'"lyrics"\s*:\s*"((?:[^"\\]|\\.)*)"', html)
    if not m:
        return None, url, "no lyric block"
    raw = re.sub(r"<[^>]+>", " ", m.group(1))
    raw = raw.replace("\\n", " ").replace("&#39;", "'").replace("&amp;", "&")
    if len(raw.strip()) < 40:
        return None, url, "empty lyric block"
    toks, h = fingerprint(raw)
    del raw, html, m                      # the text does not outlive this call
    return (toks, h), url, "ok"


def local_sheets():
    """Every .txt in the texts folder, as fingerprints. Text stays on disk."""
    out = []
    for dp, _, ns in os.walk(TEXTS):
        for n in ns:
            if not n.lower().endswith(".txt"):
                continue
            p = os.path.join(dp, n)
            try:
                t = open(p, encoding="utf-8-sig", errors="replace").read()
            except OSError:
                continue
            if len(t.strip()) < 120:
                continue
            toks, _ = fingerprint(t)
            if len(toks) < 12:
                continue
            rel = os.path.relpath(p, TEXTS).replace("\\", "/")
            out.append((rel, toks))
    return out


def main():
    # titles carry CJK and Slavonic; the Windows console default is cp1252
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except (AttributeError, ValueError):
        pass
    want = [a for a in sys.argv[1:] if not a.startswith("-")]
    have = {}
    if os.path.isfile(LYR):
        have = json.load(open(LYR, encoding="utf-8"))
    tracks = [(i, t) for i, t in db_tracks()
              if (i in want) or (not want and i not in have and i != "hiscore")]
    if not tracks:
        raise SystemExit("nothing to resolve")
    sheets = local_sheets()
    print("local sheets fingerprinted: %d" % len(sheets))
    print("tracks to resolve: %d\n" % len(tracks))

    vocal, matched = [], []
    for tid, title in tracks:
        fp, url, why = bandcamp_block(title)
        if not fp:
            print("  %-7s %-40s %s" % (tid, title[:40], why))
            continue
        toks, h = fp
        vocal.append(tid)
        best, score = None, 0.0
        for rel, stoks in sheets:
            if not stoks:
                continue
            inter = len(toks & stoks)
            # containment: how much of the page's vocabulary the sheet holds
            s = inter / float(len(toks))
            if s > score:
                best, score = rel, s
        verdict = "MATCH" if score >= 0.60 else ("weak" if score >= 0.35 else "none")
        if verdict == "MATCH":
            matched.append((tid, best))
        print("  %-7s %-40s VOCAL fp=%s  %-5s %.2f  %s"
              % (tid, title[:40], h, verdict, score, best or "-"))

    print("\nvocal (non-empty lyric block): %d -> %s"
          % (len(vocal), ",".join(vocal) or "-"))
    print("confident identity matches: %d" % len(matched))
    for tid, rel in matched:
        print("  %-7s <- %s" % (tid, rel))
    print("\nNothing fetched was written or kept; add matches to "
          "build_lyrics.py's alias table so the LOCAL file is what ships.")


if __name__ == "__main__":
    main()
