"""Find Sumas-class detours: journeys whose driven metres greatly exceed the
straight-line distance between the departure and the arrival on the real
tracks. A high ratio is a LEAD, not a defect: some corridors are genuinely
circuitous (mountain roads). Report the worst pairs with their step lists so
an unregistered shared node can be recognised by eye.
"""
import json, math, sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
tracks={}
def track(id):
    if id not in tracks:
        p=ROOT/'live/data'/('track_'+id+'.json')
        tracks[id]=json.loads(p.read_text()) if p.exists() else None
    return tracks[id]
def at(id,metres):
    d=track(id)
    if not d:return None
    step=d['lengthM']/(d['count']-1); i=max(0,min(d['count']-1,int(round(metres/step))))
    return d['lat'][i]/1e5,d['lon'][i]/1e5
def geo(a,b):
    return math.hypot((a[0]-b[0])*111320,(a[1]-b[1])*111320*math.cos(math.radians((a[0]+b[0])/2)))
r=json.loads((ROOT/'docs/diagnostics/physical_routes.json').read_text())
alias={'everson_north':'sr9_north','sumas_north':'sr9_north'}
rows=[]
for j in r['journeys']:
    steps=j['steps']
    if not steps:continue
    drive=sum(s['driveMetres'] for s in steps)
    # departure/arrival: the first step leaves j['from'] at its departure
    # station; we approximate with the journey endpoints available in the row.
    dep=j.get('departM'); arr=j.get('arriveM')
    if dep is None or arr is None:continue
    a=at(alias.get(j['from'],j['from']),dep)
    b=at(alias.get(j['target'],j['target']),arr)
    if not a or not b:continue
    straight=geo(a,b)
    if straight<3000:continue
    rows.append((drive/max(straight,1),drive,straight,j))
rows.sort(key=lambda x:-x[0])
print('journeys measured',len(rows))
seen=set();n=0
for ratio,drive,straight,j in rows:
    key=(j['from'],j['target'])
    if key in seen:continue
    seen.add(key); n+=1
    print(f"{ratio:5.2f}x  drive {drive/1000:6.1f} km  straight {straight/1000:6.1f} km  {j['from']} -> {j['target']}: "+' > '.join(s['to'] for s in j['steps']))
    if n>=40:break
