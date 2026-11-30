"""audit_junctions.py -- where does a route REALLY meet another route?

GLACIER AID CALL (c) 2026 Douglas P. Stoothoff

Douglas, from play: "we do have a critical problem on SR-542 westbound to St.
Joe's insofar as the DEMING checkpoint and the SR-9 south fork choice are
happening at MP 21 instead of MP 14. please check the stale internet data to
get those correct to the nearest tenth of a mile, and re-present the zip after
checking all others of the same class of problem in the game."

He is right, and the answer did not need the internet -- it was already on disk
and nobody had measured it. We hold the surveyed OSM geometry of SR-542 AND of
SR-9, in their own route pulls. Where two routes physically meet is therefore a
MEASUREMENT, not a recollection: walk one centreline, ask how close the other
one ever gets, and read the milepost off the scale.

WHAT THE MEASUREMENT FOUND, and it is worse than the one junction reported:

    SR-9 south fork   game MP 21.20   real MP 14.56   out by 6.6 mi
    SR-9 north fork   game MP 15.60   real MP  9.95   out by 5.7 mi

Both wrong, both by about the same amount, which is the signature of a
systematic projection error rather than two typos.

A SUBTLETY THAT MATTERS HERE. SR-9 and SR-542 are CONCURRENT for 4.6 miles --
they are the same pavement from Deming to Nugent's Corner, which is why SR-9's
own milepost sheet jumps across that stretch. So "the junction" is not a point;
there are TWO of them, and they are the ENDS of the shared section:

    the EAST end, where SR-9 SOUTH leaves for Van Zandt and Sedro-Woolley
    the WEST end, where SR-9 NORTH leaves for Everson and Sumas

That distinction is the whole reason the fork works: taking the SR-9 turn at
Deming is a different choice from carrying on to Nugent's Corner, and until now
the game had both of them in the wrong place.

    python tools/geo/audit_junctions.py
"""
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CACHE = os.path.join(HERE, "cache")
DATA = os.path.join(ROOT, "live", "data")

MI = 1609.344
LATM = 111320.0
TOUCH = 25.0          # metres: closer than this and it is the same road

# which other routes could plausibly meet each stage, and the cache that holds
# each one's surveyed geometry
ROUTES = {
    "baker_stjoe":  ["sr9", "sr547", "sr544", "sr539"],
    "nooksack_sr9": ["sr542", "sr20", "sr542", "sr544"],
    "skagit_sr20":  ["sr9", "i5"],
    "harborview_i5": ["sr542", "sr20", "sr9", "sr539", "sr544", "sr546"],
}


def load_route(name):
    p = os.path.join(CACHE, f"osm_{name}.json")
    if not os.path.isfile(p):
        return []
    with open(p, "r", encoding="utf-8") as f:
        d = json.load(f)
    pts = []
    ways = d.get("ways") if isinstance(d, dict) else None
    if ways is None:
        ways = d.get("elements", []) if isinstance(d, dict) else []
    for w in ways:
        for pt in (w.get("geometry") or []):
            if isinstance(pt, dict) and "lat" in pt:
                pts.append((pt["lat"], pt["lon"]))
    return pts


def scale_for(stage):
    """Mirror of MP_SCALE in track.js, for the stages this tool covers."""
    return {
        "baker_stjoe":   (56.79, -1, "mi", 0),
        "nooksack_sr9":  (79.4, -1, "mi", 0),
        "skagit_sr20":   (61.0, -1, "mi", 0),
        "harborview_i5": (255.0, -1, "mi", 0),
    }.get(stage)


def main():
    for stage, others in ROUTES.items():
        tp = os.path.join(DATA, f"track_{stage}.json")
        if not os.path.isfile(tp):
            continue
        with open(tp, "r", encoding="utf-8") as f:
            t = json.load(f)
        if "lat" not in t:
            print(f"[{stage}] no per-station lat/lon; skipping")
            continue
        lat = [v / 1e5 for v in t["lat"]]
        lon = [v / 1e5 for v in t["lon"]]
        step = t["lengthM"] / (t["count"] - 1)
        sc = scale_for(stage)
        if not sc:
            continue
        start, sdir, unit, span = sc
        per = 1000.0 if unit == "km" else MI

        def mp(s):
            if span:
                return start + sdir * span * (s / t["lengthM"])
            return start + sdir * (s / per)

        print(f"\n[{stage}]  {t['lengthM']/per:.2f} {unit}"
              f"  MP {mp(0):.2f} -> {mp(t['lengthM']):.2f}")

        for other in dict.fromkeys(others):
            pts = load_route(other)
            if not pts:
                continue
            near = []
            for i in range(len(lat)):
                la, lo = lat[i], lon[i]
                cosl = math.cos(math.radians(la))
                bd = 9e9
                for (pa, po) in pts:
                    if abs(pa - la) > 0.004 or abs(po - lo) > 0.006:
                        continue
                    dd = math.hypot((po - lo) * LATM * cosl, (pa - la) * LATM)
                    if dd < bd:
                        bd = dd
                if bd < TOUCH:
                    near.append(i)
            if not near:
                continue

            # split into runs -- a route may meet this one more than once
            runs, cur = [], [near[0]]
            for i in near[1:]:
                if i - cur[-1] <= 3:
                    cur.append(i)
                else:
                    runs.append(cur)
                    cur = [i]
            runs.append(cur)

            for run in runs:
                a, b = run[0] * step, run[-1] * step
                if (b - a) > 400:
                    print(f"  {other.upper():6s} CONCURRENT "
                          f"MP {mp(a):6.2f} -> {mp(b):6.2f}"
                          f"   ({(b - a) / per:.2f} {unit} of shared pavement)")
                    print(f"         ends are the two real junctions: "
                          f"MP {mp(a):.1f} and MP {mp(b):.1f}")
                else:
                    print(f"  {other.upper():6s} junction at "
                          f"MP {mp((a + b) / 2):6.2f}")


if __name__ == "__main__":
    main()
