"""Author directed roundabout movements without changing a shipped corridor."""
import json, sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(ROOT/'tools/geo'))
from directed_roads import Roads
from audit_connector_routes import nearest

# The endpoints are actual junction nodes, not nearest unrelated map samples.
# Each straight-through movement is explicit too: reversing an old centreline
# through a roundabout would reverse traffic around its circulating carriageway.
GROUPS=[
 ('kendall',['osm_kendall_roundabout'],[
  ('kendall_542_wb_to_547',3813287476,37050359,'baker_stjoe',1,'kendall_sr547',1,False),
  ('kendall_542_eb_to_547',3813287475,37050359,'baker_stjoe',-1,'kendall_sr547',1,False),
  ('kendall_547_to_542_wb',37050359,3813287475,'kendall_sr547',-1,'baker_stjoe',1,False),
  ('kendall_547_to_542_eb',37050359,3813287476,'kendall_sr547',-1,'baker_stjoe',-1,False),
  ('kendall_542_wb_through',3813287476,3813287475,'baker_stjoe',1,'baker_stjoe',1,True),
  ('kendall_542_eb_through',3813287475,3813287476,'baker_stjoe',-1,'baker_stjoe',-1,True)]),
 ('pole',['osm_sr544','osm_feat_sr544','osm_sr539','osm_cross_sr539'],[
  ('pole_guide_nb_to_544',1358335065,1358335190,'guide_sr539',1,'polerd_west',1,False),
  ('pole_guide_sb_to_544',1358335079,1358335190,'guide_sr539',-1,'polerd_west',1,False),
  ('pole_544_to_guide_nb',1358335190,1358335079,'polerd_west',-1,'guide_sr539',1,False),
  ('pole_544_to_guide_sb',1358335190,1358335065,'polerd_west',-1,'guide_sr539',-1,False),
  ('pole_guide_nb_through',1358335065,1358335079,'guide_sr539',1,'guide_sr539',1,True),
  ('pole_guide_sb_through',1358335079,1358335065,'guide_sr539',-1,'guide_sr539',-1,True)])]

def main():
    paths=[];groups=[]
    aliases={'polerd_west':'polerd_sr544'}
    for name,caches,plans in GROUPS:
        centre=(-122.13867,48.91716) if name=='kendall' else (-122.48458,48.89154)
        ways=[];relations=[]
        for cache in caches:
            data=json.loads((ROOT/'tools/geo/cache'/(cache+'.json')).read_text())
            for entity in data.get('ways',data.get('elements',[])):
                if entity.get('type')=='relation':relations.append(entity)
                elif entity.get('type')=='way' and any(abs(p['lon']-centre[0])<.009 and abs(p['lat']-centre[1])<.006 for p in entity.get('geometry',[])):
                    ways.append(entity)
        roads=Roads(ways,relations)
        ids={p[3] for p in plans}|{p[5] for p in plans}
        tracks={id:json.loads((ROOT/'live/data'/('track_'+aliases.get(id,id)+'.json')).read_text()) for id in ids}
        for id,start,end,source,direction,target,join_dir,automatic in plans:
            route=roads.route(start,end,max_length=400)
            route.update(id=id,fromRoad=source,fromDir=direction,toRoad=target,joinDir=join_dir,automatic=automatic,
              sourcePin=nearest(tracks[source],route['coordinates'][0]),destinationPin=nearest(tracks[target],route['coordinates'][-1]),
              ways=[{'id':wid,'tags':roads.ways[wid]['tags']} for wid in dict.fromkeys(route['wayIds'])])
            if max(route['sourcePin']['gapM'],route['destinationPin']['gapM'])>2.1:raise ValueError('Unreviewed roundabout seam '+id)
            paths.append(route)
            print(f"{id}: {route['lengthM']:.2f}m, departure {direction:+d}, merge {join_dir:+d}")
        groups.append({'name':name,'caches':caches,'ways':len(roads.ways),'nodes':len(roads.positions),'refused':roads.refused,'reviewWays':sorted(roads.review_ways)})
    report={'note':'Authoring only; no connectors installed. Exact shared-node directed pavement. Conditional/via-way restrictions fail closed; restrictions absent from source extracts remain unverified. Existing corridor geometry is untouched.',
      'groups':groups,'paths':paths}
    (ROOT/'docs/diagnostics/roundabout_connector_candidates.json').write_text(json.dumps(report,indent=2)+'\n')

if __name__=='__main__':main()
