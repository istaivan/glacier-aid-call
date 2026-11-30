"""Connect actual named road approaches through their directed mapped circles."""
import json
import sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(ROOT/'tools/geo'))
from directed_roads import Roads, NoRoute, metres
from audit_connector_routes import nearest


def main():
    through=json.loads((ROOT/'docs/diagnostics/roundabout_network_candidates.json').read_text())['paths']
    def path(host,circle,direction):
        return next(r for r in through if r['fromRoad']==host and r['circle']==circle and r['fromDir']==direction)
    paths=[]
    groups=[('smith','circle_755687139','baker_stjoe','smith_rd',1446663590),
            ('deming','circle_865165246','baker_stjoe','nooksack_sr9',None),
            ('nugent','circle_685999132','baker_stjoe','everson_north',None),
            ('sedro','circle_364942646','nooksack_sr9','skagit_sr20',None)]
    aliases={'everson_north':'sr9_north'}
    for name,circle,host,spur,spur_node in groups:
        models=json.loads((ROOT/'live/data'/('junctions_'+host+'.json')).read_text())['roundabouts']
        model=next(m for m in models if m['id']==circle)
        entities={}
        for filename in model['caches']:
            f=ROOT/'tools/geo/cache/roundabouts'/filename
            if not f.exists():f=ROOT/'tools/geo/cache'/filename
            data=json.loads(f.read_text())
            for e in data.get('elements',data.get('ways',[])):entities[(e.get('type'),e['id'])]=e
        roads=Roads([e for (k,_),e in entities.items() if k=='way'],[e for (k,_),e in entities.items() if k=='relation'])
        tracks={h:json.loads((ROOT/'live/data'/('track_'+aliases.get(h,h)+'.json')).read_text()) for h in [host,spur]}
        plans=[]
        if name=='sedro':
            arms={}
            for h in [host,spur]:
                tr=tracks[h];start=max(0,tr['count']-20) if h==host else 0
                local=dict(tr,lat=tr['lat'][start:start+20],lon=tr['lon'][start:start+20])
                candidates=[]
                for node,point in roads.positions.items():
                    radius=metres(point,model['centre'])
                    if not model['radius']+12<radius<model['radius']+180:continue
                    pin=nearest(local,point);pin['metres']+=start*tr['stepM']
                    if pin['gapM']<=18:candidates.append((radius+pin['gapM']*5,node,pin))
                arms[h]=sorted(candidates)[:18]
            for id,source,direction,target,join_dir in [('sr9_to_sr20',host,1,spur,1),('sr20_to_sr9',spur,-1,host,-1)]:
                choices=[]
                for aa,a,ap in arms[source]:
                    for bb,b,bp in arms[target]:
                        try:route=roads.route(a,b,max_length=500)
                        except NoRoute:continue
                        ring=[w in model['ways'] for w in route['wayIds']]
                        if not any(ring) or len(set(route['nodes']))!=len(route['nodes']):continue
                        if not all(ring[ring.index(True):len(ring)-ring[::-1].index(True)]):continue
                        choices.append((aa+bb+route['lengthM'],a,b))
                if not choices:raise ValueError('No direct approach '+id)
                _,a,b=min(choices);plans.append((id,a,b,source,direction,target,join_dir))
        else:
            entry=spur_node or path(spur,circle,-1)['nodes'][0]
            exit=spur_node or path(spur,circle,1)['nodes'][-1]
            for direction in [1,-1]:
                hpath=path(host,circle,direction)
                suffix='west' if direction>0 else 'east'
                plans.extend([(name+'_542_'+suffix+'_to_'+spur,hpath['nodes'][0],exit,host,direction,spur,1),
                              (name+'_'+spur+'_to_542_'+suffix,entry,hpath['nodes'][-1],spur,-1,host,direction)])
        for id,a,b,source,direction,target,join_dir in plans:
            route=roads.route(a,b,max_length=600)
            if not set(route['wayIds']).intersection(model['ways']):raise ValueError('Route missed mapped circle '+id)
            if len(set(route['nodes']))!=len(route['nodes']):raise ValueError('Repeated node '+id)
            p=nearest(tracks[source],route['coordinates'][0]);q=nearest(tracks[target],route['coordinates'][-1])
            if max(p['gapM'],q['gapM'])>18:raise ValueError('Unreviewed cross-section '+id)
            label=('SR-542 '+('WEST / BELLINGHAM' if join_dir>0 else 'EAST / GLACIER')) if target=='baker_stjoe' else {
                'smith_rd':'SMITH ROAD WEST / GUIDE', 'nooksack_sr9':'SR-9 '+('SOUTH / SEDRO-WOOLLEY' if join_dir>0 else 'NORTH / DEMING'),
                'everson_north':'SR-9 NORTH / EVERSON', 'skagit_sr20':'SR-20 WEST / UNITED GENERAL'}[target]
            route.update(id=id,fromRoad=source,fromDir=direction,toRoad=target,joinDir=join_dir,automatic=False,
                sourcePin=p,destinationPin=q,circle=circle,label=label,
                carriagewayAdaptation={'reason':'Actual mapped approach lanes joined to shared game road references; exact node chain retained.',
                    'sourceGapM':p['gapM'],'destinationGapM':q['gapM'],'maximumM':18},
                ways=[{'id':w,'tags':roads.ways[w]['tags']} for w in dict.fromkeys(route['wayIds'])])
            paths.append(route);print(id,round(route['lengthM'],1),round(p['metres'],2),round(q['metres'],2))
    (ROOT/'docs/diagnostics/roundabout_approach_candidates.json').write_text(json.dumps({'paths':paths,
        'note':'Fourteen explicit directed road-to-road approach candidates. Replaces old same-node handoffs only after separate preparation and runtime validation.'},indent=2)+'\n',encoding='utf-8')


if __name__=='__main__':main()
