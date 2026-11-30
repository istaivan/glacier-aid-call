"""Connect overlapping highway assets on their real shared pavement.

The game's two-way road references sometimes follow opposite carriageways.
Record that measured representational offset explicitly, retain the directed
surveyed node chain, and require preparation to close both rendering seams.
No nearby road receives a crossing merely because its reference is close.
"""
import json
import sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(ROOT/'tools/geo'))
from directed_roads import Roads, NoRoute
from audit_connector_routes import nearest


def main():
    tracks={h:json.loads((ROOT/'live/data'/('track_'+h+'.json')).read_text()) for h in
            ['peacearch_vgh','i5_north_peacearch','point_roberts_vgh']}
    plans=[
        ('i5_peacearch_north','peacearch_handoff','I 5',2808978434,37056475,
         'i5_north_peacearch','peacearch_vgh',1,'CONTINUE NORTH / PEACE ARCH / VANCOUVER'),
        ('peacearch_i5_south','peacearch_handoff','I 5',6344075553,6344075542,
         'peacearch_vgh','i5_north_peacearch',-1,'I-5 SOUTH / BELLINGHAM'),
        ('point_roberts_bc99_north','bc99_ladner_handoff','BC 99',3846298673,3426156131,
         'point_roberts_vgh','peacearch_vgh',1,'BC-99 NORTH / VANCOUVER'),
        ('bc99_point_roberts_south','bc99_ladner_handoff','BC 99',3846298682,3426156138,
         'peacearch_vgh','point_roberts_vgh',-1,'HIGHWAY 17 / TSAWWASSEN / POINT ROBERTS')]
    paths=[]
    for id,cache,ref,a,b,source,target,direction,label in plans:
        data=json.loads((ROOT/'tools/geo/cache'/('osm_approach_'+cache+'.json')).read_text())
        # A current reversible lane is not a dependable fixed connection.
        ways=[e for e in data['elements'] if e['type']=='way' and
              'counterflow' not in e['tags'].get('name','').lower()]
        roads=Roads(ways,[e for e in data['elements'] if e['type']=='relation'])
        if b is None:
            candidates=[]
            for node,point in roads.positions.items():
                if not 49.1077 < point[1] < 49.1087:continue
                pin=nearest(tracks[target],point)
                if pin['gapM']>2:continue
                try:r=roads.route(a,node,max_length=400)
                except NoRoute:continue
                if not 100<r['lengthM']<300:continue
                if any(roads.ways[w]['tags'].get('ref')!=ref for w in r['wayIds']):continue
                candidates.append((abs(r['lengthM']-180)+pin['gapM']*10,node))
            if not candidates:raise ValueError('No reviewed receiving pin '+id)
            _,b=min(candidates)
        route=roads.route(a,b,max_length=700)
        if any(roads.ways[w]['tags'].get('ref')!=ref for w in route['wayIds']):
            raise ValueError('Handoff left the actual common highway '+id)
        if len(set(route['nodes']))!=len(route['nodes']):raise ValueError('Looping highway handoff '+id)
        if any((q[1]-p[1])*direction<-.00001 for p,q in zip(route['coordinates'],route['coordinates'][1:])):
            raise ValueError('Opposing or reversing highway movement '+id)
        p,q=nearest(tracks[source],route['coordinates'][0]),nearest(tracks[target],route['coordinates'][-1])
        if max(p['gapM'],q['gapM'])>21:raise ValueError('Unreviewed shared reference displacement '+id)
        route.update(id=id,fromRoad=source,toRoad=target,fromDir=direction,joinDir=direction,
                     automatic=False,sourcePin=p,destinationPin=q,label=label,
                     sharedCorridor={'ref':ref,'source':data['source'],
                         'note':'Overlapping two-way game highway references sampled from different carriageways. A short directed shared-pavement segment blends only the local representational offset; it is not a new real-world ramp.'},
                     carriagewayAdaptation={'reason':'Reviewed shared highway reference offset; exact directed common carriageway nodes retained.',
                         'sourceGapM':p['gapM'],'destinationGapM':q['gapM'],'maximumM':21},
                     ways=[{'id':w,'tags':roads.ways[w]['tags']} for w in dict.fromkeys(route['wayIds'])])
        paths.append(route)
        print(id,round(route['lengthM'],2),'m; pins',p,q,flush=True)
    (ROOT/'docs/diagnostics/corridor_handoff_candidates.json').write_text(json.dumps({
        'note':'Authoring only. Four near-overlap highway handoffs; no payload installation. Both endpoints must pass exact seam preparation and actual driving validation.',
        'paths':paths},indent=2)+'\n',encoding='utf-8')


if __name__=='__main__':main()
