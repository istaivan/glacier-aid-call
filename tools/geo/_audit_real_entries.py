import json, math, re
def load(p):
    t=json.load(open(p,encoding="utf-8")); sc=1e5 if abs(t["lat"][0])>1000 else 1; return t,sc
def hav(a,b,c,d):
    R=6371000; p1,p2=math.radians(a),math.radians(c)
    dphi=math.radians(c-a); dl=math.radians(d-b)
    x=math.sin(dphi/2)**2+math.cos(p1)*math.cos(p2)*math.sin(dl/2)**2
    return 2*R*math.asin(math.sqrt(x))
def ll(t,sc,frac=None,mp=None,start=None,d=None):
    if frac is not None:
        m=t["lengthM"]*frac
    else:
        m=(mp-start)/d*1609.344
    m=max(0,min(t["lengthM"],m))
    i=max(0,min(t["count"]-1,int(round(m/t["stepM"]))))
    return t["lat"][i]/sc, t["lon"][i]/sc, i, m

# Read actual STAGE_ENTRY from game.js
src=open("live/js/game.js",encoding="utf-8").read()
# crude parse of entries
import re
block=re.search(r"var STAGE_ENTRY = \{([\s\S]*?)\n  \};", src).group(1)
entries={}
for m in re.finditer(r"'([^']+)'\s*:\s*\{([^}]+)\}", block):
    key=m.group(1); body=m.group(2)
    pin={}
    for mm in re.finditer(r"(frac|mp|dir|clear)\s*:\s*([-\d.]+)", body):
        pin[mm.group(1)]=float(mm.group(2))
    entries[key]=pin

tracks={
 "baker_stjoe":load("live/data/track_baker_stjoe.json"),
 "harborview_i5":load("live/data/track_harborview_i5.json"),
 "nooksack_sr9":load("live/data/track_nooksack_sr9.json"),
 "skagit_sr20":load("live/data/track_skagit_sr20.json"),
 "everson_north":load("live/data/track_sr9_north.json"),
 "chuckanut_sr11":load("live/data/track_chuckanut_sr11.json"),
 "i5_north_peacearch":load("live/data/track_i5_north_peacearch.json") if __import__("os").path.exists("live/data/track_i5_north_peacearch.json") else None,
}
scales={"baker_stjoe":(56.79,-1),"nooksack_sr9":(79.4,-1),"skagit_sr20":(65.07,-1),"harborview_i5":(255.0,-1),"everson_north":(80.0,1),"chuckanut_sr11":(0,1),"i5_north_peacearch":(262.0,1)}

# Critical pairs
pairs=[
"baker_stjoe>harborview_i5","harborview_i5>baker_stjoe",
"baker_stjoe>everson_north","everson_north>baker_stjoe",
"nooksack_sr9>skagit_sr20","skagit_sr20>nooksack_sr9",
"skagit_sr20>harborview_i5","harborview_i5>skagit_sr20",
"chuckanut_sr11>harborview_i5","harborview_i5>chuckanut_sr11",
"chuckanut_sr11>baker_stjoe","baker_stjoe>chuckanut_sr11",
"baker_stjoe>i5_north_peacearch","i5_north_peacearch>baker_stjoe",
]
print("key".ljust(40), "?m")
for key in pairs:
    if key not in entries:
        print(key, "MISSING ENTRY"); continue
    a,b=key.split(">")
    if a not in tracks or tracks[a] is None or b not in tracks or tracks[b] is None:
        print(key, "missing track"); continue
    pa=entries[key]  # this is landing ON b when coming from a... wait
    # STAGE_ENTRY[from>to] is landing on TO
    # so for key A>B, pin is on B, we need also reverse for A side
    # For distance we need pin on A from reverse and pin on B from this
    rev=f"{b}>{a}"
    tb,sb=tracks[b]; ta,sa=tracks[a]
    # landing on B:
    pinb=entries[key]
    startb,db=scales.get(b,(0,1))
    if "frac" in pinb: lb=ll(tb,sb,frac=pinb["frac"])
    else: lb=ll(tb,sb,mp=pinb["mp"],start=startb,d=db)
    # landing on A from reverse (if exists) else skip pair distance
    if rev in entries:
        pina=entries[rev]
        starta,da=scales.get(a,(0,1))
        if "frac" in pina: la=ll(ta,sa,frac=pina["frac"])
        else: la=ll(ta,sa,mp=pina["mp"],start=starta,d=da)
        d=hav(la[0],la[1],lb[0],lb[1])
        print(f"{key:40s} {d:7.0f}  landB={pinb} ({lb[0]:.5f},{lb[1]:.5f}) landA={pina} ({la[0]:.5f},{la[1]:.5f})")
    else:
        print(f"{key:40s} (no reverse) landB={pinb} ({lb[0]:.5f},{lb[1]:.5f})")
