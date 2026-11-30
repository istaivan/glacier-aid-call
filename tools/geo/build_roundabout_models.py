"""Close whole mapped roundabout rings; stage 3D data without changing roads.

The old model estimated a circle from ONE split OSM way, discarded its real
centre, and put it on the ambulance's centreline. Keep full node topology and
coordinates instead. Incomplete/ambiguous rings are reported, never fabricated.
"""
import argparse
import json
import math
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / 'tools/geo/cache'
SCALE = 111320.0


def distance(a, b):
    return math.hypot((a[0]-b[0])*SCALE*math.cos(math.radians(b[1])), (a[1]-b[1])*SCALE)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--output', default='_out/roundabout-models')
    ap.add_argument('--report', default='docs/diagnostics/roundabout_models.json')
    args = ap.parse_args()
    ways = {}
    fresh = sorted((CACHE/'roundabouts').glob('osm*.json'))
    bounds = [json.loads(f.read_text())['bbox'] for f in fresh]
    for file in sorted(CACHE.glob('osm*.json')) + fresh:
        data = json.loads(file.read_text(encoding='utf-8'))
        for way in data.get('ways', data.get('elements', [])):
            if way.get('type') != 'way' or not way.get('geometry') or not way.get('nodes'):
                continue
            # Use the complete fresh Kendall extract, not a union with the
            # superseded split ways still present in older corridor extracts.
            in_kendall = any(-122.143 < p['lon'] < -122.134 and 48.913 < p['lat'] < 48.920
                             for p in way['geometry'])
            if in_kendall and file.stem != 'osm_kendall_roundabout':
                if file not in fresh:continue
            if file not in fresh and way.get('tags',{}).get('junction')=='roundabout' and any(
                b[0]<p['lon']<b[2] and b[1]<p['lat']<b[3] for p in way['geometry'] for b in bounds):
                continue
            ways[way['id']] = dict(way, cache=file.name)
    circles = {i: w for i, w in ways.items() if w.get('tags', {}).get('junction') == 'roundabout'}
    by_node = defaultdict(set)
    for i, w in circles.items():
        for node in w['nodes']:
            by_node[node].add(i)
    groups = []
    pending = set(circles)
    while pending:
        stack = [min(pending)]; component = set()
        while stack:
            i = stack.pop()
            if i in component:
                continue
            component.add(i); pending.discard(i)
            for node in circles[i]['nodes']:
                stack.extend(by_node[node] - component)
        groups.append(sorted(component))
    models = []; incomplete = []
    for group in groups:
        edges = defaultdict(set); positions = {}; incoming = defaultdict(set)
        for i in group:
            w = circles[i]
            for node, pos in zip(w['nodes'], w['geometry']):
                positions[node] = [pos['lon'], pos['lat']]
            for a, b in zip(w['nodes'], w['nodes'][1:]):
                edges[a].add(b); incoming[b].add(a)
        if any(len(edges[n]) != 1 or len(incoming[n]) != 1 for n in positions):
            incomplete.append({'ways': group, 'reason': 'Missing or branching mapped ring segments'})
            continue
        start = min(positions); chain = [start]
        while len(chain) <= len(positions):
            node = next(iter(edges[chain[-1]]))
            if node == start:
                break
            chain.append(node)
        if len(chain) != len(positions):
            incomplete.append({'ways': group, 'reason': 'Not a single closed ring'})
            continue
        ring = [positions[n] for n in chain]
        # Polygon area centroid avoids the bias from dense vertices on one side.
        base = ring[0]; sx = SCALE*math.cos(math.radians(base[1]))
        xy = [((p[0]-base[0])*sx, (p[1]-base[1])*SCALE) for p in ring]
        pairs = list(zip(xy, xy[1:] + xy[:1]))
        cross = [a[0]*b[1]-b[0]*a[1] for a,b in pairs]
        area2 = sum(cross)
        if abs(area2) < 20:
            incomplete.append({'ways':group, 'reason':'Degenerate mapped ring'})
            continue
        cx = sum((a[0]+b[0])*c for (a,b),c in zip(pairs,cross))/(3*area2)
        cy = sum((a[1]+b[1])*c for (a,b),c in zip(pairs,cross))/(3*area2)
        centre = [base[0]+cx/sx,base[1]+cy/SCALE]
        radius = sorted(distance(p, centre) for p in ring)[len(ring)//2]
        approaches = []
        for wid,w in ways.items():
            tags = w.get('tags',{})
            if wid in circles or tags.get('highway') not in ('trunk','primary','secondary','tertiary',
                'unclassified','residential','trunk_link','primary_link','secondary_link','tertiary_link'):
                continue
            for at,n in enumerate(w['nodes']):
                if n not in positions:
                    continue
                for step in [-1,1]:
                    j = at+step
                    if not 0 <= j < len(w['nodes']) or w['nodes'][j] in positions:
                        continue
                    p = w['geometry'][j]
                    approaches.append({'node':n,'point':positions[n], 'toward':[p['lon'],p['lat']],
                        'way':wid,'name':tags.get('name',tags.get('ref','')), 'oneway':tags.get('oneway','no'),
                        'enters':tags.get('oneway')!='yes' or step<0})
        lanes = max(int(circles[i].get('tags',{}).get('lanes','1').split(';')[0]) for i in group)
        models.append({'id':'circle_'+str(min(group)), 'ways':group, 'ring':ring,
            'centre':centre,'radius':radius,'carriagewayWidth':7 if lanes<2 else 9,
            'approaches':approaches,'since':2026,'eraSince':2020,
            'dateConfidence':'Present in the 2020s era from September2026 public mapping; opening date unverified, earlier eras retain priority form',
            'name':next((circles[i]['tags'].get('name') or circles[i]['tags'].get('ref') for i in group
                         if circles[i]['tags'].get('name') or circles[i]['tags'].get('ref')), 'ROUNDABOUT'),
            'caches':sorted({circles[i]['cache'] for i in group})})
    for model in models:
        if model['id']=='circle_1532813649':
            model.update(name='SR-546 / BENSON ROAD',since=2026,
                dateConfidence='WSDOT SR546 Benson Road Intersection Improvements, completed July2026; https://wsdot.wa.gov/construction-planning/search-projects/sr-546-benson-road-intersection-improvements-completed-july-2026')
            model.pop('eraSince',None)
    old = json.loads((ROOT/'live/data/junctions_baker_stjoe.json').read_text(encoding='utf-8'))['roundabouts']
    output = ROOT/args.output; output.mkdir(parents=True, exist_ok=True)
    coverage = []; named_forms = {}
    for file in sorted((ROOT/'live/data').glob('track_*.json')):
        tr = json.loads(file.read_text(encoding='utf-8'))
        if not tr.get('lat') or not tr.get('lon'):
            continue
        points = list(zip([v/1e5 for v in tr['lon']], [v/1e5 for v in tr['lat']]))
        sx = SCALE*math.cos(math.radians(points[0][1])); base=points[0]
        xy = [((p[0]-base[0])*sx, (p[1]-base[1])*SCALE) for p in points]
        bucket = defaultdict(list)
        for i,(x,y) in enumerate(xy[:-1]):
            bucket[(int(x//200), int(y//200))].append(i)
        found = []
        for model in models:
            x=(model['centre'][0]-base[0])*sx; y=(model['centre'][1]-base[1])*SCALE
            bx,by=int(x//200),int(y//200)
            candidates=[i for dx in [-1,0,1] for dy in [-1,0,1] for i in bucket[(bx+dx,by+dy)]]
            best = None
            for i in candidates:
                a,b=xy[i],xy[i+1]; dx=b[0]-a[0]; dy=b[1]-a[1]
                u=max(0,min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy or 1)))
                gap=math.hypot(x-a[0]-u*dx,y-a[1]-u*dy)
                if best is None or gap<best[0]:best=(gap,(i+u)*tr['stepM'],math.atan2(dx,dy))
            if best is None or best[0]>model['radius']+100:
                continue
            gap,s,bearing=best; item=dict(model,s=s,offset=gap,bearing=bearing)
            if model['id'] in named_forms:
                item.update(named_forms[model['id']]);item.pop('eraSince',None)
            if tr['id']=='baker_stjoe':
                legacy=min(old,key=lambda j:abs(j['s']-s))
                if abs(legacy['s']-s)<200:
                    for key in ['name','since','was','confidence']:item[key]=legacy[key]
                    item.pop('eraSince',None)
                    item['dateConfidence']='Existing named-era record retained'
                    named_forms[model['id']]={k:item[k] for k in ['name','since','was','confidence','dateConfidence']}
            if -122.486<model['centre'][0]<-122.485 and 48.8905<model['centre'][1]<48.8925:
                item.update(name='GUIDE MERIDIAN / POLE ROAD',since=2009,
                    dateConfidence='WSDOT SR539 roundabouts folio, October2024')
            if -122.487<model['centre'][0]<-122.484 and 48.869<model['centre'][1]<48.924:
                item.update(since=2009,dateConfidence='WSDOT SR539 four roundabouts, completed2009; October2024 folio')
                item.pop('eraSince',None)
            found.append(item)
        if found:
            target=output/('junctions_'+file.stem[6:]+'.json')
            target.write_text(json.dumps({'id':tr['id'],'source':'OpenStreetMap contributors (ODbL), complete closed mapped rings',
                'note':'Mapped geometry; per-junction era evidence is explicit. No road centreline changed.',
                'roundabouts':sorted(found,key=lambda j:j['s'])},separators=(',',':'))+'\n',encoding='utf-8')
            coverage.append({'track':file.stem[6:],'circles':[{'id':j['id'],'name':j['name'],'s':j['s'],'offset':j['offset']} for j in found]})
    report={'note':'Prepared model data only. Rendering, era review and driving verification remain separate.',
        'completeRings':len(models),'incomplete':incomplete,'coverage':coverage}
    (ROOT/args.report).write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
    print(json.dumps({'completeRings':len(models),'incomplete':len(incomplete),'roads':len(coverage),
        'placements':sum(len(x['circles']) for x in coverage)},indent=2))


if __name__ == '__main__':
    main()
