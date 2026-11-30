import json, math, re

def load_track(path):
    t = json.load(open(path, encoding="utf-8"))
    scale = 1e5 if abs(t["lat"][0]) > 1000 else 1.0
    return t, scale

def ll_at_metres(t, scale, metres):
    step = t["stepM"]; n = t["count"]
    i = max(0, min(n - 1, int(round(metres / step))))
    return t["lat"][i] / scale, t["lon"][i] / scale, i

def ll_at_frac(t, scale, frac):
    return ll_at_metres(t, scale, t["lengthM"] * frac)

def mp_to_metres(mp, start, dir_, unit="mi"):
    # metres along track from start sample
    # mp = start + dir * distance_in_units
    # distance_units = (mp - start) / dir
    dist_u = (mp - start) / dir_
    if unit == "mi":
        return dist_u * 1609.344
    return dist_u * 1000.0

def haversine(lat1, lon1, lat2, lon2):
    R = 6371000
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dphi/2)**2 + math.cos(p1)*math.cos(p2)*math.sin(dl/2)**2
    return 2*R*math.asin(math.sqrt(a))

# scales from track.js
SCALES = {
    "baker_stjoe": (56.79, -1, "mi"),
    "nooksack_sr9": (79.4, -1, "mi"),  # check
    "skagit_sr20": (65.07, -1, "mi"),
    "harborview_i5": (255.0, -1, "mi"),
    "everson_north": (80.0, 1, "mi"),
}

# parse scales from track.js more carefully
src = open("live/js/track.js", encoding="utf-8").read()
for name in ["baker_stjoe","nooksack_sr9","skagit_sr20","harborview_i5","everson_north","sumas_north"]:
    m = re.search(rf"{name}:\s*\{{[^}}]*start:\s*([0-9.]+)[^}}]*dir:\s*(-?[0-9]+)", src)
    if m:
        SCALES[name] = (float(m.group(1)), int(m.group(2)), "mi")
        print("scale", name, SCALES[name])

# STAGE_ENTRY from game.js - hardcode the critical ones
entries = {
    "baker_stjoe>nooksack_sr9": ("baker_stjoe", {"mp": 14.56}, "nooksack_sr9", {"frac": 0.032}),
    "nooksack_sr9>baker_stjoe": ("nooksack_sr9", {"frac": 0.032}, "baker_stjoe", {"mp": 14.56}),
    "baker_stjoe>everson_north": ("baker_stjoe", {"mp": 9.98}, "everson_north", {"frac": 0.02}),
    "everson_north>baker_stjoe": ("everson_north", {"frac": 0.02}, "baker_stjoe", {"mp": 9.98}),
    "nooksack_sr9>skagit_sr20": ("nooksack_sr9", {"frac": 0.965}, "skagit_sr20", {"frac": 0.06}),
    "skagit_sr20>nooksack_sr9": ("skagit_sr20", {"frac": 0.06}, "nooksack_sr9", {"frac": 0.965}),
    "baker_stjoe>harborview_i5": ("baker_stjoe", {"mp": 2.5}, "harborview_i5", {"frac": 0.06}),
    "harborview_i5>baker_stjoe": ("harborview_i5", {"frac": 0.06}, "baker_stjoe", {"mp": 2.5}),
    "skagit_sr20>harborview_i5": ("skagit_sr20", {"frac": 0.27}, "harborview_i5", {"frac": 0.30}),
    "harborview_i5>skagit_sr20": ("harborview_i5", {"frac": 0.30}, "skagit_sr20", {"frac": 0.27}),
    "chuckanut_sr11>harborview_i5": ("chuckanut_sr11", {"frac": 0.96}, "harborview_i5", {"frac": 0.020}),
    "chuckanut_sr11>baker_stjoe": ("chuckanut_sr11", {"frac": 0.97}, "baker_stjoe", {"mp": 0.93}),
    "harborview_i5>chuckanut_bow": ("harborview_i5", {"frac": 0.205}, "chuckanut_sr11", {"frac": 0.04}),
}

tracks = {}
for tid in set([a for e in entries.values() for a in (e[0], e[2])]):
    path = f"live/data/track_{tid}.json"
    # aliases
    alias = {
        "everson_north": "sr9_north",
        "sumas_north": "sr9_north",
    }
    real = alias.get(tid, tid)
    p2 = f"live/data/track_{real}.json"
    if not __import__("os").path.exists(p2):
        print("missing", tid, p2); continue
    tracks[tid] = load_track(p2)

def resolve(tid, pin):
    t, scale = tracks[tid]
    if "frac" in pin:
        return ll_at_frac(t, scale, pin["frac"])
    if "mp" in pin:
        start, d, unit = SCALES.get(tid, (0, 1, "mi"))
        metres = mp_to_metres(pin["mp"], start, d, unit)
        # clamp
        metres = max(0, min(t["lengthM"], metres))
        return ll_at_metres(t, scale, metres)
    return None

print("\n=== STAGE_ENTRY coordinate audit ===")
for key, (a, ap, b, bp) in entries.items():
    if a not in tracks or b not in tracks:
        print(key, "MISSING TRACK"); continue
    la, loa, ia = resolve(a, ap)
    lb, lob, ib = resolve(b, bp)
    d = haversine(la, loa, lb, lob)
    print(f"{key:40s} Δ={d:7.0f} m | {a} {ap} -> ({la:.5f},{loa:.5f}) | {b} {bp} -> ({lb:.5f},{lob:.5f})")

# Find best frac on everson for Nugent latlon from baker
print("\n=== Nugent best match ===")
t_b, s_b = tracks["baker_stjoe"]
start,d,u = SCALES["baker_stjoe"]
m = max(0, min(t_b["lengthM"], mp_to_metres(9.98, start, d, u)))
lat,lon,_ = ll_at_metres(t_b, s_b, m)
print("baker Nugent", lat, lon, "m", m)
t_e, s_e = tracks["everson_north"]
best=1e18; bi=0
for i in range(t_e["count"]):
    la=t_e["lat"][i]/s_e; lo=t_e["lon"][i]/s_e
    dist=haversine(lat,lon,la,lo)
    if dist<best: best=dist; bi=i
print("best everson i", bi, "frac", bi*t_e["stepM"]/t_e["lengthM"], "Δ", best, "ll", t_e["lat"][bi]/s_e, t_e["lon"][bi]/s_e)

print("\n=== Baker I-5 best match ===")
m = max(0, min(t_b["lengthM"], mp_to_metres(2.5, start, d, u)))
lat,lon,_ = ll_at_metres(t_b, s_b, m)
print("baker I-5 jct", lat, lon, "m", m)
t_h, s_h = tracks["harborview_i5"]
best=1e18; bi=0
for i in range(t_h["count"]):
    la=t_h["lat"][i]/s_h; lo=t_h["lon"][i]/s_h
    dist=haversine(lat,lon,la,lo)
    if dist<best: best=dist; bi=i
print("best harborview i", bi, "frac", bi*t_h["stepM"]/t_h["lengthM"], "Δ", best)

print("\n=== Cook Rd best match (skagit frac for I-5 Cook) ===")
# Cook on harborview frac 0.30
lat,lon,_ = ll_at_frac(t_h, s_h, 0.30)
print("I-5 Cook", lat, lon)
t_s, s_s = tracks["skagit_sr20"]
best=1e18; bi=0
for i in range(t_s["count"]):
    la=t_s["lat"][i]/s_s; lo=t_s["lon"][i]/s_s
    dist=haversine(lat,lon,la,lo)
    if dist<best: best=dist; bi=i
print("best skagit i", bi, "frac", bi*t_s["stepM"]/t_s["lengthM"], "Δ", best, "ll", t_s["lat"][bi]/s_s, t_s["lon"][bi]/s_s)

# Also best skagit for Burlington I-5 Exit 230
print("\n=== Burlington Exit 230 on skagit ===")
# WSDOT MP ~57 frac (65.07-57)/29.83 ~ 0.27
lat,lon,_ = ll_at_frac(t_s, s_s, 0.27)
print("skagit 0.27", lat, lon)
best=1e18; bi=0
for i in range(t_h["count"]):
    la=t_h["lat"][i]/s_h; lo=t_h["lon"][i]/s_h
    dist=haversine(lat,lon,la,lo)
    if dist<best: best=dist; bi=i
print("best I-5 for skagit 0.27", "frac", bi*t_h["stepM"]/t_h["lengthM"], "Δ", best)
