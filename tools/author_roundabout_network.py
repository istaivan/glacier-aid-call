"""Author circulating through paths from complete mapped rings and existing roads.

Only exact road nodes connected by directed mapped pavement are eligible.
Proximity identifies candidate host stations; it never creates graph edges.
Stage candidates separately and report partial junctions for explicit authoring.
"""
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools/geo'))
from directed_roads import Roads, NoRoute, metres
from audit_connector_routes import nearest

ALIASES = {'lynden_sr546': 'lynden_west', 'sr9_north': 'everson_north',
           'polerd_sr544': 'polerd_west'}
INSTALLED = {('baker_stjoe', 'circle_1220666966'),
             ('guide_sr539', 'circle_121297320')}


def main():
    paths, observations = [], []
    for file in sorted((ROOT/'live/data').glob('junctions_*.json')):
        track = json.loads(file.with_name(file.name.replace('junctions_', 'track_')).read_text())
        if track.get('source', {}).get('connector'):
            continue
        host = ALIASES.get(track['id'], track['id'])
        for model in json.loads(file.read_text())['roundabouts']:
            if (host, model['id']) in INSTALLED:
                continue
            note = {'road': host, 'circle': model['id'], 'name': model['name']}
            if model.get('eraSince',model['since'])>2025:
                observations.append(dict(note,status='future opening beyond current playable 2025 year; geometry retained for later-era authoring'))
                continue
            if model['offset'] > model['radius'] + 5:
                observations.append(dict(note, status='nearby scenery, not host pavement'))
                continue
            entities = {}
            for cache in model['caches']:
                source = ROOT/'tools/geo/cache/roundabouts'/cache
                if not source.exists(): source = ROOT/'tools/geo/cache'/cache
                data = json.loads(source.read_text())
                for entity in data.get('elements', data.get('ways', [])):
                    entities[(entity.get('type'), entity['id'])] = entity
            roads = Roads([e for (kind, _), e in entities.items() if kind == 'way'],
                          [e for (kind, _), e in entities.items() if kind == 'relation'])
            approach_ways = {a['way'] for a in model['approaches']}
            incoming = {}
            for node, edges in roads.edges.items():
                for edge in edges:
                    if edge.way in approach_ways:
                        incoming.setdefault(edge.target, set()).add(edge.way)
            # Restrict station search to this junction, not a different pass of
            # a looping corridor. Keep the existing fixed-distance convention.
            span = int(650/track['stepM']) + 2
            start = max(0, int(model['s']/track['stepM']) - span)
            stop = min(track['count'], int(model['s']/track['stepM']) + span + 2)
            local = dict(track, lat=track['lat'][start:stop], lon=track['lon'][start:stop])
            arms = {-1: [], 1: []}
            for node, point in roads.positions.items():
                radius = metres(model['centre'], point)
                if not model['radius'] + 12 < radius < model['radius'] + 180:
                    continue
                # Join outside splitter lanes, where either road direction is
                # physically available. A pin on an exit-only lane can make a
                # reverse journey circle another leg to reach the same point.
                bidirectional = any(any(back.target == node and back.way == edge.way
                               for back in roads.edges[edge.target])
                           for edge in roads.edges[node]
                           if roads.ways[edge.way]['tags']['highway'] != 'service')
                split_join = any(edge.way in approach_ways and any(w != edge.way for w in incoming.get(node, []))
                                 for edge in roads.edges[node])
                pin = nearest(local, point)
                pin['metres'] += start * track['stepM']
                delta = pin['metres'] - model['s']
                if pin['gapM'] > 18 or abs(delta) < model['radius'] + 8:
                    continue
                # Prefer shared approach pins, but permit an exact circulating
                # node where the old two-way game reference follows one lane
                # of a divided road. Directed route validation below still
                # forbids any invented connection or wrong-way circle edge.
                score = abs(delta) + pin['gapM']*5
                arms[1 if delta > 0 else -1].append((score, node, pin))
            for arm in arms.values(): arm.sort()
            if not all(arms.values()):
                observations.append(dict(note, status='partial host: explicit approach connection required',
                                         anchors={str(k): v[:3] for k,v in arms.items()}))
                continue
            authored = []
            for direction in [1, -1]:
                choices = []
                for a in arms[-direction][:14]:
                    for b in arms[direction][:14]:
                        try: route = roads.route(a[1], b[1], max_length=1400)
                        except NoRoute: continue
                        if not set(route['wayIds']).intersection(model['ways']): continue
                        on_ring = [wid in model['ways'] for wid in route['wayIds']]
                        first, last = on_ring.index(True), len(on_ring)-1-on_ring[::-1].index(True)
                        if not all(on_ring[first:last+1]): continue
                        # The route must actually stay at this intersection,
                        # not use another leg as an improvised turnaround.
                        if len(set(route['nodes'])) != len(route['nodes']): continue
                        # Neither end may point backward along its host road.
                        aligned = True
                        for pin, p, q in [(a[2], route['coordinates'][0], route['coordinates'][1]),
                                          (b[2], route['coordinates'][-2], route['coordinates'][-1])]:
                            i=max(0,min(track['count']-2,int(pin['metres']/track['stepM'])))
                            dx=(track['lon'][i+1]-track['lon'][i])*math.cos(math.radians(p[1]))*direction
                            dy=(track['lat'][i+1]-track['lat'][i])*direction
                            rx=(q[0]-p[0])*math.cos(math.radians(p[1])); ry=q[1]-p[1]
                            if dx*rx+dy*ry < -.1*math.hypot(dx,dy)*math.hypot(rx,ry): aligned=False
                        if not aligned or route['lengthM'] < 20: continue
                        # A divided highway uses one shared game reference.
                        # Explicitly record the real opposite-carriageway
                        # displacement; preparation must reproduce the exact
                        # measured offset, not silently widen a seam tolerance.
                        for pin, wid in [(a[2],route['wayIds'][0]),(b[2],route['wayIds'][-1])]:
                            tags=roads.ways[wid]['tags']
                            if pin['gapM']>2 and tags.get('oneway') not in ('yes','-1'): aligned=False
                        if not aligned: continue
                        choices.append((a[0]+b[0]+route['lengthM'], route, a, b))
                if not choices:
                    observations.append(dict(note, status='no directed circle path at surveyed host pins', direction=direction))
                    continue
                _, route, a, b = min(choices, key=lambda v: v[0])
                route.update(id=host+'_circle_'+model['id'].split('_')[1]+('_forward' if direction>0 else '_reverse'),
                             fromRoad=host, toRoad=host, fromDir=direction, joinDir=direction, automatic=True,
                             sourcePin=a[2], destinationPin=b[2], circle=model['id'],
                             name=model['name'], since=model.get('eraSince',model['since']),
                             carriagewayAdaptation={'reason':'Actual divided/splitter lanes joined to the existing shared game reference; surveyed node chain retained.',
                                 'sourceGapM':a[2]['gapM'],'destinationGapM':b[2]['gapM'],'maximumM':18},
                             ways=[{'id':w, 'tags':roads.ways[w]['tags']} for w in dict.fromkeys(route['wayIds'])])
                # The first short portion of the SR9 north asset is shared
                # Baker pavement. Returning south exits onto Baker itself;
                # leaving only 19m of the alias ahead would strand the rig at
                # an artificial asset endpoint after a successful circle.
                if host=='everson_north' and direction<0 and model['id']=='circle_685999132':
                    baker=json.loads((ROOT/'live/data/track_baker_stjoe.json').read_text())
                    pin=nearest(baker,route['coordinates'][-1])
                    route.update(toRoad='baker_stjoe',joinDir=-1,destinationPin=pin,
                                 label='CONTINUE SR-542 EAST / GLACIER')
                    route['carriagewayAdaptation']['destinationGapM']=pin['gapM']
                paths.append(route); authored.append({'id':route['id'], 'length':route['lengthM'], 'from':a[2], 'to':b[2]})
            observations.append(dict(note, status='authored' if len(authored)==2 else 'needs author review', paths=authored))
    report={'note':'Candidate directed through movements only. No game payload installed. Partial road ends need explicit connecting approaches; nearby circles do not grant crossings.',
            'paths':paths,'observations':observations}
    dest=ROOT/'docs/diagnostics/roundabout_network_candidates.json'
    dest.write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
    print(json.dumps({'paths':len(paths),'observations':observations},indent=2))


if __name__ == '__main__': main()
