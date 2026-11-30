#!/usr/bin/env python3
"""build_lyrics.py -- populate the jukebox lyrics library from Douglas's own texts.

    python tools/build_lyrics.py            # report only, writes nothing
    python tools/build_lyrics.py --write    # writes live/assets/music/lyrics.json

WHY IT READS LOCAL FILES AND NOT BANDCAMP
-----------------------------------------
The lyric text is Douglas's, and it already exists on his machine in
`Desktop/MysticAdventure Texts`. Taking it from there rather than scraping the
public track pages keeps the rights holder as the source, gives a stable
provenance string per track, and means the library can be rebuilt offline.
Same doctrine as the geo builders: read the authored source, never hand-type
the product, and regenerate rather than edit the output.

THE FORMAT, as Douglas described it
-----------------------------------
  * the TITLE is the first non-blank line and is in ALL CAPS
  * a `=-=-=-=-=` style rule sometimes fences the title and/or the body
  * a working date may appear anywhere near the top, in a variety of forms

Matching is on a normalised title (case, punctuation and bracketed suffixes
folded away) against the MusicManager DB, so `THE FOOL'S JEST` matches
`The Fool's Jest` and `WHAT ABOUT SECOND-BREAKFAST TEST` matches the
hyphenated DB entry.

OUTPUT SHAPE  (live/assets/music/lyrics.json)
    { "bgm35": { "title": "...", "worked": "1996-04-17",
                 "source": "MysticAdventure Texts/<file>.txt",
                 "lines": ["...", "..."] }, ... }

`lines` is an array so the viewer can lay out verses without parsing.
Nothing here invents a lyric: a track with no matching text file simply does
not appear, and the report says so.
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEXTS = os.path.join(os.path.expanduser("~"), "OneDrive", "Desktop",
                     "MysticAdventure Texts")
OUT = os.path.join(ROOT, "live", "assets", "music", "lyrics.json")
MM = os.path.join(ROOT, "live", "js", "MusicManager.js")

RULE = re.compile(r"^[=\-_~*\s]{5,}$")
# a title line: mostly capitals, few lower-case letters, not a rule
CAPS = re.compile(r"^[^a-z]*[A-Z][^a-z]*$")

DATE_PATTERNS = [
    (re.compile(r"\b(20\d\d|19\d\d)[-/.](\d{1,2})[-/.](\d{1,2})\b"), "ymd"),
    (re.compile(r"\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d\d|19\d\d)\b"), "mdy"),
    (re.compile(r"\b(January|February|March|April|May|June|July|August|"
                r"September|October|November|December)\s+(\d{1,2}),?\s+"
                r"(20\d\d|19\d\d)\b", re.I), "Mdy"),
]
MONTHS = {m.lower(): i + 1 for i, m in enumerate(
    ["January", "February", "March", "April", "May", "June", "July",
     "August", "September", "October", "November", "December"])}


def norm(s):
    """Fold a title to a comparison key."""
    s = s.lower()
    s = re.sub(r"\([^)]*\)", " ", s)          # drop (Trim), (Mastered ...)
    s = re.sub(r"[^a-z0-9]+", "", s)          # punctuation, spaces, hyphens
    return s


def db_titles():
    """{norm(title): id} straight out of MusicManager.js -- one source of truth."""
    src = open(MM, encoding="utf-8").read()
    out = {}
    for m in re.finditer(r"'([a-z0-9]+)':\s*\{[^}]*?title:\s*'((?:[^'\\]|\\.)*)'",
                         src):
        tid, title = m.group(1), m.group(2).replace("\\'", "'")
        out.setdefault(norm(title), (tid, title))
    return out


def find_date(lines):
    """First plausible working date in the head of the file, as YYYY-MM-DD."""
    head = "\n".join(lines[:14])
    for rx, kind in DATE_PATTERNS:
        m = rx.search(head)
        if not m:
            continue
        try:
            if kind == "ymd":
                y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
            elif kind == "mdy":
                mo, d, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
            else:
                mo = MONTHS[m.group(1).lower()]
                d, y = int(m.group(2)), int(m.group(3))
            if 1 <= mo <= 12 and 1 <= d <= 31:
                return "%04d-%02d-%02d" % (y, mo, d)
        except (ValueError, KeyError):
            continue
    return None


def parse(path):
    """-> (title, worked, lines) or None if the file is not a lyric sheet."""
    try:
        raw = open(path, encoding="utf-8-sig", errors="replace").read()
    except OSError:
        return None
    lines = [l.rstrip() for l in raw.splitlines()]
    i = 0
    while i < len(lines) and (not lines[i].strip() or RULE.match(lines[i])):
        i += 1
    if i >= len(lines):
        return None
    title = lines[i].strip()
    # a title must be caps, short enough to be a title, and have letters
    if not CAPS.match(title) or len(title) > 90 or not re.search(r"[A-Z]", title):
        return None
    worked = find_date(lines)
    # THE RULES ARE A FENCE, NOT DECORATION.
    #
    # First cut merely SKIPPED `=-=-=-=-=` lines and kept everything else,
    # which produced 76-331 line "lyrics" -- whole working documents, notes
    # and alternate takes included. Structurally the sheets put rules at the
    # boundaries (e.g. rules at 6 and 122 of a 167-line file), so the lyric
    # proper is the span BETWEEN the first two rules after the title. Where a
    # sheet has one rule it opens the body; where it has none the whole
    # remainder is taken, as before.
    rest = lines[i + 1:]
    marks = [j for j, l in enumerate(rest) if l.strip() and RULE.match(l)]
    if len(marks) >= 2:
        body = rest[marks[0] + 1:marks[1]]
    elif len(marks) == 1:
        body = rest[marks[0] + 1:]
    else:
        body = rest[:]
    body = [l for l in body if not RULE.match(l)]
    # trim leading/trailing blanks, collapse 3+ blank runs to one
    while body and not body[0].strip():
        body.pop(0)
    while body and not body[-1].strip():
        body.pop()
    tidy, blanks = [], 0
    for l in body:
        if l.strip():
            blanks = 0
            tidy.append(l)
        else:
            blanks += 1
            if blanks < 2:
                tidy.append("")
    if len(tidy) < 4:                      # not a lyric sheet
        return None
    return title, worked, tidy


def main():
    write = "--write" in sys.argv
    if not os.path.isdir(TEXTS):
        raise SystemExit("texts folder not found: %s" % TEXTS)
    titles = db_titles()
    print("MusicManager DB titles: %d" % len(titles))

    found, seen = {}, 0
    for dirpath, _, names in os.walk(TEXTS):
        for n in names:
            if not n.lower().endswith(".txt"):
                continue
            got = parse(os.path.join(dirpath, n))
            if not got:
                continue
            seen += 1
            title, worked, body = got
            key = norm(title)
            if key not in titles:
                continue
            tid, dbtitle = titles[key]
            if tid in found:               # keep the longer sheet
                if len(body) <= len(found[tid]["lines"]):
                    continue
            rel = os.path.relpath(os.path.join(dirpath, n), TEXTS)
            found[tid] = {"title": dbtitle, "worked": worked,
                          "source": "MysticAdventure Texts/" + rel.replace("\\", "/"),
                          "lines": body}

    print("lyric sheets parsed: %d" % seen)
    print("matched to DB tracks: %d" % len(found))
    for tid in sorted(found):
        e = found[tid]
        print("  %-8s %-42s %s  (%d lines)" %
              (tid, e["title"][:42], e["worked"] or "date?", len(e["lines"])))
    if write:
        with open(OUT, "w", encoding="utf-8") as f:
            json.dump(found, f, ensure_ascii=False, indent=1, sort_keys=True)
        print("\nwrote %s" % OUT)
    else:
        print("\n(report only -- pass --write to emit lyrics.json)")


if __name__ == "__main__":
    main()
