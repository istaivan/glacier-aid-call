import json
f = json.load(open(r"live/data/furniture_skagit_sr20.json", encoding="utf-8"))
wh = [p for p in f["places"] if p["s"] > 36000]
print("Whidbey-band places", len(wh))
for p in sorted(wh, key=lambda x: x["s"]):
    print(f"  s={p['s']:7.0f} {p.get('archetype','?'):16s} {p.get('name','')}")
