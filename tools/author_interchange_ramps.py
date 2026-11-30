"""Author the directed ramp movements of a grade-separated I-5 interchange.

Same evidence class as the Sunset ramps (audit_connector_routes.py): strict
shared-node directed OSM pavement from tools/geo/cache/osm_feat_i5.json, no
fabricated edges. The four movements of a diamond/parclo are searched, not
hand-typed: NB exit, SB exit, NB entry, SB entry. Existing track projections
are diagnostic pins; carriageway offsets are reported, never hidden. Nothing
is installed here.
"""
import json, math, sys, argparse
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(ROOT/'tools/geo')); sys.path.insert(0,str(ROOT/'tools'))
from directed_roads import Roads, NoRoute
from audit_connector_routes import nearest

INTERCHANGES={
 'meridian':dict(box=(48.774,48.796,-122.505,-122.470),cross=lambda t:t.get('name')=='Meridian Street' or t.get('ref')=='WA 539',
   crossRoad='lynden_vgh',nb='i5_north_peacearch',sb='harborview_i5',host='i5_north_peacearch',label={'exit':'MERIDIAN ST / GUIDE / LYNDEN','entryNB':'I-5 NORTH / VANCOUVER','entrySB':'I-5 SOUTH / SEATTLE'}),
 'burlington':dict(box=(48.455,48.482,-122.360,-122.325),cross=lambda t:t.get('ref')=='WA 20',
   crossRoad='skagit_sr20',nb='harborview_i5',sb='harborview_i5',host='harborview_i5',caches=['osm_approach_burlington_exit230.json'],maxLengthM=2200,label={'exit':'SR-20 / BURLINGTON / ANACORTES','entryNB':'I-5 NORTH / BELLINGHAM','entrySB':'I-5 SOUTH / SEATTLE'}),
 # THE PACIFIC HIGHWAY CROSSING (2026-09-17). I-5 exit 275 onto SR-543, the
 # start of the pacific_hwy15 stage; the shipped I-5 track here is
 # i5_north_peacearch in both directions (the Peace Arch return drives it
 # backwards), so nb, sb and host are the same file.
 'pacific':dict(box=(48.972,48.997,-122.765,-122.720),cross=lambda t:t.get('ref') in ('WA 543','SR 543') and t.get('highway')=='trunk',
   crossRoad='pacific_hwy15',nb='i5_north_peacearch',sb='i5_north_peacearch',host='i5_north_peacearch',caches=['osm_approach_pacific_exit275.json'],maxLengthM=1600,
   label={'exit':'EXIT 275  SR-543 / PACIFIC HWY CROSSING','entryNB':'I-5 NORTH / PEACE ARCH','entrySB':'I-5 SOUTH / BELLINGHAM'}),
 # Trans-Canada exit 53 (Port Kells): 176 Street under Highway 1. The host is
 # fraser_vgh (Hwy 1 is highway=motorway with ref "TCH 1" here); lynden_vgh
 # shares this pavement and gets one-way mirror rows in game.js, as Meridian
 # did for the county roads. Hwy 1 stored westbound: joinDir>0 = toward
 # Vancouver, so the 'entrySB' label is the westbound one for this host.
 'portkells':dict(box=(49.158,49.187,-122.770,-122.715),cross=lambda t:t.get('ref')=='BC 15' or t.get('name')=='176 Street',
   crossRoad='pacific_hwy15',nb='fraser_vgh',sb='fraser_vgh',host='fraser_vgh',caches=['osm_approach_portkells_exit53.json'],maxLengthM=1800,
   label={'exit':'EXIT 53  176 ST / CLOVERDALE / PACIFIC CROSSING','entryNB':'HWY 1 EAST / ABBOTSFORD','entrySB':'HWY 1 WEST / VANCOUVER'}),
 # Highway 99 exit 2A at 8 Avenue (2026-09-17): host peacearch_vgh, stored
 # northbound, so joinDir>0 is toward Vancouver and takes the 'entrySB' slot.
 'exit2a':dict(box=(49.008,49.022,-122.775,-122.745),cross=lambda t:t.get('name')=='8 Avenue',
   crossRoad='eighth_ave',nb='peacearch_vgh',sb='peacearch_vgh',host='peacearch_vgh',caches=['osm_approach_hwy99_exit2a_8ave_n.json'],maxLengthM=1600,
   label={'exit':'EXIT 2A  8 AVENUE / 176 ST / CLOVERDALE','entryNB':'HWY 99 SOUTH / PEACE ARCH','entrySB':'HWY 99 NORTH / VANCOUVER'}),
 # I-5 exit 253 at Lakeway Drive (2026-09-18): the north end of the
 # chuckanut_sr11 file (Lakeway Drive, km 37.7-38.0) crosses harborview_i5 at
 # km 3.32. harborview_i5 is stored southbound and is the only shipped I-5
 # file here (i5_north_peacearch begins further north), so both directions
 # drive it: joinDir>0 = southbound = the 'entrySB' slot.
 'lakeway':dict(box=(48.7385,48.7525,-122.480,-122.4535),cross=lambda t:t.get('name')=='Lakeway Drive',
   crossRoad='chuckanut_sr11',nb='harborview_i5',sb='harborview_i5',host='harborview_i5',caches=['osm_approach_lakeway_exit253.json'],maxLengthM=1600,
   label={'exit':'EXIT 253  LAKEWAY DR / CHUCKANUT  SR-11','entryNB':'I-5 NORTH / SUNSET / PEACE ARCH','entrySB':'I-5 SOUTH / SEATTLE'}),
 # I-5 exit 231 at Chuckanut Drive / North Burlington Boulevard (2026-09-18):
 # the south end of chuckanut_sr11 (km 0.86-1.22) crosses harborview_i5 at
 # km 38.46. The legacy frac row landed this movement at frac 0.205 (km
 # 29.7), nine kilometres north of the real interchange.
 'chuckanut231':dict(box=(48.4775,48.4905,-122.348,-122.325),cross=lambda t:t.get('ref')=='WA 11' or t.get('name') in ('North Burlington Boulevard','Chuckanut Drive'),
   crossRoad='chuckanut_sr11',nb='harborview_i5',sb='harborview_i5',host='harborview_i5',caches=['osm_approach_chuckanut_exit231.json'],maxLengthM=1800,
   label={'exit':'EXIT 231  CHUCKANUT DR  SR-11 / BOW-EDISON','entryNB':'I-5 NORTH / BELLINGHAM','entrySB':'I-5 SOUTH / MOUNT VERNON / SEATTLE'}),
 # I-5 exit 226 at Kincaid Street, Mount Vernon (2026-09-18): the kincaid_st
 # stage (Skagit Valley Hospital) crosses harborview_i5 at km 46.3. Host
 # stored southbound: joinDir>0 = southbound = the 'entrySB' slot.
 'kincaid':dict(box=(48.4115,48.4235,-122.345,-122.3155),cross=lambda t:'Kincaid Street' in (t.get('name') or ''),
   crossRoad='kincaid_st',nb='harborview_i5',sb='harborview_i5',host='harborview_i5',caches=['osm_approach_kincaid_exit226.json'],maxLengthM=1600,
   label={'exit':'EXIT 226  KINCAID ST / SKAGIT VALLEY HOSPITAL','entryNB':'I-5 NORTH / BURLINGTON / BELLINGHAM','entrySB':'I-5 SOUTH / EVERETT / SEATTLE'}),
}

def main():
    ap=argparse.ArgumentParser(description=__doc__); ap.add_argument('interchange',choices=INTERCHANGES); ap.add_argument('--out',default=None)
    a=ap.parse_args(); spec=INTERCHANGES[a.interchange]; lo_lat,hi_lat,lo_lon,hi_lon=spec['box']
    els=[]
    for cache in ['osm_feat_i5.json']+spec.get('caches',[]):
        data=json.loads((ROOT/'tools/geo/cache'/cache).read_text())
        els+=data.get('ways',data.get('elements',[]))
    ways=[w for w in els if w.get('type')=='way' and any(lo_lat<p['lat']<hi_lat and lo_lon<p['lon']<hi_lon for p in w.get('geometry',[]))]
    rels=[e for e in els if e.get('type')=='relation']
    roads=Roads(ways,rels)
    W={w['id']:w for w in ways}
    link_ways={w['id'] for w in ways if w['tags'].get('highway') in ('motorway_link','trunk_link')}
    cross_ways={w['id'] for w in ways if spec['cross'](w['tags']) and w['tags'].get('highway') not in ('motorway_link',)}
    cross_nodes={n for wid in cross_ways for n in W[wid]['nodes']}
    node_ways={}
    for w in ways:
        for n in w['nodes']: node_ways.setdefault(n,set()).add(w['id'])
    motor_links={w['id'] for w in ways if w['tags'].get('highway')=='motorway_link'}
    tracks={k:json.loads((ROOT/'live/data'/('track_'+k+'.json')).read_text()) for k in {spec['crossRoad'],spec['nb'],spec['sb']}}
    host=spec['host']  # the I-5 track that carries this interchange's station
    # A mainline diverge/merge: a terminal node of exactly one motorway_link,
    # touching nothing but motorway pavement, within one carriageway width of
    # the shipped track (which follows one carriageway of the divided highway).
    i5_ends=[]
    for n,ids in node_ways.items():
        kinds={W[x]['tags'].get('highway') for x in ids}
        if not kinds<= {'motorway','motorway_link'}:continue
        terminal=[x for x in ids if x in motor_links and n in (W[x]['nodes'][0],W[x]['nodes'][-1])]
        if len(terminal)!=1 or len([x for x in ids if x in motor_links])!=1:continue
        if nearest(tracks[host],roads.positions[n])['gapM']<=spec.get('carriagewayM',25):i5_ends.append(n)
    connector_ways={w['id'] for w in ways if w['tags'].get('highway') in ('residential','tertiary','secondary','unclassified','trunk','primary','trunk_link','primary_link','secondary_link','tertiary_link') and w['id'] not in cross_ways}
    print('link endpoints near I-5',len(i5_ends),'cross nodes',len(cross_nodes))
    def bearing(p,q):
        return math.degrees(math.atan2((q[0]-p[0])*math.cos(math.radians(p[1])),q[1]-p[1]))%360
    def track_bearing(t,metres):
        step=t['lengthM']/(t['count']-1); i=max(0,min(t['count']-2,int(metres/step)))
        return bearing([t['lon'][i]/1e5,t['lat'][i]/1e5],[t['lon'][i+1]/1e5,t['lat'][i+1]/1e5])
    def along(b1,b2):
        d=(b1-b2+180)%360-180; return 1 if abs(d)<90 else -1
    def legal(path):
        ids=list(dict.fromkeys(path['wayIds']))
        return any(w in motor_links for w in ids) and all(w in link_ways or w in cross_ways or w in connector_ways for w in ids) and len(set(path['nodes']))==len(path['nodes']) and path['lengthM']<=spec.get('maxLengthM',1400)
    def search(starts,ends,cap=1400):
        found=[]
        for s_ in starts:
            for e in ends:
                if s_==e:continue
                try:r=roads.route(s_,e,max_length=cap)
                except NoRoute:continue
                if legal(r):found.append(r)
        return found
    paths=[]
    # EXITS: I-5 end -> cross road. Direction = ramp's initial bearing vs host track bearing at the pin.
    exits={}
    for r in search(i5_ends,cross_nodes):
        c=r['coordinates']; sp=nearest(tracks[host],c[0]); dp=nearest(tracks[spec['crossRoad']],c[-1])
        d=along(bearing(c[0],c[1]),track_bearing(tracks[host],sp['metres']))
        jd=along(bearing(c[-2],c[-1]),track_bearing(tracks[spec['crossRoad']],dp['metres']))
        key=(d,jd,r['nodes'][-1])
        if key not in exits or r['lengthM']<exits[key]['lengthM']:
            r.update(fromRoad=host,fromDir=d,toRoad=spec['crossRoad'],joinDir=jd,sourcePin=sp,destinationPin=dp,kind='exit'); exits[key]=r
    entries={}
    for r in search(cross_nodes,i5_ends):
        c=r['coordinates']; sp=nearest(tracks[spec['crossRoad']],c[0]); dp=nearest(tracks[host],c[-1])
        d=along(bearing(c[0],c[1]),track_bearing(tracks[spec['crossRoad']],sp['metres']))
        jd=along(bearing(c[-2],c[-1]),track_bearing(tracks[host],dp['metres']))
        key=(d,jd,r['nodes'][0])
        if key not in entries or r['lengthM']<entries[key]['lengthM']:
            r.update(fromRoad=spec['crossRoad'],fromDir=d,toRoad=host,joinDir=jd,sourcePin=sp,destinationPin=dp,kind='entry'); entries[key]=r
    for kind,group in [('exit',exits),('entry',entries)]:
        for key,r in sorted(group.items()):
            ids=list(dict.fromkeys(r['wayIds']))
            r.update(id=f"{a.interchange}_i5_{kind}_from{'P' if r['fromDir']>0 else 'M'}_join{'P' if r['joinDir']>0 else 'M'}_{key[2]}",automatic=False,
                     label=spec['label']['exit'] if kind=='exit' else spec['label']['entryNB' if (r['joinDir']>0)==(host=='i5_north_peacearch') else 'entrySB'],
                     ways=[{'id':w,'tags':W[w]['tags']} for w in ids])
            print(f"{r['id']:52} {r['lengthM']:7.1f} m  {r['fromRoad']}@{r['sourcePin']['metres']:.1f} gap {r['sourcePin']['gapM']:.2f} -> {r['toRoad']}@{r['destinationPin']['metres']:.1f} gap {r['destinationPin']['gapM']:.2f}  ways {ids}")
            paths.append(r)
    out=Path(a.out) if a.out else ROOT/'docs/diagnostics'/(a.interchange+'_interchange_candidates.json')
    out.write_text(json.dumps({'note':'Authoring evidence only. Directed shared-node OSM ramps; no fabricated edges; nothing installed. Pins are diagnostic projections onto the shipped tracks; carriageway offsets must be adapted explicitly, never hidden by tolerance.',
        'interchange':a.interchange,'graphWays':len(roads.ways),'refused':roads.refused,'paths':paths},indent=2)+'\n')
    print('saved',out)
if __name__=='__main__':main()
