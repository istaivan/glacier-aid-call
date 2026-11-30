"""Survey short, two-way public approaches without rebuilding existing roads.

Only named streets sharing real nodes with SR-542 qualify. Both directions
must follow the same mapped pavement. Prepared payloads and installation are
separate steps; this script cannot change the playable game.
"""
import datetime
import json
import sys
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT/'tools/geo'))
from directed_roads import Roads, metres
from audit_connector_routes import nearest


def road_map(name, bbox):
    dest = ROOT/'tools/geo/cache'/('osm_approach_'+name+'.json')
    if dest.exists():
        return json.loads(dest.read_text(encoding='utf-8'))
    url = 'https://api.openstreetmap.org/api/0.6/map?bbox='+','.join(map(str,bbox))
    req = urllib.request.Request(url, headers={'User-Agent':'GlacierAidCall-public-road-authoring/1.0'})
    with urllib.request.urlopen(req, timeout=40) as response:
        xml = ET.fromstring(response.read())
    nodes = {int(n.attrib['id']):{'lon':float(n.attrib['lon']), 'lat':float(n.attrib['lat'])}
             for n in xml.findall('node')}
    entities = []
    for w in xml.findall('way'):
        tags = {t.attrib['k']:t.attrib['v'] for t in w.findall('tag')}
        ids = [int(n.attrib['ref']) for n in w.findall('nd')]
        if not tags.get('highway') or not all(n in nodes for n in ids):
            continue
        entities.append({'type':'way','id':int(w.attrib['id']), 'tags':tags,
                         'nodes':ids,'geometry':[nodes[n] for n in ids]})
    for r in xml.findall('relation'):
        tags = {t.attrib['k']:t.attrib['v'] for t in r.findall('tag')}
        if tags.get('type') == 'restriction':
            entities.append({'type':'relation','id':int(r.attrib['id']), 'tags':tags,
                'members':[{'type':m.attrib['type'],'role':m.attrib.get('role',''),
                            'ref':int(m.attrib['ref'])} for m in r.findall('member')]})
    data = {'source':url,'retrievedUTC':datetime.datetime.now(datetime.timezone.utc).isoformat(),
            'bbox':bbox,'elements':entities}
    dest.write_text(json.dumps(data,separators=(',',':'))+'\n',encoding='utf-8')
    return data


def main():
    baker = json.loads((ROOT/'live/data/track_baker_stjoe.json').read_text())
    plans = [
        ('silverlake_approach','silverlake_rd','Silver Lake',0,37150274,
         [-122.080,48.923,-122.075,48.932]),
        ('britton_approach','whatcom_lakes','Britton',-1,37123975,
         [-122.420,48.789,-122.408,48.797])]
    paths = []
    for id,host,name,end,anchor,bbox in plans:
        data = road_map(id,bbox)
        roads = Roads([e for e in data['elements'] if e['type']=='way'],
                      [e for e in data['elements'] if e['type']=='relation'])
        tr = json.loads((ROOT/'live/data'/('track_'+host+'.json')).read_text())
        street_nodes = {n for w in roads.ways.values() if name.lower() in w['tags'].get('name','').lower()
                        for n in w['nodes']}
        highway_nodes = {n for w in roads.ways.values() if '542' in w['tags'].get('ref','')
                         for n in w['nodes']}
        shared = street_nodes & highway_nodes
        if len(shared) != 1:
            raise ValueError('Review ambiguous named-street intersection '+id+': '+str(shared))
        junction = shared.pop()
        if anchor not in street_nodes:
            raise ValueError('Original endpoint anchor no longer on the named street '+id)
        route = roads.route(junction,anchor,max_length=1500)
        reverse = roads.route(anchor,junction,max_length=1500)
        if reverse['nodes'] != route['nodes'][::-1]:
            raise ValueError('Separate directed approaches required '+id)
        p,q = nearest(baker,route['coordinates'][0]), nearest(tr,route['coordinates'][-1])
        if max(p['gapM'],q['gapM'])>2 or abs(q['metres']-(0 if end==0 else tr['lengthM']))>30:
            raise ValueError('Unreviewed endpoint seam '+id+': '+str((p,q)))
        route.update(id=id,fromRoad='baker_stjoe',toRoad=host,fromDir=None,
                     joinDir=1 if end==0 else -1,twoWay=True,automatic=False,
                     sourcePin=p,destinationPin=q,name=name.upper()+' ROAD APPROACH',
                     source=data['source'],retrievedUTC=data['retrievedUTC'],
                     ways=[{'id':w,'tags':roads.ways[w]['tags']} for w in dict.fromkeys(route['wayIds'])])
        paths.append(route)
        print(id,round(route['lengthM'],2),'metres; pins',p,q,flush=True)
    report = {'note':'Two-way connecting street candidates only. Exact shared nodes and directed paths in both directions; no game installation or legal certification outside the bounded map extracts.',
              'paths':paths}
    (ROOT/'docs/diagnostics/missing_approach_candidates.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')


if __name__ == '__main__':
    main()
