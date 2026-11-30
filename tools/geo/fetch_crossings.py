#!/usr/bin/env python3
"""fetch_crossings.py - marked pedestrian crossings, and how they are signalled.

Douglas: "we should add the fancy pedestrian crosswalks with the signaling to
certain SR's in wa state and the canadian analogues, BUT ONLY WHERE THEY REALLY
REALLY ARE IN REAL LIFE."

That last clause is the whole specification, and it is the same instruction
that produced fetch_junctions.py. A marked crossing on a state highway is
public infrastructure; OSM tags both its EXISTENCE and its CONTROL, so there is
no reason whatever to guess at either. Where the data says nothing, we draw
nothing -- an invented HAWK beacon on a rural highway would be exactly the
milepost problem in another costume.

WHAT OSM ACTUALLY CARRIES, and how it maps onto a treatment:

    crossing=traffic_signals            a full signalised crossing
    crossing:signals=yes                 ditto, newer tagging
    flashing_lights=yes|button|sensor    THE RRFB -- the rapid-flash beacon
    crossing=uncontrolled / marked       marked, no signals
    crossing:markings=zebra|ladder|...   how it is painted
    button_operated=yes                  pedestrian-actuated
    tactile_paving, kerb=lowered         a modern rebuild, which dates it

The ERA gating is documented rather than invented, and the dates are matters of
public record about the devices themselves:

    overhead amber flasher   1960s   the old standard on both sides
    BC HALF-SIGNAL           1960s   controls the highway but not the cross
                                     street. Genuinely a British Columbia
                                     thing and very common in Vancouver.
    in-pavement lights       1997    Kirkland, Washington was the first city
                                     in the country to install them
    countdown ped heads      2000s   into the MUTCD for new installs in 2009
    RRFB                     2008    FHWA interim approval; widespread in
                                     Washington from about 2010
    PHB / HAWK               2009    added to the MUTCD that year

So a crossing that exists today as an RRFB was a plain marked crossing in 1985
and very likely nothing at all in 1955, and that is how it is drawn.

Writes tools/geo/cache/osm_cross_<route>.json.

Data (c) OpenStreetMap contributors, ODbL.

Usage:  python tools/geo/fetch_crossings.py [route ...]
"""
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")
ENDPOINTS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
)

# Anchored to the route itself with Overpass `around`, exactly as
# fetch_osm_features.py does -- it keeps the pull precise and small instead of
# dragging in every crossing in the county.
ROUTES = {
    "sr542": ("WA 542", "Mount Baker Highway|Sunset Dr",
              (48.60, -122.60, 48.95, -121.60)),
    "sr9":   ("WA 9",   None, (48.35, -122.40, 48.95, -122.00)),
    "sr20":  ("WA 20",  None, (48.35, -122.45, 48.62, -121.60)),
    "sr539": ("WA 539", None, (48.75, -122.55, 49.00, -122.40)),
    "sr546": ("WA 546", None, (48.90, -122.50, 49.00, -122.20)),
    "i5":    ("I 5",    None, (47.55, -122.60, 48.85, -122.20)),
    # the Canadian analogues. BC-99 through Richmond and Vancouver is the one
    # with the half-signals on it.
    "bc99":  ("BC 99",  None, (49.00, -123.30, 49.30, -122.95)),
    "bc1":   ("BC 1",   None, (49.05, -122.80, 49.35, -122.00)),
    "bc13":  ("BC 13",  None, (49.00, -122.60, 49.10, -122.40)),
    "bc11":  ("BC 11",  None, (49.00, -122.35, 49.10, -122.20)),
}

TEMPLATE = """[out:json][timeout:300];
(
{seed}
)->.r;
(
  node["highway"="crossing"](around.r:40);
  node["crossing"](around.r:40);
  node["highway"="traffic_signals"]["crossing"](around.r:40);
  node["flashing_lights"](around.r:40);
  way["footway"="crossing"](around.r:40);
  node["highway"="traffic_signals"](around.r:40);
);
out geom;
"""


def seed_for(ref, name_re, bbox):
    s, w, n, e = bbox
    q = ['  relation["route"="road"]["ref"="%s"](%f,%f,%f,%f);' % (ref, s, w, n, e),
         '  way["ref"="%s"](%f,%f,%f,%f);' % (ref, s, w, n, e)]
    if name_re:
        q.append('  way["highway"]["name"~"%s"](%f,%f,%f,%f);'
                 % (name_re, s, w, n, e))
    return "\n".join(q)


def fetch(ql):
    body = urllib.parse.urlencode({"data": ql}).encode()
    last = None
    for ep in ENDPOINTS:
        for attempt in range(3):
            try:
                req = urllib.request.Request(
                    ep, data=body,
                    headers={"User-Agent": "GlacierAidCall/3.05 (geodata build)"})
                with urllib.request.urlopen(req, timeout=300) as r:
                    return json.load(r)
            except Exception as exc:          # noqa: BLE001 - report and retry
                last = exc
                print("    %s attempt %d: %s" % (ep.split("/")[2], attempt + 1, exc))
                time.sleep(6 * (attempt + 1))
    raise SystemExit("all Overpass endpoints failed: %s" % last)


def classify(tags):
    """What kind of crossing is this, from the tags alone?

    Returns (kind, controlled, marked). `kind` is what the renderer draws.
    NOTHING is inferred beyond what is tagged: an untagged crossing comes back
    as a plain marked one, never as a beacon.
    """
    t = {k.lower(): (v.lower() if isinstance(v, str) else v)
         for k, v in (tags or {}).items()}

    flashing = t.get("flashing_lights")
    crossing = t.get("crossing", "")
    signals = t.get("crossing:signals") == "yes" or crossing == "traffic_signals"
    markings = t.get("crossing:markings") or t.get("crossing_ref") or ""
    button = t.get("button_operated") == "yes"

    if flashing and flashing not in ("no",):
        # THE RRFB. This is the tag that identifies one and it is the reason
        # this fetch is worth doing at all -- there is no way to guess which
        # crossings have them.
        kind = "rrfb"
    elif signals:
        kind = "signal"
    elif markings in ("zebra", "ladder", "ladder:paired", "lines", "dashes",
                      "surface", "skewed"):
        kind = "marked"
    elif crossing in ("uncontrolled", "marked", "zebra"):
        kind = "marked"
    elif crossing == "unmarked":
        kind = "unmarked"
    else:
        kind = "marked"

    return {
        "kind": kind,
        "markings": markings or None,
        "button": button,
        "tactile": t.get("tactile_paving") == "yes",
        "island": t.get("crossing:island") == "yes",
    }


def main(argv):
    os.makedirs(CACHE, exist_ok=True)
    want = argv[1:] or list(ROUTES)
    for route in want:
        if route not in ROUTES:
            print("unknown route %s" % route)
            continue
        ref, name_re, bbox = ROUTES[route]
        print("%s (%s)" % (route, ref))
        ql = TEMPLATE.format(seed=seed_for(ref, name_re, bbox))
        data = fetch(ql)
        els = data.get("elements", [])

        out = []
        for el in els:
            tags = el.get("tags") or {}
            if el.get("type") == "node":
                lat, lon = el.get("lat"), el.get("lon")
            else:
                g = el.get("geometry") or []
                if not g:
                    continue
                lat = sum(p["lat"] for p in g) / len(g)
                lon = sum(p["lon"] for p in g) / len(g)
            if lat is None or lon is None:
                continue
            # a bare traffic signal with no crossing tag is a junction signal,
            # not a pedestrian crossing -- keep it, but say so
            isCross = ("crossing" in tags or tags.get("highway") == "crossing"
                       or tags.get("footway") == "crossing"
                       or "flashing_lights" in tags)
            info = classify(tags)
            info.update({"lat": lat, "lon": lon,
                         "pedestrian": bool(isCross),
                         "name": tags.get("name")})
            out.append(info)

        path = os.path.join(CACHE, "osm_cross_%s.json" % route)
        with open(path, "w", encoding="utf-8") as f:
            json.dump({"route": route, "ref": ref, "bbox": list(bbox),
                       "count": len(out), "crossings": out}, f)
        kinds = {}
        for c in out:
            if c["pedestrian"]:
                kinds[c["kind"]] = kinds.get(c["kind"], 0) + 1
        print("    %d elements, pedestrian by kind: %s"
              % (len(out), kinds or "none"))
        time.sleep(2)


if __name__ == "__main__":
    main(sys.argv)
