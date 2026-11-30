#!/usr/bin/env python3
"""Why won't the Peace Arch route connect, and where is BC 13?

Two questions, one probe:

  1. peacearch_vgh reports 6 components and bridges NONE of them even at a
     1500 m tolerance. Print each component's extent and the real distance
     between them, exactly as was done for SR-542.
  2. The BC 13 query returns zero ways. Ask Overpass what refs actually exist
     around the Aldergrove crossing instead of guessing the tagging.
"""
import collections
import json
import os
import sys
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")
sys.path.insert(0, HERE)
from build_track import hav  # noqa: E402


def components(files):
    pos, adj = {}, collections.defaultdict(list)
    for fn in files:
        p = os.path.join(CACHE, f"osm_{fn}.json")
        if not os.path.isfile(p):
            print(f"  (missing {fn})")
            continue
        d = json.load(open(p, encoding="utf-8"))
        for w in d["ways"]:
            nd, g = w.get("nodes"), w.get("geometry")
            if not nd or not g or len(nd) != len(g):
                continue
            for n, q in zip(nd, g):
                pos[n] = (q["lon"], q["lat"])
            for a, b in zip(nd, nd[1:]):
                if a != b:
                    adj[a].append(b)
                    adj[b].append(a)
    seen, comps = set(), []
    for n in pos:
        if n in seen:
            continue
        st, c = [n], []
        seen.add(n)
        while st:
            u = st.pop()
            c.append(u)
            for v in adj[u]:
                if v not in seen:
                    seen.add(v)
                    st.append(v)
        comps.append(c)
    comps.sort(key=len, reverse=True)
    return pos, comps


print("=== peacearch_vgh: i5 + bc99 ===")
pos, comps = components(["i5", "bc99"])
for i, c in enumerate(comps[:8]):
    lons = [pos[n][0] for n in c]
    lats = [pos[n][1] for n in c]
    print(f"  comp{i}: {len(c):5d} nodes  lat {min(lats):.4f}..{max(lats):.4f}"
          f"  lon {min(lons):.4f}..{max(lons):.4f}")

print("\n  pairwise gaps between the four biggest:")
for i in range(min(4, len(comps))):
    for j in range(i + 1, min(4, len(comps))):
        best = min((hav(pos[a], pos[b]), a, b)
                   for a in comps[i][::7] for b in comps[j][::7])
        print(f"    comp{i}-comp{j}: {best[0]:8.0f} m  "
              f"{pos[best[1]]} <-> {pos[best[2]]}")

print("\n=== what is actually tagged near the Aldergrove crossing? ===")
Q = """[out:json][timeout:180];
way["highway"~"^(motorway|trunk|primary|secondary)$"](49.00,-122.72,49.10,-122.55);
out tags 60;
"""
try:
    body = urllib.parse.urlencode({"data": Q}).encode()
    req = urllib.request.Request(
        "https://overpass-api.de/api/interpreter", data=body,
        headers={"User-Agent": "AidCall-MicroJam062/1.1"})
    with urllib.request.urlopen(req, timeout=180) as r:
        d = json.loads(r.read().decode("utf-8"))
    refs = collections.Counter()
    for el in d.get("elements", []):
        t = el.get("tags", {})
        refs[(t.get("ref"), t.get("name"))] += 1
    for k, v in refs.most_common(25):
        print(f"    ref={k[0]!r:16} name={k[1]!r:34} x{v}")
except Exception as ex:  # noqa: BLE001
    print(f"    query failed: {ex}")
